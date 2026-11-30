# Confluence integration

## Purpose and current boundary

`ConfluenceApiRepository` implements the existing
`ConfluenceRepository` contract and requires a target `AssessmentContext` for
live evaluation. It resolves content IDs, supported canonical page URLs, and
ADR IDs, reads structured ADR metadata from a Confluence content property, and
compares it with the context's proposed requirements. Confluence payloads stay
inside the adapter; results are Verdict `EvidenceItem` objects.

The resolver selects the live engine only when all required Forge environment
settings are present and valid. If settings are missing, the all-in-memory
demo engine remains the runtime path and the UI identifies the result as
**DEMO MODE**.

The live adapter supports exact equality for `enum-id` requirements only.
Search results discover candidate pages; exact ADR property metadata and the
explicit context relationship determine whether a page can be evaluated.

## Exact Forge and REST APIs

Use the backend `@forge/api` client:

- Forge API: `api.asUser().requestConfluence(...)`
- Route helper: `route` from `@forge/api`
- Search endpoint: `GET /wiki/rest/api/content/search`
- Query parameter: CQL in `cql`; use `limit` and `start` for pagination.
- Fetch page metadata: `GET /wiki/rest/api/content/{id}?expand=version,space`
- Fetch the configured content property:
  `GET /wiki/rest/api/content/{id}/property/{propertyKey}`

The live repository requires `adrSpaceKey` and `metadataPropertyKey`
configuration. ADR ID lookup uses title-based CQL within that configured space,
then verifies the exact ADR ID in the retrieved content property. Direct
content ID and canonical URL references bypass search.

## Required access

- Classic scopes:
  - `search:confluence` to search content.
  - `read:confluence-content.all` to read page metadata and content properties.
- The acting user must have permission to view each matching page and space.
- No external egress permission is needed for Forge's Confluence product API.

Atlassian documents granular Confluence scopes as an alternative, but
recommends classic scopes where available. Do not request write scopes; this
repository is read-only.

## ADR content property

The configured property value follows this validated shape:

```json
{
  "schemaVersion": 1,
  "adrId": "ADR-21",
  "decisionState": "accepted",
  "isCurrent": true,
  "applicableServices": [
    { "id": "payments-api", "kind": "service" }
  ],
  "requirements": [
    {
      "key": "oauth.protocol",
      "operator": "equals",
      "valueType": "enum-id",
      "requiredValue": "2.1"
    }
  ]
}
```

Only a current Confluence page with `decisionState: "accepted"` and
`isCurrent: true` participates in comparison. The issue's ADR references,
service/system identifiers, and normalized proposed values come from the
validated `AssessmentContext`, not Confluence search or free-form Jira prose.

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
and version. Return an empty array only after all referenced pages and
applicable requirements have been successfully evaluated without a mismatch.

## Failure handling

- Check HTTP status before parsing. A 401/403 is an auth, scope, or content
  permission failure, not “no ADR conflict.”
- Treat search pagination failure, missing or malformed metadata, inaccessible
  pages, or ambiguous current ADR selection as errors; do not select an
  arbitrary page.
- The current adapter does not retry 429, network, or 5xx failures; each failed
  request rejects evidence collection.
- Validate the content property and extracted requirement before creating an
  `EvidenceItem`.
- The current `Promise.all` aggregation fails the full assessment if this
  repository rejects. Preserve that fail-visible behavior instead of returning
  empty evidence on access or parsing errors.

## Caching strategy

**Current implementation: no cache.** ADR pages can be superseded or edited, and a cached
non-conflict could hide a new policy. Fetch the candidate page and current
version for each assessment.

If latency later requires caching, use a short TTL keyed by tenant, acting
user, issue key, page ID, and page version. Cache only successful reads, never
cache a failed search as “no conflict,” and invalidate when relevant Confluence
content changes. Re-evaluate the issue-side requirement on each assessment.

## Current implementation boundary

- Uses the configured space and property key; no ADR space or property key is
  hard-coded.
- Resolves direct page references and searches paginated CQL candidates for ADR
  IDs, verifying the exact ID in the metadata property.
- Compares normalized enum IDs using exact equality and emits blocking
  `ADR_CONFLICT` evidence for a mismatch.
- Fails visibly for failed context collection, malformed metadata/API
  responses, inaccessible or unresolved pages, and ambiguous current ADRs.
- Keeps the in-memory demo repository and demo engine unchanged. The live
  factory requires explicit configuration and is not wired to the active Jira
  demo resolver.
- Does not retry rate-limited/transient API requests or cache results.

## References

- [Confluence REST API: Content search](https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-content/)
- [Confluence REST API: Content](https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-content/)
- [Forge Confluence scopes](https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-confluence/)
- [Forge permissions and scopes](https://developer.atlassian.com/platform/forge/manifest-reference/permissions/)
