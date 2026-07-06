import sql from "mssql";
import type { ConnectionAuthentication } from "tedious";
import { config, getSqlMissingSettings, requireSqlConfig } from "../config.js";
import type {
  SqlAggregate,
  SqlAnalysisRequest,
  SqlAnalysisResponse,
  SqlColumnSummary,
  SqlConnectionStatus,
  SqlObjectKind,
  SqlObjectSummary,
  SqlPreviewResponse,
  SqlSchemaResponse
} from "../types.js";

type SqlPoolConfig = sql.config;

type RawObjectRow = {
  schema: string;
  name: string;
  type: SqlObjectKind;
};

type RawColumnRow = {
  schema: string;
  table: string;
  name: string;
  ordinal: number;
  dataType: string;
  isNullable: boolean;
  maxLength?: number;
  numericPrecision?: number;
  numericScale?: number;
};

const numericTypes = new Set([
  "bigint",
  "decimal",
  "float",
  "int",
  "money",
  "numeric",
  "real",
  "smallint",
  "smallmoney",
  "tinyint"
]);

const dateTypes = new Set(["date", "datetime", "datetime2", "datetimeoffset", "smalldatetime", "time"]);

export function getSqlConnectionStatus(): SqlConnectionStatus {
  const missingSettings = getSqlMissingSettings();

  return {
    enabled: missingSettings.length === 0,
    server: config.cxReportingSql.server,
    database: config.cxReportingSql.database,
    port: config.cxReportingSql.port,
    authMode: config.cxReportingSql.authMode,
    missingSettings
  };
}

export async function testSqlConnection() {
  return withSqlConnection(async (pool) => {
    const result = await pool.request().query<Record<string, unknown>>(`
      SELECT
        DB_NAME() AS databaseName,
        SUSER_SNAME() AS loginName,
        SYSTEM_USER AS systemUser
    `);

    return {
      status: "connected",
      details: normalizeRows(result.recordset)[0] || {}
    };
  });
}

export async function discoverSqlSchema(): Promise<SqlSchemaResponse> {
  return withSqlConnection(async (pool) => {
    const objectsResult = await pool.request().query<RawObjectRow>(`
      SELECT TOP (300)
        s.name AS [schema],
        o.name AS [name],
        CASE WHEN o.type = 'V' THEN 'view' ELSE 'table' END AS [type]
      FROM sys.objects o
      INNER JOIN sys.schemas s ON s.schema_id = o.schema_id
      WHERE o.type IN ('U', 'V')
        AND o.is_ms_shipped = 0
        AND s.name NOT IN ('sys', 'INFORMATION_SCHEMA')
      ORDER BY s.name, o.name
    `);

    const columnsResult = await pool.request().query<RawColumnRow>(`
      SELECT TOP (3000)
        s.name AS [schema],
        o.name AS [table],
        c.name AS [name],
        c.column_id AS [ordinal],
        t.name AS [dataType],
        CAST(c.is_nullable AS bit) AS [isNullable],
        NULLIF(c.max_length, -1) AS [maxLength],
        c.precision AS [numericPrecision],
        c.scale AS [numericScale]
      FROM sys.columns c
      INNER JOIN sys.objects o ON o.object_id = c.object_id
      INNER JOIN sys.schemas s ON s.schema_id = o.schema_id
      INNER JOIN sys.types t ON t.user_type_id = c.user_type_id
      WHERE o.type IN ('U', 'V')
        AND o.is_ms_shipped = 0
        AND s.name NOT IN ('sys', 'INFORMATION_SCHEMA')
      ORDER BY s.name, o.name, c.column_id
    `);

    return {
      objects: objectsResult.recordset.map(mapObject),
      columns: columnsResult.recordset.map(mapColumn)
    };
  });
}

