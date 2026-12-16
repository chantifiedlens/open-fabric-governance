# Security and data-handling rules

This document sets out the engineering rules that keep Open Fabric Governance
and its users safe. The policy for reporting vulnerabilities is in
[SECURITY.md](../../SECURITY.md).

A governance tool sees the structure of an organisation's data estate, and
later it will inspect data to find sensitive information. This repository is
public. Both facts make the rules below requirements, not recommendations.

> Most of the components that these rules govern are not built yet. The rules
> are written first so that every component is designed to follow them.

## 1. Nothing sensitive in the repository

Never commit:

| Category | Examples |
| --- | --- |
| Credentials | Passwords, tokens, API keys, client secrets, certificates, private keys, connection strings |
| Tenant-specific identifiers | Tenant IDs, workspace IDs, item IDs, application (client) IDs, capacity IDs, backend URLs, tenant domain names |
| Local and deployment state | `rayfin/.env`, `rayfin/.deployments.json`, `.env`, `.env.local`, function `local.settings.json` |
| Real metadata | Output of a scan of a real tenant or source system, exports of catalogues, real table or column inventories |
| Personal information | Names, email addresses, user principal names and other data about real people |

This applies to code, configuration, tests, fixtures, documentation, commit
messages, issues, pull requests, logs and screenshots.

How the repository helps:

- `.gitignore` excludes environment files, Rayfin deployment state, key and
  certificate files, and common scan-output locations.
- `rayfin/.env.example` contains placeholders only and is the single
  environment file that is tracked.
- Maintainers are advised to enable GitHub secret scanning and push protection
  for the repository.

These measures reduce mistakes. They do not replace checking what you commit.

**If a secret is committed:** revoke or rotate it immediately, then report it
as described in [SECURITY.md](../../SECURITY.md). Deleting it in a later commit
is not enough, because it remains in the Git history.

## 2. Synthetic data only

- Examples, tests, fixtures, demonstrations and screenshots use synthetic
  data.
- For identifiers, use the all-zero GUID
  `00000000-0000-0000-0000-000000000000`.
- For names, use obviously fictional ones such as Contoso or Fabrikam.
- Do not "anonymise" real metadata by hand and commit the result. Structure
  and naming can still identify an organisation. Write synthetic data from
  scratch.

## 3. Identities and least privilege

- **Read-only by default.** A scanning identity is granted read access to
  metadata, and nothing more. Any capability that needs write access to a
  source must be opt-in, documented and justified.
- **Documented permissions.** Each connector documents the exact permissions
  that its identity needs and what each one is used for.
- **No broad grants by the project.** The project's code and documentation do
  not ask users to grant tenant-wide administrative rights where a narrower
  permission works.
- **Know which identity acts.** External calls from a deployed Rayfin function
  use the app identity, which is currently the owner of the app item, not the
  signed-in user. Design for this explicitly.

## 4. Credentials stay server-side

- Credentials for source systems are read and used only in server-side code:
  functions and scanning workers.
- No credential, token or connection string is sent to the browser, included
  in a frontend bundle or returned by an API.
- Values with the `RAYFIN_PUBLIC_` prefix are built into the frontend. Never
  store a secret under that prefix.
- Secrets are kept in a secret store provided by the platform, not in
  configuration files or entity tables.

## 5. Personal and sensitive data

The classification engine will inspect data in order to label it. The values
that it inspects are the most sensitive thing the system touches.

- **Store findings, not values.** A classification result records that a field
  holds, for example, email addresses, with the rule that matched and a
  confidence. It does not record the values.
- **No values in logs.** Logs, error messages, telemetry and scan reports never
  contain data values from a source. Log identifiers and counts.
- **No values in responses to the frontend.** The frontend receives metadata
  and findings. It does not receive samples of sensitive data.
- **Minimise.** Read no more data than a rule needs, and do not keep it after
  the rule has run.
- **Sanitise errors.** Messages from source systems may contain data. Do not
  pass them through to users or logs unfiltered.

## 6. Access control in the app

- The app is protected by Fabric sign-in (`assetAccess: protected`). App
  content is never rendered before authentication.
- Fabric authentication stays enabled and password authentication stays
  disabled.
- Every entity has an explicit permission decorator. An entity without one is
  open to every signed-in user.
- Authorisation is enforced by server-side policies. A filter in the user
  interface is not access control.
- Raw SQL in functions bypasses entity policies. Avoid it; if it is necessary,
  authorise the caller in the function and use named parameters.
- Keep `allowedRedirectUris` limited to the app's own origins. The hosting
  origin of a deployment is supplied through `OFG_HOSTING_ORIGIN` in the
  git-ignored `rayfin/.env`. It is not written into `rayfin/rayfin.yml`,
  because anyone who deployed this repository would otherwise allow another
  deployment's origin as a sign-in redirect target.

### Access to the catalogue today

