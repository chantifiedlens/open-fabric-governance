# GitHub Publishing Checklist

Use this checklist after the maintainer has initialised Git locally, reviewed
the first commit and created the GitHub repository. It intentionally separates
settings represented by repository files from settings that must be enabled in
GitHub.

## Repository-controlled configuration

The initial commit should include:

- `.github/workflows/ci.yml`, which installs from the lockfile, verifies
  registry signatures, validates the Function contract, type-checks, lints,
  tests and builds on Node.js 22 and 24.
- `.github/workflows/codeql.yml`, which analyses TypeScript and GitHub Actions.
- `.github/workflows/dependency-review.yml`, which blocks pull requests that
  introduce high-severity vulnerable dependencies.
- `.github/workflows/dependency-audit.yml`, which audits production
  dependencies on relevant pushes, on a schedule and on manual dispatch.
- `.github/dependabot.yml`, with npm and GitHub Actions updates and grouped
  Rayfin dependencies.
- issue forms, the pull request template, `SECURITY.md`, `LICENSE`,
  `CODE_OF_CONDUCT.md` and `THIRD_PARTY_NOTICES.md`.

Confirm the repository's first push does not include ignored local
configuration, Rayfin deployment state, generated output, dependencies or
credentials. Review the prepared
[public release security review](PUBLIC_RELEASE_SECURITY_REVIEW.md) before
publishing.

## Manual repository settings

1. Use `main` as the default branch.
2. Add a short public description such as: "An independent open-source data
   governance proof of concept for Microsoft Fabric."
3. Add appropriate topics, including `microsoft-fabric`, `data-governance`,
   `open-source` and `typescript`.
4. Confirm that GitHub displays the Apache License 2.0.
5. Enable Issues and the repository's chosen discussion features. Keep
   blank issues disabled unless the project later adopts another template.
6. Verify the website field, social preview and other public metadata do not
   identify a maintainer's deployment or tenant.

## Branch protection or repository rules

Configure the `main` ruleset before accepting external contributions:

- Require pull requests and at least one approving review.
- Dismiss stale approvals when new commits are pushed.
- Require conversation resolution.
- Prevent direct pushes and force pushes.
- Require status checks to pass. Select the check names actually produced by
  the first successful Actions runs rather than guessing, and cover both CI
  Node.js matrix jobs, CodeQL, Dependency review and the production dependency
  audit as appropriate.
- Apply the rule to administrators if the project wants the protection to be
  consistent for every contributor.

## Security and dependency settings

Where the repository's GitHub plan makes them available:

- Enable secret scanning and push protection.
- Enable Dependabot alerts and version updates.
- Enable grouped security updates, after verifying the policy for dependency
  changes.
- Enable private vulnerability reporting.
- Enable code scanning default setup only if it will not duplicate the checked-in
  CodeQL workflow; prefer one active CodeQL configuration.
- Require or review the dependency graph and dependency-review results.
- Keep Actions workflow permissions read-only by default and review any
  workflow that later requests write permissions.

The repository files cannot enable private vulnerability reporting, branch
protection or organisation-level security policies. A maintainer must do that
in GitHub after creation.

## Verify the first Actions run

After the first push:

1. Confirm the CI workflow runs on Node.js 22 and 24 and that each expected
   command executes.
2. Confirm CodeQL completes for TypeScript and GitHub Actions.
3. Confirm the dependency audit runs successfully and investigate its result
   rather than disabling the check.
4. Open a test pull request with no sensitive content and confirm dependency
   review runs.
5. Confirm the job names used by branch protection match the completed checks.
6. Review the GitHub security overview before inviting production data or
   wider testing.

## Release publication

Do not publish a release merely because the app builds. Before the first
release, re-run the documented validation, repeat the public-release security
review, confirm that the scanner limitation and authorization boundary are
still described accurately, and choose supported versions in `SECURITY.md`.
