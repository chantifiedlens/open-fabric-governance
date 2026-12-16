# Development guide

This guide explains how to work on Open Fabric Governance locally. For the
contribution process, see [CONTRIBUTING.md](../../CONTRIBUTING.md).

## What you need

| Tool | Version | Needed for |
| --- | --- | --- |
| Node.js | 22.13 or later, on release line 22 or 24 | Everything |
| npm | 10 or later | Everything |
| Git | Any recent version | Everything |
| Microsoft Fabric access | A workspace with the Contributor, Member or Admin role | Only for running against a backend or deploying (maintainers) |

The root `package.json` requires Node.js 22.13 or later. The Rayfin CLI
supports the Node.js 20, 22 and 24 release lines, so use 22 or 24.

The checked-in `.mcp.json` runs `@microsoft/rayfin-mcp@2.1.0` explicitly.
Review package provenance, compatibility and repository changes before
updating that exact version; never replace the pin with `latest` or a floating
range.

## First-time setup

```sh
git clone <repository-url>
cd open-fabric-governance
npm ci
```

`npm ci` installs the exact dependency versions from `package-lock.json` for
all workspace packages. Always install from the repository root. Do not run
`npm install` inside a package, and do not create nested lock files.

After installation the Rayfin CLI is available as `npx rayfin`. It is provided
by the `@microsoft/rayfin-cli` development dependency, so it has the same
version as the Rayfin packages in the project. There is no npm package named
`rayfin`: `npx rayfin` works only inside a project where the CLI is installed.

## Workspace layout

```text
package.json             Root scripts and the npm workspace definition
tsconfig.base.json       Shared compiler options
tsconfig.json            Project references for `tsc -b`
rayfin/
  rayfin.yml             Rayfin services and their package paths
  .env.example           Placeholder documentation for rayfin/.env
packages/
  frontend/              @rayfin-app/frontend — React, Vite, Tailwind CSS
  shared/                @rayfin-app/shared — contracts for frontend and backend
  data/                  @rayfin-app/data — Rayfin entities
  functions/             @rayfin-app/functions — server-side functions and the scanner
scripts/                 Rayfin capability-pack tooling from the template
.agents/, AGENTS.md      Guidance for AI coding agents from the template
```

The package names `@rayfin-app/frontend`, `@rayfin-app/shared`,
`@rayfin-app/data` and `@rayfin-app/functions` come from the Rayfin template. Rayfin's capability packs
refer to them by these names, so they are not renamed.

## Commands

Run all commands from the repository root.

### Safe commands: no contact with Microsoft Fabric

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Type-checks all packages with `tsc -b`. |
| `npm run lint` | Runs ESLint on the functions and the frontend packages. |
| `npm test` | Checks the schema of the data package with the Node.js test runner, then runs the tests of the functions package and of the frontend once with Vitest. |
| `npm run validate:functions` | Checks that the registered functions and their generated types agree. The type check and the build run it too. |
| `npm run test:watch` | Runs the frontend unit tests in watch mode. |
| `npm run build` | Builds `shared`, `functions`, `data` and `frontend` for production. |
| `npm run preview` | Serves the production build locally. |
| `npm run dev:frontend` | Starts only the Vite development server. |

Run the type check and the build one after another, not at the same time. They
share TypeScript build output.

The frontend build uses `tsc -b --noCheck` for speed, so a successful build
does not prove that the types are correct. `npm run typecheck` is the type
check.

### Commands that change Microsoft Fabric

| Command | What it does |
| --- | --- |
| `npm run dev` / `npx rayfin dev` | Provisions or reuses a backend **in Fabric**, applies settings and the data schema, then starts the frontend. |
| `npx rayfin up` / `npm run rayfin:up` | Deploys the app to a Fabric workspace. |
| `npx rayfin up db apply` | Applies data schema changes to the deployed app. |
| `npx rayfin login` | Signs the CLI in to Fabric. It changes nothing in Fabric, but it is only needed for the commands above. |

Only maintainers run these, against an approved workspace. Rayfin has no local
backend by default: `rayfin dev` uses a real backend in Fabric.

