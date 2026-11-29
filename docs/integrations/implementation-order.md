# Forge repository implementation order

## Recommendation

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

## Shared implementation constraints

- The repository contracts return `Promise<EvidenceItem[]>`. Keep REST
  response types and parsing in the adapters; return validated domain evidence.
- `InMemoryContextGuard` calls all three repositories with `Promise.all`.
  A rejected repository currently rejects the full assessment. Preserve this
  fail-visible behavior: a permission/API failure must not become an empty
  list, since empty evidence can yield `READY`.
- The current engine factory wires all three in-memory repositories. Test each
  Forge-backed adapter independently before changing factory wiring.
- Jira and JSM are now wired through `createVerdictEngine`; Confluence remains
  in-memory, so this is an intermediate integration state, not a
  production-ready assessment path. Both live repositories require explicit
  site configuration and fail closed without it. Keep
  `createDemoVerdictEngine` explicitly all-in-memory, and do not treat mixed
  live/demo evidence as a real assessment. Use an all-live configuration only
  after all repositories are replaced and validated.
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
- `read:confluence-content.all` for page bodies.
- These are additional to the current Jira scope.

### Required Forge APIs

- `api.asUser().requestConfluence(...)` and `route` from `@forge/api`.
- `GET /wiki/rest/api/content/search` with configured CQL and pagination.
- `GET /wiki/rest/api/content/{id}?expand=body.storage,version` for the
  selected ADR's body and version.

### Expected `EvidenceItem` mapping

Return an `ADR_CONFLICT` item only after a deterministic comparison establishes
that a current authoritative ADR conflicts with the linked work-item
requirement. Use `source: "CONFLUENCE"`, the Confluence page ID as `sourceId`,
a stable issue/page/conflict-derived ID, and a description identifying both
requirements and ADR provenance. Set `blocking: true` only for an authoritative
and unresolved conflict.

### Main risks and gate

The current Confluence repository accepts only `issueKey`; the Jira repository
returns approval evidence, not the work item's OAuth requirement. The
ContextGuard calls repositories independently, so the Confluence adapter does
not receive that Jira fact. Before implementation, agree on a trustworthy
structured source for the issue-side requirement and an explicit issue-to-ADR
relationship. An ADR search hit alone is not proof of a conflict.

Implement last because it has the most unresolved semantics, needs two
additional scopes, and requires Confluence body parsing plus a reliable
cross-source comparison. Adding the scopes before the comparison contract is
settled would increase deployment and debugging work without producing
trustworthy evidence.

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

After all three adapters pass, wire them as one all-live set and verify KAN-4
returns the expected three evidence types and the expected deterministic
assessment. Keep the all-in-memory demo wiring separate and explicit. Add
Confluence/JSM scopes only when their live adapters are ready; manifest scope
changes require a deploy and reinstall/upgrade before connected-site testing.

This ordering enables the earliest useful connected-site progress after step
1, while avoiding a misleading hybrid assessment during the Codegeist demo.
