# ADR 0001: Rayfin Universal App and an extensible connector architecture

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

Open Fabric Governance is a community open-source project that aims to provide
data governance for Microsoft Fabric: a catalogue of the data estate,
sensitive-data classification, data quality, lineage and stewardship.

The project has these needs:

- **It should run in the user's own tenant.** Governance metadata is
  sensitive. Users should not have to send it to an external service, or
  operate separate infrastructure to keep it.
- **It needs a user interface, authentication and a database** that a small
  volunteer team can build and maintain.
- **It must be simple to adopt.** Members of the Fabric community should be
  able to deploy it into a workspace with a small number of steps.
- **Microsoft Fabric is the first source, not the only one.** The goal is a
  solution for a data estate that spans several platforms, so more sources will
  follow.
- **Scanning is long-running.** A scan of a large estate takes much longer than
  an interactive request is allowed to take.
- **Contributors must be able to work without a tenant.** Most contributors
  cannot provision Fabric resources just to build and test a change.

Microsoft Fabric Apps, built on the Rayfin framework, provide a managed
platform for TypeScript applications in Fabric: static hosting, Fabric
single sign-on, a managed SQL database with a generated data API, and
server-side functions. The Rayfin CLI scaffolds projects from templates. Its
default template, `blankapp`, resolves to **Universal App**: an npm workspace
with separate frontend, data and shared packages.

## Decision

### 1. Build the application as a Rayfin Universal App

The governance user interface and its backend are a Microsoft Fabric App,
scaffolded with the Rayfin CLI from the `blankapp` (Universal App) template in
the repository root.

The configuration is:

- React frontend with protected static hosting;
- Fabric authentication, with password authentication disabled;
- the Rayfin data service enabled as the app-managed database, with the `mssql`
  dialect;
- the standard Universal App layout: `packages/frontend`, `packages/shared`,
  `packages/data` and `rayfin/`.

The standard Rayfin structure is kept as generated. The project does not
restructure the template, so that it stays compatible with the Rayfin CLI, its
capability packs and its documentation.

### 2. Use the Fabric App as a control plane, not as the scanner

The app is where users request and review governance work. It does not carry
out scans itself. Scans are executed by asynchronous workers outside the
request path.

### 3. Add sources through independent scanner connectors and one canonical model

Each source platform is supported by its own scanner connector. Every connector
maps what it finds to one canonical metadata model. The core of the system
depends on the connector contract and on the canonical model, never on a
specific connector.

Connectors, scanning workers and data engineering assets are added as their own
packages and folders. They are not placed in the frontend package.

## Alternatives considered

### A custom web application on general-purpose cloud hosting

A separately hosted application, for example on a container or web app
service, with its own database and its own identity configuration.

Not chosen because it requires every adopter to provision, secure and pay for
separate infrastructure, to register an application for sign-in, and to move
governance metadata outside Fabric. It also gives a volunteer team an API
server, a database and a deployment pipeline to maintain.

### A Rayfin flat template, or a template with example functionality

The CLI also offers templates such as `todoapp`, `gettingstartedauth` and
`dataapp`, and flat layouts that keep entities under `rayfin/data/`.

Not chosen because the flat layout does not separate the frontend, the shared
contracts and the backend data definitions into packages, and the example
templates ship functionality that would have to be removed. The Universal App
is the current default, and it already has the workspace structure into which
further packages fit.

### Power BI reports and notebooks only

Governance information presented in Power BI reports, produced by notebooks.

Not chosen as the foundation because governance needs interaction that reports
do not provide: registering connections, requesting scans, and maintaining
ownership, glossary terms and policies. Reports remain a good fit for analysis
of governance history, and can be added on top of the Lakehouse later.

### Scanning inside the application backend

Scans implemented as Rayfin functions and triggered directly from the user
interface.

Not chosen because a function can run for at most 240 seconds, which is too
short for scanning, and because it would tie source-specific code and
long-running work to the application.

### One built-in scanner instead of a connector architecture

Fabric scanning written directly into the core, with other sources added later
in the same way.

Not chosen because each added source would change the core, the data model
would follow the first source, and community contributions of new sources would
require knowledge of the whole system.

## Consequences

### Benefits

- Adopters deploy into a Fabric workspace and need no other infrastructure.
- Sign-in, hosting, the database and the data API are managed services, so the
  project can spend its effort on governance functionality.
- Governance metadata stays in the user's tenant.
- The package structure separates the user interface, the shared contracts and
  the backend definitions from the first commit.
- A new source can be contributed as a self-contained connector.
- Building, type-checking, linting and testing need no Fabric tenant, so
  continuous integration and outside contributions are possible.

### Costs and risks

- **Dependence on a young platform.** Fabric Apps and Rayfin are new and still
  changing. Breaking changes are possible, and all `@microsoft/rayfin-*`
  packages must be upgraded together. Mitigation: keep to the standard
  template structure, group Rayfin updates in Dependabot, and read the
  version-matched documentation shipped in the packages.
- **Licensing and capacity.** Running the app needs a Fabric workspace with
  capacity, or a supported Pro workspace. The project cannot remove this
  requirement.
- **The app identity.** External calls from deployed functions currently use
  the identity of the app item owner. The design of scanning identities has to
  work with this, and it must be revisited if the platform changes.
- **Sign-in after deployment is Fabric single sign-on only.** Other identity
  providers are not available.
- **More moving parts.** A control plane, workers, connectors and two stores
  are harder to build than a single application. The hosting of workers is
  still undecided.
- **Template code in the repository.** The scaffold includes Microsoft's
  capability-pack tooling and agent guidance, under the MIT licence. It is kept
  so that Rayfin tooling continues to work, and the notice is reproduced in
  `THIRD_PARTY_NOTICES.md`.

### Follow-up decisions

This ADR does not decide the canonical metadata model, the central metadata
repository, the hosting of scanning workers, the scanning identity or the
connector contract. They are listed in the
[architecture overview](../architecture/overview.md#open-decisions) and will
each get their own ADR.

## References

- [What is Fabric Apps?](https://learn.microsoft.com/fabric/apps/overview)
- [What is Rayfin?](https://learn.microsoft.com/fabric/apps/rayfin-overview)
- [Fabric Apps project structure](https://learn.microsoft.com/fabric/apps/project-structure)
- [Use Functions in Fabric Apps](https://learn.microsoft.com/fabric/apps/functions)
- [Architecture overview](../architecture/overview.md)
