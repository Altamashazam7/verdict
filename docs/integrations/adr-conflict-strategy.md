# ADR conflict detection strategy

## Purpose and current architecture

This document defines when a Confluence architecture decision should produce
`ADR_CONFLICT` evidence for a Jira work item. Detection must be deterministic
and based on explicit, attributable facts; a matching keyword or an ADR's
existence is not a conflict.

The current `ConfluenceRepository` accepts only an issue key and returns
`EvidenceItem[]`. The Jira repository currently reads approval state, not the
work item's technical requirements or its ADR references. The current
ContextGuard calls the repositories independently. Consequently, the current
contracts do not provide enough information to compare an ADR requirement with
what a work item proposes. That gap must be addressed before reliable live
detection is implemented; the Confluence adapter should not silently fetch or
interpret unrelated Jira data on its own.

## 1. What an ADR is

An Architecture Decision Record (ADR) is a durable record of an architectural
decision: the context and problem, the chosen decision, and its consequences.
For Verdict, an ADR is authoritative only when it is explicitly marked as
accepted and current for the affected system or service.

Draft, rejected, archived, or superseded records are not active constraints.
When an ADR has been superseded, use the current accepted successor, not an
older page that remains searchable.

## 2. How work items link to ADRs

Require an explicit, resolvable relationship between a Jira work item and an
ADR. The preferred source is a Jira issue field or remote issue link containing
the Confluence page URL or stable content ID. The relationship must resolve to
one or more ADR pages; text similarity, a shared project, or a reference to
“ADR” in a description is not sufficient.

The relationship should be represented in an assessment-level context that
also carries the work item's structured technical requirements. If the MVP
uses a Confluence-maintained list of Jira keys instead, the key must appear in
a designated relationship field or metadata block and match exactly. A
full-text CQL match may find candidates, but must not establish the
relationship by itself.

For each linked page, resolve the canonical ADR ID and current accepted
version. If an issue links to conflicting versions, or the link cannot be
resolved, fail the assessment rather than choosing an arbitrary page.

## 3. What constitutes a conflict

A conflict exists only when all of the following are true:

1. The linked ADR is accepted, current, and applies to the work item's service
   or system.
2. The ADR contains a structured requirement with a stable requirement key,
   an explicit comparison rule, and a normalized required value.
3. The work item contains a structured proposed value for the same requirement
   key.
4. The comparison rule determines that the proposed value violates the
   requirement.

For example, if the active ADR requires `oauth.protocol` to equal `2.1` and a
linked work item specifies `2.0`, that pair conflicts. A mention of OAuth 2.0
in background, examples, or a quoted legacy note is not itself a proposed
implementation value.

The MVP should support only explicitly configured comparison rules, beginning
with exact equality for enumerated requirement keys. Do not assume that every
different string is incompatible: version ranges, minimums, and permitted
alternatives need their own defined comparators. Missing, ambiguous, or
unsupported values are unknown, not “no conflict”; they must fail evidence
collection rather than yield an empty result.

## 4. Required Confluence data

Each candidate ADR must expose structured, versioned data for:

| Data | Why it is required |
| --- | --- |
| Stable ADR identifier | Distinguishes the decision from page titles or URLs that may change |
| Confluence content ID and page version | Provides stable evidence provenance and identifies the inspected revision |
| Decision state | Allows only accepted, current decisions to constrain work |
| Supersedes/superseded-by relation | Prevents an obsolete ADR from being treated as authoritative |
| Applicable service/system | Confirms the decision governs the work item |
| Requirement key | Pairs the ADR requirement with the corresponding work-item value |
| Comparison operator and normalized required value | Makes conflict evaluation deterministic |
| Page title and link | Makes the evidence understandable and reviewable |

Store these values in a controlled ADR template or structured page metadata;
do not derive the authoritative decision state or requirement solely from
arbitrary body text.

The comparison also requires Jira-side facts that are not Confluence data:
the linked ADR reference, the work item's applicable service/system, and its
structured proposed requirement values. Those facts must be supplied to the
assessment through a repository/context contract before the Confluence
integration can reliably detect conflicts.

