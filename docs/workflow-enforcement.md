# Workflow enforcement

## Purpose and current boundary

This document proposes how Verdict could enforce Jira delivery gates. It is a
design, not an implemented feature: the current Forge app provides an issue
context panel and assessment guidance, but does not block workflow transitions.
Enforcement must reuse Verdict's evidence and status rules rather than create a
second, conflicting policy.

The assessment rules are:

1. `BLOCKED` when any evidence item is blocking.
2. `NEEDS_REVIEW` when evidence exists but none is blocking.
3. `READY` when no evidence exists.

Those rules are defined in [rules.md](./rules.md). Remediation remains advisory:
changing an issue or completing an approval requires a new assessment before a
protected transition can proceed.

## Transition blocking

Protect only explicitly configured delivery-gate transitions, such as **Ready
for Release**, **Deploy**, or **Done**. Do not block transitions needed to
assign, investigate, return work to development, or remediate evidence. Each
project administrator must identify the protected transitions in the workflow;
status names alone are not a reliable way to identify them.

| Assessment result | Protected transition | Remediation and review transitions |
| --- | --- | --- |
| `BLOCKED` | Deny. An approval cannot waive blocking evidence. | Allow paths that enable remediation or return work to an earlier stage. |
| `NEEDS_REVIEW` | Deny until an authorized reviewer approves the current assessment. | Allow review, request-changes, and remediation paths. |
| `READY` | Allow, provided collection succeeded in live mode. | Allow according to the project's workflow. |
| Assessment unavailable, invalid, stale, or in demo mode | Deny. Never convert an unknown result into `READY`. | Allow recovery and remediation paths that do not cross a protected gate. |

This preserves the existing meaning of a blocking rule. For example, a missing
required Security Approval is blocking evidence and must be completed; it is
not the same as accepting non-blocking risk in a `NEEDS_REVIEW` assessment.

## Verdict thresholds and evaluation

The enforcement decision should be derived from one fresh assessment at the
time Jira evaluates the transition:

- **`BLOCKED`:** reject the gate and list the blocking evidence. Require the
  evidence to be resolved and collected successfully again. The MVP has no
  override for blocking evidence.
- **`NEEDS_REVIEW`:** require an explicit, current risk-review approval as well
  as a successful assessment with no blocking evidence. A review approval
  cannot override a `BLOCKED` result.
- **`READY`:** allow the gate only when all required sources returned
  successfully and the runtime is live.
- **Unknown or stale:** reject the gate with a recoverable error. A timeout,
  inaccessible issue, invalid configuration, malformed source response,
  incomplete source set, or unavailable approval record is not an empty
  evidence list.

The live collector should create one `AssessmentContext` snapshot before
repository evaluation and pass that same snapshot to the Jira, Confluence, and
JSM repositories. Do not cache a prior `READY` result for transition
authorization. For `NEEDS_REVIEW`, bind the approval to a stable fingerprint of
the assessed evidence and relevant configuration; any changed fingerprint
requires a new review.

The existing runtime selects demo mode when live configuration is incomplete.
That remains useful for demonstrations, but it is never acceptable for
enforcement. A workflow validator must require a fully configured live runtime
and fail closed if it cannot establish one. This restriction belongs in the
enforcement path; it need not remove the existing demo experience from the
issue panel.

## Approval requirements

Use a dedicated **Accept risk** or **Approve review** workflow step for
`NEEDS_REVIEW`:

- Restrict the approval transition to a project role or group configured for
  the relevant service, such as Security Approvers or Service Owners.
- Require a reason on the approval transition. The approver must review the
  evidence and decision trace before accepting the residual risk.
- Require an approver distinct from the person executing the protected
  transition. The MVP requires one authorized approver; projects can adopt a
  higher quorum as a separate policy.
- Record the approver, time, reason, issue, and approved assessment
  fingerprint. Jira's workflow history should show the approval action; store
  the fingerprint in a dedicated, app-controlled issue property or configured
  field so the validator can compare it with the fresh assessment.
