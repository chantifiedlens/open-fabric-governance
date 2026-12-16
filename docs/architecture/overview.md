# Architecture overview

> **Status: proposed.** This document describes the intended long-term
> architecture of Open Fabric Governance. It is a design proposal, not a
> description of working software. Today the Fabric App shell, a first data
> layer with three entities and a first scanner exist, and the scanner cannot
> reach the scanner APIs yet; see
> [Component status](#component-status). Decisions that are still open are
> listed under [Open decisions](#open-decisions).

## Goals

The architecture is meant to deliver a governance solution that:

1. runs inside the user's own Microsoft Fabric tenant, with no external
   service;
2. can scan Microsoft Fabric first and other platforms later, without changes
   to the core for each new platform;
3. keeps scanning, classification and quality work out of the user interface,
   so that long-running work never depends on a browser session;
4. applies least privilege and keeps credentials and sensitive values away from
   the browser and the logs;
5. can be built and tested by the community without access to a tenant.

## Terminology

Two different things are called "connector". This project keeps them apart.

| Term | Meaning |
| --- | --- |
| **Scanner connector** | A component of *this project* (planned) that reads metadata from one source platform and maps it to the canonical metadata model. |
| **Rayfin connector** | A feature of the *Rayfin framework* that gives a Fabric App typed access to existing Fabric data, such as a lakehouse SQL analytics endpoint, a warehouse or a semantic model. |

In this document, "connector" on its own means a scanner connector.

## System context

```mermaid
flowchart TB
    user([Governance user])

    subgraph tenant["Microsoft Fabric tenant"]
        subgraph app["Fabric App: Open Fabric Governance"]
            ui["Frontend (React)<br/>user interface and control plane"]
            backend["Rayfin backend<br/>authentication, data API, functions"]
        end

        repo[("Central metadata repository")]
        workers["Asynchronous scanning workers"]
        lake[("Fabric Lakehouse<br/>scan results and analytical history")]

        subgraph engines["Engines"]
            classify["Classification engine"]
            quality["Data Quality engine"]
        end

        subgraph connectors["Scanner connectors"]
            fabric["Microsoft Fabric connector"]
            external["External source connectors"]
        end

        fabricItems[("Fabric workspaces and items")]
    end

    externalSources[("External source systems")]

    user -- "Fabric sign-in" --> ui
    ui -- "typed client" --> backend
    backend -- "read and write" --> repo
    backend -. "request and monitor scans" .-> workers
    workers --> fabric --> fabricItems
    workers --> external --> externalSources
    workers --> classify
    workers --> quality
    workers -- "raw results, history" --> lake
    workers -- "current catalogue state" --> repo
    backend -. "read history" .-> lake
```

Solid lines are synchronous calls. Dashed lines are requests that start or
observe asynchronous work.

## Component status

| Component | Role | Status |
| --- | --- | --- |
| Fabric App frontend | Governance user interface and control plane | **Implemented in part.** The shell, the navigation and an Overview page exist. Connections and Data Estate list records in the app database. Scans lists recorded runs, submits a request to scan one workspace and shows the resulting progress or failure. |
| Rayfin backend | Authentication, app data API, server-side functions | **Partly deployed.** Fabric authentication, the data service (`mssql`) with a schema of three entities, and protected static hosting are deployed to a maintainer test workspace. The data API is in use. Three functions for the workspace scan are deployed; Fabric refuses to run them, see [The workspace scan](#the-workspace-scan). |
| Canonical metadata model | One shape for assets from any source | **Started.** Three initial entities for sources, assets and scan runs. See [The initial entities](#the-initial-entities). The rest is proposed. |
| Scanner connectors | Read metadata from a source platform | **Started, not working yet.** A first scanner for one Microsoft Fabric workspace is built and tested against synthetic answers. It has not completed a real scan. It is not yet behind a connector contract. |
| Asynchronous scanning workers | Run scans outside the request path | Proposed. The first scanner runs as three short functions that the browser calls in turn, which needs an open browser. |
| Classification engine | Detect and label sensitive data | Proposed |
| Data Quality engine | Evaluate quality rules and scores | Proposed |
| Central metadata repository | Current state of the catalogue, served to the app | **Started.** The app-managed SQL database holds the three initial entities. The current repository grants authenticated reads only. No scan has filled it yet, and scanner writes require a separately authorised model. |
| Fabric Lakehouse | Analytical history and raw scan results | Proposed |

## Components

### Fabric App as the governance user interface and control plane

The Fabric App is the only part of the system that people use directly. It is a
React application hosted by Fabric static hosting and protected by Fabric
sign-in.

It is a **control plane**: users register connections, request scans, review
results and manage governance information in it. It does not do the scanning
itself. A scan is requested through the backend and carried out by a worker,
and the app shows its progress and results.

The planned areas of the app are Overview, Data Estate, Connections, Scans,
Classification, Data Quality, Lineage, Governance and Administration.

Implemented today, in `packages/frontend`: the shell, the navigation, the
Overview page, read-only lists in Connections and Data Estate, and a Scans
view that lists runs and submits scan requests.

Those three areas show what the app database holds: the sources with their
provider and connection status, the assets with their type, source and place
in the hierarchy, and the scan history with status, times and asset counts.
Each list has a loading, an empty and an error state, so that "no records" is
never confused with "could not read the records". Connections and Data Estate
do not add or change records; Scans can create a scan run by invoking the
server-side scanner Functions.

All access to the data service goes through one data-access layer,
`packages/frontend/src/data`. Pages never build a query. The layer:

- contains typed create, read, update and delete helpers for the three
  entities; the current server permission allows only reads, and the write
  helpers receive an authorization failure until a writer policy exists;
- validates input against the limits of the entities before sending it;
- reads a list page by page up to a ceiling, and reports when more exists;
- converts the wire formats of dates and booleans into plain values;
- turns every failure into one error type whose message is safe to show, with
  no query, address or service detail in it.

### Rayfin as the application backend

[Rayfin](https://learn.microsoft.com/fabric/apps/rayfin-overview) provides the
backend services of the app, so that the project does not operate its own API
server or database server:

- **Authentication** — deployed apps sign users in with Fabric single sign-on
  (Microsoft Entra ID). Password authentication is disabled.
- **Data service** — entities declared as TypeScript classes become a schema in
  a SQL database in Fabric and a typed data API. Access is controlled per
  entity and per row with permission decorators.
- **Functions** — server-side TypeScript for logic that must not run in the
  browser, such as work with secrets and calls to external services.
- **Static hosting** — serves the built frontend, with `assetAccess: protected`
  so that the app loads only after sign-in.

The workspace keeps four concerns apart:

| Package | Concern |
| --- | --- |
| `packages/frontend` | User interface |
| `packages/shared` | Contracts shared by the frontend and the backend |
| `packages/data` | Backend entity definitions |
| `packages/functions` | Server-side functions and the workspace scanner |

Platform constraints that shape the rest of the architecture, taken from the
[Functions documentation](https://learn.microsoft.com/fabric/apps/functions):

- A function can run for at most 240 seconds, so a scan cannot run inside a
  function. This is why scanning is asynchronous.
- External calls from a deployed function use the app identity, which is
  currently the owner of the app item, not the signed-in user. The permissions
  of that identity therefore define what the app can reach.
- Data operations through the data client keep the caller's identity and data
  policies. Raw SQL does not, so it needs its own authorisation checks.

### Canonical metadata model

The canonical metadata model is the common language of the system. Every
scanner connector translates what it finds into this model, and the app, the
engines and the repository work only with this model.

It is expected to describe, at least:

- **sources and containers** — a platform, and its grouping levels such as a
  workspace, a database or a schema;
- **assets** — tables, views, files, semantic models, reports and similar
  items;
- **fields** — columns and their technical types;
- **scans** — when a scan ran, against what, and with which outcome;
- **findings** — classifications and quality results attached to assets and
  fields;
- **relationships** — containment now, lineage later.

The model does not contain data values from the sources. A classification
result records that a column is, for example, an email address. It does not
record the email addresses.

The model is being defined in Phase 1. Its client-facing contracts are in
`packages/shared`, and its persisted entities in `packages/data`.

#### The initial entities

Three entities exist and are deployed. They are a starting point, not the
complete model: there are no fields (columns), findings or lineage yet. The
decision and its reasoning are in
[ADR 0002](../adr/0002-initial-metadata-entities-and-shared-catalogue-access.md).

```mermaid
erDiagram
    MetadataSource ||--o{ CatalogAsset : "has"
    MetadataSource ||--o{ ScanRun : "has"

    MetadataSource {
        uuid id PK
        text providerType
        text displayName
        text sourceIdentifier "an identifier, never a credential"
        text description "optional"
        text connectionStatus
        datetime createdAt
        datetime updatedAt
        datetime lastSuccessfulDiscoveryAt "optional"
    }
    CatalogAsset {
        uuid id PK
        uuid source_id FK
        text sourceAssetId "identifier in the source"
        text parentSourceAssetId "optional, identifier in the source"
        text assetType
        text displayName
        text fullyQualifiedName
        text description "optional"
        text location "optional, readable hierarchy"
        datetime sourceModifiedAt "optional"
        datetime lastDiscoveredAt
        boolean isDeleted "no longer present in the source"
    }
    ScanRun {
        uuid id PK
        uuid source_id FK
        text scanMode
        text status
        datetime startedAt
        datetime completedAt "optional"
        int assetsDiscovered
        int assetsUpdated
        text errorSummary "optional, sanitised"
        text initiatedBy "optional, opaque identifier or process name"
    }
```

Points that matter when extending the model:

- **Every text field has a maximum length.** An unbounded text field breaks
  the generated data API on the `mssql` dialect.
- **Vocabularies are text.** `providerType`, `connectionStatus`, `assetType`,
  `scanMode` and `status` are bounded text, not enumerations, so a new value
  needs no schema change. The known values are types in `packages/shared`.
- **The hierarchy is a source identifier.** `parentSourceAssetId` is the
  source's identifier of the containing asset, not a relationship between
  catalogue records.
- **A source cannot be removed while records refer to it.** The database
  refuses the delete; there is no cascade.
- **No uniqueness across fields.** Nothing prevents two records for the same
  asset of a source. A scanner must look an asset up before storing it.

Access: every entity declares `@authenticated('read')`. A signed-in user may
read records; anonymous users and ordinary authenticated clients cannot create,
update or delete them. This is the current repository boundary in
[ADR 0004](../adr/0004-authenticated-read-only-catalogue.md), and it has not
been deployed by this review. A trusted writer role and broader governance
authorization are still required.

### Independent scanner connectors

A scanner connector knows one source platform. It authenticates with a
read-only identity, reads metadata and returns it in the canonical model.

Connectors are independent of each other and of the core:

- each connector is its own package with its own dependencies;
- the core depends on the connector contract, not on any connector;
- adding a connector does not change the frontend or the other connectors.

The first connector, in Phase 1, is for Microsoft Fabric itself. Connectors
for external sources follow in Phase 3. The principles are described in
[docs/connectors/README.md](../connectors/README.md).

#### The workspace scan

A first scanner exists, in `packages/functions/src/fabric-scanner`. It scans
one Microsoft Fabric workspace through Microsoft's metadata scanning APIs and
stores the workspace and its items in the three initial entities. The
decision and its reasoning are in
[ADR 0003](../adr/0003-workspace-scanning-with-functions-and-the-app-identity.md).

> **It has not completed a scan of a real workspace.** Fabric gives a Fabric
> app a token for the Power BI Admin APIs only when the app item runs under
> its own identity, and a Fabric app runs as its owner. Every request of the
> deployed app is refused with
> `GenericConnectionCustomAudienceRequiresItemIdentity`. What follows is the
> design as it is built and tested, not as it has been seen to work.

```mermaid
sequenceDiagram
    actor user as Signed-in person
    participant ui as Frontend (Scans)
    participant fn as Rayfin functions
    participant db as App database
    participant api as Scanner APIs (Power BI Admin)

    user->>ui: Workspace ID, Scan workspace
    ui->>fn: startWorkspaceScan
    fn->>db: source (if new), scan run "running"
    fn->>api: POST getInfo, one workspace
    api-->>fn: scan ID
    fn->>db: scan ID on the scan run
    fn-->>ui: scan run, running

    loop every 30 seconds
        ui->>fn: checkWorkspaceScan
        fn->>api: GET scanStatus
        fn->>db: state the service reports
        fn-->>ui: running, or ready
    end

    ui->>fn: retrieveWorkspaceScan
    fn->>api: GET scanStatus, then GET scanResult
    fn->>db: workspace and items, created or updated
    fn->>db: scan run "succeeded", counts
    fn-->>ui: summary
```

Points that matter:

- **Three short operations.** A function may run for 240 seconds, and the
  scanning service works asynchronously. No function waits for a scan. All
  state is in the scan run, so a scan can be continued later, by anyone who
  may use the app.
- **Two identities.** The scanner APIs are called with a token for the Power
  BI API, issued to the identity of the app. The catalogue is read and
  written through the data client of the invocation, as the signed-in
  person. Raw SQL is not used.
- **The token stays on the server**, and is sent to Power BI hosts only.
- **Metadata only, by allowlist.** The scan asks for no lineage, no data
  source details, no semantic model schema, no expressions and no users. The
  mapper reads a workspace's ID, name and description, and an item's ID,
  name, description and last modification time. Nothing else is copied, and
  the result document is never stored.
- **Five item types.** Reports, dashboards, semantic models, dataflows and
  datamarts are stored. Any other collection in a result is reported by name
  and count, and not stored.
- **Update, not duplicate.** An asset is recognised by its source and by a
  stable identifier, `workspace:<workspaceId>` or
  `item:<workspaceId>:<itemId>`. A repeated scan updates it.
- **Nothing is deleted or marked as deleted.**

### Asynchronous scanning workers

A worker executes a scan: it loads the connection, runs the connector, passes
the output to the engines and stores the results. Workers run outside the
request path, because a scan of a large estate takes far longer than an
interactive request may take.

The intended flow is:

1. A user requests a scan in the app.
2. The backend records the request and starts a worker.
3. The worker runs the scan and reports progress and the outcome.
4. The app shows the status and, when the scan is finished, the results.

Workers must be safe to retry, must tolerate partial failure, and must be able
to run on a schedule without a signed-in user.

The technology direction for workers is Python and PySpark on Fabric. How
workers are hosted and started is an [open decision](#open-decisions).

### Classification engine

The classification engine decides whether a field contains personal or
sensitive data and which label applies. It is planned for Phase 2.

Design intentions:

- rules are transparent and configurable, so users can see why a field
  received a label;
- the engine stores the label, the rule that matched and a confidence, not
  the values that it inspected;
- detected values never appear in logs or in responses to the frontend.

### Data Quality engine

The Data Quality engine evaluates rules, such as completeness, uniqueness and
validity, against data assets and produces scores and trends. It is planned for
Phase 2.

Like the classification engine, it stores results and aggregates, not the
underlying records.

### Central metadata repository

The central metadata repository holds the current state of the catalogue: the
assets, their fields, their latest findings, and the governance information
that users maintain. It is the store that the app reads and writes
interactively.

The working assumption is that this is the app-managed SQL database provided
by the Rayfin data service with the `mssql` dialect. The database is
provisioned and holds the three initial entities, and creating, reading,
updating and deleting records through the typed data API has been verified
end to end with synthetic records. The service gives typed access from the
app, and access control through entity permissions. The assumption is
strengthened by this, not yet confirmed: it has to hold for the size and the
query patterns of a real catalogue too.

One constraint is already known: each app with the data service enabled
provisions its own SQL database in Fabric, and a Fabric trial capacity allows
only a limited number of SQL databases. Adopters on a trial capacity that has
reached the limit cannot enable the data service until a database is removed;
see the
[development guide](../development/README.md#sql-database-limit-on-trial-capacities).

### Fabric Lakehouse for analytical history and scan results

A Fabric Lakehouse is intended to hold what does not belong in an interactive
store:

- raw output of each scan;
- the history of scans, findings and quality scores over time;
- data for analytical reporting on the governance state.

The repository answers "what is the state now", and the Lakehouse answers "how
did it develop". The app would read history through a Rayfin connector to the
Lakehouse SQL analytics endpoint, which provides read access.

## Security architecture

Security requirements apply to every component. The engineering rules are in
[docs/security/README.md](../security/README.md). The main architectural
points are:

- **Tenant-contained.** All components run in the user's Fabric tenant.
- **Protected by default.** The app loads only after Fabric sign-in, and every
  entity declares its access explicitly. Today that access is the same for
  every signed-in user; see
  [ADR 0002](../adr/0002-initial-metadata-entities-and-shared-catalogue-access.md).
- **Least privilege.** Scanning identities are read-only by default.
- **Server-side credentials.** Credentials for sources are used by workers and
  functions only. They are never sent to the browser.
- **No sensitive values at rest in the catalogue.** The system stores metadata
  and findings, not the data that was inspected.
- **Authorisation on the server.** Decisions about who may see what are made by
  server-side policies, never only in the user interface.

## Extensibility

The project is designed to grow without turning the frontend into the centre of
everything:

- new **scanner connectors** are added as packages next to the existing ones;
- **scanning workers** and **data engineering assets** live in their own
  folders, with their own tooling;
- the **shared contracts** in `packages/shared` are the only thing that the
  frontend and the backend components have in common.

No empty packages are created in advance. A package is added when the first
real code for it is written.

## Open decisions

These decisions have not been made. Each will be recorded as an architecture
decision record in [docs/adr](../adr/README.md).

| Decision | Phase |
| --- | --- |
| The rest of the canonical metadata model, and its versioning. The initial entities are decided in ADR 0002. | 1 |
| Whether the app-managed SQL database remains the central metadata repository at the size of a real catalogue | 1 |
| Role-based permissions on the catalogue, and where roles come from | 1 |
| Which trusted role or Function identity receives catalogue write access; the current browser and data policy are read-only | 1 |
| How a Fabric app item gets its own identity, or which other way the scan authenticates. Blocks every real scan; see ADR 0003. | 1 |
| How scans run without an open browser, and on a schedule | 1 |
| Which permissions the identity that scans Microsoft Fabric needs, once it exists | 1 |
| The scanner connector contract and how connectors are packaged | 1 |
| How credentials for external sources are stored and used | 3 |
| The Lakehouse layout for scan results and history | 2 |
| How classification inspects data without retaining values | 2 |

## Related documents

- [ADR 0001: Rayfin Universal App and an extensible connector architecture](../adr/0001-rayfin-universal-app-and-extensible-connectors.md)
- [ADR 0002: Initial metadata entities and shared catalogue access](../adr/0002-initial-metadata-entities-and-shared-catalogue-access.md)
- [ADR 0003: Workspace scanning with Rayfin Functions and the app identity](../adr/0003-workspace-scanning-with-functions-and-the-app-identity.md)
- [ADR 0004: Authenticated read-only catalogue permissions](../adr/0004-authenticated-read-only-catalogue.md)
- [Roadmap](../../ROADMAP.md)
- [Scanner connector principles](../connectors/README.md)
- [Security and data-handling rules](../security/README.md)
