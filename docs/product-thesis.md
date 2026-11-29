# Product thesis

## The problem

Jira captures the work, but approval confidence often depends on context spread
across architecture decisions, active incidents, and required approvals.
Reviewers must find and reconcile that context themselves. Important risks can be
missed, while approval discussions become slow and difficult to audit.

## The thesis

**Verdict is an explainable readiness assessment for Jira work.** Before work is
approved, Verdict brings relevant evidence together, applies deterministic
blocking rules, and shows the specific remediation needed to reach readiness.

Verdict is designed to answer three questions:

1. **Can this work proceed?** A clear `READY`, `NEEDS_REVIEW`, or `BLOCKED`
   status.
2. **Why did it get that status?** Evidence items and a decision trace showing
   the blocking evidence IDs and evaluated rule.
3. **What should happen next?** Remediation actions tied to the evidence.

## Why this matters

- **Safer approvals:** known conflicts, incidents, and missing approvals become
  visible before a reviewer says yes.
- **Faster reviews:** reviewers receive the reasons and next steps instead of
  starting with a manual search.
- **Consistent decisions:** the same evidence produces the same verdict under
  the same rules.
- **Trust through explanation:** a reviewer can inspect evidence and rules
  rather than accept an unexplained score.

## Why Verdict is different

Verdict is not another status dashboard. It connects evidence to a decision and
to the action required to change that decision. The decision is deterministic:
blocking evidence blocks; non-blocking evidence requires review; no evidence
produces ready.

## Example: KAN-4

KAN-4 references OAuth 2.0 while ADR-21 requires OAuth 2.1. INC-92 is still open
for the authentication platform, and the Security Approval workflow step is
incomplete. Verdict returns `BLOCKED`, identifies those three items, and names
remediation for each. After the discrepancies are resolved, an assessment with
no remaining evidence can return `READY`.

## Product direction

The domain model is intentionally evidence-first and source-aware, covering
Jira, Confluence, and JSM evidence. A production product would need authorized,
reliable source collection; evidence freshness and provenance; and a clear
policy for source failures. Verdict should never mistake a failed evidence
collection for an issue with no evidence.

## Demo scope today

The current implementation demonstrates the domain model, deterministic
VerdictEngine, decision trace, validation, and an in-memory KAN-4 fixture. It
does not yet fetch live Jira, Confluence, or JSM data, enforce an approval
workflow, or support a live KAN-4 remediation transition. The product thesis is
the intended workflow; those integrations and controls are future product work.