## 5. `EvidenceItem` to generate

Generate one item per confirmed conflicting requirement pair:

| Field | Value |
| --- | --- |
| `id` | Stable ID derived from issue key, Confluence content ID, and requirement key |
| `type` | `ADR_CONFLICT` |
| `title` | `ADR Conflict` |
| `source` | `CONFLUENCE` |
| `sourceId` | Confluence content ID |
| `description` | Identify the ADR ID/title and version, requirement key, required value, and conflicting work-item value |
| `blocking` | `true` for a confirmed conflict with an accepted, current ADR |

This agrees with the existing rule catalog, where `ADR_CONFLICT` is blocking.
Do not emit evidence for a candidate ADR, missing link, or unparsed statement.
An empty result is valid only after all linked ADRs and relevant requirement
pairs were successfully and completely evaluated.

## 6. False-positive risks

- **Text-search matches:** CQL can find quoted examples, historical notes, or
  unrelated mentions. Treat search as candidate discovery only.
- **Wrong ADR revision:** A draft, archived, or superseded page may still be
  indexed. Check decision state and supersession before comparison.
- **Incorrect relationship:** A Jira key in prose may not mean that the issue
  is governed by that ADR. Require the exact structured link.
- **Wrong applicability:** A decision may cover a different service, platform,
  or deployment context. Compare explicit scope.
- **Naive version comparison:** String inequality is not a general
  compatibility rule. Use a comparator defined for each requirement key.
- **Body parsing errors:** Confluence storage/ADF conversion can lose table
  structure, negation, or context. Prefer structured metadata and validate
  required fields.
- **Stale or duplicated metadata:** Multiple pages may claim the same ADR ID
  or different current states. Treat ambiguity as a collection failure.
- **Permission-filtered results:** User-context APIs can omit pages or issues
  the acting user cannot see. An access error or incomplete search must not be
  treated as “no conflict.”
- **Unstructured Jira input:** A requirement mentioned in a description may be
  a non-binding example rather than the implementation target. Require typed
  issue-side values.

## 7. MVP detection strategy

1. Agree on a controlled ADR template with stable ADR ID, accepted/current
   state, scope, supersession, and structured requirement key/operator/value.
2. Require an explicit Jira-to-Confluence ADR reference and a structured
   source for the work item's proposed values.
3. Pass the ADR reference, applicable service, and proposed requirement
   values into the assessment context. Do not have the Confluence repository
   independently infer Jira requirements.
4. Fetch only linked ADR pages, validate permissions and pagination, and
   select exactly one current accepted version per ADR ID.
5. Compare only supported requirement keys using their declared deterministic
   operators. For the first milestone, support exact equality for a small,
   agreed set of enumerated requirements.
6. Emit the blocking `ADR_CONFLICT` item only for a confirmed violation.
   Surface missing fields, inaccessible data, duplicate current ADRs, and
   unsupported comparisons as errors; never turn them into empty evidence.
7. Test matching and conflicting values, unrelated and unlinked ADRs,
   supersession, duplicate pages, missing metadata, permission errors, and
   incomplete search results.

The current issue-key-only Confluence contract and approval-only Jira
repository do not yet provide the required comparison inputs. This is an
explicit prerequisite to implementing reliable MVP detection.

## 8. Future advanced strategy

- Add typed comparators for version ranges, minimum versions, prohibited
  technologies, required controls, and conditional requirements.
- Support explicit, time-bounded waivers with approver, scope, and expiry; a
  waiver should be evidence with provenance, not an undocumented exception.
- Use language models or semantic search only to suggest candidate ADRs or
  requirement pairs. A suggestion must not become blocking evidence without
  deterministic validation or an authorized human decision.
- Preserve page version, requirement key, compared values, comparator, and
  source links in the decision trace so reviewers can reproduce the result.
- Maintain a labeled evaluation set of true conflicts, compatible
  differences, superseded decisions, and ambiguous cases before expanding
  automated matching.
