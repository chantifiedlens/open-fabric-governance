# ADR 0004: Authenticated read-only catalogue permissions

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

[ADR 0002](0002-initial-metadata-entities-and-shared-catalogue-access.md)
granted every signed-in app user full create, read, update and delete access to
the initial catalogue entities. That was a deliberate proof-of-concept choice
for a small trusted group, but a public-release review identified it as a
high-severity authorization limitation: any authenticated app user could
mutate or delete all catalogue records.

Rayfin 2.1 supports the built-in `authenticated` role, row policies based on
claims and dynamic application claims. This project does not yet have a reviewed
source of roles or entitlements, and converting shared catalogue records to
per-user records would not implement the intended governance model. The
workspace scanner is also still blocked before its Function code runs by the
Fabric item-identity requirement.

## Decision

The three current catalogue entities grant only the `read` action to the
authenticated role:

- `MetadataSource`
- `CatalogAsset`
- `ScanRun`

No entity grants anonymous access, and no current entity grants `create`,
`update` or `delete` to an authenticated client.

This means:

- authenticated users can view catalogue records through the current
  database-backed screens;
- direct authenticated calls to create, update or delete catalogue records are
  rejected by the data service;
- the implemented scanner cannot persist results with the current policy,
  because its writes use the signed-in caller's data client;
- the schema permission change is not applied by this repository-only change
  and must go through the supported Rayfin schema-deployment and drift review
  process.

## Alternatives considered

### Keep full authenticated CRUD temporarily

Rejected because it leaves the main public-release authorization issue in
place and makes deletion or tampering by every app user possible.

### Add per-user row ownership now

Rejected for this revision. It would require owner columns, a migration and a
change from a shared catalogue to independently visible user records. That is
not a substitute for a governance role model.

### Add a dynamic administrator role now

Deferred. A role claim needs a trustworthy entitlement source, a sign-in
failure policy and tests for direct API calls. None is defined yet.

## Consequences

### Benefits

- The public code no longer grants every authenticated user unrestricted
  catalogue mutation.
- Existing read scenarios continue to use the explicit Rayfin permission
  model.
- Future authorization work must choose a server-enforced role or trusted
  worker identity deliberately.

### Costs and risks

- The repository's helper functions and historical integration exercise still
  include create, update and delete operations, but the current data policy
  intentionally denies those operations.
- Enabling scanner persistence requires a separately reviewed identity and
  write policy, in addition to resolving the existing Fabric item-identity
  blocker.
- The permission change affects a deployed database. It must be reviewed as a
  schema configuration change and applied only with the approved Rayfin
  deployment workflow.

## Follow-up

1. Define catalogue roles and their entitlement source.
2. Decide which Function or worker identity may create and update catalogue
   records, without granting ordinary readers direct mutation.
3. Add server-side authorization tests for direct data and Function calls.
4. Apply the permission change through a reviewed deployment after confirming
   the deployment plan.
