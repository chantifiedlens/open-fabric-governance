# Security Model and Current Boundaries

> **Important:** Open Fabric Governance is an early-stage proof of concept. Its current authorization model is not suitable for unrestricted multi-user or production use.

## Authentication and authorization are different

The application uses Fabric/Rayfin authentication to establish an authenticated user context. Authentication alone does not provide suitable authorization boundaries for a governance catalogue.

The current repository applies `@authenticated('read')` to all three
catalogue entities. Authenticated users can read records, but the data
permission does not grant create, update or delete. This repository change has
not been deployed by the publication review; an already-deployed environment
continues to use its last-applied policy until a maintainer completes a
reviewed Rayfin schema update.

The current implementation does not provide:

- Role-based access control for catalogue users, source owners, stewards or administrators.
- A trusted server-side writer role for scanner or administration operations.
- Record ownership or source-level access restrictions.
- Tenant/organisation isolation within the data model.
- A comprehensive, tamper-resistant audit trail for data changes.
- A production-grade approval or governance workflow.

Treat read-only permissions as a safe interim boundary, not a complete
authorization design. The project remains unsuitable for unrestricted
multi-user or production use.

## Data handling guidance

Until an appropriate authorization and data-protection model has been implemented and tested:

- Use a disposable development workspace and synthetic or non-sensitive metadata only.
- Do not connect the prototype to production workspaces or sensitive data estates.
- Do not store credentials, access tokens, client secrets, private keys or connection strings in source control, documentation, issue reports or screenshots.
- Do not assume that metadata is harmless. Asset names, descriptions, locations, ownership details and classification labels can reveal sensitive organisational information.
- Restrict access to the test app to trusted developers and testers.
- Review the data service endpoint used by local development; the local frontend may use the deployed database when Rayfin authentication and environment configuration are present.

## Function and API boundary

The workspace scanner is designed to call provider APIs from server-side Functions rather than directly from browser code. The implemented Functions are:

- `startWorkspaceScan`
- `checkWorkspaceScan`
- `retrieveWorkspaceScan`

The Functions are designed to use the authenticated caller's data client for data access. This architectural separation is useful, but it does not by itself prove that the correct users can invoke each operation or that the provider API permissions are sufficiently restricted.

The current scanner invocation is blocked before Function code executes. Fabric returns `GenericConnectionCustomAudienceRequiresItemIdentity` because the configured custom audience requires the item to use its own identity. A working live scan has not been demonstrated. Do not interpret deployed Function code or passing unit tests as proof of a functioning or secure live integration.

Any future scanner implementation must explicitly document:

- The identity used for the provider API call.
- The exact API audience and scopes/permissions requested.
- Which workspaces and asset types the identity can see.
- Whether access is limited to the caller, a workspace, or the tenant.
- How access is revoked and how failures are handled.

## Minimum work before broader use

Before using this project with real organisational metadata or a wider audience, design, implement and test at least the following:

1. **Role model:** define roles and permitted actions for administrators, source owners, stewards, readers and other required personas.
2. **Server-side authorization:** enforce authorization at the data and Function boundaries. Hiding buttons in the frontend is not an access-control mechanism.
3. **Source and record boundaries:** ensure users can only access the sources and records they are authorised to see. Add tenant/organisation isolation if the service will be shared across organisations.
4. **Auditability:** record who performed important operations, when they occurred and what changed, with appropriate protection against alteration.
5. **Credential management:** use supported identity and secret-management mechanisms; never embed credentials in the frontend or commit them to the repository.
6. **Least privilege:** request only the provider API permissions needed for the specific discovery scenario and test the effective visibility of the resulting identity.
7. **Operational controls:** define retention, deletion, backup, monitoring, incident response and recovery expectations.
8. **Security testing:** test direct API calls, cross-user access, privilege escalation, invalid identifiers, input validation and failure paths—not only the visible UI.

## Repository and disclosure hygiene

The repository should contain example configuration and documentation, not populated local configuration or live deployment state. Keep local environment files, deployment registries, credentials, keys and tokens out of Git. Review staged changes before every commit and enable GitHub secret scanning and push protection where available.

For vulnerability reporting instructions, see the repository's root-level `SECURITY.md`. Do not publish real tenant identifiers, private workspace names, access tokens, screenshots containing customer metadata or unredacted deployment logs in issues.

## Product positioning

Open Fabric Governance is an independent proof of concept. It is not Microsoft Purview, does not replace Microsoft Purview, and does not inherit Purview's security, compliance, classification, lineage or governance capabilities. Any similarity in terminology describes an area of exploration, not feature parity or Microsoft endorsement.
