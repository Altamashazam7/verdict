# Verdict — Codegeist submission

## One-sentence pitch

**Verdict brings explainable readiness decisions into Jira, connecting a clear
verdict to the evidence, rules, and recommended next steps behind it.**

## Problem

Jira issues describe planned work, but the context needed to review that work
can be scattered across architecture decisions, active incidents, and approval
requirements. Reviewers have to locate and reconcile those details manually.
That slows decisions and makes it difficult for teams to understand why work
was held or considered ready.

## Solution

Verdict presents a readiness assessment in the Jira issue view. It organizes
evidence into cards, applies deterministic status rules, and shows a decision
trace and recommended remediation. Reviewers can inspect the reasons behind an
assessment instead of relying on an unexplained score or a status alone.

The current rules are:

- Any evidence item marked blocking produces **BLOCKED**.
- Evidence with no blocking items produces **NEEDS_REVIEW**.
- An empty evidence list produces **READY**.

## Key innovation

Verdict connects four parts of a review in one place: **the decision, the
evidence, the rule applied, and the next step**. Its status is explainable:
reviewers can inspect evidence source labels, blocking states, evidence IDs,
evaluated rules, and remediation guidance.

The default unconfigured demo demonstrates this model using fixed in-memory
scenarios. Evidence labeled Jira, Confluence, or JSM is illustrative demo data
in that mode; a fully configured Forge runtime uses the live repositories.

## Demo walkthrough

Open the Verdict experience in Jira and use the scenario selector to compare
the four included cases:

1. **KAN-4 — BLOCKED:** show the three blocking concerns: ADR-21 requires OAuth
   2.1 while the issue references OAuth 2.0, incident INC-92 remains open, and
   Security Approval is incomplete. Point out the matching evidence cards and
   remediation recommendations, then expand the decision trace to show the
   blocking evidence IDs and evaluated rules.
2. **KAN-6 — NEEDS_REVIEW:** show that an open P2 incident is present as
   non-blocking evidence. Evidence remains, so the assessment asks for review
   rather than returning READY.
3. **KAN-7 — BLOCKED:** show a separate ADR conflict: ADR-32 requires
   `data.residency=eu`, while the issue proposes `data.residency=us`.
4. **KAN-5 — READY:** show the separate fixture with no evidence, no
   remediation actions, and the `NO_EVIDENCE` decision rule.

These are separate scenarios. In particular, KAN-5 is not KAN-4 after
remediation; selecting a recommendation does not change issue data.

## Technical architecture

The Jira UI invokes a Forge resolver. The resolver selects the live engine
when all required Forge environment settings are present; otherwise it uses
the demo engine. The selected engine evaluates the issue and converts the
validated assessment into a presentation model for the UI.

```text
Jira issue view
  -> Forge resolver
  -> runtime selection
       -> live: JiraIssueContextSource
            -> shared AssessmentContext
                 -> live Jira / Confluence / JSM repositories
       -> incomplete config: all-in-memory demo repositories
  -> status, remediation, and decision trace
  -> validated presentation model
  -> Jira UI
```

The engine applies deterministic rules to the collected evidence, maps evidence
types to remediation guidance, and records the evaluated rule and blocking
evidence IDs in a decision trace. The Codegeist demo uses in-memory repositories and fixtures when the live
environment configuration is absent. A fully configured runtime selects live
Jira, Confluence, and JSM evidence collection.

## Atlassian products used

- **Jira Cloud:** hosts the Verdict experience in an issue context and provides
  the setting for the issue-based scenarios.
- **Atlassian Forge:** runs the app's resolver and serves the Jira UI.

The demo displays example evidence with **Confluence** and **Jira Service
Management (JSM)** source labels, but those products are not queried by the
current demo. Their live integrations are future work.

## Future roadmap

- Add permission-aware evidence collection from Jira, Confluence, and JSM.
- Track evidence provenance, freshness, and collection status so incomplete
  collection cannot be confused with an empty result.
- Support customer-configured evidence relationships and deterministic policy
  rules.
- Connect remediation recommendations to verified workflows and reassess after
  source data changes.
- Add operational visibility and audit-ready assessment history.

## Why Verdict matters

Reviewers should be able to understand the basis for a readiness decision.
Verdict makes the reasoning visible next to the work: what was found, what
blocked progress, which rule determined the result, and what could happen next.
That can help teams make review discussions more focused and decisions more
consistent—while keeping the decision inspectable by the people responsible
for it.
