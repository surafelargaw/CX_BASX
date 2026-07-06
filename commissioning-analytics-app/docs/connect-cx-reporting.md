# Connect CXAnalytics_BASX to CxReporting

The Express backend uses `node-mssql`/`tedious` with Microsoft Entra service-principal authentication, encryption, read-only intent, and TDS on TCP 1433.

Set these values in `backend/.env`:

```text
ENTRA_TENANT_ID=<directory tenant ID>
ENTRA_CLIENT_ID=<application client ID>
ENTRA_CLIENT_SECRET=<client secret value>

CXREPORTING_SQL_SERVER=<Fabric SQL endpoint>
CXREPORTING_SQL_DATABASE=CxReporting
CXREPORTING_SQL_AUTH_MODE=entra-service-principal
```

The Fabric administrator must allow service-principal connections and grant the service principal Read access to the `CxReporting` item or an appropriate workspace role. If SQL-level authorization is used, create the external database user and grant only the required metadata and `SELECT` permissions.

The frontend contains only `VITE_API_BASE_URL`; it has no identity credential and performs no login.
