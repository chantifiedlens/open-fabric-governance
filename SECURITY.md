# Security policy

Open Fabric Governance is a data governance tool. It is designed to hold
metadata about an organisation's data estate, so security problems in it can
have serious consequences. Thank you for helping to keep the project and its
users safe.

## Reporting a vulnerability

**Do not report security vulnerabilities through public GitHub issues,
discussions or pull requests.**

Report them privately with GitHub's private vulnerability reporting:

1. Open the **Security** tab of this repository.
2. Select **Report a vulnerability**.
3. Describe the problem and submit the form.

Only the maintainers can see the report. If the **Report a vulnerability**
button is not available, open a public issue that asks the maintainers for a
private contact channel and contains **no technical details**.

Please include, where you can:

- the affected file, component or version (commit hash);
- a description of the problem and its impact;
- the steps needed to reproduce it;
- any suggested fix or mitigation.

### Keep reports free of sensitive data

Even in a private report, do not include:

- passwords, tokens, keys, certificates or connection strings;
- real tenant IDs, workspace IDs, item IDs or application (client) IDs;
- personal information about real people;
- real metadata or data taken from a scan of your organisation.

Replace such values with placeholders, for example
`00000000-0000-0000-0000-000000000000`, and reproduce the problem with
synthetic data. If a secret has already been exposed, revoke or rotate it
first, then report the exposure.

### What to expect

This project is maintained by volunteers and offers no service-level
agreement. Maintainers will acknowledge a report as soon as they reasonably
can, keep you informed while it is investigated, and credit you when a fix is
published unless you ask not to be named. Please give the maintainers a
reasonable opportunity to release a fix before you disclose the problem
publicly.

## Supported versions

The project is in pre-release development and has not published a release.

| Version | Supported |
| --- | --- |
| `main` branch (latest commit) | Yes |
| Any other branch, fork or older commit | No |

Security fixes are applied to `main` only. This table will be updated when the
first release is published.

## Scope

In scope:

- source code and configuration in this repository;
- the GitHub Actions workflows in this repository;
- documentation that would lead a user into an insecure configuration.

Out of scope, to be reported to the vendor instead:

- vulnerabilities in Microsoft Fabric, Microsoft Rayfin, Microsoft Entra ID or
  other Microsoft services — see the
  [Microsoft Security Response Center](https://www.microsoft.com/msrc);
- vulnerabilities in third-party dependencies that are not caused by how this
  project uses them — report them to the dependency's maintainers.

## Rules for everyone who contributes

These rules are requirements. A contribution that breaks one of them will not
be merged, and published content that breaks one of them will be removed.

- **Never publish credentials.** No passwords, tokens, API keys, certificates,
  connection strings or other secrets in code, configuration, tests,
  documentation, issues, pull requests, logs or screenshots.
- **Never publish tenant-specific data.** No real tenant IDs, workspace IDs,
  item IDs, application IDs, capacity IDs, domain names, backend URLs or
  deployment state. `rayfin/.env`, `rayfin/.deployments.json` and every
  `.env.local` file are git-ignored and must stay that way.
- **Never publish personal information.** No names, email addresses, user
  principal names or other personal data about real people.
- **Never publish real scan output.** Metadata that describes a real data
  estate is confidential. Use synthetic data in examples, fixtures,
  demonstrations and screenshots.

If you find that any of this has been committed, treat it as a security
incident: rotate the affected credential straight away and report it privately
as described above. Removing a secret in a later commit does not remove it from
the Git history.

The engineering rules that follow from this policy are in
[docs/security/README.md](docs/security/README.md).