The three catalogue entities, `MetadataSource`, `CatalogAsset` and `ScanRun`,
declare `@authenticated('read')`. This replaces the original broad permission
decision in
[ADR 0002](../adr/0002-initial-metadata-entities-and-shared-catalogue-access.md);
the new boundary is recorded in
[ADR 0004](../adr/0004-authenticated-read-only-catalogue.md).

- Every signed-in user can read every catalogue record through the data API.
- Ordinary authenticated clients cannot create, update or delete catalogue
  records.
- Anonymous clients have no access. A test fails if an entity lacks its own
  permission decorator or grants access to anonymous users.
- There is no trusted scanner writer, role model or comprehensive audit trail.
- The repository permission change has not been deployed by this public
  review. An existing deployment keeps its last-applied policy until a
  maintainer applies the change through the reviewed schema workflow.

This read-only boundary reduces the immediate mutation risk, but it is not a
complete security model. Do not offer the app to an unrestricted multi-user
audience or use it with production governance data until roles, an authorised
writer and auditability exist.

### The workspace scan

The scan is the first code in this project that reads from a source. The
rules above apply to it as follows. The design is in
[ADR 0003](../adr/0003-workspace-scanning-with-functions-and-the-app-identity.md).

- **The token never leaves the function.** The token for the Power BI API is
  read from `ctx.Tokens` inside a function. It is not returned, stored or
  logged, and no function result has a field that could carry it.
- **The token is sent to Power BI hosts only**: `api.powerbi.com` and cluster
  hosts under `analysis.windows.net`, over HTTPS. Redirects are followed by
  hand and stop at any other host.
- **A scan asks for nothing optional.** Lineage, data source details,
  semantic model schema, expressions and artifact users are requested as
  `false`, explicitly.
- **The result is mapped by allowlist.** Only a workspace's ID, name and
  description and an item's ID, name, description and last modification time
  are read. E-mail addresses, access lists, expressions and connection
  details in a result are never copied. The result document is never stored,
  logged or returned to the browser.
- **Errors are sanitised.** A failed call yields its HTTP status and the
  error code of the service, when that code has a plain form. The message of
  the service is dropped.
- **Two identities.** The scanner APIs see the identity of the app. The
  catalogue is written as the signed-in person, through the data client, so
  the entity permissions apply. Raw SQL is not used.
- **Read-only.** The scan calls the read-only Admin APIs. The identity of the
  app must not be given the permission for the Admin APIs used for updates.
- **Tenant-wide reach.** The scanner APIs can return the metadata of any
  workspace in the tenant. The app submits one workspace at a time, and
  anyone who may use the app may choose which. Give access to the app with
  that in mind.
- **`ScanRun.initiatedBy`** holds the subject identifier of the person who
  started the scan. It is not an e-mail address, but it is a lasting
  pseudonymous identifier of a person: treat it as personal data.

### What a catalogue record may contain

The catalogue holds metadata about sources and assets. For every field of
every entity:

- **Never a credential**: no password, access token, client secret, key or
  connection string. `MetadataSource.sourceIdentifier` identifies a source,
  for example by a tenant or workspace identifier or a host name. It is not
  where a credential goes, and neither is `description`.
- **Never sampled data or a personal data value** from a source.
- `ScanRun.errorSummary` is a short, sanitised summary. Never store a stack
  trace or a message from a source system unfiltered: it may contain data.
- `ScanRun.initiatedBy` is an opaque user identifier or the name of a
  process. Never an email address or a display name.

The database cannot enforce these rules. The code that writes a record must.

## 7. Supply chain and CI

- Dependencies are installed from the lock file with `npm ci`, and registry
  signatures are verified in CI.
- Dependabot proposes updates. The dependency review workflow blocks pull
  requests that add dependencies with known high-severity vulnerabilities, and
  a scheduled workflow audits the production dependencies.
- CodeQL analyses the code and the workflows.
- Third-party GitHub Actions are pinned to a full commit hash.
- Workflows run with a read-only token unless a job needs more, and each
  additional permission is declared for that job only.
- Workflows are triggered by `pull_request`, so code from a fork runs without
  secrets. `pull_request_target` workflows that check out and execute pull
  request code are not allowed.
- CI does not need, and must not be given, credentials for a Fabric tenant.
- A new dependency is reviewed for its licence, its maintenance and its
  security record before it is added.

## 8. Checklist before you commit

- [ ] No credential, key, token or connection string in the change.
- [ ] No real tenant, workspace, item or application ID.
- [ ] No personal information about real people.
- [ ] No real scan output or metadata; all fixtures are synthetic.
- [ ] `git status` shows no environment file or deployment state.
- [ ] Screenshots show synthetic data only.
- [ ] New server-side code does not log data values.
- [ ] New entities have explicit permissions.
- [ ] No entity field can hold a credential, sampled data or a personal data
      value.
