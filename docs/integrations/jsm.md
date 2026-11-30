# Jira Service Management integration plan

## Purpose and current boundary

The live JSM repository implements the existing `JsmRepository` contract and
accepts the shared `AssessmentContext` snapshot. It uses the issue key from
that snapshot for incident search and returns Verdict `EvidenceItem` objects.
The demo path continues to accept an issue key and uses its in-memory fixture
repository.

Jira Service Management Cloud APIs are called through Forge's Jira product
client. There is no separate `requestJsm` method in `@forge/api`.

## Exact Forge and REST APIs

Use the backend `@forge/api` client:

- Forge API: `api.asUser().requestJira(...)`
- Route helper: `route` from `@forge/api`
- Find linked incident candidates:
  `POST /rest/api/3/search/jql`
- Fetch Jira fields for each candidate, if required:
  `GET /rest/api/3/issue/{issueIdOrKey}?fields=key,summary,description,issuetype,status,priority,issuelinks,labels,components`
- Fetch JSM customer-request details when the candidate is a customer request:
  `GET /rest/servicedeskapi/request/{issueIdOrKey}`

Use JQL based on the site's service project and issue-link convention. Example
shape:

```text
project = "<JSM_PROJECT_KEY>"
AND issue in linkedIssues("KAN-4")
AND issuetype = "<INCIDENT_ISSUE_TYPE>"
AND statusCategory != Done
```

The project key, incident issue type, and meaning of “linked” are
site-specific. If incidents are related by a service, component, label, or
custom field instead of an issue link, replace the `linkedIssues` clause with
that configured relationship. The JQL search endpoint returns Jira issues; use
the JSM request endpoint only when the incident is actually a JSM customer
request. Do not assume every JSM project issue is a customer request.

## Required access

- `read:jira-work` for Jira JQL search and issue fields (already present in the
  current manifest).
- Classic JSM scope `read:servicedesk-request` when reading customer-request
  details.
- The acting user needs **Browse projects**, issue-level security access, and
  permission to access the relevant service desk/request.
- No external egress permission is needed for Forge's Jira/JSM product APIs.

For granular JSM scopes, the request API documents
`read:request:jira-service-management` (and, for some request operations,
`read:user:jira`). Prefer the classic `read:servicedesk-request` scope where
available, and confirm the exact operation's scope before adding permissions.
No JSM write scope is needed.

## Exact data required

1. Relationship from the input Jira issue to a JSM incident.
2. Incident key, summary, and issue type.
3. Current status/status category and priority.
4. Service, component, or configured field that identifies the authentication
   platform.
5. For customer requests, JSM request status and request type where Jira issue
   fields do not provide the required state.
6. Configured values that mean “open,” blocking priority, review priority, and
   applicable service/component.

Priority selectors may use stable numeric IDs or exact priority names.
Incident issue types and component IDs are site-specific and must be configured.

## Mapping to `EvidenceItem`

Emit one item per qualifying open incident.

| `EvidenceItem` field | JSM mapping |
| --- | --- |
| `id` | Stable ID derived from incident issue key, e.g. `jsm:open-incident:INC-92` |
| `type` | `OPEN_INCIDENT` |
| `title` | `Open <priority> Incident` when a priority name is available |
| `source` | `JSM` |
| `sourceId` | Incident issue key, such as `INC-92` |
| `description` | State that the incident is open and identify its configured service/platform association |
| `blocking` | `true` for a configured blocking priority; `false` for a configured review priority |

Configured review priorities such as P2 are returned as non-blocking evidence,
so the assessment becomes `NEEDS_REVIEW` rather than silently treating that
open incident as no evidence.

Filter out resolved/closed incidents. Do not treat an issue as linked merely
because it is in the same project.

## Failure handling

- Check every response status before parsing. A 401/403 means authentication,
  scope, project permission, or service-desk access failed; it is not an empty
  incident search.
- Treat an invalid JQL query, missing relationship fields, incomplete
  pagination, or malformed priority/status as an error.
- A 404 from the request-detail endpoint may mean the issue is not a JSM
  customer request or is inaccessible. Use Jira issue data only when the
  configured source model allows it; otherwise surface the mismatch.
- The current adapter does not retry 429, network, or 5xx failures; each failed
  request rejects evidence collection.
- The current `Promise.all` guard fails the complete assessment on any source
  error. Do not return an empty list after a failed request because the engine
  interprets no evidence as `READY`.

## Caching strategy

**MVP: no cache.** Open incident state and priority can change quickly, and a
stale empty result can incorrectly produce `READY`.

If caching is later required, use a short TTL keyed by tenant, acting user,
issue key, and incident key; never share permission-filtered results across
users. Cache successful positive records only, do not cache failed searches or
empty results, and invalidate on issue updates/incident transitions where
available. Revalidate before any approval-sensitive decision.

## MVP implementation plan

1. Confirm the JSM project, incident issue type, P1 priority value, and explicit
   relation between KAN-4 work and its incident.
2. Query linked candidates through the Jira Search API
   `/rest/api/3/search/jql` with a bounded page size and only required fields.
3. For customer requests, read JSM request detail through
   `/rest/servicedeskapi/request/{issueIdOrKey}`; otherwise use Jira issue
   status/priority fields for the configured JSM issue type.
4. Map only open qualifying incidents to `OPEN_INCIDENT`; validate the response
   and preserve the incident key as source provenance.
5. Test linked/unlinked, open/resolved, P1/non-P1, pagination, permissions, and
   malformed data cases.
6. Add `read:servicedesk-request` only if the customer-request endpoint is used,
   then deploy and install the Forge app to apply manifest scope changes.

## References

- [Jira REST API: Issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/)
- [Jira REST API: Get issue](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-get)
- [JSM REST API: Requests and approvals](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/)
- [Forge JSM scopes](https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-jsm/)
- [Forge requestJira](https://developer.atlassian.com/platform/forge/runtime-reference/product-fetch-api/)
