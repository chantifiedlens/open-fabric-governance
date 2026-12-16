# Contributing to Open Fabric Governance

Thank you for considering a contribution. This project is built in the open by
volunteers, and contributions of every size are welcome: code, documentation,
design feedback, bug reports and connector proposals.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

> The project is at an early stage. Before starting anything large,
> open an issue so that the approach can be agreed first. The
> [roadmap](ROADMAP.md) shows what is planned and in which order.

## Contents

- [Before you start](#before-you-start)
- [Setting up the development environment](#setting-up-the-development-environment)
- [Branching](#branching)
- [Coding standards](#coding-standards)
- [Testing requirements](#testing-requirements)
- [Pull requests](#pull-requests)
- [Connector contribution principles](#connector-contribution-principles)
- [Documentation](#documentation)
- [Licence of contributions](#licence-of-contributions)

## Before you start

- **Security problems** are reported privately. Follow [SECURITY.md](SECURITY.md)
  and do not open a public issue.
- **Bugs and feature ideas** go in an issue, using the issue templates.
- **Never include real data.** No credentials, tenant or workspace IDs,
  personal information or real scan output, in code, tests, issues, pull
  requests or screenshots. Read the
  [rules in SECURITY.md](SECURITY.md#rules-for-everyone-who-contributes) first.

## Setting up the development environment

You need Node.js 22.13 or later (release line 22 or 24), npm 10 or later, and
Git. You do not need access to Microsoft Fabric to build or test.

```sh
git clone <your-fork-url>
cd open-fabric-governance
npm ci
```

Run the checks from the repository root:

```sh
npm run validate:functions
npm run typecheck
npm run lint
npm test
npm run build
```

Run them one after another, not in parallel: the type check and the build
share TypeScript build output.

Do **not** run `npm run dev`, `npx rayfin dev`, `npx rayfin up` or
`npm run rayfin:up` unless you are a maintainer working against an approved
workspace. These commands provision or change a backend in Microsoft Fabric.

The [development guide](docs/development/README.md) describes the workspace,
the environment files and the Rayfin tooling in more detail.

## Branching

- `main` is the primary branch. It must always pass CI.
- Do not commit to `main` directly. Work on a short-lived branch and open a
  pull request.
- If you do not have write access, fork the repository and open the pull
  request from your fork.
- Name branches after their purpose:

  | Prefix | Use |
  | --- | --- |
  | `feat/` | New functionality, for example `feat/fabric-scanner-contract` |
  | `fix/` | Bug fixes |
  | `docs/` | Documentation only |
  | `chore/` | Tooling, dependencies and CI |
  | `refactor/` | Changes that do not alter behaviour |

- Keep branches small and rebase or merge `main` regularly.
- [Conventional Commits](https://www.conventionalcommits.org/) are recommended
  for commit messages, for example `feat(frontend): add scans list`.

## Coding standards

### General

- TypeScript is compiled in strict mode. Do not weaken compiler options, and do
  not silence errors with `any`, `@ts-ignore`, `@ts-expect-error` or
  `eslint-disable` unless there is no alternative and a comment explains why.
- Code must pass `npm run typecheck` and `npm run lint` without warnings that
  you introduced.
- Prefer small modules with one clear responsibility. Comment only what is not
  obvious from the code.
- Do not add a dependency for something that a few lines of code can do. Every
  new dependency is reviewed for licence, maintenance and security.

### Workspace boundaries

The packages have fixed responsibilities. Keep them separate.

| Package | Contains | Must not contain |
| --- | --- | --- |
| `packages/frontend` | React user interface, client initialisation | Backend-only code, secrets, decorated entity classes |
| `packages/shared` | Contracts and types used by both frontend and backend | Backend-only code, anything that cannot run in a browser |
| `packages/data` | Decorated Rayfin entity classes and schema registration | User interface code |
| `packages/functions` | Server-side functions, and the scanner in `src/fabric-scanner` | User interface code, a token or a secret in a result or a log, raw source documents |

- The frontend imports contracts from `@rayfin-app/shared`, never decorated
  entity classes from `@rayfin-app/data`.
- New kinds of component — connectors, scanning workers, data engineering
  assets — get their own package or folder. They must not be added to the
  frontend.

### Rayfin

- Read [AGENTS.md](AGENTS.md) and the documentation shipped in the installed
  `@microsoft/rayfin-*` packages. That documentation matches the installed
  version and takes precedence over memory and older examples.
- All `@microsoft/rayfin-*` packages must stay on the same version.
- Use TC39 Stage 3 decorators. Never enable `experimentalDecorators` or
  `emitDecoratorMetadata`.
- Every entity needs an explicit permission decorator. An entity without one
  is readable and writable by every signed-in user.
- Keep `assetAccess: protected`, keep Fabric authentication enabled and keep
  password authentication disabled in `rayfin/rayfin.yml`.

### Data layer

- Every entity has an explicit permission decorator and a maximum length on
  every text field. No field may hold a credential, a connection string,
  sampled data or a personal data value.
- An entity, its record contract in `packages/shared` and the schema checks in
  `packages/data/test` change together. The type check fails when an entity
  and its contract stop declaring the same fields.
- All access to the data service goes through
  `packages/frontend/src/data`. Pages do not build queries.
- A change to the entities changes a database that holds data. Say so in the
  pull request, and record a significant change to the model as an
  architecture decision record. Only maintainers deploy schema changes; see
  the [development guide](docs/development/README.md#deploying-a-schema-change).

### Frontend

- Style with the design tokens in `packages/frontend/src/global.css` through
  Tailwind utility classes. Do not hard-code colours, sizes or fonts.
- Build accessible interfaces: semantic HTML, keyboard operation, visible
  focus, sufficient contrast, and text alternatives. Aim for WCAG 2.2 level AA.
- Support both the light and the dark theme, and small and large screens.
- Be honest in the interface. Do not show invented figures, do not add controls
  that do nothing, and label unfinished functionality as planned.

## Testing requirements

- New behaviour needs tests, and a bug fix needs a test that fails without the
  fix.
- Frontend unit tests use Vitest and Testing Library. Put them next to the code
  as `*.spec.ts` or `*.spec.tsx`.
- The functions package has its own Vitest tests in `packages/functions/test`.
  They replace `fetch` and the data client, and use a synthetic scan result.
  A change to the scanner needs a test that shows what it stores and what it
  leaves out.
- The schema of the data package is checked by
  `packages/data/test/schema.spec.mjs` with the Node.js test runner. `npm test`
  runs both.
- A page that reads data is tested in its loading, empty, error and filled
  state. Use the in-memory fake of the data API in
  `packages/frontend/src/test/fake-data-api.ts`.
- Tests must run without a Microsoft Fabric tenant, without network access to
  a source system and without credentials. Use mocks.
- Test data must be **synthetic**. Never copy metadata, names or values from a
  real environment into a fixture.
- Do not delete, skip or weaken a failing test to make CI pass. Fix the cause,
  or explain in the pull request why the test is no longer valid.
- `npm run validate:functions`, `npm run typecheck`, `npm run lint`, `npm test`
  and `npm run build` must pass before you ask for review.

## Pull requests

A good pull request:

- does one thing, and is small enough to review properly;
- links the issue it resolves;
- explains what changed and why, and how it was tested;
- includes tests for new behaviour;
- updates the documentation that the change affects;
- adds an entry under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md) when the
  change is visible to users or contributors;
- contains no secrets, tenant-specific values, personal information or real
  scan output, including in screenshots;
- passes all CI checks.

Maintainers review pull requests as their time allows. Expect questions and
requests for changes; they are a normal part of review. A pull request is
merged when CI passes and a maintainer has approved it.

Workflows for pull requests from forks run without access to secrets. Do not
propose workflow changes that would run untrusted pull request code with
privileged credentials, such as `pull_request_target` workflows that check out
and execute the pull request.

## Connector contribution principles

Scanner connectors are the main extension point of the project. No connector
exists yet, and the connector contract will be defined in Phase 1. These
principles already apply to every proposal:

1. **Read-only by default.** A connector reads metadata. It never changes the
   source system, and it asks for the least privilege that works.
2. **Credentials stay server-side.** A connector never sends a credential to
   the browser, writes one to a log or stores one in the repository.
3. **One canonical model.** A connector maps what it finds to the canonical
   metadata model. It does not add source-specific shapes to the core.
4. **Independent packages.** A connector is its own package with its own
   dependencies. The frontend and the core must work without it.
5. **No personal data in output.** A connector reports metadata and
   classification results, not the sensitive values themselves, and never logs
   them.
6. **Testable without the source.** A connector ships with synthetic fixtures
   and mocks so that its tests run in CI without a tenant or a database.
7. **Documented permissions.** A connector documents exactly which
   permissions its identity needs, and why.
8. **Well behaved.** A connector handles paging, throttling and partial
   failure, and it can resume or safely repeat a scan.

Propose a new connector with the connector proposal issue template before
writing code. See [docs/connectors/README.md](docs/connectors/README.md) for
the background.

## Documentation

Documentation is part of the change, not a follow-up.

- Update the README and the files under `docs/` when behaviour, setup or
  architecture changes.
- State clearly whether something is **implemented** or **planned**. Do not
  describe planned functionality as if it works.
- Record significant architectural decisions as an architecture decision
  record. See [docs/adr/README.md](docs/adr/README.md).
- Use relative links between files in the repository, and check that they
  resolve.
- Use synthetic values in every example. For identifiers use
  `00000000-0000-0000-0000-000000000000`, and for names use obviously
  fictional ones such as Contoso.
- Write in clear, plain English, and explain terms that a newcomer to
  Microsoft Fabric may not know.

## Licence of contributions

The project is licensed under the [Apache License, Version 2.0](LICENSE). As
set out in section 5 of that licence, any contribution you intentionally submit
for inclusion in the project is provided under the same licence, without
additional terms. Only submit work that you have the right to contribute.