export async function previewSqlObject(
  schema: string,
  name: string,
  limit: number
): Promise<SqlPreviewResponse> {
  return withSqlConnection(async (pool) => {
    const object = await getObject(pool, schema, name);
    const safeLimit = clamp(limit, 1, 200, 50);
    const result = await pool
      .request()
      .input("limit", sql.Int, safeLimit)
      .query<Record<string, unknown>>(`SELECT TOP (@limit) * FROM ${objectName(object)}`);

    return {
      object,
      rows: normalizeRows(result.recordset)
    };
  });
}

export async function analyzeSqlObject(request: SqlAnalysisRequest): Promise<SqlAnalysisResponse> {
  return withSqlConnection(async (pool) => {
    const object = await getObject(pool, request.schema, request.name);
    const columns = await getColumns(pool, object.schema, object.name);

    if (request.kind === "profile") {
      return analyzeProfile(pool, object, columns, request.limit);
    }

    if (request.kind === "trend") {
      return analyzeTrend(pool, object, columns, request);
    }

    return analyzeGroupBy(pool, object, columns, request);
  });
}

async function analyzeProfile(
  pool: sql.ConnectionPool,
  object: SqlObjectSummary,
  columns: SqlColumnSummary[],
  limit?: number
): Promise<SqlAnalysisResponse> {
  const sampleSize = clamp(limit || 5000, 100, 10000, 5000);
  const selectedColumns = columns.slice(0, 16);
  const columnList = selectedColumns.length ? selectedColumns.map((column) => quoteName(column.name)).join(", ") : "1";
  const selectParts = ["COUNT_BIG(*) AS [sampleRows]"];

  for (const column of selectedColumns) {
    const columnExpression = quoteName(column.name);
    selectParts.push(`SUM(CASE WHEN ${columnExpression} IS NULL THEN 1 ELSE 0 END) AS ${quoteName(`${column.name} nulls`)}`);

    if (numericTypes.has(column.dataType.toLowerCase())) {
      const numericExpression = `TRY_CONVERT(float, ${columnExpression})`;
      selectParts.push(`MIN(${numericExpression}) AS ${quoteName(`${column.name} min`)}`);
      selectParts.push(`AVG(${numericExpression}) AS ${quoteName(`${column.name} avg`)}`);
      selectParts.push(`MAX(${numericExpression}) AS ${quoteName(`${column.name} max`)}`);
    }
  }

  const result = await pool
    .request()
    .input("sampleSize", sql.Int, sampleSize)
    .query<Record<string, unknown>>(`
      WITH sample AS (
        SELECT TOP (@sampleSize) ${columnList}
        FROM ${objectName(object)}
      )
      SELECT ${selectParts.join(",\n             ")}
      FROM sample
    `);

  return {
    object,
    kind: "profile",
    rows: normalizeRows(result.recordset)
  };
}

async function analyzeGroupBy(
  pool: sql.ConnectionPool,
  object: SqlObjectSummary,
  columns: SqlColumnSummary[],
  request: SqlAnalysisRequest
): Promise<SqlAnalysisResponse> {
  const groupByColumn = requireColumn(columns, request.groupByColumn, "groupByColumn");
  const aggregate = normalizeAggregate(request.aggregate);
  const metricColumn = aggregate === "count" ? undefined : requireMetricColumn(columns, request.metricColumn);
  const groupByExpression = quoteName(groupByColumn.name);
  const valueExpression = getValueExpression(aggregate, metricColumn);
  const safeLimit = clamp(request.limit || 50, 1, 100, 50);

  const result = await pool
    .request()
    .input("limit", sql.Int, safeLimit)
    .query<Record<string, unknown>>(`
      SELECT TOP (@limit)
        ${groupByExpression} AS [category],
        ${valueExpression} AS [value],
        COUNT_BIG(*) AS [rowCount]
      FROM ${objectName(object)}
      WHERE ${groupByExpression} IS NOT NULL
      GROUP BY ${groupByExpression}
      ORDER BY [value] DESC
    `);

  return {
    object,
    kind: "groupBy",
    rows: normalizeRows(result.recordset)
  };
}

