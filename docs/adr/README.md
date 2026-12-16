# Architecture decision records

An architecture decision record (ADR) captures one significant decision: the
context, the decision itself and its consequences. ADRs explain *why* the
project is built the way it is, so that later contributors can understand a
decision or challenge it with full knowledge of the reasoning.

## Index

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-rayfin-universal-app-and-extensible-connectors.md) | Rayfin Universal App and an extensible connector architecture | Accepted |
| [0002](0002-initial-metadata-entities-and-shared-catalogue-access.md) | Initial metadata entities and shared catalogue access | Accepted |
| [0003](0003-workspace-scanning-with-functions-and-the-app-identity.md) | Workspace scanning with Rayfin Functions and the app identity | Accepted, a real scan is blocked |
| [0004](0004-authenticated-read-only-catalogue.md) | Authenticated read-only catalogue permissions | Accepted |

## When to write an ADR

Write an ADR when a decision:

- changes the structure of the system or the boundaries between components;
- chooses a platform, framework or storage technology;
- affects security, privacy or how credentials and data are handled;
- would be expensive to reverse.

Decisions that are still open are listed in the
[architecture overview](../architecture/overview.md#open-decisions).

## How to add an ADR

1. Copy the structure of an existing ADR into a new file named
   `NNNN-short-title.md`, using the next free number.
2. Set the status to `Proposed` and open a pull request.
3. When the pull request is merged, the status becomes `Accepted`.
4. Add the ADR to the index above.

An accepted ADR is not rewritten. To change a decision, write a new ADR that
supersedes the old one, and set the status of the old one to
`Superseded by NNNN`.

## Structure

Each ADR has these sections:

- **Status** — `Proposed`, `Accepted`, `Rejected` or `Superseded by NNNN`, and
  the date.
- **Context** — the situation and the forces that led to the decision.
- **Decision** — what was decided.
- **Alternatives considered** — the options that were not chosen, and why.
- **Consequences** — what becomes easier, what becomes harder, and which risks
  are accepted.