- Revoke the effective approval when the fingerprint changes, when blocking
  evidence appears, or when the approval record cannot be read.

For evidence of type `MISSING_APPROVAL`, use the site's explicitly configured
Jira workflow status or custom field to establish whether that required
approval is complete. Do not infer completion from which transitions happen to
be available to a user. Jira Service Management's native approval model should
be used when the requirement is a JSM request approval.

## User experience

When a protected transition is denied, show a concise, actionable reason:

- **Blocked:** “Verdict BLOCKED. Resolve the listed blocking evidence, then
  reassess this issue.”
- **Review required:** “Verdict NEEDS_REVIEW. An authorized reviewer must
  approve the current assessment before this transition.”
- **Assessment unavailable:** “Verdict could not verify all required sources.
  No transition was made. Retry or contact the app administrator.”

Include evidence titles and source links where available, and direct the user
to the Verdict issue panel for the full evidence and decision trace. Do not
reveal source details the transitioning user is not allowed to see. Make
recovery paths visible: retry assessment, fix source permissions/configuration,
complete the required approval, or return the issue for remediation.

A workflow condition may optionally hide a protected transition when a known
state says it is unavailable. This is only a usability enhancement: conditions
can make actions disappear, while the validator must remain the authoritative
gate and must evaluate live evidence at transition time.

## Forge implementation approach

1. Add a Forge `jira:workflowValidator` lambda to each configured protected
   transition. The validator receives the issue key and transition context and
   returns an allow/deny result with an explanatory error message.
2. In the validator function, select a strict live runtime, collect one
   `AssessmentContext`, and evaluate it through the existing repositories and
   `VerdictEngine`. Preserve the current engine's status semantics.
3. Allow only `READY`, or `NEEDS_REVIEW` with a valid approval matching the
   current assessment fingerprint. Deny `BLOCKED`, demo mode, collection
   failures, stale approvals, and unexpected results. Return a clear error
   message rather than an empty success-shaped assessment.
4. Keep approval recording separate from the validator. Use a Jira workflow
   transition restricted to approvers, with a required reason and an auditable
   approval record. The validator reads and verifies that record on every
   protected transition.
5. Add only scopes required for the assessment and approval record. The current
   manifest already has `read:jira-work`, Confluence read/search scopes; any
   new write or configuration scope must be justified by the chosen approval
   storage and workflow-configuration approach.
6. Roll out first to one company-managed project and a single release gate.
   Validate permission behavior, latency, source failures, changes to evidence
   after approval, audit history, and recovery/uninstall procedures before
   enabling additional transitions.

Forge currently documents `jira:workflowValidator` as a **Preview** module for
workflow transitions. Treat that lifecycle and the supported project/workflow
types as deployment constraints: verify them in the target Jira site, pilot
with administrators, and do not rely on the validator until enforcement
behavior has been tested end to end. If the app is removed or the validator
cannot execute, the release process must have a documented administrator
recovery path; do not silently bypass a failed gate.

## Validation plan

Before production rollout, cover at least these cases in a test workflow:

1. `READY` with successful Jira, Confluence, and JSM reads allows the gate.
2. `BLOCKED` denies even when a review approval exists.
3. `NEEDS_REVIEW` denies without approval and allows with an authorized,
   current approval.
4. A changed evidence fingerprint invalidates the earlier approval.
5. Missing configuration, demo mode, permission errors, timeouts, malformed
   responses, and unavailable approval data all deny the protected transition.
6. Remediation and recovery transitions remain usable when the gate denies.
7. The denial explains the next action without exposing inaccessible evidence.

## References

- [Verdict rules](./rules.md)
- [Runtime configuration](./integrations/runtime-configuration.md)
- [Jira approval integration considerations](./integrations/jira.md)
- [Forge Jira workflow validator (Preview)](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-validator/)
- [Forge Jira workflow condition (Preview)](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-condition/)
- [Forge Jira workflow post function (Preview)](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-post-function/)
