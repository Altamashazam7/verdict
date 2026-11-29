import type { VerdictAssessment } from "./verdict-assessment";

export function formatAssessmentSummary(
  assessment: VerdictAssessment,
): string {
  const blockingEvidence = assessment.evidence.filter(
    (item) => item.blocking,
  );
  const blockingLines =
    blockingEvidence.length > 0
      ? blockingEvidence.map(
          (item) =>
            `- ${item.title} (${item.source}: ${item.sourceId}) - ${item.description}`,
        )
      : ["- None"];
  const remediationLines =
    assessment.remediationActions.length > 0
      ? assessment.remediationActions.map(
          (action) => `- ${action.title} - ${action.description}`,
        )
      : ["- None"];
  const blockingIds =
    assessment.decisionTrace.blockingEvidenceIds.length > 0
      ? assessment.decisionTrace.blockingEvidenceIds.join(", ")
      : "None";
  const evaluatedRules =
    assessment.decisionTrace.evaluatedRules.length > 0
      ? assessment.decisionTrace.evaluatedRules.join(", ")
      : "None";

  return [
    `Verdict: ${assessment.status}`,
    `Issue: ${assessment.issueKey}`,
    "",
    "Blocking evidence:",
    ...blockingLines,
    "",
    "Remediation actions:",
    ...remediationLines,
    "",
    "Decision trace:",
    `- Status: ${assessment.decisionTrace.status}`,
    `- Blocking evidence IDs: ${blockingIds}`,
    `- Evaluated rules: ${evaluatedRules}`,
    `- Generated: ${assessment.decisionTrace.generatedAt}`,
  ].join("\n");
}
