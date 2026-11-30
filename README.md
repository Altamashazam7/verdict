# Verdict

**Explainable readiness assessments for Jira work.**

Verdict brings a work item's decision, supporting evidence, and recommended next
steps together in its Jira view. It demonstrates how reviewers can see not only
whether work is ready, but why the assessment reached that outcome.

> **Demo status:** Verdict is a working Jira prototype. The current scenarios
> use fixed in-memory demo data; they do not collect live Jira, Confluence, or
> Jira Service Management (JSM) evidence. When complete Forge environment
> configuration is provided, the resolver selects the live integrations
> instead; otherwise the UI marks results as **DEMO MODE**.

## The problem

Jira issues describe planned work, but important approval context can be spread
across architecture decisions, active incidents, and required approvals.
Reviewers must find and reconcile that context themselves. This makes reviews
slower and leaves it harder to understand why work was approved or held back.

## The solution

Verdict presents a readiness decision alongside the Jira issue. It organizes
evidence, applies deterministic status rules, and shows the reviewer the
evidence behind the result, the rule that was evaluated, and suggested
remediation.

The assessment rules are deliberately simple:

| Evidence in the assessment | Verdict |
| --- | --- |
| At least one item is marked blocking | `BLOCKED` |
| Evidence exists, but none is blocking | `NEEDS_REVIEW` |
| No evidence items exist | `READY` |

## Key features

- **Verdict banner:** see `BLOCKED`, `NEEDS_REVIEW`, or `READY` at a glance.
- **Demo Story:** understand the scenario and its main reasons in plain
  language.
- **Scenario Navigator:** switch between the included Jira demo scenarios.
- **Evidence cards:** inspect each evidence description, source label, and
  blocking or review state.
- **Remediation actions:** see suggested next steps associated with the
  assessment.
- **Decision trace:** inspect the outcome, blocking evidence IDs, evaluated
  rules, and generation time.
- **Deterministic rules:** the same evidence and rules produce the same status.

Remediation cards are recommendations in this demo; they do not perform Jira
updates or resolve the underlying evidence.

## Architecture overview

The Jira view invokes a Forge resolver, which runs the Verdict assessment
pipeline and returns a presentation model for the UI.

```text
Jira issue view
  -> Forge resolver
  -> Runtime selection
       -> complete Forge config: JiraIssueContextSource
            -> one AssessmentContext snapshot
                 -> live Jira evidence
                 -> live Confluence evidence
                 -> live JSM evidence
       -> incomplete config: all-in-memory demo engine
  -> validated assessment and decision trace
  -> presentation model rendered in the Jira view
```

The Verdict engine derives a status from the evidence, maps evidence types to
remediation guidance, records the rules used, and validates the assessment.
The demo engine remains wired to in-memory repositories and scenario fixtures.
Live evaluation collects one issue snapshot before running the repositories.

## Demo scenarios

Choose a scenario in the Jira view's **Demo scenario** selector:

| Issue | Verdict | What it demonstrates |
| --- | --- | --- |
| **KAN-4** | `BLOCKED` | Three blocking items: ADR-21's OAuth 2.1 requirement conflicts with the issue's OAuth 2.0 reference; incident INC-92 is open; Security Approval is incomplete. |
| **KAN-5** | `READY` | The separate fixture contains no evidence, so the `NO_EVIDENCE` rule returns READY. |
| **KAN-6** | `NEEDS_REVIEW` | An open P2 incident is present as non-blocking evidence and requires review. |
| **KAN-7** | `BLOCKED` | A blocking ADR-32 conflict: the ADR requires `data.residency=eu`, while the issue proposes `data.residency=us`. |

These are separate, fixed demo scenarios. KAN-5 is not KAN-4 after remediation;
the demo does not update issues or resolve evidence.

## Screenshots

Screenshots are not included yet. Add captures of the actual Jira experience in
`docs/images/` and replace these placeholders:

| View | Screenshot |
| --- | --- |
| KAN-4 blocked overview and evidence | _Screenshot placeholder: `docs/images/kan-4-blocked.png`_ |
| KAN-4 remediation actions and expanded decision trace | _Screenshot placeholder: `docs/images/kan-4-decision-trace.png`_ |
| KAN-5 ready state | _Screenshot placeholder: `docs/images/kan-5-ready.png`_ |
| KAN-6 needs-review state | _Screenshot placeholder: `docs/images/kan-6-needs-review.png`_ |

## Local development

### Prerequisites

- Node.js and npm.
- The Forge CLI, authenticated with an Atlassian developer account.
- Access to a Jira site where you can install or run the app.

### Install dependencies and build the Jira UI

From the repository root:

```bash
npm ci
cd static/hello-world
npm ci
npm run build
```

The Forge app manifest references the built UI in
`static/hello-world/build`.

### Run the app in Jira

Return to the repository root, then start the Forge development tunnel:

```bash
cd ../..
forge tunnel
```

Follow the Forge CLI prompts to run the app on your development Jira site. Run
Forge commands from the repository root.

## Testing

Run the automated test suite from the repository root:

```bash
npm test
```

The project uses Vitest.

## Current limitations

- Demo evidence comes from in-memory repositories and fixtures. Live
  integrations require complete, tenant-specific Forge environment values and
  connected-site validation.
- Evidence freshness is not shown. In demo mode, an empty fixture can produce
  READY; the runtime mode label makes clear that live sources were not checked.
- Remediation actions are informational and do not update product data.
- The scenarios are fixed. Resolving KAN-4 evidence does not make KAN-4 READY.
- The demo does not enforce an approval workflow or keep an audit history of
  prior assessments.

## Future roadmap

- Complete connected-site validation for the permission-aware live Jira,
  Confluence, and JSM repositories.
- Preserve evidence provenance, freshness, and collection failures so missing
  data cannot be mistaken for an empty assessment.
- Support customer-configured evidence relationships and deterministic policy
  rules.
- Connect remediation guidance to verified workflows and reassess after the
  underlying evidence changes.
- Add operational visibility and audit-ready assessment history.

## More information

- [Product thesis](docs/product-thesis.md)
- [Verdict rules](docs/rules.md)
- [Codegeist demo overview](docs/codegeist-demo.md)
- [Judge walkthrough](docs/judge-walkthrough.md)
- [90-second recording script](docs/demo-recording-script.md)
- [Runtime configuration](docs/integrations/runtime-configuration.md)
