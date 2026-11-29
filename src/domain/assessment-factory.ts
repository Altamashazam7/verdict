import type { DecisionTrace } from "./decision-trace";
import type { EvidenceItem } from "./evidence-item";
import type { RemediationAction } from "./remediation-action";
import type { VerdictAssessment } from "./verdict-assessment";
import type { VerdictStatus } from "./verdict-status";
import {
  validateDecisionTrace,
  validateVerdictAssessment,
} from "./validation";

export function createDecisionTrace(input: {
  status: VerdictStatus;
  evidence: readonly EvidenceItem[];
  evaluatedRules: string[];
  generatedAt: string;
}): DecisionTrace {
  return validateDecisionTrace({
    status: input.status,
    blockingEvidenceIds: input.evidence
      .filter((item) => item.blocking)
      .map((item) => item.id),
    evaluatedRules: input.evaluatedRules,
    generatedAt: input.generatedAt,
  });
}

export function createVerdictAssessment(input: {
  issueKey: string;
  status: VerdictStatus;
  evidence: EvidenceItem[];
  remediationActions: RemediationAction[];
  evaluatedRules: string[];
  evaluatedAt?: string;
}): VerdictAssessment {
  const evaluatedAt = input.evaluatedAt ?? new Date().toISOString();
  const decisionTrace = createDecisionTrace({
    status: input.status,
    evidence: input.evidence,
    evaluatedRules: input.evaluatedRules,
    generatedAt: evaluatedAt,
  });

  return validateVerdictAssessment({
    issueKey: input.issueKey,
    status: input.status,
    evidence: input.evidence,
    remediationActions: input.remediationActions,
    evaluatedAt,
    decisionTrace,
  });
}
