# Forge repository implementation order

## Original implementation recommendation

Implement and validate the repositories in this order:

1. **Jira issue repository**
2. **JSM repository**
3. **Confluence repository**

This sequence starts with a single-issue read using the scope the app already
has, then reuses Jira's authenticated search for incident discovery. It leaves
Confluence last because it needs additional scopes and has an unresolved
cross-source comparison requirement, not just an API integration task.

| Order | Repository | Complexity | Risk | Why this position |
| --- | --- | --- | --- | --- |
| 1 | Jira issue | Medium | Medium | Existing `read:jira-work` scope; one issue read. Approval representation is site-specific. |
| 2 | JSM | Medium-high | Medium-high | Can reuse Jira search and its existing scope; incident linking and priority semantics need configuration. |
| 3 | Confluence | High | High | Adds Confluence scopes and content parsing; current contract lacks the Jira-side facts needed to establish a conflict reliably. |

Complexity and risk assume the site-specific configuration called out in each
plan is confirmed before implementation. An unknown field, issue relationship,
or permission model increases both.

## Current implementation state

- Jira and JSM live adapters are wired through the configured live engine.
- `ConfluenceApiRepository` is implemented and tested with mocked Forge API
  responses. It receives a target `AssessmentContext` and reads ADR metadata
  from a configured Confluence content property.
- The active resolver uses the live engine only when every required Forge
  environment setting is present and valid; otherwise it preserves the demo
  engine. Connected-site validation is still required before production use.
- The two Confluence read/search scopes are declared. Apply them to an installed
  site by deploying and upgrading the app after the live path is configured.

## Shared implementation constraints

- The repository contracts return `Promise<EvidenceItem[]>`. Keep REST
  response types and parsing in the adapters; return validated domain evidence.
- `InMemoryContextGuard` calls all three repositories with `Promise.all`.
  A rejected repository currently rejects the full assessment. Preserve this
  fail-visible behavior: a permission/API failure must not become an empty
  list, since empty evidence can yield `READY`.
- The live `AssessmentContextGuard` collects the issue context first, then
  passes the same snapshot object to all three repositories before evidence
  aggregation.
- `createDemoVerdictEngine` remains explicitly all-in-memory. The configured
  live factory accepts Jira, JSM, Jira context, and Confluence adapters; do not
  treat mixed live/demo evidence as a real assessment. Use an all-live
  configuration only after tenant configuration and connected-site validation.
- Keep caching disabled for the MVP. All three source plans identify freshness
  and false-`READY` risks.

## 1. Jira issue repository

**Complexity: Medium. Risk: Medium.**

### Required scopes

- `read:jira-work` — already declared in the current `manifest.yml`.
- No new scope for the planned issue read.

### Required Forge APIs

- `api.asUser().requestJira(...)` and `route` from `@forge/api`.
- `GET /rest/api/3/issue/{issueIdOrKey}`, requesting only the required fields:
  issue key, current status, and the configured approval field if applicable.

### Expected `EvidenceItem` mapping

When the configured Security Approval is required and incomplete, return a
`MISSING_APPROVAL` item with `source: "JIRA"`, a stable ID based on the issue
and approval identifier, the issue/field as `sourceId`, a description of the
observed incomplete state, and `blocking: true`. Return no item only after a
successful read confirms approval is complete or not required.

### Main risks and gate

Jira has no generic endpoint for arbitrary workflow-step completion. Confirm
whether the target project represents approval as a status or a custom field,
and record its stable identifier and completion value. Do not infer completion
from available workflow transitions.

This is the best first implementation: it exercises Forge's user-context Jira
request and response/error handling without requiring a new scope, pagination,
or cross-source lookup. Use it to validate the adapter test pattern and
connected-site permissions before moving on.

Full details: [Jira integration plan](./jira.md).

## 2. JSM repository

**Complexity: Medium-high. Risk: Medium-high.**

### Required scopes

