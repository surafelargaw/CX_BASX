# Fabric SQL app-only authentication flow

```mermaid
sequenceDiagram
  participant Browser
  participant API as Express backend
  participant Entra as Microsoft Entra ID
  participant SQL as CxReporting Fabric SQL

  Browser->>API: Request status, schema, preview, or analysis
  API->>Entra: Service-principal credentials
  Entra-->>API: SQL authentication token
  API->>SQL: Encrypted TDS connection on TCP 1433
  SQL-->>API: Authorized metadata or query rows
  API-->>Browser: Validated JSON response
```

The browser never receives the application secret or SQL access token. It can select only objects and columns discovered from SQL metadata; it cannot submit raw SQL.

No end-user authentication is performed. Production access must therefore be restricted through network controls or an authenticated upstream gateway.
