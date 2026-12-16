# ADR 0002: Initial metadata entities and shared catalogue access

- **Status:** Superseded in part by [ADR 0004](0004-authenticated-read-only-catalogue.md)
- **Date:** 2026-12-15

> The entity model in this ADR remains in use. Its permission decision is
> superseded by ADR 0004: the repository now grants authenticated reads only.

## Context

[ADR 0001](0001-rayfin-universal-app-and-extensible-connectors.md) chose the
Rayfin data service, with the `mssql` dialect, as the app-managed database.
The service was enabled and a database was provisioned, but no entity had been
deployed, so neither the schema nor the generated data API had been used.

Before a scanner can be built, the project needs:

- a place to store what a scanner finds, and a way for the app to read it;
- proof that the app can create, read, update and delete records through the
  data service of a deployed app;
- an explicit decision on who may read and change those records.

These constraints apply:

- **The complete metadata model is not known yet.** Classification, data
  quality, lineage and stewardship will add to it. A first model must be easy
  to extend and must not pretend to be final.
- **The `mssql` dialect has limits.** A text field without a maximum length
  becomes a column type that the generated data API cannot filter or sort on.
  Rayfin 2.1 has no composite constraints and no many-to-many relationships,
  and a relationship needs a `uuid` foreign key named `{property}_id`.
- **The app is a single-tenant prototype.** It is reachable only through
  Fabric sign-in and the permissions on the Fabric item. It has no role model
  and no server-side functions yet.
- **The browser is the only client today.** There is no scanning worker, so
  nothing but the browser can write to the database.

## Decision

### 1. Three initial entities

| Entity | Describes | Relationship |
| --- | --- | --- |
| `MetadataSource` | A source that can be catalogued, for example one Microsoft Fabric tenant. | Has many `CatalogAsset` and many `ScanRun`. |
| `CatalogAsset` | One metadata asset discovered in a source: a workspace, an item, a table, a column. | Belongs to one `MetadataSource` through `source_id`. |
| `ScanRun` | One discovery operation against a source. | Belongs to one `MetadataSource` through `source_id`. |

Fields, with the maximum length of each text field in brackets:

- **`MetadataSource`** — `id`, `providerType` (64), `displayName` (200),
  `sourceIdentifier` (400), `description` (2000, optional),
  `connectionStatus` (32), `createdAt`, `updatedAt`,
  `lastSuccessfulDiscoveryAt` (optional).
- **`CatalogAsset`** — `id`, `source_id`, `sourceAssetId` (450),
  `parentSourceAssetId` (450, optional), `assetType` (64), `displayName`
  (400), `fullyQualifiedName` (2000), `description` (2000, optional),
  `location` (2000, optional), `sourceModifiedAt` (optional),
  `lastDiscoveredAt`, `isDeleted`.
- **`ScanRun`** — `id`, `source_id`, `scanMode` (32), `status` (32),
  `startedAt`, `completedAt` (optional), `assetsDiscovered`, `assetsUpdated`,
  `errorSummary` (2000, optional), `initiatedBy` (200, optional).

These are the *initial canonical entities*. They are a starting point for the
canonical metadata model of ADR 0001, not the whole of it.

### 2. Every text field has a maximum length

No text field is unbounded. Required text fields also have a minimum length of
one, and the two asset counts cannot be negative. The database enforces these
through check constraints.

### 3. Vocabularies are bounded text, not enumerations

`providerType`, `connectionStatus`, `assetType`, `scanMode` and `status` are
text fields. The values that this version writes are listed as types in
`packages/shared` and checked by the data-access layer before a write.

An enumeration would become a check constraint in the database, so that every
new provider, asset type or status would need a schema change. Asset types in
particular will grow with every connector.

### 4. The asset hierarchy is recorded as a source identifier

`CatalogAsset.parentSourceAssetId` holds the identifier that the *source* uses
for the containing asset. It is not a relationship to another `CatalogAsset`.
A scanner can therefore store a child before its parent, and the model has no
self-referencing foreign key. `location` holds the same hierarchy as a
readable path.

### 5. An asset that has gone is marked, not removed

`CatalogAsset.isDeleted` records that an asset was not found by the latest
discovery. The record stays, so that later phases can keep its history.

### 6. The catalogue is shared, and every signed-in user may change it

