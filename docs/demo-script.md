# Verdict demo script

## The story

**An approval can look ready in Jira while the evidence around it says otherwise.**
Verdict brings that evidence into one explainable decision, then shows what must
change before the work can proceed.

## Demo flow

```text
KAN-4
  ↓
BLOCKED
  ↓
ADR-21 Conflict
  ↓
INC-92 Open Incident
  ↓
Missing Security Approval
  ↓
Remediation
  ↓
READY
```

## Talk track

### 1. Start with the issue

“This is KAN-4, work on the authentication platform. The ticket alone does not
tell us whether it is safe to approve. Verdict assesses the evidence associated
with the work and gives us a clear decision.”

Show **BLOCKED** first, so the audience sees the decision before the details.

### 2. Make the decision explainable

“Verdict did not reach this status through a score or an opaque model. Each
blocking item is visible, sourced, and tied to a next step.”

Walk through the evidence:

1. **ADR-21 conflict — Confluence:** ADR-21 requires OAuth 2.1, but KAN-4
   references OAuth 2.0.
2. **INC-92 open incident — JSM:** INC-92 remains open and is linked to the
   authentication platform.
3. **Security approval incomplete — Jira:** the Security Approval workflow
   step is incomplete.

“Any one of these blocking items is enough to prevent a ready verdict. Together,
they give the reviewer a concrete reason not to approve yet.”

### 3. Turn the verdict into action

Show or describe the corresponding remediation:

- Reconcile the OAuth version with ADR-21.
- Resolve INC-92.
- Complete the Security Approval workflow step.

“Verdict does not stop at ‘no’. It makes the blockers and the path forward
visible.”

### 4. Close the loop

“Once all blocking evidence is resolved and no unresolved review evidence
remains, Verdict evaluates the issue again. With no evidence left, the result is
**READY**.”

End on the decision trace: status, blocking evidence IDs, evaluated rule, and
evaluation time. The reviewer can see both the result and why it was reached.

## Demo integrity note

The current KAN-4 fixture is in memory and always returns these three blocking
items. It does not yet support changing or resolving them live. Present **READY**
as the post-remediation outcome defined by the rules, not as a live KAN-4
transition in the current demo. The current engine returns READY when evaluated
with an empty evidence list.

## Suggested close

“Verdict makes approval readiness a decision people can inspect: evidence in,
clear rules applied, blockers and next steps out.”
