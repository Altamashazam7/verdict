# Live Confluence repository implementation plan

## Purpose

This plan describes how to replace the in-memory Confluence repository with a
read-only live adapter that produces only confirmed `ADR_CONFLICT` evidence.

The implementation must preserve the fail-visible behavior of the current
architecture. A Confluence API, permission, parsing, or metadata failure must
reject evidence collection rather than becoming an empty result that the
VerdictEngine could interpret as `READY`.

This plan implements the deterministic ADR strategy in
[ADR conflict strategy](./adr-conflict-strategy.md). It does not change Forge
modules, `manifest.yml`, UI code, or existing source contracts.

## Current integration boundary

The existing `ConfluenceRepository` accepts only an issue key and returns
`EvidenceItem[]`. The existing `InMemoryContextGuard` also calls Jira, JSM, and
Confluence independently with `Promise.all`.

That boundary is insufficient for reliable ADR conflict detection because it
does not provide:

- an explicit Jira-to-Confluence ADR relationship;
- the work item's applicable service or system;
- structured proposed requirement values; and
- the Jira-side stable field or relationship source.

The implementation therefore has two required workstreams:

1. Extend the assessment context or repository input with trusted Jira facts
   before invoking Confluence.
2. Add a live Confluence adapter that resolves linked ADR pages and compares
   structured values.

The Confluence adapter must not infer Jira requirements from descriptions,
labels, prose, or issue-key text. The Jira repository or assessment context
layer must supply typed facts.

## Required Confluence APIs

Use `@forge/api` from a backend resolver context:

- `api.asUser().requestConfluence(...)`
- `route` from `@forge/api`

The implementation should prefer `asUser()` so the acting user's Confluence
view permissions remain an authorization boundary. The repository must never
turn a user-permission omission into "no conflict."

### Discovery

Use the Confluence v1 content search endpoint:

- `GET /wiki/rest/api/content/search`
- CQL parameter: `cql`
- Pagination parameters: `start` and `limit`

Discovery is limited to a configured ADR space and exact relationship metadata.
Example CQL discovers candidates only and must not be used as evidence:

- `type=page AND space="ADR"`
- a candidate can also be restricted by an ADR identifier, exact Jira key
  relationship, or configured label

CQL full-text text matching must not establish that a Jira issue is governed by
an ADR. It may only discover candidates for structured relationship resolution.

The search response must be fully paginated. A partial or unvalidated search
result is a collection failure.

### Page selection

For each resolved content ID, use:

- `GET /wiki/rest/api/content/{id}?expand=body.storage,version,metadata.labels`

This fetch supplies:

- page title;
- stable Confluence content ID;
- page version;
- page status;
- storage-format body;
- labels used only as discovery or template hints.

Use the page version in evidence provenance. Do not use an arbitrary search
summary as the authoritative ADR revision.

### Structured metadata

The preferred source of authoritative metadata is Confluence content properties.
When content properties are available for the MVP:

- `GET /wiki/rest/api/content/{id}/property`
- `GET /wiki/rest/api/content/{id}/property/{propertyKey}`

Page storage body data may be used for human-readable display and validation,
but it must not override typed ADR properties. If the body and property metadata
disagree, surface a metadata inconsistency error.

If content properties are not used in the first deployment, a controlled ADR
template can be the source only if the template fields are parsed with strict
validation and a stable ADR identifier exists. The implementation should prefer
properties because table or text parsing can lose structure.

### Required scopes

The live adapter requires classic Confluence scopes:

- `search:confluence`
- `read:confluence-content.all`

These scopes are additional to the existing `read:jira-work` scope. No Confluence
write scopes are needed. Scope or manifest changes are deployment concerns and
must not be made as part of this plan.

## Required metadata model

All metadata below must be authoritative, typed, and validated before comparison.

| Metadata field | Required form | Purpose |
| --- | --- | --- |
| `adrId` | Stable non-empty identifier, for example `ADR-21` | Separates a decision from mutable page titles and URLs |
| `pageId` | Stable Confluence content ID | Supplies evidence provenance and retrieval identity |
| `pageVersion` | Positive integer | Identifies the exact inspected revision |
| `pageTitle` | Non-empty title | Makes evidence reviewable |
| `pageUrl` | Canonical Confluence page URL | Supports direct review |
| `decisionState` | Controlled enum | Determines whether the ADR is accepted, draft, rejected, archived, or superseded |
| `isCurrent` | Boolean derived from or validated against supersession metadata | Prevents superseded or duplicate decisions from constraining an assessment |
| `supersedes` | Optional list of ADR IDs or content IDs | Shows which earlier decision this page replaces |
| `supersededBy` | Optional ADR ID or content ID | Marks the page as obsolete |
| `applicableServices` | Non-empty list of stable service/system identifiers | Confirms the ADR scope |
| `requirements` | Non-empty list for an active ADR | Provides deterministic comparison inputs |
| `relationship` | Jira issue key, Jira relationship field, or resolved link type | Establishes the issue-to-ADR relationship |

