# Public Release Security and Privacy Review

- **Review date:** 16 December 2026
- **Repository state:** No `.git` directory; Git history and index were not
  available.
- **Recommendation:** **READY WITH WARNINGS** for the first Git initialisation
  and public-repository creation, subject to the remaining actions below.

This review checks the filesystem publication boundary. It does not certify
that the repository contains no secrets, that the application is ready for
production, or that a later commit or force-added file is safe.

## Scope

The review reconstructed a publication candidate from the repository
filesystem and the checked-in `.gitignore` rules. The candidate contained 263
files before the security hardening additions and was approximately 2.43 MB.
It included source, tests, fixtures, scripts, package metadata, the lockfile,
Markdown, YAML, JSON, hidden project guidance, GitHub configuration and the
single SVG visual asset.

After the remediations and new review documents were added, the repeat
publication-boundary scan contained 265 files. The repeat high-confidence
secret/private-path scan found zero findings, and local/relative links were
checked across all 75 publishable Markdown files with zero failures.

The scan covered:

- JavaScript, TypeScript, TSX and MJS source and tests;
- package manifests and `package-lock.json`;
- Rayfin, Vite, Functions and TypeScript configuration;
- GitHub Actions, Dependabot, issue forms and pull request templates;
- root and detailed documentation, ADRs and agent guidance;
- synthetic scanner fixtures and local test doubles;
- the public SVG asset and generated-file ignore coverage.

No ignored environment file, deployment registry or generated build directory
was treated as publishable. Populated local secret-bearing files were not
opened or reproduced.

## Methods

Local checks included:

- recursive hidden and ordinary file inventory;
- publication-boundary reconstruction with `.gitignore`;
- filename and extension review for credentials, keys, certificates, archives,
  databases, logs, exports and generated artifacts;
- pattern scans for private-key markers, GitHub and bearer tokens, common cloud
  credentials, connection strings, JWT-like values, deployment URLs, GUIDs,
  email addresses and personal filesystem paths;
- manual triage of every candidate match;
- direct inspection of Rayfin configuration, `.env.example`, scanner
  allowlisting, entity permissions and Function token handling;
- package-lock review for registry resolution and licence metadata;
- review of all GitHub Actions for permissions, action pinning, untrusted pull
  request execution and secret exposure;
- inspection of the only image asset as a plain SVG;
- Node.js install, type, lint, test, build and audit commands.

`gitleaks`, `trufflehog`, `detect-secrets`, `semgrep`, `syft` and
`license-checker` were not installed. They were not added or run, and no
external scanning service received repository data.

## Exclusions verified

The checked-in ignore rules exclude:

- `rayfin/.env`;
- `rayfin/.deployments.json`;
- `packages/frontend/.env.local`;
- `packages/functions/local.settings.json`;
- `packages/functions/deploymetadata.json`;
- `packages/functions/runtimemetadata.json`;
- `node_modules`, package build output, TypeScript caches, Vite caches and
  test/build diagnostics;
- certificates, private-key patterns, package-manager credentials, scan
  exports, HAR files, local databases and common local state.

`rayfin/.env.example` is explicitly included and contains placeholders only.
The lock file `rayfin/.lockfile.json` is intentionally included: it records the
Rayfin guidance/skill package versions and hashes, not deployment state.

## Findings and remediations

| Severity | Finding | Result |
| --- | --- | --- |
| High | All three catalogue entities granted `@authenticated('*')`, allowing every signed-in app user to create, update and delete all records. | Remediated in the repository with `@authenticated('read')`. [ADR 0004](adr/0004-authenticated-read-only-catalogue.md) records the interim boundary. The schema permission change was not deployed by this review. |
| Medium | `.mcp.json` invoked `@microsoft/rayfin-mcp` without an exact version. | Remediated with `@microsoft/rayfin-mcp@2.1.0`. npm metadata identifies Microsoft maintainers and the Microsoft Rayfin repository, and the exact executable reports version 2.1.0. |

No credential, access token, private key, connection string, bearer token or
SQL password was detected in the publication candidate.

No maintainer-specific filesystem path, live Fabric hosting URL, real tenant,
workspace, item, application or database identifier, real scan output or
personal maintainer contact was detected. Pattern matches were manually
classified as:

- reserved or synthetic test identifiers;
- fake access-token strings used only by tests;
- `.invalid` and other reserved example domains;
- public Microsoft/Fabric service URLs used by source code and tests;
- dependency metadata and placeholder values in `.env.example`.

No clear unresolved third-party asset provenance issue was found. The main
project asset is a simple original SVG. The Apache 2.0 project licence and
MIT-derived Rayfin template notice are documented in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). The production bundle
generates npm dependency notices at build time. This is a technical review,
not a legal opinion.

## Remaining warnings

1. The application is still a restricted proof of concept. It has no
   role-based access model, trusted scanner writer, comprehensive audit trail
   or production approval workflow. Read-only data permissions do not complete
   the authorization model.
2. The repository permission hardening has not been applied to the live
   deployment. A maintainer must review and apply it with the supported
   schema-deployment workflow; do not use force options or claim that the
   deployed policy has changed before verification.
3. The workspace scanner remains blocked by
   `GenericConnectionCustomAudienceRequiresItemIdentity`. No live workspace
   scan has completed, and passing unit tests do not prove a live scan works.
4. The full `npm audit` found 13 development/tooling dependency advisories:
   6 moderate and 7 high. The production-only audit found zero
   vulnerabilities. No dependency was upgraded automatically; the affected
   graph is largely reached through the pinned Rayfin tooling and requires a
   reviewed upstream-compatible update.
5. The upstream-template self-test command is not a release gate for this
   generated application. On this checkout it reported 128 passing, 6 failing
   and 1 skipped test out of 135. The failures concern template baselines and
   intentional project customisation; they are not hidden or removed.

## GitHub Actions

All four workflows were reviewed:

- third-party actions use full commit SHA pins;
- checkout disables persisted credentials;
- default permissions are read-only;
- CodeQL's upload permission is job-scoped;
- no `pull_request_target`, unsafe untrusted-branch checkout, secret exposure,
  write-all permission or remote shell pipeline was found;
- Dependabot covers npm and GitHub Actions, dependency review blocks
  high-severity additions, and production dependency auditing is scheduled.

The first GitHub Actions run, branch protection, secret scanning, push
protection, private vulnerability reporting and repository rules remain
manual GitHub settings. See the
[GitHub publishing checklist](GITHUB_PUBLISHING_CHECKLIST.md).

## Checks that could not be completed

Without `.git`, this review could not verify:

- the Git index, tracked files or force-added ignored files;
- historical secret exposure, deleted secrets, commit messages or LFS objects;
- an exact first-commit export or archive contents.

After Git is initialised, the maintainer should inspect the first commit and
repository archive before publication. This review also could not verify
GitHub-hosted security settings, branch protection or the first workflow run.

## Recommendation

**READY WITH WARNINGS.** No unresolved high-confidence credential, private
key, serious privacy disclosure or third-party licensing concern was found in
the reconstructed publication candidate. Publish only after:

1. reviewing the first commit and archive without using `git add -f`;
2. enabling the manual GitHub security and branch settings;
3. preserving the scanner and authorization limitations in public
   documentation;
4. separately reviewing and applying ADR 0004's schema permission change
   before claiming that a live deployment is read-only; and
5. re-running the security review after any real scan data, credential-bearing
   configuration or deployment-specific file is added.
