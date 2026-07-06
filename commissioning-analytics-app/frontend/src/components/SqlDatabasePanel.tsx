import { BarChart3, CheckCircle2, Database, Loader2, Play, RefreshCw, TableProperties } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  analyzeSqlObject,
  discoverSqlSchema,
  getSqlConnectionStatus,
  previewSqlObject,
  testSqlConnection
} from "../api";
import type {
  SqlAggregate,
  SqlAnalysisKind,
  SqlAnalysisResponse,
  SqlColumnSummary,
  SqlConnectionStatus,
  SqlConnectionTest,
  SqlObjectSummary,
  SqlPreviewResponse,
  SqlSchemaResponse
} from "../types";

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

const analysisOptions: { kind: SqlAnalysisKind; label: string }[] = [
  { kind: "profile", label: "Profile" },
  { kind: "groupBy", label: "Group" },
  { kind: "trend", label: "Trend" }
];

const aggregateOptions: { value: SqlAggregate; label: string }[] = [
  { value: "count", label: "Count" },
  { value: "sum", label: "Sum" },
  { value: "avg", label: "Average" }
];

const preferredObjectKey = "DataProduct.CRMIssueFact";

export function SqlDatabasePanel() {
  const [status, setStatus] = useState<SqlConnectionStatus | null>(null);
  const [connectionTest, setConnectionTest] = useState<SqlConnectionTest | null>(null);
  const [schema, setSchema] = useState<SqlSchemaResponse | null>(null);
  const [selectedObjectKey, setSelectedObjectKey] = useState("");
  const [preview, setPreview] = useState<SqlPreviewResponse | null>(null);
  const [analysis, setAnalysis] = useState<SqlAnalysisResponse | null>(null);
  const [analysisKind, setAnalysisKind] = useState<SqlAnalysisKind>("profile");
  const [aggregate, setAggregate] = useState<SqlAggregate>("count");
  const [groupByColumn, setGroupByColumn] = useState("");
  const [metricColumn, setMetricColumn] = useState("");
  const [dateColumn, setDateColumn] = useState("");
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState<"" | "status" | "test" | "schema" | "preview" | "analysis">("");

  useEffect(() => {
    loadStatus();
  }, []);

  const selectedObject = useMemo(
    () => schema?.objects.find((object) => objectKey(object) === selectedObjectKey) || null,
    [schema, selectedObjectKey]
  );

  const selectedColumns = useMemo(
    () =>
      selectedObject
        ? schema?.columns.filter((column) => column.schema === selectedObject.schema && column.table === selectedObject.name) ||
          []
        : [],
    [schema, selectedObject]
  );

  const numericColumns = useMemo(
    () => selectedColumns.filter((column) => numericTypes.has(column.dataType.toLowerCase())),
    [selectedColumns]
  );

  const temporalColumns = useMemo(
    () => selectedColumns.filter((column) => dateTypes.has(column.dataType.toLowerCase())),
    [selectedColumns]
  );

  useEffect(() => {
    setPreview(null);
    setAnalysis(null);
    setGroupByColumn((current) =>
      selectedColumns.some((column) => column.name === current)
        ? current
        : selectedColumns.find((column) => column.name === "IssueStatus")?.name || selectedColumns[0]?.name || ""
    );
    setMetricColumn((current) =>
      numericColumns.some((column) => column.name === current) ? current : numericColumns[0]?.name || ""
    );
    setDateColumn((current) =>
      selectedColumns.some((column) => column.name === current)
        ? current
        : temporalColumns.find((column) => column.name === "IssueCreateDate")?.name ||
          temporalColumns[0]?.name ||
          selectedColumns[0]?.name ||
          ""
    );
  }, [numericColumns, selectedColumns, temporalColumns]);

  const loadStatus = async () => {
    setBusyAction("status");
    setError("");

    try {
      setStatus(await getSqlConnectionStatus());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "SQL status failed");
    } finally {
      setBusyAction("");
    }
  };

  const runTest = async () => {
    if (!status?.enabled) {
      return;
    }

    setBusyAction("test");
    setError("");

    try {
      setConnectionTest(await testSqlConnection());
    } catch (testError) {
      setConnectionTest(null);
      setError(testError instanceof Error ? testError.message : "SQL connection test failed");
    } finally {
      setBusyAction("");
    }
  };

  const loadSchema = async () => {
    if (!status?.enabled) {
      return;
    }

    setBusyAction("schema");
    setError("");

    try {
      const response = await discoverSqlSchema();
      setSchema(response);
      setSelectedObjectKey((current) =>
        response.objects.some((object) => objectKey(object) === current)
          ? current
          : objectKey(response.objects.find((object) => objectKey(object) === preferredObjectKey) || response.objects[0])
      );
    } catch (schemaError) {
      setError(schemaError instanceof Error ? schemaError.message : "SQL schema discovery failed");
    } finally {
      setBusyAction("");
    }
  };

  const runPreview = async () => {
    if (!selectedObject) {
      return;
    }

    setBusyAction("preview");
    setError("");

    try {
      setPreview(await previewSqlObject(selectedObject.schema, selectedObject.name, 50));
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "SQL preview failed");
    } finally {
      setBusyAction("");
    }
  };

  const runAnalysis = async () => {
    if (!selectedObject) {
      return;
    }

    setBusyAction("analysis");
    setError("");

    try {
      setAnalysis(
        await analyzeSqlObject({
          schema: selectedObject.schema,
          name: selectedObject.name,
          kind: analysisKind,
          aggregate,
          groupByColumn: analysisKind === "groupBy" ? groupByColumn : undefined,
          metricColumn: aggregate === "count" ? undefined : metricColumn,
          dateColumn: analysisKind === "trend" ? dateColumn : undefined,
          limit: analysisKind === "profile" ? 5000 : 50
        })
      );
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : "SQL analysis failed");
    } finally {
      setBusyAction("");
    }
  };

  return (
    <section className="sql-panel">
      <div className="section-toolbar">
        <div>
          <h2>Database</h2>
          <span>{status ? connectionLabel(status) : "Checking configuration"}</span>
        </div>
        <button className="icon-button" type="button" onClick={loadStatus} disabled={busyAction === "status"} title="Refresh">
          {busyAction === "status" ? <Loader2 className="spin" size={18} /> : <RefreshCw size={18} />}
        </button>
      </div>

      {error ? <div className="error-banner">{error}</div> : null}

      {status && !status.enabled ? (
        <div className="sql-missing">
          {status.missingSettings.map((setting) => (
            <code key={setting}>{setting}</code>
          ))}
        </div>
      ) : null}

      <div className="sql-actions">
        <button className="primary-action" type="button" onClick={runTest} disabled={!status?.enabled || busyAction === "test"}>
          {busyAction === "test" ? <Loader2 className="spin" size={18} /> : <CheckCircle2 size={18} />}
          Test
        </button>
        <button
          className="secondary-action"
          type="button"
          onClick={loadSchema}
          disabled={!status?.enabled || busyAction === "schema"}
        >
          {busyAction === "schema" ? <Loader2 className="spin" size={18} /> : <Database size={18} />}
          Discover
        </button>
      </div>

      {connectionTest ? (
        <div className="sql-status-line">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{String(connectionTest.details.databaseName || status?.database || "Connected")}</span>
          <code>{String(connectionTest.details.loginName || connectionTest.details.systemUser || "")}</code>
        </div>
      ) : null}

      <div className="sql-layout">
        <div className="sql-sidebar">
          <label>
            <span>Object</span>
            <select value={selectedObjectKey} onChange={(event) => setSelectedObjectKey(event.target.value)}>
              {schema?.objects.map((object) => (
                <option key={objectKey(object)} value={objectKey(object)}>
                  {object.schema}.{object.name}
                </option>
              ))}
            </select>
          </label>

          <div className="sql-object-meta">
            <strong>{selectedObject ? selectedObject.type : "No object"}</strong>
            <span>{selectedColumns.length ? `${selectedColumns.length} columns` : "Discover schema"}</span>
          </div>

          <ColumnList columns={selectedColumns} />
        </div>

        <div className="sql-workbench">
          <div className="sql-workbench-actions">
            <button
              className="secondary-action"
              type="button"
              onClick={runPreview}
              disabled={!selectedObject || busyAction === "preview"}
            >
              {busyAction === "preview" ? <Loader2 className="spin" size={18} /> : <TableProperties size={18} />}
              Preview
            </button>
            <button
              className="primary-action"
              type="button"
              onClick={runAnalysis}
              disabled={!selectedObject || busyAction === "analysis"}
            >
              {busyAction === "analysis" ? <Loader2 className="spin" size={18} /> : <Play size={18} />}
              Analyze
            </button>
          </div>

          <div className="tabs compact" role="tablist" aria-label="SQL analysis views">
            {analysisOptions.map((option) => (
              <button
                key={option.kind}
                className={option.kind === analysisKind ? "tab active" : "tab"}
                type="button"
                onClick={() => setAnalysisKind(option.kind)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="sql-controls">
            {analysisKind === "groupBy" ? (
              <ColumnSelect label="Group" value={groupByColumn} columns={selectedColumns} onChange={setGroupByColumn} />
            ) : null}

            {analysisKind === "trend" ? (
              <ColumnSelect
                label="Date"
                value={dateColumn}
                columns={temporalColumns.length ? temporalColumns : selectedColumns}
                onChange={setDateColumn}
              />
            ) : null}

            {analysisKind !== "profile" ? (
              <>
                <label>
                  <span>Metric</span>
                  <select value={aggregate} onChange={(event) => setAggregate(event.target.value as SqlAggregate)}>
                    {aggregateOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                {aggregate !== "count" ? (
                  <ColumnSelect label="Column" value={metricColumn} columns={numericColumns} onChange={setMetricColumn} />
                ) : null}
              </>
            ) : null}
          </div>

          {analysis ? (
            <div className="sql-result-heading">
              <BarChart3 size={16} aria-hidden="true" />
              <strong>{analysis.kind}</strong>
              <span>{analysis.rows.length} rows</span>
            </div>
          ) : null}

          <DataTable rows={analysis?.rows || preview?.rows || []} emptyText={schema ? "Run preview or analysis" : "Discover schema"} />
        </div>
      </div>
    </section>
  );
}

type ColumnSelectProps = {
  label: string;
  value: string;
  columns: SqlColumnSummary[];
  onChange: (value: string) => void;
};

function ColumnSelect({ label, value, columns, onChange }: ColumnSelectProps) {
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {columns.map((column) => (
          <option key={`${column.table}.${column.name}`} value={column.name}>
            {column.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ColumnList({ columns }: { columns: SqlColumnSummary[] }) {
  return (
    <div className="column-list">
      {columns.slice(0, 24).map((column) => (
        <div className="column-row" key={column.name}>
          <span>{column.name}</span>
          <code>{column.dataType}</code>
        </div>
      ))}
      {!columns.length ? <span className="muted">No columns loaded.</span> : null}
    </div>
  );
}

function DataTable({ rows, emptyText }: { rows: Record<string, unknown>[]; emptyText: string }) {
  const columns = rows[0] ? Object.keys(rows[0]) : [];

  return (
    <div className="sql-table-shell">
      {columns.length ? (
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 60).map((row, rowIndex) => (
              <tr key={rowIndex}>
                {columns.map((column) => (
                  <td key={column}>{String(row[column] ?? "")}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty-state compact-empty">
          <TableProperties size={24} aria-hidden="true" />
          <span>{emptyText}</span>
        </div>
      )}
    </div>
  );
}

function connectionLabel(status: SqlConnectionStatus) {
  if (!status.enabled) {
    return "Configuration required";
  }

  return `${status.server}, ${status.database}, ${status.authMode}`;
}

function objectKey(object?: SqlObjectSummary) {
  return object ? `${object.schema}.${object.name}` : "";
}
