# CxReporting SQL data contract

The application discovers readable tables, views, and columns from the configured `CxReporting` database at runtime.

## Expected curated layer

- Preferred schema: `DataProduct`
- Preferred starting object: `DataProduct.CRMIssueFact`
- Raw/source schema: `NexusCx`

## Query contract

- Preview: bounded `SELECT TOP` against a validated table or view.
- Profile: row counts and basic column completeness over a bounded sample.
- Group: count, sum, or average grouped by a validated column.
- Trend: count, sum, or average grouped by a validated date expression.
- No browser-supplied SQL fragments are accepted.

Grant the service principal access only to schemas and views approved for the application. Prefer curated views when source tables contain unnecessary or sensitive fields.
