# Open Fabric Governance: instructions for AI coding agents

Open Fabric Governance is an independent, community open-source data governance
project for Microsoft Fabric. It is a Microsoft Fabric App built on the Rayfin
framework, scaffolded from the Rayfin Universal App template. It is not a
Microsoft product.

These are the project rules. The Rayfin template's own guidance is in
[AGENTS.md](../AGENTS.md) and under `.agents/skills/`, and it still applies.
Where the two disagree, this file takes precedence.

## Read first

- [README.md](../README.md) — purpose, current status, setup.
- [CONTRIBUTING.md](../CONTRIBUTING.md) — coding standards, tests, pull requests.
- [docs/architecture/overview.md](../docs/architecture/overview.md) — the
  proposed architecture and the open decisions.
- [docs/security/README.md](../docs/security/README.md) — security and
  data-handling rules.
- [docs/development/README.md](../docs/development/README.md) — commands and
  the workspace.

## Rules

1. **This is a public repository.** Never write secrets, tokens, keys,
   connection strings, real tenant, workspace, item or application IDs,
   personal information or real scan output into any file, test, log or
   screenshot. Use synthetic data and the all-zero GUID
   `00000000-0000-0000-0000-000000000000`.
2. **Do not touch Microsoft Fabric without explicit approval.** Do not run
   `npm run dev`, `npx rayfin dev`, `npx rayfin up`, `npm run rayfin:up` or
   `npx rayfin login`, and do not create or change Fabric, Entra or tenant
   resources, unless the user has asked for exactly that. If a task needs
   Fabric authentication or remote provisioning, stop and report it.
3. **Safe commands.** `npm run typecheck`, `npm run lint`, `npm test` and
   `npm run build` do not contact Fabric. `npm run dev:frontend` provisions
   nothing, but on a maintainer's machine it works against the deployed
   backend; see "State of the scaffold". Run the type check and the build one
   after another, never in parallel.
4. **Be honest about status.** State what is implemented and what is planned,
   in the user interface and in the documentation. Do not add controls that do
   nothing, and do not show figures that are not real.
5. **Keep the boundaries.** User interface in `packages/frontend`, contracts
   shared by frontend and backend in `packages/shared`, entity definitions in
   `packages/data`, server-side functions in `packages/functions`, with the
   scanner in its own folder there. Scanner connectors, scanning workers and data engineering
   assets get their own packages or folders, never the frontend.
6. **Scanner connectors are not Rayfin connectors.** A scanner connector is
   this project's planned component for reading metadata from a source. See
   [docs/connectors/README.md](../docs/connectors/README.md).
7. **Do not remove, skip or weaken a failing test** to make a check pass.
8. **Record decisions and changes.** Significant architectural decisions get
   an ADR in [docs/adr](../docs/adr/README.md). Changes that users or
   contributors can see get an entry in [CHANGELOG.md](../CHANGELOG.md).

## State of the scaffold

- **The welcome view is gone.** `packages/frontend/src/App.tsx` renders the
  application shell. `EmptyStatePreview.tsx`, the `Welcome*` files and
  `FabricAppMark.tsx` no longer exist, so ignore template guidance that refers
  to them. Navigation is defined in `packages/frontend/src/app/navigation.ts`.
