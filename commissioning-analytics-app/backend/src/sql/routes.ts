import { Router } from "express";
import {
  analyzeSqlObject,
  discoverSqlSchema,
  getSqlConnectionStatus,
  previewSqlObject,
  testSqlConnection
} from "./sqlClient.js";
import type { SqlAnalysisKind, SqlAnalysisRequest } from "../types.js";

const validAnalysisKinds = new Set<SqlAnalysisKind>(["profile", "groupBy", "trend"]);

export const sqlRoutes = Router();

sqlRoutes.get("/status", (_request, response) => {
  response.json(getSqlConnectionStatus());
});

sqlRoutes.post("/test", async (_request, response, next) => {
  try {
    response.json(await testSqlConnection());
  } catch (error) {
    next(error);
  }
});

sqlRoutes.post("/schema", async (_request, response, next) => {
  try {
    response.json(await discoverSqlSchema());
  } catch (error) {
    next(error);
  }
});

sqlRoutes.post("/preview", async (request, response, next) => {
  try {
    const schema = readRequiredString(request.body?.schema, "schema");
    const name = readRequiredString(request.body?.name, "name");
    const limit = Number(request.body?.limit || 50);
    response.json(await previewSqlObject(schema, name, limit));
  } catch (error) {
    next(error);
  }
});

sqlRoutes.post("/analyze", async (request, response, next) => {
  try {
    response.json(await analyzeSqlObject(readAnalysisRequest(request.body)));
  } catch (error) {
    next(error);
  }
});

function readAnalysisRequest(body: unknown): SqlAnalysisRequest {
  const payload = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const kind = readRequiredString(payload.kind, "kind") as SqlAnalysisKind;

  if (!validAnalysisKinds.has(kind)) {
    throw new Error("Invalid SQL analysis kind");
  }

  return {
    schema: readRequiredString(payload.schema, "schema"),
    name: readRequiredString(payload.name, "name"),
    kind,
    groupByColumn: readOptionalString(payload.groupByColumn),
    metricColumn: readOptionalString(payload.metricColumn),
    dateColumn: readOptionalString(payload.dateColumn),
    aggregate: readOptionalString(payload.aggregate) as SqlAnalysisRequest["aggregate"],
    limit: Number(payload.limit || 50)
  };
}

function readRequiredString(value: unknown, fieldName: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing SQL request field: ${fieldName}`);
  }

  return value.trim();
}

function readOptionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
