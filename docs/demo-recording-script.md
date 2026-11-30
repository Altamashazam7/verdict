# 90-second Verdict demo recording script

| Time | On screen and narration |
| --- | --- |
| 0:00–0:12 | **Show the Verdict panel on KAN-4.** “Jira tells us what work is planned, but reviewers often need context from architecture decisions, incidents, and approvals before they can say it is ready. Verdict brings the decision and its reasons into the issue view.” |
| 0:12–0:30 | **Hold on the BLOCKED banner and story summary.** “KAN-4 is blocked. This demo assessment has three blocking concerns: ADR-21 requires OAuth 2.1 while the issue references OAuth 2.0; incident INC-92 is still open; and Security Approval is incomplete.” |
| 0:30–0:47 | **Move down the evidence cards, then remediation cards.** “Each evidence card shows its source and why it matters. The remediation cards make the next steps concrete: reconcile the ADR, resolve the incident, and obtain security approval.” |
| 0:47–1:02 | **Expand Decision trace.** “This is the reasoning behind the result: the blocking evidence IDs and evaluated rules are visible, with the time the assessment was generated. Verdict is rule-driven and inspectable, not an unexplained score.” |
| 1:02–1:16 | **Use the scenario selector to choose KAN-5.** “Now I’ll switch to a separate scenario. KAN-5 has no evidence in its demo assessment, so the same rules return READY, with no remediation actions.” |
| 1:16–1:30 | **Show KAN-5's empty evidence area and trace.** “That is the contrast: blocking evidence means BLOCKED; no evidence means READY. These are fixed in-memory demo scenarios in the default unconfigured mode, not live source integrations, and KAN-5 is not KAN-4 after remediation.” |

## Recording notes

- Keep the panel and scenario selector visible when switching scenarios.
- Expand the decision trace on KAN-4 before moving to KAN-5.
- The UI may show generated timestamps; describe the trace fields rather than
  reading a timestamp aloud.
- Do not imply that selecting a remediation card changes Jira or resolves an
  evidence item.