Each entity carries an explicit `@authenticated('*')` permission: a signed-in
user may create, read, update and delete its records. No entity relies on
Rayfin's implicit default permission, and none grants anything to anonymous
users. A test fails when an entity is registered without its own permission.

There is no per-user ownership. These are shared governance records, not
personal records.

The access boundary is therefore the app itself: Fabric sign-in, and the
permissions on the Fabric item in its workspace.

**This is acceptable only for a single-tenant prototype with a small, trusted
group of users. Role-based permissions must be introduced before the app is
made available to a wider audience.**

### 7. The entities never hold a credential or a data value

No field may hold a password, a token, a client secret, a connection string or
any other credential. `sourceIdentifier` is an identifier. No field may hold
sampled data or a personal data value. `errorSummary` is a short, sanitised
summary, and `initiatedBy` is an opaque user identifier or a process name,
never an email address or a display name.

### 8. Entities live in `packages/data`, contracts in `packages/shared`

The decorated entity classes are in `packages/data/src` and are registered in
`packages/data/src/index.ts`, which is where the Universal App layout and
`rayfin/rayfin.yml` (`services.data.path: packages/data`) expect them. The
flat-template location `rayfin/data/schema.ts` does not apply to this layout.

The browser never imports a decorated class. It is typed by plain record
contracts in `packages/shared`, and a compile-time check fails when an entity
and its contract stop declaring the same fields.

### 9. One data-access layer in the frontend

`packages/frontend/src/data` is the only code that builds a query. It
validates input against the field limits, pages through results up to a
ceiling and reports when it stopped early, converts the wire formats of dates
and booleans, and turns every failure into one error type whose message is
safe to show.

## Alternatives considered

- **Enumerations (`@set`) for the vocabularies.** Stronger integrity in the
  database, but a schema change for every new value. Rejected for now; it can
  be reconsidered per field once a vocabulary is stable.
- **A self-referencing parent relationship on `CatalogAsset`.** It would let
  the data API traverse the hierarchy, but it forces a scanner to store
  parents first and makes deletion order-dependent. Rejected.
- **Per-user ownership with row-level security.** Suits personal records. A
  catalogue that each user sees only their own part of is not a catalogue.
  Rejected.
- **Role-based permissions now.** The right end state, but the app has no role
  model, no source of role claims and no administration area yet. Introducing
  roles without them would be decoration. Deferred, and required before a
  wider audience.
- **Read-only access from the browser, with writes through server-side
  functions only.** This is the stronger design, and the likely direction once
  scanning workers exist. It needs the functions capability, which is not
  applied yet, and it would have left this phase without any way to prove that
  writes work. Deferred.
- **Timestamps set by the database.** Field decorators accept a `default`, but
  the installed documentation does not say whether a date can default to the
  current time, and this was not tested. `createdAt` and `updatedAt` are set
  by the data-access layer for now.

## Consequences

**What this gives**

- The app can store and show sources, assets and scan runs, and the deployed
  data service has been exercised end to end with synthetic records.
- A scanner has a defined place to write to, and three areas of the app
  already read from it.
- New providers, asset types and statuses need no schema change.

**What it costs, and which risks are accepted**

- **Any signed-in user can change or delete any catalogue record**, through
  the data API as well as through the app. There is no audit trail. This is
  the main limitation of this decision.
- **The database does not enforce the vocabularies.** A client that bypasses
  the data-access layer can store an unknown value. The app shows such a value
  in a readable form instead of failing.
- **There is no uniqueness constraint on an asset within its source.** Rayfin
  2.1 has no composite constraints, so `source_id` plus `sourceAssetId` cannot
  be declared unique. A scanner must look an asset up before it stores it.
- **`createdAt` and `updatedAt` come from the client.** They are as reliable
  as the client's clock and code.
- **A source cannot be removed while assets or scan runs refer to it.** The
  database refuses the delete. Removing a source therefore means removing its
  records first; no cascade is defined.
- **Lists are read up to a ceiling** of 1,000 records, and say so when more
  exist. The Data Estate area will need server-side search and paging before a
  real estate is catalogued.
- **A later change to these entities is a schema change against a database
  that holds data.** It needs the care described in the development guide.

## Follow-up

- Introduce role-based permissions, and decide where roles come from, before
  the app is offered to a wider audience.
- Decide, with the hosting of scanning workers, whether the browser keeps
  write access to the catalogue.
- Decide how a scanner avoids duplicate assets without a composite constraint.
