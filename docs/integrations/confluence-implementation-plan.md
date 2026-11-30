# Live Confluence repository: implementation and limitations

## Purpose

The live `ConfluenceApiRepository` is implemented as a read-only adapter for
the existing `ConfluenceRepository` contract. It requires a target
`AssessmentContext` and emits blocking `ADR_CONFLICT` evidence only after
successful, structured comparison.

The adapter preserves fail-visible behavior: an API, permission, context,
metadata, or resolution error rejects evidence collection instead of becoming
an empty result that the VerdictEngine could interpret as `READY`. This
document records the implemented behavior and remaining deployment boundary.

## Current integration boundary

`ConfluenceRepository` retains its existing contract. The live adapter accepts
the target `AssessmentContext`; the in-memory demo repository continues to
support the existing demo path. `AssessmentContextGuard` collects Jira context
then passes that same target snapshot to the Jira, Confluence, and JSM
repositories.

That context supplies the explicit ADR references, applicable services, and
typed proposed requirement values. The adapter does not infer requirements
from descriptions, labels, or free-form prose. The resolver selects the live
engine when all required Forge environment settings are present; missing
settings preserve the in-memory demo path.

## Required Confluence APIs

Use `@forge/api` from a backend resolver context:

- `api.asUser().requestConfluence(...)`
- `route` from `@forge/api`

The implementation should prefer `asUser()` so the acting user's Confluence
view permissions remain an authorization boundary. The repository must never
turn a user-permission omission into "no conflict."

### Discovery

ADR-ID references use the Confluence v1 content search endpoint:

- `GET /wiki/rest/api/content/search`
- CQL parameter: `cql`
- Pagination parameters: `start` and `limit`

Discovery is limited to the configured ADR space. The adapter uses title
matching to find candidates; it then verifies the exact ADR ID in the
configured content property. Search results are never evidence by themselves:

- `type = page AND space = "<ADR_SPACE_KEY>" AND title ~ "<ADR_ID>"`

Direct content-ID and supported canonical-URL references skip search. The
complete paginated result is required; incomplete search rejects collection.

The search response must be fully paginated. A partial or unvalidated search
result is a collection failure.

### Page selection

For each resolved content ID, the adapter requests:

- `GET /wiki/rest/api/content/{id}?expand=version,space`
- `GET /wiki/rest/api/content/{id}/property/{propertyKey}`

The page response supplies:

- page title;
- stable Confluence content ID;
- page version;
- page status and ADR space key.

Use the page version in evidence provenance. Do not use an arbitrary search
summary as the authoritative ADR revision. Page body parsing and labels are
not part of the current implementation.

### Structured metadata

The configured property value is strictly validated. It contains
`schemaVersion: 1`, `adrId`, `decisionState`, `isCurrent`,
`applicableServices`, and `requirements`. Each requirement currently supports
only `operator: "equals"` and `valueType: "enum-id"`; requirement keys must be
unique. The live integration guide documents the complete property example.

### Required scopes

The live adapter requires classic Confluence scopes:

- `search:confluence`
- `read:confluence-content.all`

These scopes are additional to the existing `read:jira-work` scope. No Confluence
write scopes are needed. The scopes are declared in `manifest.yml`; a deploy
and install upgrade are required before using the live API against a site.

## Metadata currently read and validated

The adapter reads the page identity and revision from the content API, the ADR
relationship and proposed values from `AssessmentContext`, and the following
typed fields from the configured content property:

| Metadata field | Required form | Purpose |
| --- | --- | --- |
| `adrId` | Stable non-empty identifier, for example `ADR-21` | Verified against the explicit ADR-ID reference |
| `decisionState` | `accepted`, `draft`, `rejected`, `archived`, or `superseded` | Determines whether the ADR is eligible for comparison |
| `isCurrent` | Boolean supplied by the property | Prevents explicitly non-current decisions from constraining an assessment |
| `applicableServices` | List of stable service/system identifiers | Confirms the ADR scope |
| `requirements` | List of structured requirement values | Provides deterministic comparison inputs |
| `pageId` | Positive numeric Confluence content ID | Supplies evidence provenance and retrieval identity |
| `pageVersion` | Positive integer from the page response | Identifies the inspected revision |
| `pageTitle` | Non-empty title from the page response | Makes evidence reviewable |
| `adrReferences` | Typed assessment-context relationship | Establishes the issue-to-ADR relationship |

Each entry in `requirements` must contain:

| Requirement field | Required form | Purpose |
| --- | --- | --- |
| `key` | Stable identifier, for example `oauth.protocol` | Pairs the ADR value with a Jira proposed value |
| `operator` | `equals` | Prevents ambiguous string interpretation |
| `requiredValue` | Non-empty normalized enum ID | Supplies the authoritative required value |
| `valueType` | `enum-id` | Validates the normalized value |

The current adapter supports exact equality for `enum-id` requirements. It does
not infer version ranges, numeric minimums, semantic versions, alternatives, or
negation.

