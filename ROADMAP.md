# Roadmap

This roadmap describes the intended direction of Open Fabric Governance. It is
a plan, not a commitment: the project is built by volunteers, so no dates are
given, and the scope of later phases will change as the project learns.

**Phase 0 is nearly complete and Phase 1 has started.** Everything in Phases 2
to 4 is planned and none of it is implemented.

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Repository foundation and technical proof of concept | In progress |
| 1 | Fabric metadata scanning and core catalogue | In progress |
| 2 | PII classification and Data Quality | Planned |
| 3 | External source connectors | Planned |
| 4 | Advanced governance, lineage and business glossary | Planned |

## Phase 0: Repository foundation and technical proof of concept

**Status: in progress.**

Goal: a clean, documented, secure and locally verifiable foundation that the
community can build on.

Done:

- Rayfin Universal App scaffold with separate frontend, shared and data
  packages.
- Fabric authentication, the app-managed data service (`mssql`) and protected
  static hosting configured in `rayfin/rayfin.yml`.
- Application shell with the planned navigation structure and an Overview page.
- Open-source project standards: licence, contribution guide, code of conduct,
  security policy, changelog.
- Proposed architecture and the first architecture decision record.
- Continuous integration, Dependabot, dependency review and CodeQL workflows.
- First controlled deployment to a maintainer test workspace, with Fabric
  authentication, a provisioned SQL database for the data service, and
  protected static hosting.
- Fabric sign-in exercised in the deployed app.
- A technical proof of concept of the data service: three entities deployed to
  the provisioned database, and create, read, update and delete verified end
  to end through the typed data API with synthetic records, which were removed
  afterwards.
- A repository-level hardening decision that changes the current catalogue
  policy to authenticated read-only. The change is not applied to the live
  deployment by this repository review and future scanner writes need an
  explicit role or worker identity.
- The decision on the initial metadata entities and on access to them,
  recorded as
  [ADR 0002](docs/adr/0002-initial-metadata-entities-and-shared-catalogue-access.md).

Remaining:

- The decision on how scanning workers are hosted, recorded as an architecture
  decision record.

## Phase 1: Fabric metadata scanning and core catalogue

**Status: in progress.** The storage, the first views and a first scanner for
one workspace exist. The scanner has not completed a real scan: Fabric does
not yet give the app a token for the Admin APIs. Nothing fills the catalogue
yet.

Done:

- Initial metadata entities in the app database: `MetadataSource`,
  `CatalogAsset` and `ScanRun`, with explicit permissions for signed-in users.
- A typed data-access layer in the frontend for these entities.
- Connections, Data Estate and Scans areas that list the stored records, with
  loading, empty and error states. Data Estate adds counts and a source
  filter.
- Server-side functions (Rayfin Functions), deployed with the app.
- A scanner for one Microsoft Fabric workspace, built on Microsoft's metadata
  scanning APIs: start, check and store as three bounded functions, metadata
  only and by allowlist, with repeated scans updating instead of duplicating.
  Tested against synthetic answers.
- Requesting a scan from the Scans area and following its progress.
- The decision on scanning with functions and the app identity, recorded as
  [ADR 0003](docs/adr/0003-workspace-scanning-with-functions-and-the-app-identity.md).

Blocked:

- **A scan of a real workspace.** Fabric gives an app a token for the Power BI
  Admin APIs only when the app item runs under its own identity. A Fabric app
  runs as its owner today, and how to change that is not documented. See
  ADR 0003.

Remaining:

- The rest of the canonical metadata model, down to columns.
- Fabric item types beyond reports, dashboards, semantic models, dataflows
  and datamarts, once a real scan result shows them.
- Tenant-wide and incremental scans.
- Scan execution without an open browser, and on a schedule.
- A connector contract that the Fabric scanner then implements.
- Registering a source from the app.
- Search, paging and asset detail in the Data Estate catalogue.
- Role-based permissions on the catalogue, required before the app is offered
  to a wider audience.
- A trusted server-side writer policy for scanner and administration
  operations, distinct from ordinary reader access.
- Synthetic fixtures and mocks so that scanners can be tested without a
  tenant.

## Phase 2: PII classification and Data Quality

**Status: planned.**

- Classification engine with transparent, configurable rules for personal and
  sensitive data.
- Column-level classification results, stored without the detected values.
- Data Quality engine with configurable rules, scores and trends.
- Fabric Lakehouse storage for analytical history and scan results.
- Classification and Data Quality areas of the app.

## Phase 3: External source connectors

**Status: planned.**

- A stable connector contract and a contribution guide for new connectors.
- Connectors for sources outside Microsoft Fabric, each as an independent
  package.
- Server-side credential handling for external sources.
- Connector conformance tests based on synthetic fixtures.

## Phase 4: Advanced governance, lineage and business glossary

**Status: planned.**

- Lineage between items and sources.
- Business glossary and the linking of terms to assets.
- Ownership, stewardship and governance workflows.
- Policies, audit and administration features.
- Lineage, Governance and Administration areas of the app.

## How the roadmap changes

Changes to scope or order are proposed in an issue and, when they affect the
architecture, recorded as an architecture decision record in
[docs/adr](docs/adr/README.md). Completed work is listed in
[CHANGELOG.md](CHANGELOG.md).
