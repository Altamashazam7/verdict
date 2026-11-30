# Verdict rules

## Assessment input

An assessment contains an issue key and a list of evidence items. Each evidence
item has an ID, type, title, source, source ID, description, and a `blocking`
flag.

Current evidence types and the demo's source mapping:

| Evidence type | Source | Example |
| --- | --- | --- |
| `ADR_CONFLICT` | Confluence | ADR-21 requires OAuth 2.1; KAN-4 references OAuth 2.0 |
| `OPEN_INCIDENT` | JSM | INC-92 remains open and is linked to the authentication platform |
| `MISSING_APPROVAL` | Jira | Security Approval workflow step is incomplete |

`blocking` is explicit evidence data. Verdict does not infer a blocking flag
from an evidence title or description.

## Status rules

Apply these rules in order:

1. **`BLOCKED`** — at least one evidence item has `blocking: true`.
2. **`NEEDS_REVIEW`** — no evidence is blocking, but one or more evidence items
   exist.
3. **`READY`** — the evidence list is empty.

The first rule that matches determines the status. Therefore, any blocking
evidence takes precedence over non-blocking evidence.

| Evidence condition | Verdict |
| --- | --- |
| One or more blocking items | `BLOCKED` |
| Evidence exists, none blocking | `NEEDS_REVIEW` |
| No evidence | `READY` |

## KAN-4 demo result

The in-memory KAN-4 fixture returns:

| Evidence ID | Type | Source | Blocking |
| --- | --- | --- | --- |
| `adr-conflict` | `ADR_CONFLICT` | Confluence | Yes |
| `open-p1-incident` | `OPEN_INCIDENT` | JSM | Yes |
| `missing-security-approval` | `MISSING_APPROVAL` | Jira | Yes |

The result is `BLOCKED`. Its decision trace records that status, the three
blocking evidence IDs, the `ANY_BLOCKING_EVIDENCE` rule, and the evaluation
time.

## Remediation mapping

The engine maps evidence types to these actions:

| Evidence type | Remediation |
| --- | --- |
| `ADR_CONFLICT` | Resolve the ADR conflict |
| `OPEN_INCIDENT` | Address the open incident |
| `MISSING_APPROVAL` | Obtain security approval |

Remediation does not itself change evidence or status. A new assessment must be
made after the underlying evidence changes.

## Important boundaries

- The current source is an in-memory fixture, not a live integration.
- KAN-4 always returns its three blocking items in the current fixture.
- Other issue keys currently return an empty evidence list, which yields
  `READY`.
- The current model does not distinguish “no evidence found” from “evidence
  could not be collected.” A production collector must represent collection
  failures explicitly rather than treating them as an empty list.
