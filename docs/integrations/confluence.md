# Confluence integration plan

## Purpose and current boundary

The Confluence repository implements
`ConfluenceRepository.findArchitectureConflictEvidence(issueKey)` and returns
`EvidenceItem[]`. Its output must contain Verdict domain objects only; Confluence
content payloads stay inside the adapter.

The current repository receives only an issue key. It does not receive Jira
summary, description, or structured security requirements. Therefore it cannot
reliably prove that KAN-4's OAuth 2.0 reference conflicts with ADR-21's OAuth 2.1
requirement from the current contract alone. The MVP must establish an explicit
issue-to-ADR relationship and a source for the work item's referenced version.
Do not treat “an ADR page exists” as evidence of a conflict.

## Exact Forge and REST APIs

Use the backend `@forge/api` client:

- Forge API: `api.asUser().requestConfluence(...)`
- Route helper: `route` from `@forge/api`
- Search endpoint: `GET /wiki/rest/api/content/search`
- Query parameter: CQL in `cql`; use `limit` and `start` for pagination.
- Fetch page body when needed: `GET /wiki/rest/api/content/{id}?expand=body.storage,version`

Use a configured ADR space and an explicit linking convention. Example CQL
shape: `type = page AND space = "<ADR_SPACE_KEY>" AND text ~ "ADR-21"`. Narrow
the result to pages that are explicitly related to the input issue key; do not
scan all site content on each assessment. Search results can provide candidate
page IDs; fetch only the relevant page body and version.

## Required access

- Classic scopes:
  - `search:confluence` to search content.
  - `read:confluence-content.all` to read page bodies.
- The acting user must have permission to view each matching page and space.
- No external egress permission is needed for Forge's Confluence product API.

Atlassian documents granular Confluence scopes as an alternative, but
recommends classic scopes where available. Do not request write scopes; this
repository is read-only.

## Exact data required

1. Configured ADR space key and authoritative ADR selection policy.
2. Confluence page ID, title, version, status, and storage-format body (or a
   parsed text representation).
3. The ADR's normative requirement, such as `OAuth 2.1`.
4. An explicit relationship between the ADR, Jira issue key, and the work item's
   referenced requirement, such as `OAuth 2.0`.
5. A deterministic rule for duplicate, superseded, or archived ADR pages.

The present repository contract accepts only `issueKey`, while the current
Jira repository returns approval evidence rather than issue requirement facts.
Before claiming cross-document conflict detection, provide a trustworthy
source for the issue's referenced requirement. For the MVP, this can be an
explicitly maintained relation/structured assertion; a later design can
introduce an assessment-level comparison stage. Avoid an opaque or
keyword-only inference.

## Mapping to `EvidenceItem`

Emit an item only when the selected, current ADR and linked work-item
requirement establish a conflict.

| `EvidenceItem` field | Confluence mapping |
| --- | --- |
| `id` | Stable ID derived from issue key, ADR page ID, and conflict type |
| `type` | `ADR_CONFLICT` |
| `title` | `ADR Conflict` |
| `source` | `CONFLUENCE` |
| `sourceId` | Confluence content/page ID |
| `description` | State the authoritative ADR requirement and the conflicting work-item reference |
| `blocking` | `true` when the selected ADR is authoritative/current and the conflict is unresolved |

Include enough provenance in the description or trace to identify the ADR title
and version. Return an empty array only after a successful search and comparison
finds no conflict.

## Failure handling

- Check HTTP status before parsing. A 401/403 is an auth, scope, or content
  permission failure, not “no ADR conflict.”
- Treat search pagination failure, missing page body, unsupported body shape,
  or ambiguous ADR selection as errors; do not select an arbitrary page.
- For 429, honor `Retry-After` with bounded retries. Use bounded backoff for
  transient network/5xx failures and surface exhaustion.
- Validate the content response and extracted requirement before creating an
  `EvidenceItem`.
- The current `Promise.all` aggregation fails the full assessment if this
  repository rejects. Preserve that fail-visible behavior instead of returning
  empty evidence on access or parsing errors.

## Caching strategy

**MVP: no cache.** ADR pages can be superseded or edited, and a cached
non-conflict could hide a new policy. Fetch the candidate page and current
version for each assessment.

If latency later requires caching, use a short TTL keyed by tenant, acting
user, issue key, page ID, and page version. Cache only successful reads, never
cache a failed search as “no conflict,” and invalidate when relevant Confluence
content changes. Re-evaluate the issue-side requirement on each assessment.

## MVP implementation plan

1. Agree on the authoritative ADR space, current-page selection, and issue
   linking convention.
2. Resolve how the Jira-side OAuth requirement reaches the comparison; the
   current Confluence repository contract does not carry that fact.
3. Use CQL to find linked ADR candidates, paginate, and fetch the selected
   page's `body.storage` and version.
4. Perform a deterministic comparison of structured requirements; map only a
   confirmed unresolved mismatch to `ADR_CONFLICT`.
5. Test current/superseded pages, no match, duplicate candidates, OAuth
   version mismatch, permissions, pagination, and malformed content.
6. Add the read/search scopes only, then deploy and install the Forge app to
   apply manifest scope changes.

## References

- [Confluence REST API: Content search](https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-content/)
- [Confluence REST API: Content](https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-content/)
- [Forge Confluence scopes](https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-confluence/)
- [Forge permissions and scopes](https://developer.atlassian.com/platform/forge/manifest-reference/permissions/)