async function analyzeTrend(
  pool: sql.ConnectionPool,
  object: SqlObjectSummary,
  columns: SqlColumnSummary[],
  request: SqlAnalysisRequest
): Promise<SqlAnalysisResponse> {
  const dateColumn = requireColumn(columns, request.dateColumn, "dateColumn");
  const aggregate = normalizeAggregate(request.aggregate);
  const metricColumn = aggregate === "count" ? undefined : requireMetricColumn(columns, request.metricColumn);
  const dateExpression = dateTypes.has(dateColumn.dataType.toLowerCase())
    ? `CONVERT(date, ${quoteName(dateColumn.name)})`
    : `TRY_CONVERT(date, ${quoteName(dateColumn.name)})`;
  const valueExpression = getValueExpression(aggregate, metricColumn);
  const safeLimit = clamp(request.limit || 90, 1, 365, 90);

  const result = await pool
    .request()
    .input("limit", sql.Int, safeLimit)
    .query<Record<string, unknown>>(`
      SELECT TOP (@limit)
        ${dateExpression} AS [period],
        ${valueExpression} AS [value],
        COUNT_BIG(*) AS [rowCount]
      FROM ${objectName(object)}
      WHERE ${dateExpression} IS NOT NULL
      GROUP BY ${dateExpression}
      ORDER BY [period] DESC
    `);

  return {
    object,
    kind: "trend",
    rows: normalizeRows(result.recordset)
  };
}

async function withSqlConnection<T>(callback: (pool: sql.ConnectionPool) => Promise<T>) {
  requireSqlConfig();
  const pool = new sql.ConnectionPool(buildPoolConfig());

  try {
    await pool.connect();
    return await callback(pool);
  } finally {
    await pool.close();
  }
}

function buildPoolConfig(): SqlPoolConfig {
  const poolConfig: SqlPoolConfig = {
    server: config.cxReportingSql.server,
    database: config.cxReportingSql.database,
    port: config.cxReportingSql.port,
    requestTimeout: config.cxReportingSql.requestTimeoutMs,
    connectionTimeout: 15000,
    options: {
      encrypt: config.cxReportingSql.encrypt,
      trustServerCertificate: config.cxReportingSql.trustServerCertificate,
      appName: "Commissioning Analytics App",
      readOnlyIntent: true
    },
    pool: {
      min: 0,
      max: 4,
      idleTimeoutMillis: 30000
    }
  };

  if (config.cxReportingSql.authMode === "sql-password") {
    return {
      ...poolConfig,
      user: config.cxReportingSql.user,
      password: config.cxReportingSql.password
    };
  }

  return {
    ...poolConfig,
    authentication: getSqlAuthentication()
  };
}

function getSqlAuthentication(): ConnectionAuthentication {
  if (config.cxReportingSql.authMode === "entra-service-principal") {
    return {
      type: "azure-active-directory-service-principal-secret",
      options: {
        tenantId: config.cxReportingSql.tenantId,
        clientId: config.cxReportingSql.clientId,
        clientSecret: config.cxReportingSql.clientSecret
      }
    };
  }

  return {
    type: "azure-active-directory-default",
    options: {
      clientId: config.cxReportingSql.managedIdentityClientId || undefined
    }
  };
}

async function getObject(pool: sql.ConnectionPool, schema: string, name: string) {
  assertIdentifierInput(schema, "schema");
  assertIdentifierInput(name, "name");

  const result = await pool
    .request()
    .input("schema", sql.NVarChar(128), schema)
    .input("name", sql.NVarChar(128), name)
    .query<RawObjectRow>(`
      SELECT
        s.name AS [schema],
        o.name AS [name],
        CASE WHEN o.type = 'V' THEN 'view' ELSE 'table' END AS [type]
      FROM sys.objects o
      INNER JOIN sys.schemas s ON s.schema_id = o.schema_id
      WHERE s.name = @schema
        AND o.name = @name
        AND o.type IN ('U', 'V')
        AND o.is_ms_shipped = 0
    `);

  const object = result.recordset[0];

  if (!object) {
    throw new Error(`SQL object not found or not readable: ${schema}.${name}`);
  }

  return mapObject(object);
}

