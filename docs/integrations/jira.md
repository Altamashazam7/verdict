# Jira issue integration plan

## Purpose and current boundary

The Jira repository implements
`JiraIssueRepository.findMissingApprovalEvidence(issueKey)` and returns
`EvidenceItem[]`. Its output must contain Verdict domain objects only; Jira REST
payloads stay inside the adapter.

The current manifest already declares `read:jira-work`. The plans below assume
the repository is called from a user-context Forge function so Jira's own issue
permissions continue to apply.

## Exact Forge and REST APIs

Use the backend `@forge/api` client:

- Forge API: `api.asUser().requestJira(...)`
- Route helper: `route` from `@forge/api`
- REST endpoint: `GET /rest/api/3/issue/{issueIdOrKey}`
- Request fields: `fields=key,summary,description,status,issuelinks,<approval-field-id>`

Replace `<approval-field-id>` with the configured Jira field ID, such as
`customfield_12345`. If approval is represented as the current workflow status,
request `status` and compare the configured status ID rather than relying on a
localized status name.

There is no generic Jira REST operation that reports whether an arbitrary
workflow's “Security Approval” step is complete. A site-specific status or
custom-field mapping is required. Do not infer approval completion from the
transitions currently available to the user. If the approval is a Jira Service
Management request approval, use the JSM approval API described in
[jsm.md](./jsm.md) instead.

## Required access

- Classic scope: `read:jira-work` (already present in the current manifest).
- Jira permission: the acting user needs **Browse projects** and access under
  any issue security level for the issue.
- No external egress permission is needed for Forge's Jira product API.

The REST API also documents the granular scope `read:issue-details:jira`; prefer
the classic scope where applicable, consistent with Atlassian's Forge scope
guidance. Do not add a field-discovery endpoint or its additional scopes to the
MVP: configure the approval field/status IDs for the target site explicitly.

## Exact data required

1. Issue key and Jira issue ID.
2. Summary and description only if the approval requirement is encoded there.
3. Current workflow status ID, or the configured approval custom-field value.
4. The field/status configuration that means “Security Approval complete.”
5. Issue link data only if the approval evidence is associated through a linked
   approval issue rather than a field on the work item.

The required field ID and completion value are site-specific and must be
confirmed before implementation. Missing or unreadable configuration is an
integration error, not proof that approval is absent or complete.

## Mapping to `EvidenceItem`

Emit one item only when the configured approval requirement is incomplete.

| `EvidenceItem` field | Jira mapping |
| --- | --- |
| `id` | Stable ID derived from issue key and approval field/status, e.g. `jira:KAN-4:security-approval` |
| `type` | `MISSING_APPROVAL` |
| `title` | `Missing Security Approval` |
| `source` | `JIRA` |
| `sourceId` | Jira issue key plus the configured approval field/status identifier |
| `description` | A concise explanation of the observed incomplete value |
| `blocking` | `true` when the configured approval is required and incomplete |

Return an empty array only after a successful read establishes that approval is
complete or not required for this issue. Validate the response before mapping
it.

## Failure handling

- Check `response.ok` before parsing the body; include operation and status in a
  typed/logged error.
- Treat 401/403 as authentication, scope, or Jira permission failures. Do not
  convert them to an empty evidence result.
- Treat 404 as not found or inaccessible, not as “approval complete.”
- For 429, honor `Retry-After` with a small bounded retry count. Retry transient
  network/5xx failures with bounded backoff; surface exhaustion.
- Reject malformed or unexpected field values. Do not emit success-shaped
  evidence from a partial response.

`InMemoryContextGuard` currently uses `Promise.all`; a repository rejection
fails the complete assessment. That is safer than silently producing `READY`
from missing source data, though source-specific failure details should be
preserved for the caller.

## Caching strategy

**MVP: no cache.** Approval can change during review, and a stale empty result
could incorrectly yield `READY`. Re-read the approval state for each
assessment.

If latency later requires caching, cache only successful source reads for a
short TTL, keyed by tenant, acting user, issue key, and approval field. Never
share user-visible Jira data across users or cache errors. Invalidate on issue
updates where possible; still revalidate before any approval-sensitive action.

## MVP implementation plan

1. Confirm how the target Jira project represents the Security Approval step
   and record the stable field/status ID and completion value.
2. Implement the repository using `api.asUser().requestJira` for the issue
   endpoint and request only the required fields.
3. Parse and validate the response, map incomplete approval to one
   `MISSING_APPROVAL` item, and return no item only for a successful
   complete/not-required result.
4. Add tests for complete, incomplete, missing field, inaccessible issue, and
   malformed response cases.
5. Add only scopes actually required, then deploy and install the updated Forge
   app to apply manifest scope changes.

## References

- [Jira REST API: Get issue](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-get)
- [Jira REST API: Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/)
- [Forge requestJira](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestJira/)
- [Forge Jira scopes](https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-jira/)