`npm run dev:frontend` provisions nothing, but it is not isolated from Fabric
on a maintainer's machine. When the clone holds the environment values of a
deployed backend and the Rayfin CLI is signed in, the local app signs in with
the CLI session and **reads and writes the database of that deployed
backend**. On a fresh clone it shows "This app is missing its Rayfin
configuration" instead.

`npx rayfin up --dry-run` validates a deployment without making changes, but
it still needs a signed-in CLI and resolves the target workspace.

## Deploying

Deployment is a maintainer task. It needs a signed-in Rayfin CLI
(`npx rayfin login`) and the Contributor, Member or Admin role in the target
workspace.

```sh
npx rayfin up --workspace "<workspace name>" --dry-run
npx rayfin up --workspace "<workspace name>"
npx rayfin up status
```

The first deployment creates one app item, named after the `id` in
`rayfin/rayfin.yml`, in the workspace. Later deployments find that item and
reuse it. Do not create the item by hand in the portal.

**Stop the local development server before you deploy.** The CLI records a
local port for the frontend and registers it as a sign-in redirect address.
If port 5173 is in use during `rayfin up`, the CLI moves the project to the
next free port, writes that to `rayfin/.env` and registers two more loopback
addresses with the backend. To undo it, stop the server, set
`RAYFIN_PUBLIC_FRONTEND_PORT=5173` in `rayfin/.env`, remove the
`RAYFIN_FRONTEND_DEV_PORT_ALIASES` line, and deploy again.

### Deploying a schema change

A deployment applies the data schema of `packages/data` to the app database.
When the entities have not changed, it applies the same schema again and
changes nothing.

1. Run `npm run typecheck` and `npm test`. The schema checks fail on an
   unbounded text field, a missing permission or a broken relationship before
   anything is sent.
2. Run `npx rayfin up --workspace "<workspace name>" --dry-run`. Check that it
   reuses the recorded workspace, keeps its capacity and reuses the app item.
3. Run `npx rayfin up --workspace "<workspace name>"`. Under "Component
   results", `data: success` means the schema was accepted.
4. Run `npx rayfin up status`. The SQL database it reports must be the one
   that was there before.
