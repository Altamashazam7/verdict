# Assessment context for ADR evaluation

## Purpose

The target `AssessmentContext` now carries a Jira issue snapshot, explicit ADR
references, applicable services/systems, and normalized proposed requirements.
The live Confluence repository uses these typed facts for deterministic ADR
conflict detection. The legacy context variant still contains only an issue
key and collected evidence and is not accepted by the live adapter.

This document records the assessment-context contract between Jira collection
and ADR evaluation, including its current implementation boundary.

This contract implements the requirements in
[ADR conflict strategy](./adr-conflict-strategy.md) and supports the live
Confluence approach in
[Live Confluence repository implementation plan](./confluence-implementation-plan.md).

## Contract principles

An assessment context is an explicit snapshot of structured, attributable facts.
It must not contain inferred facts derived from Jira prose, title similarity,
labels, projects, or Confluence search.

The context must distinguish four states:

1. a fact is present and valid;
2. a fact is absent and known not to apply;
3. a fact is missing or inaccessible; or
4. a fact is ambiguous or unsupported.

Only state 1 can participate in deterministic comparison. States 3 and 4
produce collection failures. State 2 may produce no ADR conflict only when the
contract explicitly establishes that absence is authoritative.

The context must represent one issue snapshot. Its values must come from the
same Jira issue read or be annotated with enough provenance to show that they
were collected consistently.

## 1. Data Jira must provide

Jira must provide the following data for ADR evaluation:

| Data | Purpose |
| --- | --- |
| `issueKey` | Stable identity for the assessment and evidence IDs |
| ADR references | Identify exact Confluence pages or ADRs governing the issue |
| Applicable service or system | Establish whether an ADR scope includes the issue |
| Proposed requirement values | Supply the work-item values that are compared with ADR requirements |
| Issue snapshot identity | Prevent values from unrelated or stale issue revisions being mixed together |
| Field provenance | Identify the Jira field or relationship source for each fact |

Jira does not need to determine whether an ADR is authoritative or calculate a
conflict. It supplies structured facts. The ADR repository or an assessment
comparison stage validates Confluence metadata and performs the deterministic
comparison.

Jira should not parse Confluence links from an issue description. Jira text
must not establish an ADR relationship or proposed requirement.

## 2. ADR reference representation

An ADR reference must represent an exact, resolvable relationship.

The preferred reference forms are:

- a stable Confluence content ID;
- a canonical Confluence page URL that resolves to a content ID; or
- a stable ADR ID only when there is a separately validated resolver to exactly
  one current accepted Confluence page.

A reference should carry:

| Reference field | Required meaning |
| --- | --- |
| Reference type | Direct content ID, canonical URL, or stable ADR ID |
| Reference value | The exact identifier or URL |
| Source field or relationship type | The Jira field or remote-link type that supplied it |
| Relationship state | Active/approved relationship versus a historical mention, if available |

References must be deduplicated. Different representations of the same page
must resolve to the same content ID before evaluation.

The following are not ADR references:

- Jira issue text mentioning "ADR";
- a page title discovered through CQL;
- a shared Jira project or component;
- a Confluence text search hit;
- a Jira label or issue type;
- a URL that cannot be validated or resolved.

CQL and full-text search may discover candidates, but candidates do not become
references until an exact Jira relationship is established.

### Multiple references

Each issue may have zero or more valid ADR references.

- Zero references is valid only when the Jira field was successfully read and
  explicitly contains no references.
- Two representations of the same page are deduplicated.
- Two different pages for the same ADR ID require resolution to exactly one
  accepted/current revision or a fail-closed result.
- Conflicting accepted/current revisions are ambiguous and fail collection.
- References to draft, rejected, archived, or superseded pages are not
  authoritative constraints. Their relationship may be recorded but must not
  produce evidence.
- An inaccessible or unresolved reference fails collection.

## 3. Service identifier representation

Service applicability must use stable identifiers rather than display names.

An applicable service or system entry should contain:

| Field | Meaning |
| --- | --- |
| `id` | Stable tenant-wide or catalog identifier |
| `kind` | Service, system, platform, or another explicitly configured scope type |
| `source` | Jira field or configuration source that supplied the scope |

