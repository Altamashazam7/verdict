import type { DecisionTrace } from "./decision-trace";
import type { EvidenceItem } from "./evidence-item";
import type { RemediationAction } from "./remediation-action";
import type { VerdictAssessment } from "./verdict-assessment";
import {
  DecisionTraceSchema,
  EvidenceItemSchema,
  RemediationActionSchema,
  VerdictAssessmentSchema,
} from "./schemas";

export function validateEvidenceItem(value: unknown): EvidenceItem {
  return EvidenceItemSchema.parse(value);
}

export function validateRemediationAction(value: unknown): RemediationAction {
  return RemediationActionSchema.parse(value);
}

export function validateDecisionTrace(value: unknown): DecisionTrace {
  return DecisionTraceSchema.parse(value);
}

export function validateVerdictAssessment(value: unknown): VerdictAssessment {
  return VerdictAssessmentSchema.parse(value);
}
