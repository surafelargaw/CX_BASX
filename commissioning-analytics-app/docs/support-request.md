# Support request: CxReporting app-only SQL access

Please configure non-interactive, read-only Fabric SQL access for this Microsoft Entra application. End users will not sign in; the backend authenticates as the service principal.

## Application and target

- Application display name: `CXAnalytics_BASX`
- Application (client) ID: `6b8b2905-3d30-44ee-adb2-87b2b10333cc`
- Directory (tenant) ID: `72f988bf-86f1-41af-91ab-2d7cd011db47`
- Fabric workspace ID: `2117f517-6e90-475b-952c-077005ab8d1d`
- Fabric SQL endpoint: `x6eps4xrq2xudenlfv6naeo3i4-boq22jv22egurncrvjgigjf56m.msit-datawarehouse.fabric.microsoft.com`
- Database: `CxReporting`

## Actions requested

1. Confirm the service principal object ID for `CXAnalytics_BASX`.
2. Create a client credential and provide the **secret value** through an approved secure channel. Do not send it in ordinary email or chat. A certificate-backed credential is preferred for production.
3. Enable the Fabric tenant setting that permits service principals to use Fabric APIs, scoped to a security group containing this service principal if required by policy.
4. Grant the service principal at least **Read** access to the `CxReporting` Fabric item, or an appropriate workspace role that permits SQL connection and read access.
5. Confirm encrypted TDS connectivity to the endpoint on TCP 1433 from the application host.
6. If item permissions are insufficient for the required schemas, create the service principal as an external database user and grant metadata visibility plus `SELECT` only on the approved schemas/views.

No Power BI report embedding, Power BI API access, semantic model permission, or Power BI capacity is required.
