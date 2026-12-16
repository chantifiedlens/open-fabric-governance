# Testing and Validation

This document describes the local validation approach and records the last known test results. Always run the checks against the current checkout before proposing or publishing a change.

## Prerequisites

- Use the Node.js version supported by the current project configuration. The last maintainer validation used Node.js 22 and 24.
- Install dependencies from the committed lockfile:

```bash
npm ci
```

## Standard local checks

Run the scripts that exist in the current `package.json` and preserve the order below unless the project configuration changes:

```bash
npm run validate:functions
npm run typecheck
npm run lint
npm test
npm run build
```

The Function validation step checks the authored/generated Function structure. Type checking, linting, tests and the production build should all complete successfully before a change is considered ready.

## Dependency and supply-chain checks

The following checks were used during the maintainer's latest validation:

```bash
npm audit signatures
npm audit --omit=dev --audit-level=high
```

Also review the complete dependency audit when preparing a public release:

```bash
npm audit
```

A non-zero full audit result must be investigated and documented. Distinguish production dependencies from development/tooling dependencies, assess reachability and severity, and record any accepted risk. Do not automatically run `npm audit fix`, upgrade Rayfin packages or regenerate the lockfile merely to make an audit command pass. Confirm compatibility and test any dependency change deliberately.

## Last recorded results

On 16 December 2026, the maintainer recorded the following results after Assignment 3:

| Check | Result |
|---|---|
| Function validation | Pass — 3 authored Functions, 3 generated Functions, 0 reported casts |
| Type checking | Pass |
| Lint | Pass |
| Automated tests | 339 passed — 15 schema, 110 Functions and 214 frontend tests |
| Production build | Pass |
| npm signature verification | Pass |
| Production dependency audit | No high-severity production dependency vulnerabilities reported at that run |
| Full dependency audit | 13 development/tooling advisories reported: 6 moderate and 7 high; no production dependency vulnerabilities |

These results describe that validation run only. Contributors should report the output from their own run and must not copy these results into a new release report without rerunning the checks.

## Test scope and important gap

Automated tests cover schema, Function and frontend behaviour. Earlier
integration exercises tested the deployed Data API's
create/read/update/delete behaviour, relationships, filters and validation
against a test database under the superseded full-CRUD permission. The current
repository intentionally grants authenticated reads only; that permission
change has not been deployed by this review.

However, the current automated test results do **not** demonstrate that live Fabric workspace scanning works. Fabric rejects the current custom-audience invocation before the Function code runs, so a complete live scan and its provider-result mapping remain unverified. A future change that claims to fix scanning must include evidence from an end-to-end test in a disposable Fabric workspace.

## Template-maintenance tests

The generated-project checkout also contains `npm run test:template`, but it is
a template-maintenance suite rather than an application release gate. The
current checkout reported 128 passing, 6 failing and 1 skipped test out of 135.
The failures cover template-owned guidance and baseline assumptions plus
intentional replacement of the welcome screen and product identity. They were
reviewed and left visible; do not remove, skip or weaken them to make the
command pass.

The 339 passing schema, Function and frontend tests are the application suite.
They do not include the 135 template-maintenance tests.

## Reporting a validation run

For a useful pull request or release report, include:

- Node.js and npm versions.
- Rayfin CLI version, where relevant.
- The exact commands executed.
- Pass/fail results and the number of tests reported by the runner.
- Any skipped checks and why they were skipped.
- Any audit findings, classified by production versus development dependency.
- Whether a live Fabric integration test was performed. State clearly when it was not.

Never include access tokens, client secrets, private keys, connection strings or unredacted tenant data in the report.