Each requirement in `requirements` must contain:

| Requirement field | Required form | Purpose |
| --- | --- | --- |
| `key` | Stable identifier, for example `oauth.protocol` | Pairs the ADR value with a Jira proposed value |
| `operator` | One of the configured supported operators | Prevents ambiguous string interpretation |
| `requiredValue` | Typed normalized value | Supplies the authoritative required value |
| `valueType` | For example string, enum, or later numeric/version type | Validates the normalized value |

The MVP supports exact equality for an agreed allowlist of enumerated
requirement keys. The first implementation must not infer version ranges,
numeric minimums, semantic versions, alternatives, or negation unless their
comparators are separately defined and tested.

An active ADR may have no requirements only if that state is explicitly
classified as informational and produces no ADR conflict evidence. It must
not be silently interpreted as a match or a mismatch.

### Metadata consistency rules

Before comparison, reject:

- a missing or malformed stable ADR ID;
- a missing content ID or page version;
- an unknown decision state;
- conflicting state fields;
- missing applicability;
- missing or ambiguous requirement keys;
- duplicate requirement keys in one ADR revision;
- an unsupported comparison operator;
- multiple accepted/current pages with the same ADR ID;
- conflicting supersession information;
- an ADR whose scope does not match the assessment's service/system;
- a stale or unresolved page relationship.

## ADR page structure assumptions

The implementation assumes a controlled ADR space and a small, reviewable
template:

1. The page title starts with or clearly contains the stable ADR identifier.
2. A controlled content property stores the ADR metadata model.
3. The page body contains human-readable Context, Decision, and Consequences
   sections.
4. The active requirement table or property list uses stable requirement keys.
5. The page uses explicit `accepted/current`, `superseded`, `draft`, `rejected`,
   or `archived` state.
6. Supersession is represented on the page or in metadata, not assumed from
   page title alone.
7. Jira-to-ADR relationships come from a structured Jira field or remote issue
   link containing a Confluence page URL or stable content ID.

Confluence labels may aid discovery, but a label alone is not a relationship or
an accepted state.

The template should be introduced and validated only after tenant-specific page
structure and stable IDs are agreed. The repository must fail validation for
pages that do not comply rather than attempting to parse free-form prose.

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
   identifier rather than a direct content ID. Paginate the complete result.
5. Fetch each candidate page body, version, labels, and structured properties.
6. Validate the ADR model and reject stale or ambiguous metadata.
7. Select exactly one accepted/current ADR revision for each stable ADR ID.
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

- Check HTTP status before parsing JSON or storage body content.
- Validate top-level response objects and required arrays.
- Reject malformed, truncated, or unexpected response shapes.
- Reject missing content IDs, versions, bodies, metadata, or property values.
- Reject unsupported body representations or conversion results that cannot
  preserve the required metadata.

### Pagination

- Continue through all search pages.
- Validate that every page contains a usable CQL candidate or fails explicitly.
- If pagination metadata is unavailable or inconsistent, fail collection.
- Never infer an empty result from the first search page.

### Retries and backoff

- Honor `Retry-After` for 429 responses with bounded retry counts.
- Use bounded exponential backoff for transient 5xx or network failures.
- Surface the terminal error after retry exhaustion.
- Do not cache an error or expose a zero-evidence fallback.

### Validation and ambiguity

- Draft, rejected, archived, and superseded pages do not establish constraints.
- A missing current successor or ambiguous supersession chain is an error,
  unless tenant policy explicitly defines the page as out of scope.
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
| Wrong page revision | Fetch the exact page ID and version; inspect status and supersession |
| Draft or obsolete ADR | Reject or exclude non-accepted, superseded, and archived pages |
| Duplicate current ADR | Fail rather than choosing one arbitrarily |
| Wrong applicability | Compare explicit service/system identifiers |
| Naive string inequality | Support only declared, typed comparators |
| Storage-format parsing loss | Prefer content properties; validate body only as a secondary human-readable representation |
| Stale metadata | Reject ambiguity and duplicate current decisions; do not cache MVP reads |
| Permission-filtered search | Treat 401/403, incomplete pagination, or inaccessible linked pages as failures |
| Incorrect Jira relationship | Require exact structured links or exact designated Jira key metadata |
| Jira prose mention | Ignore descriptions and prose; require typed proposed values |
| Example or quoted legacy value | Pair only with an explicit proposed requirement key |
| One uncertain field among several | Fail collection for incomplete evidence rather than emitting partial results |