- **The data service is enabled** in `rayfin/rayfin.yml` with the `mssql`
  dialect, and a SQL database is provisioned for the deployed app. The
  database sits on a Fabric trial capacity that is at its SQL database limit:
  do not disable and re-enable the service, and do not delete or rename the
  app's SQL database item, because a replacement could not be provisioned. See
  the
  [development guide](../docs/development/README.md#sql-database-limit-on-trial-capacities).
- **Three entities are deployed**: `MetadataSource`, `CatalogAsset` and
  `ScanRun`, in `packages/data/src`, with their record contracts in
  `packages/shared/src/index.ts`. The `data-modeling` pack is applied.
  Entities live in `packages/data`, not in `rayfin/data`: that is the
  Universal App layout, and `rayfin/rayfin.yml` points there. See
  [ADR 0002](../docs/adr/0002-initial-metadata-entities-and-shared-catalogue-access.md).
- **Rules for entities.** Every entity has an explicit read-only
  `@authenticated('read')` permission until a reviewed writer model exists,
  and a `max` on every text field. A decorated field is never typed `| null`;
  use `{ optional: true }` and `?`. No field may hold a credential, a
  connection string, sampled data or a personal data value. When an entity
  changes, change its contract in `packages/shared`, the expectations in
  `packages/data/test/schema.spec.mjs` and the limits in
  `packages/frontend/src/data/field-limits.ts` with it.
- **All data access goes through `packages/frontend/src/data`.** Pages call
  its functions and never build a query. The frontend imports
  `@rayfin-app/shared` as types only, and never imports a decorated class.
- **A schema change is a change to a database that holds data.** Follow
  [Deploying a schema change](../docs/development/README.md#deploying-a-schema-change).
  Never use `--force` or `--skip-drift-check`. On `409 Conflict`, stop and
  report.
- **Stop the local development server before `rayfin up`.** Otherwise the CLI
  moves the project to another local port and registers extra redirect
  addresses with the backend.
- **`npm run dev:frontend` is not isolated on a maintainer's machine.** With
  the environment values of a deployed backend and a signed-in Rayfin CLI, it
  reads and writes the deployed database. Do not create, change or delete
  records there unless the user asked for it, and remove any synthetic record
  you create.
- **Data Estate, Connections and Scans are in progress**, not finished. They
  list stored records. Scans also takes a request to scan one workspace.
- **Functions are enabled and deployed**, in `packages/functions`, with
  application authentication. The `functions` pack is applied. Never run
  `npx rayfin functions init`: it would create a second functions project
  under `rayfin/functions`. Never edit `packages/functions/src/types.ts` and
  never cast around the functions client; `npm run validate:functions` checks
  both. See
  [Functions and the workspace scan](../docs/development/README.md#functions-and-the-workspace-scan).
- **The workspace scan is built and does not work yet.** Three functions
  start a scan of one workspace, check it and store its result, through
  Microsoft's scanner APIs. In a deployed app Fabric refuses them with
  `GenericConnectionCustomAudienceRequiresItemIdentity`, because the app item
  runs as its owner. Say so wherever the scan is described. Do not work
  around it: not with the Fabric REST token, not with an external service,
  not with a developer's credentials. See
  [ADR 0003](../docs/adr/0003-workspace-scanning-with-functions-and-the-app-identity.md).
- **Rules for the scanner.** Read a source by allowlist; never copy an
  object. Never return, store or log a token, a request or an answer of a
  source. Call a source with one request at a time. Write the catalogue with
  `ctx.getDataClient()`, never with raw SQL. The current repository grants
  authenticated reads only, so persistence requires a separately reviewed
  writer permission; do not broaden permissions as a shortcut. Do not delete
  records and do not set `isDeleted`. Test data is synthetic.
- **`rayfin/rayfin.yml` must hold no deployment-specific address.** The
  hosting origin comes from `OFG_HOSTING_ORIGIN` in the git-ignored
  `rayfin/.env`. If the Rayfin CLI writes a hosting URL into
  `allowedRedirectUris`, move it to `rayfin/.env` and restore the placeholder.
  See the [development guide](../docs/development/README.md#deploying).
- **Leave pack seed destinations untouched.**
  `packages/frontend/src/lib/rayfin-client.ts` is the version that the
  `functions` pack installed, and `packages/frontend/src/vite-env.d.ts` is
  the template's. Neither is edited, on purpose: the `connectors` and
  `storage` packs replace them only while they are unmodified. After any
  edit, even to a comment, a pack keeps the file and asks for a manual merge.
- **Apply one capability pack at a time**, with `npm run pack:add -- <pack>`,
  in its own change, and only when the user asks for that capability.
- **`npm run test:template` is not a project check.** It tests the template's
  own tooling and fails in a generated project. See the
  [development guide](../docs/development/README.md#template-self-tests).
- **All `@microsoft/rayfin-*` packages stay on one version.** Read the
  documentation shipped in the installed packages before using a Rayfin API.