The first MVP can support exact identifiers for one scope kind:

- stable service ID;
- exact case-sensitive or normalized comparison rules; and
- no implicit parent, child, alias, or substring matching.

Display names may be retained for evidence descriptions but must not replace
the stable ID. Jira values such as component names, project names, or labels
must be mapped to stable identifiers by configuration before entering the
assessment context.

The context must reject:

- missing required service applicability;
- unknown or unmapped service names;
- conflicting scope values that cannot be normalized;
- an ADR and issue with no explicit service overlap.

The context may contain one or more service IDs only when the source field
supports multiple services. Multiple values must remain typed and must not be
flattened into one ambiguous string.

## 4. Proposed requirement representation

A proposed requirement is a Jira-side fact stating that a work item proposes a
typed value for a stable requirement key.

Each proposed requirement should contain:

| Field | Meaning |
| --- | --- |
| `key` | Stable key that matches the ADR requirement key |
| `value` | A normalized proposed value |
| `valueType` | The configured value type |
| `sourceField` | Jira field or relationship source that supplied the value |

The source field must establish that the value is the proposed implementation,
not a background description or unrelated example.

For MVP exact equality, the supported types should be limited to an agreed
allowlist, for example:

- exact string;
- stable enum ID; or
- one scalar value from a typed Jira custom field.

The proposed value must be normalized before comparison. Normalization may
include:

- enum display-name to stable enum-ID mapping;
- removal of insignificant whitespace;
- declared case rules;
- declared unit conversion; or
- explicit alias resolution.

Normalization rules must be deterministic and documented per requirement key.
It must not use a general natural-language parser or fuzzy string match.

The proposed requirement list must preserve:

- one entry per stable key;
- one normalized value per key;
- source provenance;
- the Jira field value or typed representation used for normalization.

Values that cannot be normalized must fail collection rather than become an
approximate match or mismatch.

## 5. Mandatory fields

The following fields are mandatory for an ADR-capable assessment context:

| Field | Why it is mandatory |
| --- | --- |
| `issueKey` | Identifies the work item and anchors evidence IDs |
| ADR reference collection state | Distinguishes no references from unreadable references |
| Applicable service/system collection | Defines whether an ADR can apply |
| Proposed requirement collection state | Distinguishes no requirement data from inaccessible or unsupported data |
| Jira issue snapshot identifier | Identifies the read used to build the context |

The ADR reference collection itself is mandatory, but it may validly contain an
empty list. The service/system collection is mandatory for live conflict
evaluation. The proposed requirement collection may be empty only when the Jira
configuration explicitly defines that no requirements are expected for that
issue or no relevant requirement keys exist.

Every reference, service entry, and proposed requirement must include source
provenance. An internally derived or configuration-only value must identify
what supplied it.

The assessment must also carry collection status for each source category.
A status may be `complete`, `not-applicable`, or `failed`. A `failed` status
must prevent live ADR evidence collection.

## 6. Optional fields

The following may be added by Jira or a future context source:

- issue project, issue type, and workflow status;
- issue summary or description;
- non-architectural Jira labels;
- proposed requirement display text;
- issue URL;
- issue last-modified timestamp;
- relationship notes or remote-link metadata;
- conditional applicability values;
- waiver references;
- contributor or approver identity;
- environment or deployment-context values;
- future version-range or control-framework values.

Optional fields must not influence the MVP comparison unless they are promoted
into validated contract fields. Labels and free-text issue fields must remain
display or discovery information only.

An issue snapshot timestamp is optional in the MVP but strongly recommended
before caching or cross-source snapshot guarantees are added.

## 7. Fail-closed behavior

The context and comparison stages must fail closed when evidence cannot be
produced safely.

### Context collection failures

Fail the assessment when:

- the Jira issue cannot be read;
- configured relationship or requirement fields are inaccessible;
- the relationship field has an unsupported shape;
- a page URL or content ID cannot be validated;
- a service identifier is missing or unknown;
- a proposed requirement key or value cannot be normalized;
- the context contains duplicate keys with conflicting values;
- the issue snapshot is incomplete or inconsistent;
- a source field is present but cannot be interpreted.

