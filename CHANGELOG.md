# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Rayfin Universal App scaffold generated with the Rayfin CLI 2.1.0 (`blankapp`
  template), with `packages/frontend`, `packages/data`, `packages/shared` and
  `rayfin/`.
- Rayfin configuration for Fabric authentication, the app-managed data service
  with the `mssql` dialect, and protected static hosting.
- Application shell for Open Fabric Governance with navigation for Overview,
  Data Estate, Connections, Scans, Classification, Data Quality, Lineage,
  Governance and Administration. Areas that are not built yet are marked as
  planned and explain what they are intended to do.
- Project documentation: README, contribution guide, Contributor Covenant 2.1
  code of conduct, security policy, roadmap and this changelog.
- Proposed architecture overview and architecture decision record 0001.
- Development, security and connector guidance under `docs/`.
- GitHub Actions workflows for continuous integration, dependency review and
  CodeQL analysis, plus Dependabot configuration.
- Issue templates and a pull request template.
- Project rules for AI coding agents in `.github/copilot-instructions.md`.
- `rayfin/.env.example` with placeholder values, and stricter `.gitignore`
  rules for environment files, deployment state, credentials and scan output.
- First deployment to a maintainer test workspace in Microsoft Fabric, with
  Fabric authentication, a provisioned SQL database for the data service, and
  protected static hosting.
- Deployment guidance and troubleshooting in the development guide, including
  how to find the service error code behind a failed runtime settings update
  and what to do when a trial capacity has reached its SQL database limit
  (`SqlDatabasePerCapacityLimitReached`).
- Initial metadata entities in the app database: `MetadataSource`,
  `CatalogAsset` and `ScanRun`, with relationships from assets and scan runs
  to their source, a maximum length on every text field, and an explicit
  permission for signed-in users on every entity. Deployed to the maintainer
  test workspace.
- Record contracts for the three entities in `packages/shared`, with a
  compile-time check that keeps them in step with the entities.
- A data-access layer in the frontend (`packages/frontend/src/data`) that
  creates, reads, updates and deletes the three entities through Rayfin's
  typed data API, validates input, reads lists page by page up to a ceiling,
  and reports failures with messages that are safe to show.
- Connections, Data Estate and Scans now list the records in the app database,
  with loading, empty and error states, and a refresh control. Data Estate
  shows counts by type and narrows the list to one source. The areas are
  marked as in progress: they do not add or change records, and no scanner
  fills the catalogue.
- A development-only end-to-end check of the data layer against a deployed
  backend (`packages/frontend/src/dev/persistence-check.ts`), which works with
  synthetic records and removes them.
- Schema checks for the data package, run by `npm test`.
- Architecture decision record 0002 on the initial metadata entities and on
  shared access to the catalogue.
- Server-side functions in a new package, `packages/functions`, through the
  Rayfin `functions` capability pack, with application authentication.
  Deployed to the maintainer test workspace.
- A scanner for one Microsoft Fabric workspace
  (`packages/functions/src/fabric-scanner`), built on Microsoft's metadata
  scanning APIs. Three functions start a scan, check it and store its result.
  The scan asks for metadata only and keeps only what an allowlist names. A
  repeated scan updates the stored assets instead of adding them again.
  **It has not completed a scan of a real workspace:** see Known issues.
- `ScanRun` has two new optional fields, `providerScanId` and
  `providerStatus`, so that a scan can be continued from its record.
- Scans has a **Scan workspace** action with a workspace ID input. It shows a
  scan as submitted, running, storing, completed or failed, asks for its state
  every 30 seconds, and can continue a scan that is still open.
- Tests for the functions package, and linting for it.
- Architecture decision record 0003 on scanning with Rayfin Functions and the
  app identity.
- Public-release security and privacy review guidance, a GitHub publishing
  checklist, and cross-links to the current project status, deployment,
  security, architecture and validation documentation.

### Known issues

- A workspace scan cannot run in a deployed app. Fabric refuses every scan
  request with `GenericConnectionCustomAudienceRequiresItemIdentity`: it gives
  an app a token for the Power BI Admin APIs only when the app item runs
  under its own identity, and a Fabric app runs as its owner. The app reports
  this as a plain message. See ADR 0003.

### Changed

- The Rayfin `data-modeling` capability pack is applied. Its starter entity
  is replaced by the project's entities.
- `npm test` runs the schema checks of the data package and the tests of the
  functions package before the frontend unit tests. `npm run lint` covers the
  functions package too.
- The Rayfin `functions` capability pack is applied. It replaced
  `packages/frontend/src/lib/rayfin-client.ts` with its own version, which
  adds the typed functions client, and added a contract check
  (`npm run validate:functions`) to the build and the type check.
- A failure of the data service that came with an HTTP status is no longer
  described as "could not be reached".
- The Overview page, the navigation and the roadmap show Data Estate,
  Connections and Scans as in progress, and Phase 1 as started.
- The hosting origin of a deployment is read from `OFG_HOSTING_ORIGIN` in the
  git-ignored `rayfin/.env`, so that `rayfin/rayfin.yml` holds no
  deployment-specific address.
- `rayfin/rayfin.yml` now declares the storage and functions services
  explicitly as disabled.
- Licensed the project under the Apache License 2.0. The MIT notice of the
  Rayfin template is kept in `THIRD_PARTY_NOTICES.md`.
- Replaced the template's welcome page, icon and Microsoft-specific community
  files with project-specific versions.
- Expanded local ignore rules for package-manager credentials, diagnostic
  exports, local databases and common private-key filenames, and added
  Function-contract validation as an explicit CI step.
- Pinned the checked-in Rayfin MCP invocation to the verified `2.1.0`
  package version and restricted catalogue entities to authenticated read
  access until an administrative write model is designed.

### Security

- Removed unrestricted authenticated create, update and delete permission
  from the three catalogue entities. The data permission now allows signed-in
  reads only; scanner and other writes are intentionally denied until a
  server-enforced writer or role policy is introduced.

### Removed

- The template's welcome page and its tests, and the `framer-motion`
  dependency that only the welcome page used.