async function getColumns(pool: sql.ConnectionPool, schema: string, name: string) {
  const result = await pool
    .request()
    .input("schema", sql.NVarChar(128), schema)
    .input("name", sql.NVarChar(128), name)
    .query<RawColumnRow>(`
      SELECT
        s.name AS [schema],
        o.name AS [table],
        c.name AS [name],
        c.column_id AS [ordinal],
        t.name AS [dataType],
        CAST(c.is_nullable AS bit) AS [isNullable],
        NULLIF(c.max_length, -1) AS [maxLength],
        c.precision AS [numericPrecision],
        c.scale AS [numericScale]
      FROM sys.columns c
      INNER JOIN sys.objects o ON o.object_id = c.object_id
      INNER JOIN sys.schemas s ON s.schema_id = o.schema_id
      INNER JOIN sys.types t ON t.user_type_id = c.user_type_id
      WHERE s.name = @schema
        AND o.name = @name
      ORDER BY c.column_id
    `);

  return result.recordset.map(mapColumn);
}

function mapObject(row: RawObjectRow): SqlObjectSummary {
  return {
    schema: row.schema,
    name: row.name,
    type: row.type
  };
}

function mapColumn(row: RawColumnRow): SqlColumnSummary {
  return {
    schema: row.schema,
    table: row.table,
    name: row.name,
    ordinal: row.ordinal,
    dataType: row.dataType,
    isNullable: Boolean(row.isNullable),
    maxLength: row.maxLength,
    numericPrecision: row.numericPrecision,
    numericScale: row.numericScale
  };
}

function requireColumn(columns: SqlColumnSummary[], name: string | undefined, fieldName: string) {
  if (!name) {
    throw new Error(`Missing SQL analysis field: ${fieldName}`);
  }

  const column = columns.find((candidate) => candidate.name === name);

  if (!column) {
    throw new Error(`Column not found on selected SQL object: ${name}`);
  }

  return column;
}

function requireMetricColumn(columns: SqlColumnSummary[], name: string | undefined) {
  const column = requireColumn(columns, name, "metricColumn");

  if (!numericTypes.has(column.dataType.toLowerCase())) {
    throw new Error(`Metric column must be numeric: ${name}`);
  }

  return column;
}

function getValueExpression(aggregate: SqlAggregate, metricColumn?: SqlColumnSummary) {
  if (aggregate === "count") {
    return "COUNT_BIG(*)";
  }

  const metricExpression = `TRY_CONVERT(float, ${quoteName(metricColumn?.name || "")})`;
  return aggregate === "avg" ? `AVG(${metricExpression})` : `SUM(${metricExpression})`;
}

function normalizeAggregate(value?: string): SqlAggregate {
  return value === "sum" || value === "avg" ? value : "count";
}

function objectName(object: SqlObjectSummary) {
  return `${quoteName(object.schema)}.${quoteName(object.name)}`;
}

function quoteName(value: string) {
  return `[${value.replace(/]/g, "]]")}]`;
}

function assertIdentifierInput(value: string, label: string) {
  if (!value || value.length > 128) {
    throw new Error(`Invalid SQL ${label}`);
  }
}

function clamp(value: number, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(Math.max(Math.trunc(value), min), max);
}

function normalizeRows(rows: Record<string, unknown>[]) {
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, normalizeValue(value)]))
  );
}

function normalizeValue(value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Buffer.isBuffer(value)) {
    return `[binary ${value.length} bytes]`;
  }

  return value;
}