Do not convert these failures into no evidence, an empty `ADR_CONFLICT` list,
or a successful verdict.

### ADR evaluation failures

Fail the assessment when:

- a direct link does not resolve;
- a reference has conflicting representations;
- different pages claim the same ADR ID;
- exactly one accepted/current page cannot be selected;
- page state or supersession metadata is inconsistent;
- ADR applicability cannot be established;
- an ADR requirement key, operator, or value is missing or unsupported;
- a proposed value is missing for an explicitly relevant requirement;
- body metadata conflicts with authoritative structured properties;
- search pagination or page access is incomplete.

### Absence versus failure

The context may return no ADR evidence when:

- Jira relationship collection completes and confirms that no ADR is linked;
- no proposed requirement exists for the issue's relevant key set;
- or the configured context explicitly marks an ADR category as not applicable.

It must not return no evidence when:

- the relationship field was unavailable;
- the service field was unreadable;
- proposed requirement values were unreadable;
- a reference was unresolved;
- search or page pagination was incomplete;
- metadata was ambiguous or unsupported.

An empty result is an evidence result only after successful, complete collection
and evaluation. It is not an error fallback.

## 8. MVP contract

The MVP should accept a narrow, explicit context:

### Required MVP data

- issue key;
- issue snapshot identifier or collection timestamp;
- collection status for ADR references;
- zero or more exact ADR references;
- collection status for applicable services;
- one or more typed service IDs, if the ADR comparison applies;
- collection status for proposed requirements;
- zero or more proposed values keyed by stable requirement key;
- source field or relationship provenance for every supplied fact.

### MVP relationship rules

- Require a Jira custom field or remote link with exact Confluence content IDs
  or canonical URLs.
- Reject unresolved links.
- Do not establish relationships through CQL or Jira description text.
- Deduplicate exact representations of the same page.

### MVP service rules

- Support exact matching on a stable service ID.
- Do not infer a parent/child, environment, or platform hierarchy.
- Require a configured mapping when Jira stores display names.

### MVP requirement rules

- Support a small allowlist of stable requirement keys.
- Support exact equality only.
- Support string or stable enum values.
- Require normalization configuration for each key.
- Reject missing or unsupported values.

### Implemented repository behavior

The live Confluence repository receives a target assessment context, not only
`issueKey`. It fetches resolved ADR pages and returns evidence only for
confirmed conflicts. The runtime resolver selects the live path only when its
required Forge environment configuration is complete; otherwise it preserves
the in-memory demo path. Both paths are explicit in the returned runtime mode.

Evidence aggregation remains fail-visible: if context collection or Confluence
evaluation rejects, the full live assessment rejects instead of falling
through to a ready verdict.

## 9. Future contract

The context should evolve by adding validated fields rather than relaxing the
MVP types.

Likely future additions include:

- one or more environment IDs;
- issue component and deployment-context IDs;
- conditional requirement scope;
- supported comparators for ranges, minimums, alternatives, and versions;
- numeric values with units;
- arrays and explicitly ordered values;
- allowed waiver references;
- waiver approver, scope, effective date, and expiry;
- relationship version or remote-link version;
- Confluence page snapshot and property revision;
- explicit evidence-generation and collection timestamps;
- semantic suggestions as separate, non-blocking candidate data;
- human-reviewed resolution for ambiguous context.

Any future comparison field must have:

- a stable key;
- an explicit value type;
- deterministic normalization;
- a configured comparator;
- source provenance;
- mandatory/optional semantics;
- an ambiguity policy.

AI-derived or semantic similarity data must be untrusted candidate metadata.
It cannot become an accepted ADR relationship or blocking evidence without
deterministic validation and, if applicable, authorized human confirmation.

## Connected-site rollout gate

The adapter code is implemented, but a live site rollout still requires:

1. Configure tenant-specific Jira field IDs, aliases, and normalization.
2. Configure the ADR space key and metadata property key.
3. Confirm that the installed app and acting users have the required Confluence
   scopes and page permissions.
4. Validate positive, matching, historical, unresolved, duplicate-current, and
   inaccessible ADR cases against a connected development site.
5. Keep the active demo resolver on the in-memory path unless the user
   explicitly configures and validates an all-live assessment.
