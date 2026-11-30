# Judge walkthrough

## What judges should look at

Use the **Demo scenario** selector in the Verdict Jira panel to compare KAN-4
and KAN-5.

On KAN-4, look at:

1. The verdict banner and blocker count.
2. The story summary and its three named reasons.
3. Evidence cards with their source labels and blocking indicators.
4. Remediation cards that connect each concern to a next step.
5. The expandable decision trace: status, blocking evidence IDs, evaluated
   rules, and generated time.

Then switch to KAN-5. Its READY state has no evidence or remediation cards, and
the decision trace records `NO_EVIDENCE`. This contrast demonstrates that the
outcome follows the evidence supplied to the assessment.

## Why KAN-4 is BLOCKED

KAN-4's demo fixture contains three independent blocking items:

- **ADR conflict (Confluence):** ADR-21 requires OAuth 2.1 while the work item
  references OAuth 2.0.
- **Open P1 incident (JSM):** INC-92 remains open and impacts the authentication
  platform.
- **Missing Security Approval (Jira):** the Security Approval workflow step is
  incomplete.

Each item is marked blocking. The engine's `ANY_BLOCKING_EVIDENCE` rule
therefore returns **BLOCKED** and the trace lists the blocking evidence IDs.
The remediation cards recommend reconciling the ADR conflict, resolving the
incident, and obtaining security approval.

In default demo mode, these are illustrative, fixed in-memory records. The
cards do not resolve the underlying items, and KAN-4 does not change to READY
during the demo.

## Why KAN-5 is READY

KAN-5's demo assessment contains no evidence items. Under the current rules,
an empty evidence list produces **READY**, with no blockers or remediation
actions and `NO_EVIDENCE` in the decision trace.

KAN-5 is a separate ready fixture, not the result of remediating KAN-4. The
current Jira panel's other scenarios also demonstrate **NEEDS_REVIEW** for
KAN-6 and another **BLOCKED** outcome for KAN-7.

## Key differentiators

- **Decision, not just status:** the panel presents a verdict together with
  evidence, remediation guidance, and a trace.
- **Inspectable reasoning:** judges can see which evidence is blocking and
  which deterministic rule was applied; the demo does not rely on an opaque
  readiness score.
- **Source-aware evidence:** evidence cards identify Jira, Confluence, or JSM
  as the illustrative source.
- **Consistent outcomes:** a blocking item blocks, non-blocking evidence needs
  review, and no evidence returns ready.

For accuracy, run the walkthrough with live Forge configuration unset so it
uses the built-in fixtures. A fully configured runtime selects the live
repositories and is not the fixed Codegeist demo flow.
