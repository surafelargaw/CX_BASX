import { appConfig } from "./config";
import type {
  SqlAnalysisRequest,
  SqlAnalysisResponse,
  SqlConnectionStatus,
  SqlConnectionTest,
  SqlPreviewResponse,
  SqlSchemaResponse
} from "./types";

const apiUrl = (path: string) => `${appConfig.apiBaseUrl}${path}`;

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = typeof body?.error === "string" ? body.error : response.statusText;
    throw new Error(message);
  }

  return body as T;
}

export async function getSqlConnectionStatus(): Promise<SqlConnectionStatus> {
  const response = await fetch(apiUrl("/api/sql/status"));
  return readJson<SqlConnectionStatus>(response);
}

export async function testSqlConnection(): Promise<SqlConnectionTest> {
  const response = await fetch(apiUrl("/api/sql/test"), {
    method: "POST"
  });

  return readJson<SqlConnectionTest>(response);
}

export async function discoverSqlSchema(): Promise<SqlSchemaResponse> {
  const response = await fetch(apiUrl("/api/sql/schema"), {
    method: "POST"
  });

  return readJson<SqlSchemaResponse>(response);
}

export async function previewSqlObject(
  schema: string,
  name: string,
  limit = 50
): Promise<SqlPreviewResponse> {
  const response = await fetch(apiUrl("/api/sql/preview"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ schema, name, limit })
  });

  return readJson<SqlPreviewResponse>(response);
}

export async function analyzeSqlObject(
  request: SqlAnalysisRequest
): Promise<SqlAnalysisResponse> {
  const response = await fetch(apiUrl("/api/sql/analyze"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(request)
  });

  return readJson<SqlAnalysisResponse>(response);
}
