# Commissioning Analytics App

React + Express application for direct, read-only analytics against the `CxReporting` Fabric SQL endpoint.

## Architecture

The browser calls the local Express API. The backend connects to Fabric SQL over encrypted TDS using the `CXAnalytics_BASX` Microsoft Entra service principal. The application secret and SQL authentication tokens never enter the browser, and users are not asked to sign in.

The application provides:

- Connection testing and authenticated identity display
- SQL schema and column discovery
- Validated table/view previews
- Profile, grouped aggregate, and time-trend analysis
- Optional deterministic and Azure OpenAI backend endpoints

No Power BI report, semantic model, embed token, capacity, or Power BI API permission is required.

## Required backend configuration

```text
ENTRA_TENANT_ID=<tenant ID>
ENTRA_CLIENT_ID=<application client ID>
ENTRA_CLIENT_SECRET=<client secret value>

CXREPORTING_SQL_SERVER=<Fabric SQL endpoint>
CXREPORTING_SQL_DATABASE=CxReporting
CXREPORTING_SQL_AUTH_MODE=entra-service-principal
```

Never put `ENTRA_CLIENT_SECRET` in `frontend/.env`, source control, logs, email, or browser code. Use an approved secret store for production.

## Local setup

```powershell
cd commissioning-analytics-app
npm install
npm run dev
```

- Frontend: `http://localhost:3002`
- Backend: `http://localhost:7071`

No `az login` or application user sign-in is required.

See [docs/support-request.md](docs/support-request.md) for the provisioning request and [docs/auth-flow.md](docs/auth-flow.md) for the connection flow.

## Security boundary

Because the app intentionally performs no end-user authentication, anyone who can reach its frontend/API receives the service principal's effective database access. Restrict production access with private networking or an authenticated upstream access gateway.