An active ADR with an empty `requirements` array produces no conflict evidence;
it does not establish a match for any proposed requirement.

### Validation and consistency rules

Before comparison, reject:

- a missing or malformed stable ADR ID;
- a missing content ID or page version;
- an unknown decision state;
- conflicting state fields;
- missing applicability on an accepted/current ADR;
- missing or ambiguous requirement keys;
- duplicate requirement keys in one ADR revision;
- an unsupported comparison operator;
- multiple accepted/current pages with the same ADR ID;
- an ADR whose scope does not match the assessment's service/system;
- a stale or unresolved page relationship.

## ADR page conventions not currently parsed

The implementation assumes a controlled ADR space and a small, reviewable
template:

1. The configured content property stores the ADR metadata model.
2. The page body should contain human-readable Context, Decision, and
   Consequences sections for reviewers; the adapter does not parse the body.
3. ADR-ID lookup uses title matching only for candidate discovery and verifies
   the exact ID in the content property.
4. The assessment context supplies the structured relationship and proposed
   values; the adapter does not query Jira independently.

Confluence labels and page prose do not establish a relationship or accepted
state. The page must be in the configured ADR space and have the configured
property.

## Jira-side comparison inputs

The live Confluence repository needs an input model that contains:

| Input | Source | Required use |
| --- | --- | --- |
| `issueKey` | Assessment context | Stable evidence and conflict ID |
| `adrReferences` | Jira field or structured remote issue link | Resolves linked ADR content IDs |
| `applicableServices` | Jira issue or explicit assessment configuration | Confirms ADR applicability |
| `proposedRequirements` | Structured Jira field or typed assessment source | Supplies values compared to ADR requirements |

Each proposed requirement must contain a stable requirement key and normalized
value. A Jira description mention is not a proposed requirement.

When the page and Jira relationship contain conflicting or ambiguous ADR
references, reject the assessment. Do not resolve arbitrary conflicts by
choosing the newest page, first search result, or a full-text similarity match.

## Evidence mapping strategy

The repository evaluates only a linked, accepted, current, applicable ADR
against a matching structured Jira proposed value.

It creates one `EvidenceItem` for each confirmed conflicting requirement pair:

| Field | Mapping |
| --- | --- |
| `id` | Stable ID derived from the Jira issue key, Confluence content ID, ADR ID, and requirement key |
| `type` | `ADR_CONFLICT` |
| `title` | `ADR Conflict` |
| `source` | `CONFLUENCE` |
| `sourceId` | Confluence content ID |
| `description` | Include ADR ID and title, inspected page version, requirement key, normalized required value, and normalized work-item value |
| `blocking` | `true` for a confirmed unresolved conflict against an accepted, current ADR |

Example description content:

> ADR-21 "OAuth Protocol Standard" (page 12345, version 7) requires
> `oauth.protocol=2.1`. KAN-4 proposes `oauth.protocol=2.0`.

The repository returns an empty array only after all linked ADRs and all relevant
requirement pairs have been resolved and evaluated successfully and no mismatch
was confirmed. It must not synthesize evidence from a candidate search, page
existence, title similarity, or a missing Jira-side value.

## Resolution and comparison sequence

1. Validate that the assessment context contains the issue key, ADR references,
   applicable service/system, and proposed requirement values.
2. Resolve each Jira ADR reference to an exact Confluence content ID.
3. Reject unresolved links, page type mismatches, duplicate content IDs, and
   conflicting references.
4. Search the configured ADR space for candidate pages only if an issue uses an
   ADR identifier rather than a direct content ID. Paginate the complete result.
5. Fetch each candidate page's identity, title, status, space, version, and
   configured content property.
6. Validate the ADR property and reject malformed or ambiguous metadata.
7. Select an accepted/current ADR page for each stable ADR ID.
8. Confirm that the ADR applicability overlaps the issue's applicable
   service/system.
9. For each supported requirement key, pair the ADR normalized required value
   with the Jira normalized proposed value.
10. Apply the configured exact-equality comparator and emit blocking evidence
    only for a mismatch.

Any unresolved requirement pair is unknown, not a confirmed no-conflict.
Unsupported operators and missing values must reject evidence collection.

## Failure handling

### Authentication and permissions

- A 401 or 403 is a scope, authentication, or content permission failure.
- It must raise an adapter/repository error and reject the full assessment.
- It must not return an empty evidence list or `READY`.
- The same rule applies when search omits a page for permission reasons.

### API responses

- Check HTTP status before parsing JSON.
- Validate top-level response objects and required arrays.
- Reject malformed, truncated, or unexpected response shapes.
- Reject missing content IDs, versions, page metadata, or property values.

### Pagination

- Continue through all search pages.
- Validate that every page contains a usable CQL candidate or fails explicitly.
- If pagination metadata is unavailable or inconsistent, fail collection.
- Never infer an empty result from the first search page.

