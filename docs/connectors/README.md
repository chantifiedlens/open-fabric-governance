# Scanner connectors

> **Status: planned, with one scanner started.** The connector contract has
> not been defined. A first scanner for one Microsoft Fabric workspace exists
> in `packages/functions/src/fabric-scanner`; it is not yet behind a contract,
> and it has not completed a real scan. See
> [ADR 0003](../adr/0003-workspace-scanning-with-functions-and-the-app-identity.md).
> This document records the principles that connectors will follow, so that
> proposals can be discussed on a common basis. The contract itself is
> planned for Phase 1 of the [roadmap](../../ROADMAP.md).

## What a scanner connector is

A scanner connector is the component that knows one source platform. It
connects to that platform with a read-only identity, reads metadata, and
returns it in the project's canonical metadata model.

Connectors are how Open Fabric Governance is meant to grow from Microsoft
Fabric to a data estate that spans several platforms. Each source is a
separate, self-contained contribution.

### Scanner connectors and Rayfin connectors

The Rayfin framework also has a feature called connectors. They are different
things:

| | Scanner connector | Rayfin connector |
| --- | --- | --- |
| Part of | This project (planned) | The Rayfin framework |
| Purpose | Read **metadata** from a source platform and map it to the canonical model | Give the app typed access to **existing Fabric data** |
| Runs in | Asynchronous scanning workers | The Fabric App |
| Configured with | To be defined | `npx rayfin connector add` and `rayfin/rayfin.yml` |

No Rayfin connector is configured in this project either. One may be used
later so that the app can read scan history from a Fabric Lakehouse.

## Place in the architecture

```mermaid
flowchart LR
    worker["Scanning worker"] --> contract{{"Connector contract"}}
    contract --> c1["Microsoft Fabric connector<br/>Phase 1"]
    contract --> c2["External source connectors<br/>Phase 3"]
    c1 --> s1[("Fabric workspaces and items")]
    c2 --> s2[("External source systems")]
    worker --> model["Canonical metadata model"]
```

The worker and the rest of the core depend on the connector contract and on
the canonical model. They do not depend on any particular connector. See the
[architecture overview](../architecture/overview.md), which is a proposal.

## Principles

1. **Read-only by default.** A connector reads metadata and never changes the
   source system. It requests the least privilege that works.
2. **Credentials stay server-side.** A connector receives its credentials from
   the worker at run time. It never writes them to a log, returns them, or
   expects them in the repository.
3. **One canonical model.** A connector maps source concepts to the canonical
   metadata model. Source-specific details that the model cannot express are
   raised as a proposal to extend the model, not added on the side.
4. **Independent packages.** A connector is its own package with its own
   dependencies and tests. The frontend and the core build and run without it.
5. **No personal data in output.** A connector returns metadata. It does not
   return or log data values from the source.
6. **Testable without the source.** A connector includes synthetic fixtures
   and mocks, so that its tests run in CI without a tenant, a database or
   credentials.
7. **Documented permissions.** A connector documents each permission that its
   identity needs and what it is used for.
8. **Well behaved.** A connector pages through large results, respects
   throttling, reports partial failure clearly, and can resume or safely
   repeat a scan.

## What the contract is expected to cover

These are expectations for the design work in Phase 1, not a specification:

- how a connector declares which source it supports and which configuration
  it needs;
- how a connection is validated before a scan;
- how metadata is discovered and returned, in pages, in the canonical model;
- how progress, warnings and errors are reported;
- how a connector states the permissions it requires.

## Proposing a connector

1. Check the [roadmap](../../ROADMAP.md). External source connectors are
   planned for Phase 3, after the contract has been proven with the Microsoft
   Fabric connector.
2. Open an issue with the connector proposal template. Describe the source,
   the metadata that is available, and the read-only permissions that would be
   needed.
3. Do not include credentials, real identifiers or real metadata in the
   proposal.

Early proposals are welcome. They help to shape the contract, even though
implementation has to wait for it.

## Related documents

- [Contribution guide: connector contribution principles](../../CONTRIBUTING.md#connector-contribution-principles)
- [Security and data-handling rules](../security/README.md)
- [ADR 0001](../adr/0001-rayfin-universal-app-and-extensible-connectors.md)