5. Check that the data API answers:
   [Checking the data layer end to end](#checking-the-data-layer-end-to-end).

A change that only adds entities or optional fields is additive. A change
that removes or retypes a field, or adds a required field to a table that
holds rows, is not. When the database differs from what the previous
deployment left, the service answers `409 Conflict` and applies nothing. Stop
there and read `.agents/skills/rayfin-schema-drift/SKILL.md`. **Never add
`--force` or `--skip-drift-check`** to get past it: both can drop data.

`npx rayfin up db apply` applies the schema alone, without settings or static
content. Use it, without `--force`, when a deployment succeeded but the data
API does not know a new entity.

### Checking the data layer end to end

`packages/frontend/src/dev/persistence-check.ts` exercises the data layer
against the deployed backend. For each of the three entities it creates a
synthetic record, reads it back, updates it, reads it again, deletes it and
confirms that it is gone. It also checks the relationships in both directions
and that the database refuses a record for a source that does not exist, the
removal of a source that still has records, and a negative asset count.

It marks every record with a tag that is unique to the run, removes what it
created even when a step fails, and then confirms that no tagged record is
left and that the records that existed before are still there. It never
changes a record that it did not create. It runs with the session of the
signed-in developer; it stores and needs no credential.

To run it:

1. Start `npm run dev:frontend` and open the address it prints.
2. Wait until the app has signed in and shows the Overview.
3. Enter this in the browser console:

   ```js
   (await import('/src/dev/persistence-check.ts')).runPersistenceCheck()
   ```

4. Read the table it prints. `passed: true` in the returned report means that
   every step succeeded.
5. Stop the development server.

The app never imports this module, so it is not in the production bundle, and
it refuses to run outside a development session. It cannot be run from the
hosted app.

This check writes to a real database. Run it against a maintainer test
workspace only.

What a deployment writes locally:

- `rayfin/.env` and `rayfin/.deployments.json`, which are git-ignored.
- `rayfin/rayfin.yml`, **which is tracked**. After the first deployment to a
  workspace, the CLI adds the hosting URL of that deployment to
  `services.auth.allowedRedirectUris`.

Do not commit that hosting URL. Move it to `rayfin/.env` instead:

1. Add `OFG_HOSTING_ORIGIN=<the hosting URL>` to `rayfin/.env`.
2. In `rayfin/rayfin.yml`, restore the list to:

   ```yaml
   allowedRedirectUris:
     - http://localhost:5173
     - "${OFG_HOSTING_ORIGIN:-http://127.0.0.1:5173}"
   ```

3. Run `npx rayfin up` again. The CLI now finds the origin in the resolved
   list and leaves `rayfin/rayfin.yml` unchanged.

Without the variable, the placeholder resolves to the second local development
origin, so a fresh clone and CI need no configuration.

The deployed app is protected: a browser without a Fabric session gets the
Fabric sign-in page, and every other request gets `401`. Open the app from the
hosting URL or from the app item in the Fabric portal.

## What you see when you run the frontend locally

All app content is behind Fabric sign-in, and sign-in needs a deployed
backend. Without the environment values of a deployed backend,
`npm run dev:frontend` shows the message "This app is missing its Rayfin
configuration" instead of the app, and no app content or navigation is
rendered. This is the expected, secure behaviour.

A maintainer who has deployed the app has those values in `rayfin/.env`. In
that case the local server signs in with the Rayfin CLI session and shows the
app against the deployed backend, including its database: Connections, Data
Estate and Scans list the records of the deployed app.

The user interface itself is covered by unit tests that render it without a
backend. See the `*.spec.tsx` files under `packages/frontend/src/`.

## Environment files

| File | Committed | Purpose |
| --- | --- | --- |
| `rayfin/.env.example` | Yes | Documents the variables with placeholder values only. |
| `rayfin/.env` | **No** | Real values for the active backend. Written by the Rayfin CLI. |
| `rayfin/.deployments.json` | **No** | Registry of deployments with item and workspace IDs. Written by the Rayfin CLI. |
| `packages/frontend/.env.local` | **No** | Generated from `rayfin/.env` by `rayfin env`. |

Rules:

- Do not create `rayfin/.env` by hand. The CLI writes it. The one value you
  add yourself is `OFG_HOSTING_ORIGIN`; see [Deploying](#deploying). The CLI
  keeps keys that it does not manage.
- Only variables with the `RAYFIN_PUBLIC_` prefix reach the frontend bundle.
  Never store a secret under that prefix.
- Never commit an environment file other than `rayfin/.env.example`, and never
  put a real value in the example file.

The build runs `rayfin env --framework vite` first. Without a `rayfin/.env`
file it writes an empty `.env.local`, so the build works on a fresh clone and
in CI.

## Rayfin specifics

- **One version for all Rayfin packages.** Every `@microsoft/rayfin-*` package
  must be on the same version. Dependabot groups them into one pull request.
  Do not update one of them on its own.
- **Pin the development MCP package exactly.** `.mcp.json` invokes
  `@microsoft/rayfin-mcp@2.1.0`; review package provenance and compatibility
  before deliberately changing that version.
- **Read the installed documentation.** Each Rayfin package ships
  documentation for its own version under `node_modules/@microsoft/<package>/`.
  The CLI and deployment guide is in
  `node_modules/@microsoft/rayfin-guide/assets/docs/`. Prefer it to older
  examples found elsewhere.
- **Decorators.** Rayfin uses TC39 Stage 3 decorators. Do not enable
  `experimentalDecorators` or `emitDecoratorMetadata`.
- **Type-check with `tsc -b`.** The packages are referenced TypeScript
  projects. A plain `tsc --noEmit` fails until the referenced projects are
  built.
- **CLI usage telemetry.** The Rayfin CLI collects anonymous usage data. To
  turn it off, set the environment variable `RAYFIN_TELEMETRY_OPTOUT=1`. CI
  sets it.

### The data service

The data service is enabled in `rayfin/rayfin.yml` with the `mssql` dialect.
`packages/data/src/index.ts` registers three entities: `MetadataSource`,
`CatalogAsset` and `ScanRun`. The model and its reasoning are in the
[architecture overview](../architecture/overview.md#the-initial-entities) and
in
[ADR 0002](../adr/0002-initial-metadata-entities-and-shared-catalogue-access.md).

With the `mssql` dialect, Fabric provisions one SQL database for the app when
the service is first enabled. The database and its SQL analytics endpoint
appear in the workspace next to the app item, under the name of the app. Do
not rename or delete them: the app's backend is bound to that database.

Where the parts of the data layer live:

| Location | Holds |
| --- | --- |
| `packages/data/src/` | The decorated entity classes, their registration in `schema`, and `contract-alignment.ts`. |
| `packages/data/test/` | Schema checks, run by `npm test`. |
| `packages/shared/src/index.ts` | The record contract of each entity and `UniversalAppSchema`, which types the client. |
| `packages/frontend/src/data/` | The data-access layer. The only code that builds a query. |
| `packages/frontend/src/lib/rayfin-client.ts` | The shared Rayfin client, as installed by the `functions` pack. Not edited. |

Rules for the data layer:

- **Pages do not build queries.** They call the functions exported by
  `packages/frontend/src/data`.
- **The frontend does not import a decorated class.** It imports types from
  `@rayfin-app/shared`, and only as types, so that it has no runtime
  dependency on that package's build output.
- **A decorated field is never typed `| null`.** TypeScript rejects it. Mark
  the field `{ optional: true }` and declare it with `?`. The record contract
  in `packages/shared` does declare `| null`, because the data API returns
  `null` for an empty optional field.
- **The data API returns only what a query selects**, a date as a string and
  sometimes a boolean as `'true'` or `'false'`. The data-access layer converts
  these. Do not read a raw result in a page.
- **`createdAt` and `updatedAt` are set by the data-access layer**, not by the
  database.

If a deployment has no entity at all, it has no data configuration to apply:
`rayfin up` reports `data: success` without sending a schema.

### Functions and the workspace scan

Server-side functions are in `packages/functions`. They are enabled in
`rayfin/rayfin.yml` with `auth.type: application`, and a deployment creates a
**User data function** item in the workspace, next to the app item. Do not
rename or delete it.

| Location | Holds |
| --- | --- |
| `packages/functions/src/function_app.ts` | The registration of the functions. Nothing else. |
| `packages/functions/src/fabric-scanner/` | The scanner: the client of the scanner APIs, the mapper, the catalogue store and the three operations. |
| `packages/functions/src/types.ts` | The contract of the functions for the frontend. **Generated. Never edit it.** |
| `packages/functions/test/` | Tests, a synthetic scan result, a scripted `fetch` and an in-memory data client. |
| `packages/frontend/src/data/workspace-scans.service.ts` | The calls of the functions from the frontend. |
| `packages/frontend/src/app/workspace-scan.controller.ts` | When the frontend asks about a scan, and when it stops asking. |

The design and its reasoning are in
[ADR 0003](../adr/0003-workspace-scanning-with-functions-and-the-app-identity.md).

Rules for functions:

- **Register every function in `function_app.ts`** with an explicit input
  and output type, and an explicit `RayfinContext<...>` annotation on the
  context parameter. The annotation is what declares an audience.
- **Never return, store or log a token**, a request or an answer of a source.
- **Read a source by allowlist.** Name the properties you read. Do not copy
  an object.
- **Use `ctx.getDataClient()` for the catalogue.** It acts as the signed-in
  person. Do not use raw SQL.
- **Do not make a function wait.** A function is stopped after 240 seconds.
- **Do not run `npx rayfin functions init`.** It scaffolds the flat layout
  under `rayfin/functions` and would create a second functions project.

`src/types.ts` is written by the Rayfin CLI from the registered functions:
`npx rayfin up` regenerates it, and so does `npm run dev`. There is no
separate command for it. After changing the signature of a function, run
`npm run validate:functions`; it fails while the generated types are out of
date. The CLI also writes `runtimemetadata.json` and `deploymetadata.json`
into the package. Both are git-ignored.

#### A scan cannot run in a deployed app yet

The scanner APIs need a token for the Power BI API, which a function declares
as a custom audience. Fabric refuses every invocation of such a function
while the app item runs as its owner:

```text
HTTP 400  WorkloadException / GenericConnectionCustomAudienceRequiresItemIdentity
Connections to a custom audience are only available when the item uses its own identity.
```

The refusal comes before the function runs, so nothing is stored. The app
shows it as "Microsoft Fabric did not let the app call the Power BI Admin
API". Deploying again does not help, and neither does the tenant setting for
service principals: there is no service principal until the app item has an
identity of its own. See ADR 0003 for what is known and what is not.

Do not work around this by using the Fabric REST token for the Admin APIs,
by adding an external service, or by running the scan with a developer's
credentials. Each of those is a change of design that needs a decision.

#### SQL database limit on trial capacities

A Fabric **trial** capacity allows only a limited number of SQL databases.
Microsoft documents the limit, and that other capacities have none, in
[Limitations for SQL database](https://learn.microsoft.com/fabric/database/sql/limitations#database-level-limitations).
Every SQL database item on the capacity counts, including the databases of
other apps that have the data service enabled, in every workspace on that
capacity.

When the limit is reached, enabling the data service fails. `rayfin up` stops
at "Applying runtime settings" with `400 Bad Request` and the message "The
project settings could not be saved because of a configuration or quota
restriction". The service error code is `SqlDatabasePerCapacityLimitReached`;
see [how to find it](#finding-the-error-code-of-a-failed-deployment). Nothing
is saved, and an app that is already deployed keeps working as it was.

This happened on the first deployment of this project. The options are:

- Remove a SQL database that is no longer needed from the capacity, then
  deploy again. This is what resolved it here.
- Assign the workspace to a capacity that has no such limit.
- Deploy without the database for the time being: set
  `services.data.enabled: false`, deploy, and set it back to `true` once a
  database can be provisioned. Leave the dialect, path and build command in
  place.

All three are decisions for the owner of the capacity. On a capacity that is
at its limit, do not apply a pack that enables the data service for another
app (`data-modeling`, `storage`): that deployment would fail in the same way.

#### Adding or changing an entity

Read `.agents/skills/data-modeling/SKILL.md` and the installed documentation
first. Then:

1. Define the entity as a decorated class in `packages/data/src/`, with an
   explicit permission decorator and a `max` length on every text field.
2. Export it and register it in the `schema` array in
   `packages/data/src/index.ts`.
3. Add its record contract and its key in `UniversalAppSchema` in
   `packages/shared/src/index.ts`.
4. Add it to `packages/data/src/contract-alignment.ts`, so that the type check
   fails when the entity and its contract stop declaring the same fields.
5. Update the expectations in `packages/data/test/schema.spec.mjs`, and the
   text limits in `packages/frontend/src/data/field-limits.ts`.
6. Add its functions to the data-access layer, with tests.
7. Deploy it as described under
   [Deploying a schema change](#deploying-a-schema-change).

A significant change to the model needs an architecture decision record.

Never add a field that could hold a credential, a connection string, sampled
data or a personal data value. See the
[security rules](../security/README.md).

### Capability packs

The template includes a tool that adds Rayfin capabilities, such as functions
or storage, to the workspace:

```sh
npm run pack:add -- <pack>
```

A pack changes `package.json`, `rayfin/rayfin.yml` and files in the packages,
and installs dependencies. Apply one pack at a time, review the result, and
propose it in its own pull request. Do not apply a pack as part of an
unrelated change.

The `data-modeling` pack **has been applied**. It is recorded under
`rayfinPacks` in the root `package.json`. Its starter `Item` entity was
replaced by the project's entities. Applying it changed the root `build`
script: it now builds the data package, which builds the shared package
through its project reference, and then the frontend.

The `functions` pack **has been applied** too. It created
`packages/functions`, enabled the functions service, replaced
`packages/frontend/src/lib/rayfin-client.ts` with its own version, added
`scripts/validate-functions.mjs`, and put a build of the shared and the
functions packages, with that check, in front of the root `build` and
`typecheck` scripts.

No other pack has been applied.

#### Do not edit pack seed destinations before applying a pack

A pack replaces an existing file only while that file is byte-identical to the
template. After any edit, even to a comment, the pack keeps your file and asks
for a manual merge instead. These files are therefore left exactly as generated
until the pack that owns them is applied:

| File | Seeded by |
| --- | --- |
| `packages/frontend/src/lib/rayfin-client.ts` | `connectors`, `storage` |
| `packages/frontend/src/vite-env.d.ts` | `functions` |

`rayfin-client.ts` is now the version of the `functions` pack. The
`connectors` and `storage` packs each have a variant of it that keeps the
functions client, and they install that variant only while the file is
unmodified. So it still must not be edited.

`packages/data/src/index.ts` and `packages/shared/src/index.ts` were seeded by
the `data-modeling` pack, and `packages/functions/src/function_app.ts` by the
`functions` pack. Those packs are applied, so these are ordinary project
files now.

### Template self-tests

`npm run test:template` runs the tests of the template's own tooling under
`scripts/`. They belong to the Rayfin template, not to this application, and
they are **not** part of CI.

Some of them fail in this repository, as they do in any project generated from
the template, because they assume the conditions of the Rayfin repository: an
unmodified template with the data service disabled, the template's original
README and welcome page, the Rayfin dependency ranges of the template source,
and an offline npm cache. These failures do not indicate a problem with the
application. The application's own checks are `typecheck`, `lint`, `test` and
`build`.

## Continuous integration

The workflows are in `.github/workflows/`.

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `ci.yml` | Pull requests, pushes to `main` | Installs dependencies, verifies registry signatures, then runs the type check, lint, unit tests and production build on Node.js 22 and 24. |
| `dependency-review.yml` | Pull requests | Fails when a pull request adds a dependency with a known vulnerability of high severity or above. |
| `dependency-audit.yml` | Weekly, on demand, and pushes to `main` that change dependencies | Audits the production dependencies for known vulnerabilities of high severity or above. |
| `codeql.yml` | Pull requests, pushes to `main`, weekly | Static security analysis of the TypeScript code and the workflows. |

The audit covers production dependencies, which are what ships in the app.
Advisories in development tooling, such as the Rayfin CLI's own dependencies,
can only be resolved by a new release of that tooling and are tracked through
Dependabot alerts. Run `npm audit` to see them.

CI needs no secrets and no access to a Fabric tenant. Workflows use the
`pull_request` trigger, so code from a fork runs with a read-only token and
without secrets. Do not introduce `pull_request_target` workflows that check
out and run pull request code.

Dependabot (`.github/dependabot.yml`) proposes weekly updates for npm packages
and for the GitHub Actions used in the workflows.

## Testing

- Frontend unit tests live next to the code as `*.spec.ts` or `*.spec.tsx` in
  `packages/frontend/src/`. They run in jsdom and need no network, no tenant
  and no credentials.
- The schema checks of the data package are in
  `packages/data/test/schema.spec.mjs`. They analyse the built entities with
  the analyser that the Rayfin CLI uses, without contacting anything. The
  file is named `*.spec.mjs` because the template's tooling collects every
  `*.test.mjs` file in the repository.
- The tests of the functions package are in `packages/functions/test`. They
  run in Node.js with Vitest. `fetch` is replaced by a script of answers, the
  data client by an in-memory fake, and the scan result is a synthetic
  document that deliberately contains what must never be stored. The test
  files are type-checked before they run.
- Tests of the scan in the Scans area control the clock, so that the
  30-second interval between two questions can be checked.
- Use mocks for the Rayfin client and for authentication, as the existing
  tests do. For the data service, use the in-memory fake in
  `packages/frontend/src/test/fake-data-api.ts`. It answers in the wire format
  of the data API and refuses changes with the wording the deployed service
  was seen to use. It is a stand-in, not the service.
- Tests of the three data areas render the whole authenticated app at the
  area's address, so they cover the route, the page and the data-access layer
  together. Each area is tested in its loading, empty, error and filled
  state.
- Unit tests do not prove that the deployed data service works. That is what
  [Checking the data layer end to end](#checking-the-data-layer-end-to-end)
  is for.
- Use synthetic data only. Scanner tests, when scanners exist, will use
  synthetic fixtures and mocks in the same way.

## Troubleshooting

| Problem | Cause and solution |
| --- | --- |
| `npx rayfin` reports that the package `rayfin` was not found | Dependencies are not installed. Run `npm ci` in the repository root. |
| `tsc --noEmit` fails with `TS6305` | Use `npm run typecheck`, which builds the referenced projects. |
| The app shows "This app is missing its Rayfin configuration" | Expected without a backend. See [above](#what-you-see-when-you-run-the-frontend-locally). |
| Type errors after changing a Rayfin package version | The Rayfin packages are on different versions. Align them and reinstall. |
| `rayfin up` fails with "Runtime settings sync failed: 400 Bad Request" and "configuration or quota restriction" | The message is generic. The cause is in the service error code, which the CLI does not print. See [below](#finding-the-error-code-of-a-failed-deployment). With the data service enabled, the usual cause is `SqlDatabasePerCapacityLimitReached`; see [SQL database limit on trial capacities](#sql-database-limit-on-trial-capacities). |
| `rayfin/rayfin.yml` changed after a deployment | The CLI added the hosting URL to `allowedRedirectUris`. Do not commit it. See [Deploying](#deploying). |
| The hosting URL returns `401` with "Authentication required." | Expected for a request without a Fabric session. Open the URL in a browser and sign in. |
| After a deployment, `rayfin/.env` has `RAYFIN_PUBLIC_FRONTEND_PORT=5174` and the backend lists redirect addresses for port 5174 | A local development server held port 5173 during the deployment. See [Deploying](#deploying). |
| A list in Connections, Data Estate or Scans shows "could not be loaded" | The message says which kind of failure it was. "Refused the request" means the session ended or the account has no access: reload and sign in. Otherwise check that the schema is deployed: [Deploying a schema change](#deploying-a-schema-change). The original error is in the browser console. |
| `rayfin up` answers `409 Conflict` when it applies the database configuration | The database differs from what the last deployment left. Nothing was applied. Do not use `--force`. See [Deploying a schema change](#deploying-a-schema-change). |
| Removing a source fails with "a link between records" | Assets or scan runs still refer to the source. The database refuses the delete. Remove those records first. |
| Scan workspace answers "Microsoft Fabric did not let the app call the Power BI Admin API" | Fabric refuses the function because the app item runs as its owner. See [A scan cannot run in a deployed app yet](#a-scan-cannot-run-in-a-deployed-app-yet). |
| `npm run typecheck` or `npm run build` fails in `validate-functions` | A function was added or its signature changed, and `packages/functions/src/types.ts` is out of date. See [Functions and the workspace scan](#functions-and-the-workspace-scan). Do not edit the file by hand and do not cast around it. |
| A deployment answers `404` for the functions | Functions are not enabled on the remote app. Run a full `npx rayfin up`, not `npx rayfin up functions deploy`. |

### Finding the error code of a failed deployment

When the Fabric service rejects a request, the Rayfin CLI prints the message
of the response and a `RootActivityId`, but not the error code. The code is
what identifies the cause.

To see it, save this file **outside the repository**, for example as
`show-fabric-error-codes.mjs` in your home folder:

```js
// Prints the error code of failed Fabric responses.
// It logs the method, host, status and error code only: no headers, no tokens, no bodies.
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const response = await original(input, init);
  if (!response.ok) {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const body = await response.clone().json().catch(() => ({}));
    const code = body.code ?? body.errorCode ?? body.error?.code ?? '(no code)';
    console.error(`[fabric-error] ${init?.method ?? 'GET'} ${url.host} -> ${response.status} ${code}`);
  }
  return response;
};
```

Then repeat the failing command with the file loaded:

```powershell
$env:NODE_OPTIONS = '--import file:///C:/path/to/show-fabric-error-codes.mjs'
npx rayfin up --workspace "<workspace name>"
$env:NODE_OPTIONS = $null
```

A line such as
`[fabric-error] POST api.fabric.microsoft.com -> 400 SqlDatabasePerCapacityLimitReached`
names the cause. This relies on the CLI using Node's built-in `fetch`, which
is the case for Rayfin CLI 2.1.0. Quote the `RootActivityId`, not tokens or
identifiers, when you report a problem.
