# Open Fabric Governance — Project Status

> **Status:** Early-stage technical proof of concept  
> **Last verified:** 16 December 2026

## Purpose

Open Fabric Governance explores a source-independent metadata inventory and governance experience, with Microsoft Fabric as the initial implementation target. The longer-term idea is to provide an extensible place to discover and work with metadata from Fabric and, potentially, other platforms.

This repository is an experimental starting point for contributors. It is **not** a production governance product, a replacement for Microsoft Purview, or a complete implementation of the roadmap. The project is not affiliated with or endorsed by Microsoft.

## At a glance

| Area | Current status |
|---|---|
| Fabric app shell and navigation | Implemented |
| Persistent SQL-backed metadata model | Implemented |
| Metadata source, catalogue asset and scan run entities | Implemented and deployed in the maintainer's test environment |
| Connections, Data Estate and Scans screens | Connections and Data Estate list persistent records; Scans also submits a workspace-scan request and follows its status |
| Data API create/read/update/delete and validation | Exercised against a deployed test environment |
| Workspace scan Functions | Implemented, deployed and unit-tested; live invocation is currently blocked by a Fabric identity requirement |
| Real workspace discovery | **Not working / not verified** |
| Classification, data quality and lineage capabilities | Navigation/roadmap areas only; not implemented as working capabilities |
| External platform connectors | Not implemented |
| Production-ready authorization and governance controls | Not implemented; the repository now restricts catalogue access to authenticated reads |

## What is implemented

### Application structure

The application has nine navigation areas:

- Overview
- Data Estate
- Connections
- Scans
- Classification
- Data Quality
- Lineage
- Governance
- Administration

The navigation shell is present, but the existence of a menu item does not
mean that the corresponding capability is implemented. Connections and Data
Estate are currently database-backed list views. Scans also submits a request
to the scan Functions and follows a recorded run. Classification, Data
Quality, Lineage, Governance and Administration remain incomplete or
placeholder areas.

### Persistent metadata model

The current data model contains three entities:

- **`MetadataSource`** — describes a metadata source, including its provider type, display name, source identifier, connection status and discovery timestamps.
- **`CatalogAsset`** — represents an asset discovered from a source, including its source identifier, parent identifier, asset type, name, fully qualified name, description, location and discovery timestamps.
- **`ScanRun`** — records a scan attempt, its mode and status, timing, counts and error summary. It also includes provider scan identifiers/status fields used by the scan integration.

The entities are implemented in the data package and are persisted through
the Rayfin data service. Data API CRUD, relationship handling, filtering and
validation were exercised historically against the maintainer's test
deployment. The current repository permission is authenticated read-only, as
recorded in
[ADR 0004](adr/0004-authenticated-read-only-catalogue.md); this review did
not deploy that permission change. The current interface should not be
described as a complete metadata-management experience.

### Workspace scan integration — important limitation

Three server-side Functions have been implemented and deployed:

- `startWorkspaceScan`
- `checkWorkspaceScan`
- `retrieveWorkspaceScan`

The browser does not call the Microsoft API directly. The Functions are designed to handle the provider-side calls and write through the authenticated data client.

However, **live scanning is currently blocked before the Function code executes**. Fabric returns HTTP 400 with sub-error `GenericConnectionCustomAudienceRequiresItemIdentity`, explaining that a connection to a custom audience is only available when the item uses its own identity. The current app item does not have the required item identity, and a supported way to assign one through the current Rayfin workflow has not been established.

Consequently:

- No real workspace scan has completed.
- No assets have been discovered from a live workspace through this scanner.
- The scanner's end-to-end mapping against real provider responses has not been verified.
- The deployed Functions and their unit tests must not be presented as evidence that live discovery works.

A possible experiment using a standard Fabric API audience instead of the Power BI Admin API custom audience has been identified, but **has not been tested**. Its permissions and workspace visibility would need to be evaluated; it should not be assumed to provide tenant-wide discovery.

## Last recorded validation

The publication-readiness validation completed on 16 December 2026:

| Check | Recorded result |
|---|---|
| Type checking | Pass |
| Lint | Pass |
| Automated tests | 339 passed: 15 schema, 110 Functions and 214 frontend tests |
| Production build | Pass |
| Function validation | 3 authored Functions, 3 generated Functions, 0 reported casts |
| Production dependency audit | 0 vulnerabilities |
| Full dependency audit | 13 development/tooling advisories: 6 moderate and 7 high; no production dependency findings |
| Repository hygiene scan | 265 publication candidates; 0 high-confidence secret/private-path matches |

These are results from the reviewed checkout, not a guarantee that every
contributor's environment or future commit will pass. Re-run the checks
against the current checkout before publishing a release.

The automated test suite does not prove that live Fabric workspace scanning works. The live invocation blocker described above remains open.

## Known limitations and risks

1. **Authorization remains incomplete.** The repository now allows
   authenticated reads only and denies ordinary create, update and delete.
   There is still no role model, trusted writer, record ownership boundary or
   comprehensive audit trail. The permission change has not been deployed by
   this review.
2. **No production security posture.** Do not connect this prototype to sensitive or production governance data. See [Security Model](SECURITY_MODEL.md).
3. **Live scanning is blocked.** Deployed Functions currently cannot complete their intended invocation because the required item identity is not available in the present setup.
4. **Several navigation areas are placeholders.** Classification, data quality, lineage, governance workflows and external connectors are future work.
5. **No tenant-wide discovery claim.** Any future scan implementation must document exactly which workspaces and objects the identity and API permissions allow it to see.
6. **Fabric capacity and resource quotas matter.** Deployments can require Fabric app resources, a SQL database and hosting resources. Availability and quotas vary by capacity, region and tenant configuration.

## Suggested next engineering priorities

1. Resolve the app identity/custom-audience requirement, or validate a supported alternative API audience with a clearly scoped permission model.
2. Prove a complete live scan in a disposable test workspace and verify the persisted results, duplicate handling and error recovery.
3. Design and implement authorization before using real organisational data: roles, source ownership, row-level access boundaries and auditability.
4. Turn the placeholder areas into explicitly scoped features only when there is a tested implementation behind them.
5. Add integration tests for the live Fabric boundary, using a safe test tenant/workspace and avoiding production data.

## Important distinction

The repository can be shared publicly as an open-source proof of concept. That does **not** mean the deployed app is ready for unrestricted users or production data. Each adopter should deploy and test their own instance in an isolated workspace and review the current limitations first.
