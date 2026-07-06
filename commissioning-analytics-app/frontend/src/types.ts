export type SqlAuthMode =
  | "sql-password"
  | "entra-service-principal"
  | "entra-managed-identity";

export type SqlConnectionStatus = {
  enabled: boolean;
  server: string;
  database: string;
  port: number;
  authMode: SqlAuthMode;
  missingSettings: string[];
};

export type SqlConnectionTest = {
  status: "connected";
  details: Record<string, unknown>;
};

export type SqlObjectKind = "table" | "view";

export type SqlObjectSummary = {
  schema: string;
  name: string;
  type: SqlObjectKind;
};

export type SqlColumnSummary = {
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

export type SqlSchemaResponse = {
  objects: SqlObjectSummary[];
  columns: SqlColumnSummary[];
};

export type SqlPreviewResponse = {
  object: SqlObjectSummary;
  rows: Record<string, unknown>[];
};

export type SqlAnalysisKind = "profile" | "groupBy" | "trend";
export type SqlAggregate = "count" | "sum" | "avg";

export type SqlAnalysisRequest = {
  schema: string;
  name: string;
  kind: SqlAnalysisKind;
  groupByColumn?: string;
  metricColumn?: string;
  dateColumn?: string;
  aggregate?: SqlAggregate;
  limit?: number;
};

export type SqlAnalysisResponse = {
  object: SqlObjectSummary;
  kind: SqlAnalysisKind;
  rows: Record<string, unknown>[];
};
