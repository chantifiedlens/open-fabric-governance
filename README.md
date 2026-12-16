# Open Fabric Governance

> **Project status: early development.** The repository contains the project
> scaffold, an application shell, a first data layer, a first scanner and
> documentation. The scanner for one Microsoft Fabric workspace is built and
> tested, but it has **not completed a scan of a real workspace**: Fabric does
> not yet give the app a token for the Admin APIs. Nothing fills the catalogue,
> and the app does not classify or assess any data. See
> [Current status](#current-status) for exactly what exists today.

Open Fabric Governance is a community open-source project that aims to provide
practical, transparent data governance for Microsoft Fabric: a catalogue of the
data estate, sensitive-data classification, data quality checks, lineage and
stewardship, delivered as a Fabric App that runs inside your own tenant.

> **Independent community project.** Open Fabric Governance is not an official
> Microsoft product. It is not affiliated with, sponsored by or endorsed by
> Microsoft, and it is not a Microsoft-endorsed replacement for Microsoft
> Purview. See [Trademarks](THIRD_PARTY_NOTICES.md#trademarks).

## Contents

- [Mission](#mission)
- [Current status](#current-status)
- [Intended capabilities](#intended-capabilities)
- [Architectural overview](#architectural-overview)
- [Technology stack](#technology-stack)
- [Repository layout](#repository-layout)
- [Prerequisites](#prerequisites)
- [Development setup](#development-setup)
- [Contributing](#contributing)
- [Security and privacy](#security-and-privacy)
- [Project documentation](#project-documentation)
- [Roadmap](#roadmap)
- [Licence](#licence)

## Mission

Make data governance on Microsoft Fabric accessible to every team by building,
in the open, a governance solution that is:

- **Transparent** — every scanning rule, classifier and quality check is
  readable source code that you can inspect and change.
- **Tenant-contained** — it runs as a Fabric App in your own workspace, and the
  metadata it collects stays in your tenant.
- **Extensible** — sources are added through independent connectors that share
  one canonical metadata model, so the community can add platforms without
  changing the core.
- **Secure by default** — read-only scanning identities, server-side
  credentials, and no sensitive values in logs or in the browser.

## Current status

The project is finishing **Phase 0: repository foundation and technical proof
of concept** and has started **Phase 1: Fabric metadata scanning and core
catalogue**. The table below separates what is in the repository today from
what is only planned.

| Area | Status | Notes |
| --- | --- | --- |
| Rayfin Universal App scaffold (`packages/frontend`, `packages/data`, `packages/shared`, `rayfin/`) | Implemented | Generated with the Rayfin CLI 2.1.0, `blankapp` template. |
| Application shell with navigation and an Overview page | Implemented | Three areas read the app database (see below). The other five open a page that states they are planned. |
| Sign-in with Microsoft Fabric (Microsoft Entra ID) | Implemented and deployed | Provided by the Rayfin template. The deployed app shows the Fabric sign-in page to visitors without a session, and opens after sign-in. |
| Light and dark theme | Implemented | Follows the system setting, with a manual toggle. |
| App-managed database (Rayfin data service, `mssql` dialect) | Implemented and deployed | A SQL database in Fabric holds the catalogue. Three entities are deployed: `MetadataSource`, `CatalogAsset` and `ScanRun`. See [The data layer](#the-data-layer) and [the note on trial capacities](#sql-database-limit-on-trial-capacities). |
| Typed data-access layer in the frontend | Implemented | Read operations serve the current database-backed areas. CRUD helpers exist for later administration, but the current repository policy grants authenticated reads only. The previous full-CRUD policy was exercised historically against the maintainer test deployment and is superseded by [ADR 0004](docs/adr/0004-authenticated-read-only-catalogue.md). |
| Connections, Data Estate and Scans areas | In progress | They list the records in the app database, with loading, empty and error states. Scans also takes a request to scan one workspace and shows how it goes. They are empty until a scan has stored records. |
| Server-side functions (Rayfin Functions) | Implemented and deployed | Three functions in `packages/functions` start a workspace scan, check it and store its result. They are deployed, but see the next row. |
| Scan of one Microsoft Fabric workspace | Built, **not working yet** | The scan uses Microsoft's scanner APIs and stores the workspace and its reports, dashboards, semantic models, dataflows and datamarts, by allowlist. It is covered by tests against synthetic answers. In the deployed app Fabric refuses every request: see [The workspace scan and its blocker](#the-workspace-scan-and-its-blocker). |
| Continuous integration, dependency checks, contribution standards | Implemented | See [`.github/`](.github/) and [CONTRIBUTING.md](CONTRIBUTING.md). |
| Deployment to a Fabric workspace | Done for a maintainer test workspace | Fabric authentication, the data service with its schema, the functions and protected static hosting are deployed. There is no public instance. |
| Tenant-wide and scheduled metadata scanning | Planned | Phase 1. |
| PII and sensitive-data classification | Planned | Phase 2. |
| Data quality checks | Planned | Phase 2. |
| External source connectors | Planned | Phase 3. |
| Lineage, business glossary, advanced governance | Planned | Phase 4. |

Nothing in this repository has yet scanned a workspace or a tenant
successfully, and nothing reads data from a source system or detects personal
data.

### The workspace scan and its blocker

The Scans area takes the ID of one workspace. A server-side function submits
it to Microsoft's metadata scanning APIs, the app asks every 30 seconds how
far the scan is, and a third function stores the result. The scan asks for
metadata only and keeps only what an allowlist names: no expressions, no user
details, no connection details, no data.

**It does not run yet.** The scanner APIs need a token for the Power BI API.
Fabric gives a Fabric app that token only when the app item runs under its
own identity, and a Fabric app currently runs as its owner. In the maintainer
deployment Fabric answers every scan request with
`GenericConnectionCustomAudienceRequiresItemIdentity`, and the app shows that
as a plain message. How a Fabric app item gets its own identity is not
documented at the time of writing. The design, the evidence and the options
are in
[ADR 0003](docs/adr/0003-workspace-scanning-with-functions-and-the-app-identity.md).

### The data layer

The app keeps its catalogue in its own database, through three entities:

| Entity | Describes | Related to |
| --- | --- | --- |
| `MetadataSource` | A source that can be catalogued, with its provider and connection status. | Has many assets and scan runs. |
| `CatalogAsset` | One asset found in a source: its type, names, place in the hierarchy and whether it is still present. | Belongs to one source. |
| `ScanRun` | One discovery run: mode, status, times, asset counts, and the identifier and state of the request at the scanning service. | Belongs to one source. |

These are the initial entities, not the complete metadata model. They hold
metadata only: never a credential, a connection string, sampled data or a
personal data value.

**Access.** The current repository grants signed-in users read-only access to
the three entities. It does not grant create, update or delete. This is a
repository permission change that has not been deployed by this review. A
previous deployment keeps its last-applied policy until a maintainer applies a
reviewed schema update. The app is still **not** ready for unrestricted
multi-user or production use: roles, authorised scanner writes and an audit
trail do not exist. See
[ADR 0004](docs/adr/0004-authenticated-read-only-catalogue.md).

### SQL database limit on trial capacities

The app uses Rayfin's managed database with the `mssql` dialect, which is a
SQL database in Fabric. Fabric provisions one database for the app when the
data service is first enabled.

A Fabric **trial** capacity allows only a limited number of SQL databases. If
the capacity behind your workspace has reached that limit, the deployment
fails with a generic "configuration or quota restriction" message; the service
error code is `SqlDatabasePerCapacityLimitReached`. This happened on the first
deployment of this project and was resolved by removing an unused database
from the capacity. The
[development guide](docs/development/README.md#the-data-service) explains how
to recognise the problem and what the options are.

## Intended capabilities

These are goals, not features. None of them is implemented yet.

- **Data estate catalogue** — an inventory of workspaces, items, tables and
  columns across Microsoft Fabric.
- **Connections** — registration of the sources to be scanned, with
  least-privilege, read-only identities.
- **Scans** — scheduled and on-demand metadata scans that run asynchronously,
  with history.
- **Classification** — detection and labelling of personal and sensitive data
  at column level.
- **Data quality** — configurable rules, scores and trends per data asset.
- **Lineage** — how data moves between items and sources.
- **Governance** — ownership, stewardship, a business glossary and policies.
- **Administration** — access, configuration and audit for the governance app
  itself.

## Architectural overview

The architecture below is **proposed**. The Fabric App shell, a first part of
the metadata repository and a first scanner exist today. The scanner runs as
server-side functions of the app and cannot reach the scanner APIs yet.
Everything else is planned.
The full description, including the status of every component, is in
[docs/architecture/overview.md](docs/architecture/overview.md), and the
reasoning is recorded in
[ADR 0001](docs/adr/0001-rayfin-universal-app-and-extensible-connectors.md).

```mermaid
flowchart LR
    user([Governance user])

    subgraph app["Fabric App — shell and first data layer implemented"]
        ui["Frontend<br/>React, user interface and control plane"]
        backend["Rayfin backend<br/>authentication, data API and<br/>scan functions"]
        repo[("Central metadata repository<br/>initial entities: source, asset, scan run")]
    end

    subgraph planned["Proposed — not implemented"]
        workers["Asynchronous scanning workers"]
        connectors["Scanner connectors<br/>one per source platform"]
        classify["Classification engine"]
        quality["Data Quality engine"]
        lake[("Fabric Lakehouse<br/>scan results and history")]
    end

    sources[("Fabric and external sources")]

    user --> ui --> backend
    backend --> repo
    backend -. requests scans .-> workers
    workers --> connectors --> sources
    workers --> classify
    workers --> quality
    workers --> lake
    workers --> repo
```

In short:

- The **Fabric App** is the governance user interface and control plane.
- **Rayfin** provides the application backend: authentication, the app-managed
  database and, later, server-side functions.
- A **canonical metadata model** describes assets from any source in one shape.
- **Scanner connectors** are independent packages, one per source platform.
- **Asynchronous scanning workers** run scans outside the request path.
- The **classification** and **Data Quality** engines work on scan output.
- A **central metadata repository** serves the app; a **Fabric Lakehouse** keeps
  analytical history and raw scan results.

## Technology stack

| Layer | Technology | Status |
| --- | --- | --- |
| Application platform | [Microsoft Fabric Apps](https://learn.microsoft.com/fabric/apps/overview) | In use |
| Application framework | [Microsoft Rayfin](https://learn.microsoft.com/fabric/apps/rayfin-overview) SDK and CLI 2.1 | In use |
| Language | TypeScript 6 (strict) | In use |
| Frontend | React 19, Vite 8, Tailwind CSS 4 | In use |
| Runtime and tooling | Node.js, npm workspaces | In use |
| Testing | Vitest, Testing Library | In use |
| Linting | ESLint with typescript-eslint | In use |
| CI/CD | GitHub Actions, Dependabot, CodeQL | In use |
| App database | SQL database in Fabric through the Rayfin data service (`mssql`) | In use, three entities |
| Server-side functions | Rayfin Functions (Fabric user data functions), TypeScript | Deployed; the scan is blocked, see above |
| Data engineering and scanning | Python and PySpark on Fabric | Planned |

## Repository layout

```text
.
├── packages/
│   ├── frontend/        # React user interface (@rayfin-app/frontend)
│   ├── data/            # Backend entity definitions (@rayfin-app/data)
│   ├── functions/       # Server-side functions and the workspace scanner (@rayfin-app/functions)
│   └── shared/          # Contracts shared by frontend and backend (@rayfin-app/shared)
├── rayfin/              # Rayfin service configuration (rayfin.yml, .env.example)
├── docs/
│   ├── architecture/    # Proposed architecture
│   ├── adr/             # Architecture decision records
│   ├── development/     # Local development guide
│   ├── security/        # Security and data-handling rules
│   └── connectors/      # Scanner connector principles
├── scripts/             # Rayfin capability-pack tooling (from the template)
├── .agents/, AGENTS.md  # Guidance for AI coding agents (from the template)
└── .github/             # Workflows, Dependabot, issue and pull request templates
```

The packages keep the frontend, the shared contracts, the backend data
definitions and the server-side functions separate. Connector packages, scanning workers and data engineering
assets will be added as their own packages and folders, not inside the
frontend.

## Prerequisites

To build and test the project locally you need:

- **Node.js 22.13 or later** on a release line the Rayfin CLI supports
  (Node.js 22 or 24).
- **npm** 10 or later (included with Node.js).
- **Git**.

No Microsoft Fabric access is needed to install, type-check, lint, test or
build.

To run the app against a real backend, which is a maintainer task for now, you
also need access to Microsoft Fabric and a workspace where you have the
Contributor, Member or Admin role. See the
[Fabric Apps prerequisites](https://learn.microsoft.com/fabric/apps/overview#prerequisites).

## Development setup

```sh
git clone <repository-url>
cd open-fabric-governance
npm ci
```

Then run the checks. These are the same commands that CI runs, and none of them
contacts Microsoft Fabric:

| Command | What it does |
| --- | --- |
| `npm run validate:functions` | Checks that authored and generated Function contracts agree. |
| `npm run typecheck` | Type-checks all workspace packages. |
| `npm run lint` | Lints the functions and the frontend packages. |
| `npm test` | Runs the data schema checks, the function tests and the frontend unit tests. |
| `npm run build` | Builds the shared, functions, data and frontend packages for production. |

> **Commands that change Microsoft Fabric.** `npm run dev`, `npx rayfin dev`,
> `npx rayfin up` and `npm run rayfin:up` provision or update a backend in a
> Fabric workspace. Do not run them unless you are a maintainer working against
> an approved workspace.

`npm run dev:frontend` starts only the local Vite server and does not provision
anything. Because all app content is protected by Fabric sign-in, it shows the
message "This app is missing its Rayfin configuration" instead of the app,
unless your clone has the environment values of a deployed backend. With
those values and a signed-in Rayfin CLI, which is a maintainer's setup, the
local app works against the deployed backend and its database.

The [development guide](docs/development/README.md) covers the workspace in
more detail, including environment files and the Rayfin capability packs.
The [testing and validation guide](docs/TESTING_AND_VALIDATION.md) records the
recommended local release checks and their scope.

## Contributing

Contributions are welcome, including documentation, design feedback and
connector proposals. Please read:

- [CONTRIBUTING.md](CONTRIBUTING.md) — setup, standards, tests and pull requests.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — the Contributor Covenant 2.1.
- [docs/connectors/README.md](docs/connectors/README.md) — principles for
  scanner connectors.

## Security and privacy

A governance tool handles sensitive metadata, so these rules apply from the
first commit:

- **No secrets in the repository** — no passwords, tokens, keys or connection
  strings, and no real tenant, workspace or application IDs.
- **No real metadata** — never commit an actual scan of a tenant. Examples,
  tests and screenshots use synthetic data only.
- **Read-only by default** — scanning identities are granted read access only.
- **Credentials stay server-side** — nothing secret is sent to the browser.
- **No personal data in logs or responses** — detected values are not written
  to logs or returned to the frontend.

To report a vulnerability, follow [SECURITY.md](SECURITY.md). Do not open a
public issue. The full rules are in
[docs/security/README.md](docs/security/README.md), and the current product
security boundaries are summarised in
[docs/SECURITY_MODEL.md](docs/SECURITY_MODEL.md).

## Project documentation

- [Project status](docs/PROJECT_STATUS.md) — implemented, in-progress, blocked
  and planned capabilities.
- [Architecture overview](docs/architecture/overview.md) — current and
  proposed components, with open decisions.
- [Deployment guide](docs/DEPLOYMENT_GUIDE.md) — a safe first-deployment path
  for an adopter's own test workspace.
- [Development guide](docs/development/README.md) — local setup, commands,
  environment files and Rayfin-specific constraints.
- [Testing and validation](docs/TESTING_AND_VALIDATION.md) — release checks
  and the limits of automated testing.
- [Security model](docs/SECURITY_MODEL.md) — current authorization, identity
  and data-handling boundaries.
- [Public release security review](docs/PUBLIC_RELEASE_SECURITY_REVIEW.md) —
  the scope, methods and outcome of the repository's publication review.
- [GitHub publishing checklist](docs/GITHUB_PUBLISHING_CHECKLIST.md) —
  settings to configure after the repository is created.

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Repository foundation and technical proof of concept | In progress |
| 1 | Fabric metadata scanning and core catalogue | In progress |
| 2 | PII classification and Data Quality | Planned |
| 3 | External source connectors | Planned |
| 4 | Advanced governance, lineage and business glossary | Planned |

Details are in [ROADMAP.md](ROADMAP.md), and changes are recorded in
[CHANGELOG.md](CHANGELOG.md).

## Licence

Open Fabric Governance is licensed under the
[Apache License, Version 2.0](LICENSE).

The project scaffold originates from the Microsoft Rayfin "Universal App"
template, which is provided under the MIT licence. That notice is reproduced in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
