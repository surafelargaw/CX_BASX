# Build guide alignment

- Direct Fabric SQL is the read and analytics layer.
- The backend uses a Microsoft Entra service principal; the browser has no credentials.
- SQL connections are encrypted and use read-only intent.
- Object and column names are validated against database metadata.
- The API does not accept raw SQL from the browser.
- Preview row counts and analysis limits are bounded.
- Profile, grouped aggregate, and trend queries are generated on the backend.
- Express request logging and normalized connection errors are enabled.

Before production, store credentials in a managed secret store, restrict network access to the app, and grant the service principal least-privilege database access.