## MVP approach

The MVP should deliberately implement a narrow but dependable path:

1. Configure one ADR space and its stable page property key.
2. Require direct Confluence page URLs or content IDs in a designated Jira
   relationship field.
3. Require an assessment-context source for applicable services and proposed
   requirement values.
4. Support only accepted/current ADR pages and a small allowlist of exact
   equality requirements.
5. Prefer content properties for machine-readable ADR metadata.
6. Fetch only linked pages and fully validate each selected revision.
7. Emit one blocking item per confirmed exact-value mismatch.
8. Return no evidence only after a complete successful evaluation.
9. Keep caching disabled for the MVP.
10. Keep live demo and all-in-memory demo wiring explicitly separate.

The MVP should not add a general natural-language parser, page-content search
inference, CQL-only relationship detection, semantic version comparison,
waivers, or machine-learning classification.

## Test strategy

Use focused Vitest unit tests for the adapter and integration-style request
mocks before adding live repository wiring.

### Unit tests

Cover:

- exact equal proposed and required values;
- exact conflicting proposed and required values;
- multiple requirement keys with mixed match/conflict outcomes;
- no linked ADR;
- one confirmed conflict maps to one stable `ADR_CONFLICT` item;
- independent evidence copies;
- missing or unsupported operator;
- missing proposed value;
- missing required value;
- duplicate requirement keys;
- unknown decision state;
- draft, rejected, archived, and superseded pages;
- duplicate accepted/current ADR pages;
- direct page ID and Jira URL resolution;
- unresolved or ambiguous Jira ADR relationship;
- wrong applicable service;
- matching applicability;
- malformed content property and storage body;
- property/body disagreement;
- first and later search pagination pages;
- stale and superseding ADR metadata.

### Request and HTTP tests

Mock the Confluence requester with deterministic responses for:

- 200 valid search and page responses;
- 401 authentication failure;
- 403 permission failure;
- 404 missing linked page;
- 429 with and without `Retry-After`;
- transient 5xx responses;
- exhausted retry attempts;
- malformed JSON;
- incomplete search pagination;
- missing page version;
- missing body expansion;
- unsupported body representation;
- content property missing or malformed.

Assert that all failures reject evidence collection and that no empty evidence
fallback is produced.

### Context guard tests

Verify:

- Confluence receives the complete required context;
- independent repository rejection still rejects the full assessment;
- a successful empty Confluence result is distinguishable from a failed read;
- live Confluence evidence combines with Jira and JSM evidence only after
  complete collection;
- evidence ordering and copies remain stable.

### Integration and cutover tests

Before live wiring:

1. Create dedicated ADR pages in a development Confluence space.
2. Configure direct Jira-to-Confluence links for positive, negative, and
   superseded scenarios.
3. Smoke-test `api.asUser().requestConfluence(...)` using the acting user's
   permissions.
4. Validate classic scope availability after any approved manifest change.
5. Verify exact, full search pagination and property retrieval.
6. Confirm missing permissions fail visibly rather than producing no evidence.
7. Keep the all-in-memory demo engine separate from the live engine.

The cutover gate is that a live KAN-4 fixture can produce the three intended
evidence types only with complete, valid Jira, JSM, and Confluence data. A
hybrid state must not be presented as a production-ready assessment.

## Acceptance criteria

The live Confluence repository is complete when:

- it requires the Jira-side relationship and structured proposed values;
- it reads only in the configured ADR space and exact resolved pages;
- it fully validates page version, state, scope, supersession, and metadata;
- it supports only explicitly defined MVP comparators;
- it emits one blocking `ADR_CONFLICT` item only for confirmed mismatches;
- it preserves evidence provenance;
- it rejects authentication, permission, pagination, parsing, and ambiguity
  failures;
- it does not cache failed or stale data;
- unit and integration tests cover positive, negative, and false-positive cases;
- existing demo and live wiring remain clearly separated.