- `read:jira-work` for Jira issue search and fields — already declared.
- `read:servicedesk-request` only if the implementation reads customer-request
  details through the JSM request endpoint. If that endpoint is not needed,
  JQL plus Jira issue fields require no new JSM scope.

### Required Forge APIs

- `api.asUser().requestJira(...)` and `route` from `@forge/api`. JSM REST
  endpoints are reached through the Jira product client; there is no separate
  `requestJsm` method.
- `POST /rest/api/3/search/jql` to find incidents associated with the work
  item.
- Optionally, `GET /rest/servicedeskapi/request/{issueIdOrKey}` for a JSM
  customer request's request-specific details.

### Expected `EvidenceItem` mapping

Return one `OPEN_INCIDENT` item per incident that matches the configured
relationship, open-state, and blocking-priority policy. Use `source: "JSM"`,
the incident key as `sourceId`, a stable incident-derived ID, and a description
including its open status and configured service/platform association. Set
`blocking` according to the confirmed incident policy; do not assume every
open incident or every P1 label is blocking without that policy.

### Main risks and gate

Confirm the service project, incident issue type, P1 priority value, and how an
incident is linked to the Jira work item. A project match alone is not a
relationship. JSM issue types and priority names are site-specific, and
customer-request details are not available for every JSM issue.

Implement second to reuse the Jira request/authentication and error-handling
pattern established in step 1. Start with Jira search and issue fields; add the
JSM request scope only if request-specific data is actually required.

Full details: [JSM integration plan](./jsm.md).

## 3. Confluence repository

**Complexity: High. Risk: High.**

### Required scopes

- `search:confluence` for content search.
- `read:confluence-content.all` for page metadata and content properties.
- These are additional to the Jira scopes.

### Required Forge APIs

- `api.asUser().requestConfluence(...)` and `route` from `@forge/api`.
- `GET /wiki/rest/api/content/search` with configured CQL and pagination.
- `GET /wiki/rest/api/content/{id}?expand=version,space` for page metadata.
- `GET /wiki/rest/api/content/{id}/property/{propertyKey}` for structured ADR
  metadata.

### Expected `EvidenceItem` mapping

Return an `ADR_CONFLICT` item only after a deterministic comparison establishes
that a current authoritative ADR conflicts with the linked work-item
requirement. Use `source: "CONFLUENCE"`, the Confluence page ID as `sourceId`,
a stable issue/page/conflict-derived ID, and a description identifying both
requirements and ADR provenance. Set `blocking: true` only for an authoritative
and unresolved conflict.

### Current risks and gate

The adapter now receives ADR references, applicable services, and proposed
requirement values from `AssessmentContext`. ADR-ID search discovers candidate
pages only; exact metadata verification and explicit context facts establish
the comparison. The adapter supports exact equality for `enum-id` requirements
only and reads a configured content property.

The live factory still requires tenant-specific Jira context and Confluence
configuration. It has not been validated against a connected Atlassian site
and is not wired to the active Jira demo resolver. Complete connected-site
permission, metadata, pagination, and scenario testing before presenting the
live path as production-ready. ADR body parsing, retries, and caching are not
implemented.

Full details: [Confluence integration plan](./confluence.md).

## Validation and cutover sequence

For each repository, before proceeding to the next:

1. Confirm tenant-specific IDs, relationships, and state mappings.
2. Add focused adapter tests for positive evidence, no evidence, malformed
   responses, permission failures, and transient API failures.
3. Smoke-test the Forge user-context request against a connected development
   site using the intended user permissions.
4. Verify that only a successful, complete source read can return an empty
   evidence list.

Before calling the live path ready, configure and test all live adapters as one
all-live set and verify KAN-4 returns the expected three evidence types and
deterministic assessment. Keep the all-in-memory demo wiring separate and
explicit. The Confluence scopes are declared; a deploy and install upgrade are
required to apply them to a connected site.

This ordering enables the earliest useful connected-site progress after step
1, while avoiding a misleading hybrid assessment during the Codegeist demo.
