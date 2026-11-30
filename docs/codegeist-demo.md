# Verdict: explainable readiness for Jira work

## Problem

An issue can look ready in Jira while the context needed to approve it lives
elsewhere. Reviewers have to reconcile architecture decisions, incidents, and
approval requirements themselves. That manual work slows reviews and makes it
hard to see exactly why a decision was made.

## Solution

Verdict presents a clear readiness assessment alongside Jira work. It brings
evidence into one view, identifies whether each item blocks or needs review,
and shows remediation guidance and a decision trace.

The demo illustrates three deterministic outcomes:

- **BLOCKED** when at least one evidence item is marked blocking.
- **NEEDS_REVIEW** when evidence exists but none is blocking.
- **READY** when the assessment contains no evidence.

## Architecture

The Codegeist flow runs in a Jira issue panel. The UI invokes a Forge resolver,
which evaluates the selected issue through the Verdict engine. With the
repository's unconfigured demo environment, the engine uses in-memory Jira,
Confluence, and JSM repositories. When all live Forge environment settings
are supplied, the resolver instead collects an `AssessmentContext` snapshot
and uses live repositories. Both paths apply the same status rules and return
remediation actions and a decision trace.

The included Jira-visible scenarios use demo fixtures when live configuration
is absent. The UI marks that path as **DEMO MODE**. Remediation cards describe
next steps rather than performing them.

## Demo flow

1. Open the Verdict panel in Jira and start with **KAN-4 — BLOCKED**.
2. Show the three blocking evidence cards: an ADR-21 OAuth version conflict
   (Confluence), open incident INC-92 (JSM), and missing Security Approval
   (Jira).
3. Point out the matching remediation guidance and expand the decision trace
   to show the blocking evidence IDs and evaluated rules.
4. Use the scenario selector to switch to **KAN-5 — READY**.
5. Show that KAN-5 has no evidence or remediation actions and that its trace
   records the `NO_EVIDENCE` rule.

KAN-4 and KAN-5 are separate fixed demo scenarios. The demo does not resolve
KAN-4's evidence or transition that issue to READY.

## Future roadmap

- Replace demo fixtures with permission-aware, source-backed evidence
  collection for Jira, Confluence, and JSM.
- Preserve source provenance, freshness, and collection status so missing or
  inaccessible evidence cannot be mistaken for an empty assessment.
- Support configured, deterministic policies and evidence relationships for
  each customer site.
- Connect remediation guidance to verified workflows, then re-evaluate using
  updated evidence.
- Add operational visibility and audit-ready history for assessments.
