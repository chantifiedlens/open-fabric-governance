# ADR 0003: Workspace scanning with Rayfin Functions and the app identity

- **Status:** Accepted. The design is implemented and tested. A real scan is
  **blocked** by a platform requirement that the first deployment revealed;
  see [What the first deployment showed](#what-the-first-deployment-showed).
- **Date:** 2026-12-15

> [ADR 0004](0004-authenticated-read-only-catalogue.md) supersedes the
> catalogue permission assumption in this design. The current repository
> grants authenticated reads only, so a future deployed scanner also needs an
> explicitly authorised writer role or worker identity.

## Context

[ADR 0002](0002-initial-metadata-entities-and-shared-catalogue-access.md) gave
the app a place to store sources, assets and scan runs. Nothing filled it. The
next step is a first scanner: a deliberately small one that scans **one
Microsoft Fabric workspace** and stores the workspace and its items.

Microsoft offers metadata scanning through the *scanner APIs*, which are Power
BI Admin REST APIs:

| Call | Purpose |
| --- | --- |
| `POST /v1.0/myorg/admin/workspaces/getInfo` | Start a scan of up to 100 workspaces |
| `GET /v1.0/myorg/admin/workspaces/scanStatus/{scanId}` | Ask how far the scan is |
| `GET /v1.0/myorg/admin/workspaces/scanResult/{scanId}` | Read the result, kept for 24 hours |

These forces shape the decision:

- **The scanner APIs are asynchronous.** A scan is submitted, runs at the
  service, and is collected later. Microsoft recommends 30 to 60 seconds
  between two status questions.
- **They take a token for the Power BI API**, audience
  `https://analysis.windows.net/powerbi/api`, not for the Fabric REST API.
- **They are admin APIs.** The caller is a Fabric administrator, or a service
  principal that a tenant setting allows to use the read-only Admin APIs and
  that has no admin-consent-required Power BI permissions.
- **No token may reach the browser.** The call must be made on the server.
- **A Rayfin function may run for 240 seconds at most**, and
  [ADR 0001](0001-rayfin-universal-app-and-extensible-connectors.md) already
  noted that a scan cannot run inside one function.
- **A function has two identities.** Calls to external resources through
  `ctx.Tokens` use the identity of the app. Reads and writes of the app
  database through `ctx.getDataClient()` use the identity of the signed-in
  person who invoked the function.
- **A scan result can contain much more than metadata**: e-mail addresses of
  owners and editors, access lists, DAX and Power Query expressions, and data
  source connection details.
- **The data API has no constraint across fields** (ADR 0002), so nothing in
  the database stops two records for the same asset.
- **No new infrastructure.** The project runs inside the user's Fabric tenant
  and must not need an external service.

## Decision

### 1. Rayfin Functions run the scan

The calls to the scanner APIs are made by server-side Rayfin functions in
`packages/functions`, with `services.functions.auth.type: application`. The
frontend starts a scan and shows its progress; it never calls the scanner
APIs and never holds their token.

The scanner code lives in its own folder, `packages/functions/src/fabric-scanner`,
separate from the registration of the functions. It is the first scanner of
this project. It is not yet behind a connector contract; that contract is
still an open decision.

### 2. Three bounded operations instead of one long one

| Function | Does | Calls the scanner API |
| --- | --- | --- |
| `startWorkspaceScan` | Validates the workspace ID, registers the workspace as a source if needed, records a scan run and submits exactly one workspace | `getInfo`, once |
| `checkWorkspaceScan` | Asks once how far a scan run is, and records the answer | `scanStatus`, once |
| `retrieveWorkspaceScan` | Reads the result of a scan that has succeeded and stores it | `scanStatus`, then `scanResult` |

No function waits for a scan. The browser calls `checkWorkspaceScan` every 30
seconds, and `retrieveWorkspaceScan` once the service reports `Succeeded`.

Everything an operation needs is in the `ScanRun` record, so a scan survives
a closed browser tab and can be continued by anyone who may use the app.
`ScanRun` gains two optional fields for this: `providerScanId`, the
identifier the scanning service gave the request, and `providerStatus`, the
state it last reported.

`retrieveWorkspaceScan` stops storing when its time is nearly used and says
so; calling it again continues where it stopped.

### 3. The two identities are kept apart

- Calls to the scanner APIs use `ctx.Tokens` for the custom audience
  `https://analysis.windows.net/powerbi/api`, declared on the context of each
  function. This is the identity of the app.
- Reads and writes of the catalogue use `ctx.getDataClient()`, the identity
  and database permissions of the signed-in person. There is no raw SQL.

The ordinary Fabric REST token (`AudienceType.Fabric`) is not used for the
Admin APIs.

### 4. The token goes to Power BI hosts only

The scanner client sends the token to `api.powerbi.com` and to Power BI
cluster hosts under `analysis.windows.net`, over HTTPS, and nowhere else. It
follows redirects by hand and stops at any other host. A `Location` header is
used only when it names the same operation on the same scan.

### 5. One request at a time, and bounded waiting

Nothing runs in parallel. A status question or a result read is repeated up
to three times after a server error or a failed connection. A submission is
repeated only after a throttling answer, because repeating it after an
unknown outcome could start a second scan. A `Retry-After` of a few seconds
is waited out; a longer one is passed to the browser, which waits that long.

### 6. Metadata only, by allowlist

A scan asks for no optional detail: `lineage`, `datasourceDetails`,
`datasetSchema`, `datasetExpressions` and `getArtifactUsers` are all sent as
`false`.

The result is mapped by allowlist. From a workspace the mapper reads `id`,
`name` and `description`. From an item it reads its identifier, its name and,
where the collection has them, its description and its last modification
time. It copies nothing else, so a property that the service adds later is
ignored until someone adds it on purpose. The result document is never
stored, logged or returned.

Five collections are stored: reports, dashboards, semantic models
(`datasets`), dataflows and datamarts. These are the collections Microsoft
documents for the scan result. For any other collection the mapper reports
its name, the number of its entries and the names of their properties, and
stores nothing. Further item types are added from what a real result shows.

### 7. Stable identifiers and update instead of duplicate

- The source is the workspace: provider `microsoft-fabric`, and the
  workspace ID as its source identifier. Its name comes from the scan result.
- The workspace is an asset with the identifier `workspace:<workspaceId>`.
- Each item is an asset with the identifier `item:<workspaceId>:<itemId>` and
  the workspace asset as its parent.

Before a scan stores an asset it looks it up by source and identifier. An
asset that exists is updated; only a new one is created. A second scan of a
workspace is refused while one is running, which is what keeps two scans from
creating the same asset at the same moment.

### 8. Nothing is deleted or marked as deleted

A scan never deletes a record and, in this version, never sets `isDeleted`.
The result does not yet cover every item type, so an asset that is missing
from it is not known to be gone.

## What the first deployment showed

Functions deployed to the existing app without a problem. Every invocation
was then refused by Fabric **before the function ran**:

```text
HTTP 400  WorkloadException / GenericConnectionCustomAudienceRequiresItemIdentity
Connections to a custom audience are only available when the item uses its own identity.
```

A custom audience is the only way to get a token for the Power BI API, and
Fabric issues one only to an app item that runs under **its own identity**.
The app item of the maintainer deployment runs as its owner, which is what
Microsoft documents for current Fabric apps. The Fabric REST API returns no
`defaultIdentity` for the app item, and the workspace has no workspace
identity.

The public documentation of the Rayfin functions, of Fabric item identities
and of Fabric managed identities (preview) does not say how to give a Fabric
app item its own identity. Rayfin CLI 2.1.0 can assign an app only to the
person who deploys it.

So no real scan has run. The scanner is exercised by tests against synthetic
answers of the scanner APIs. Its behaviour against the real APIs, including
which collections a real result holds, is unverified.

## Alternatives considered

- **The Fabric REST token for the Admin APIs.** A built-in audience needs no
  item identity. Whether the Power BI Admin APIs accept that token was not
  tried: the requirement for this work excluded it, and it would make the
  scan run as the owner of the app, a person, instead of an identity that can
  be governed on its own.
- **The Fabric REST API instead of the scanner APIs**, for example listing the
  items of a workspace with the Fabric token. It works without an admin API
  and without a custom audience, but only for workspaces the owner of the app
  can open, and it is a different contract from the one chosen here. It is a
  possible way forward and needs its own decision.
- **One function that waits for the scan.** It would exceed the 240 seconds
  for any scan that is not small, and hold a connection open for no reason.
- **An external service**, such as an Azure Function with its own identity.
  It would work today, and it would break the promise that the project needs
  nothing outside Fabric.
- **Raw SQL for an atomic upsert.** It would close the gap that two scans can
  create the same asset, but raw SQL runs as the app and bypasses the
  permissions of the caller. The scan is serialised per workspace instead.
- **Storing the result document** and mapping it later. It would keep
  everything the service returns, including what must not be kept.

## Consequences

**What this gives**

- A scan design that fits the limits of a function and of the scanner APIs,
  with every step recorded and resumable.
- A scanner that cannot store what it was not told to store.
- Tests that cover mapping, identifiers, repeated scans, failures and limits
  without a tenant.

**What it costs, and which risks are accepted**

- **A scan cannot run until the app item has its own identity.** This is the
  open blocker.
- **A scan needs an open browser**, because the browser decides when to ask
  again. Scheduled and background scans need another mechanism.
- **Anyone who may use the app may start a scan** and may change the
  catalogue (ADR 0002). The identity of the app, once it has one, reads
  metadata of any workspace in the tenant: the scanner APIs are tenant-wide,
  even though the app submits one workspace at a time. Who may use the app
  therefore decides who may read that metadata.
- **`ScanRun.initiatedBy` holds the caller's subject identifier.** It is not
  an e-mail address, but it is a lasting pseudonymous identifier of a person.
- **Two scans started at the same instant could both register the workspace**
  as a source. Nothing in the database prevents it.
- **Item types beyond the five are not stored**, and tables and columns are
  not requested.

## Follow-up

- Find out how a Fabric app item gets its own identity, or decide on another
  way to authenticate, and record that decision.
- When a scan can run: confirm the collections of a real result, add the item
  types it shows, and decide when an asset counts as deleted.
- Introduce role-based permissions before the app is offered to a wider
  audience, as ADR 0002 requires. With a scanner that can read tenant-wide
  metadata this becomes more urgent.
