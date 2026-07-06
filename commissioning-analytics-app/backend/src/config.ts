import "dotenv/config";
import type { SqlAuthMode } from "./types.js";

const read = (name: string, fallback = "") => process.env[name] || fallback;
const readNumber = (name: string, fallback: number) => Number(read(name, String(fallback))) || fallback;
const readBoolean = (name: string, fallback: boolean) => {
  const value = read(name);

  if (!value) {
    return fallback;
  }

  return ["1", "true", "yes", "y"].includes(value.toLowerCase());
};

function normalizeSqlAuthMode(value: string): SqlAuthMode {
  const normalized = value.trim().toLowerCase();

  if (["sql", "sql-password", "sql password", "sql-login", "sql login"].includes(normalized)) {
    return "sql-password";
  }

  if (["spn", "service-principal", "service principal", "entra-service-principal"].includes(normalized)) {
    return "entra-service-principal";
  }

  if (["managed-identity", "managed identity", "msi", "entra-managed-identity"].includes(normalized)) {
    return "entra-managed-identity";
  }

  return "entra-service-principal";
}

export const config = {
  host: read("HOST", "127.0.0.1"),
  port: Number(read("PORT", "7071")),
  corsOrigin: read("CORS_ORIGIN", "http://localhost:3002"),
  appIdentity: {
    tenantId: read("ENTRA_TENANT_ID"),
    clientId: read("ENTRA_CLIENT_ID"),
    clientSecret: read("ENTRA_CLIENT_SECRET")
  },
  cxReportingSql: {
    server: read("CXREPORTING_SQL_SERVER"),
    database: read("CXREPORTING_SQL_DATABASE", "CxReporting"),
    port: readNumber("CXREPORTING_SQL_PORT", 1433),
    authMode: normalizeSqlAuthMode(read("CXREPORTING_SQL_AUTH_MODE", "entra-service-principal")),
    user: read("CXREPORTING_SQL_USER"),
    password: read("CXREPORTING_SQL_PASSWORD"),
    tenantId: read("CXREPORTING_SQL_TENANT_ID", read("ENTRA_TENANT_ID")),
    clientId: read("CXREPORTING_SQL_CLIENT_ID", read("ENTRA_CLIENT_ID")),
    clientSecret: read("CXREPORTING_SQL_CLIENT_SECRET", read("ENTRA_CLIENT_SECRET")),
    managedIdentityClientId: read("CXREPORTING_SQL_MANAGED_IDENTITY_CLIENT_ID"),
    encrypt: readBoolean("CXREPORTING_SQL_ENCRYPT", true),
    trustServerCertificate: readBoolean("CXREPORTING_SQL_TRUST_SERVER_CERTIFICATE", false),
    requestTimeoutMs: readNumber("CXREPORTING_SQL_REQUEST_TIMEOUT_MS", 30000)
  },
  azureOpenAI: {
    endpoint: read("AZURE_OPENAI_ENDPOINT"),
    apiKey: read("AZURE_OPENAI_API_KEY"),
    deployment: read("AZURE_OPENAI_DEPLOYMENT"),
    apiVersion: read("AZURE_OPENAI_API_VERSION")
  }
};

export function getSqlMissingSettings() {
  const missing: string[] = [];

  if (!config.cxReportingSql.server) {
    missing.push("CXREPORTING_SQL_SERVER");
  }

  if (!config.cxReportingSql.database) {
    missing.push("CXREPORTING_SQL_DATABASE");
  }

  if (config.cxReportingSql.authMode === "sql-password") {
    if (!config.cxReportingSql.user) {
      missing.push("CXREPORTING_SQL_USER");
    }

    if (!config.cxReportingSql.password) {
      missing.push("CXREPORTING_SQL_PASSWORD");
    }
  }

  if (config.cxReportingSql.authMode === "entra-service-principal") {
    if (!config.cxReportingSql.tenantId) {
      missing.push("ENTRA_TENANT_ID (or CXREPORTING_SQL_TENANT_ID)");
    }

    if (!config.cxReportingSql.clientId) {
      missing.push("ENTRA_CLIENT_ID (or CXREPORTING_SQL_CLIENT_ID)");
    }

    if (!config.cxReportingSql.clientSecret) {
      missing.push("ENTRA_CLIENT_SECRET (or CXREPORTING_SQL_CLIENT_SECRET)");
    }
  }

  return missing;
}

export function requireSqlConfig() {
  const missing = getSqlMissingSettings();

  if (missing.length) {
    throw new Error(`Missing Cx Reporting SQL configuration: ${missing.join(", ")}`);
  }
}