### Retries and caching

- The adapter currently does not retry 429, 5xx, or network failures; each
  unsuccessful request rejects evidence collection.
- The adapter does not cache page or property data.
- Add bounded retries only with explicit limits and coverage for retry
  exhaustion; never expose a zero-evidence fallback.

### Validation and ambiguity

- Draft, rejected, archived, and superseded pages do not establish constraints.
- Duplicate accepted/current pages for the same ADR ID are an error.
- Conflicting relationship or applicability metadata is an error.

The existing `Promise.all` aggregation already rejects the full assessment when
one repository rejects. Preserve this behavior rather than wrapping Confluence
failures as no evidence.

## False-positive mitigation

The adapter requires multiple independent checks before emitting evidence:

| Risk | Mitigation |
| --- | --- |
| Text-search hit | Search only discovers candidates; structured relationship and metadata are mandatory |
| Wrong page revision | Fetch the exact page ID and version; inspect page status and ADR metadata |
| Draft or obsolete ADR | Reject or exclude non-accepted, superseded, and archived pages |
| Duplicate current ADR | Fail rather than choosing one arbitrarily |
| Wrong applicability | Compare explicit service/system identifiers |
| Naive string inequality | Support only declared, typed comparators |
| Unstructured page prose | Ignore body prose; use the validated content property |
| Stale metadata | Reject ambiguity and duplicate current decisions; do not cache MVP reads |
| Permission-filtered search | Treat 401/403, incomplete pagination, or inaccessible linked pages as failures |
| Incorrect Jira relationship | Require exact structured links or exact designated Jira key metadata |
| Jira prose mention | Ignore descriptions and prose; require typed proposed values |
| Example or quoted legacy value | Pair only with an explicit proposed requirement key |
| One uncertain field among several | Fail collection for incomplete evidence rather than emitting partial results |

## Implemented MVP behavior

The current code implements a narrow path:

1. Requires configured ADR space and content-property keys.
2. Resolves content IDs, supported canonical URLs, and ADR IDs from the target
   assessment context.
3. Uses `asUser()` and paginated CQL candidate discovery for ADR-ID references.
4. Validates page metadata and a strict property schema.
5. Evaluates only accepted/current ADRs that apply to the assessment services.
6. Supports exact equality for `enum-id` requirements and emits blocking
   evidence for confirmed mismatches.
7. Rejects API, permission, context, parsing, and ambiguity failures instead
   of returning empty evidence.
8. Keeps the configured live engine factory separate from the all-in-memory
   demo engine and active demo resolver.

The adapter does not parse ADR body text, retry requests, cache results, support
other comparators, or configure a live tenant. These remain out of scope until
their behavior is specified and tested.

## Test coverage and connected-site checks

The adapter has focused Vitest coverage for conflict and match outcomes,
canonical URL and ADR-ID resolution, paginated discovery, stale/history
handling, applicability, failed context, missing service context, API errors,
and malformed metadata. The context guard has a separate test proving that the
collected target context reaches Confluence.

The requester is mocked in unit tests; those tests do not prove Forge
authorization or tenant-specific content-property setup. Before using the live
factory on a customer site, add connected-site smoke coverage for:

- the acting user's Confluence permissions and both declared scopes;
- a configured ADR space, property key, and representative metadata values;
- successful page/property reads and a deliberately inaccessible page;
- a complete search result where the ADR ID appears on a later page;
- a malformed or missing property and a genuinely ambiguous current ADR.

The adapter currently has no retry behavior, body parsing, or caching; the
tests do not claim those behaviors.

### Context guard tests

Existing coverage verifies that:

- Confluence receives the collected target assessment context.

The full app still needs connected-site cutover validation:

1. Create dedicated ADR pages in a development Confluence space.
2. Configure Jira context fields for positive, matching, and superseded
   scenarios.
3. Smoke-test `api.asUser().requestConfluence(...)` using the acting user's
   permissions.
4. Verify search pagination and property retrieval end-to-end.
5. Confirm missing permissions fail visibly rather than producing no evidence.
6. Keep the all-in-memory demo engine separate from the live engine.

The cutover gate is that a live KAN-4 fixture can produce the three intended
evidence types only with complete, valid Jira, JSM, and Confluence data. A
hybrid state must not be presented as a production-ready assessment.

## Acceptance criteria

The live Confluence repository is complete when:

- it requires the Jira-side relationship and structured proposed values;
- it reads only in the configured ADR space and exact resolved pages;
- it validates page version, decision state, applicability, and property
  metadata;
- it supports only explicitly defined MVP comparators;
- it emits one blocking `ADR_CONFLICT` item only for confirmed mismatches;
- it preserves evidence provenance;
- it rejects authentication, permission, pagination, parsing, and ambiguity
  failures;
- it does not cache failed or stale data;
- unit and integration tests cover positive, negative, and false-positive cases;
- existing demo and live wiring remain clearly separated.
