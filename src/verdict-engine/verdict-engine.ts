import type { ContextGuard } from "../context-guard/contracts/context-guard";
import type { VerdictAssessment } from "../domain/verdict-assessment";
import type { EvidenceItem } from "../domain/evidence-item";
import type { RemediationAction } from "../domain/remediation-action";
import type { VerdictStatus } from "../domain/verdict-status";
import { createVerdictAssessment } from "../domain/assessment-factory";
import { getRulesForEvidenceTypes } from "../domain/rule-catalog";

export const VERDICT_RULES = {
  ANY_BLOCKING_EVIDENCE: "ANY_BLOCKING_EVIDENCE",
  EVIDENCE_EXISTS: "EVIDENCE_EXISTS",
  NO_EVIDENCE: "NO_EVIDENCE",
} as const;

export function deriveVerdictStatus(
  evidence: readonly EvidenceItem[],
): VerdictStatus {
  if (evidence.some((item) => item.blocking)) {
    return "BLOCKED";
  }

  if (evidence.length > 0) {
    return "NEEDS_REVIEW";
  }

  return "READY";
}

function deriveRemediationActions(
  evidence: readonly EvidenceItem[],
): RemediationAction[] {
  const actions = new Map<string, RemediationAction>();

  for (const item of evidence) {
    switch (item.type) {
      case "ADR_CONFLICT":
        actions.set("resolve-adr-conflict", {
          id: "resolve-adr-conflict",
          title: "Resolve the ADR conflict",
          description: "Update or reconcile the conflicting architecture decision.",
        });
        break;
      case "OPEN_INCIDENT":
        actions.set("address-open-incident", {
          id: "address-open-incident",
          title: "Address the open incident",
          description:
            "Review the incident and take the appropriate action before proceeding with approval.",
        });
        break;
      case "MISSING_APPROVAL":
        actions.set("obtain-security-approval", {
          id: "obtain-security-approval",
          title: "Obtain security approval",
          description: "Record the required security approval on the issue.",
        });
        break;
    }
  }

  return Array.from(actions.values());
}

export class VerdictEngine {
  public constructor(private readonly contextGuard: ContextGuard) {}

  public async evaluate(issueKey: string): Promise<VerdictAssessment> {
    const evidence = await this.contextGuard.evaluate(issueKey);
    const status = deriveVerdictStatus(evidence);
    const evaluatedRules = deriveEvaluatedRules(status, evidence);

    return createVerdictAssessment({
      issueKey,
      status,
      evidence,
      remediationActions: deriveRemediationActions(evidence),
      evaluatedRules,
    });
  }
}

function deriveEvaluatedRules(
  status: VerdictStatus,
  evidence: readonly EvidenceItem[],
): string[] {
  const decisionRules: string[] = [];
  switch (status) {
    case "BLOCKED":
      decisionRules.push(VERDICT_RULES.ANY_BLOCKING_EVIDENCE);
      break;
    case "NEEDS_REVIEW":
      decisionRules.push(VERDICT_RULES.EVIDENCE_EXISTS);
      break;
    case "READY":
      decisionRules.push(VERDICT_RULES.NO_EVIDENCE);
      break;
  }

  const catalogRuleIds = getRulesForEvidenceTypes(
    evidence.map((item) => item.type),
  ).map((rule) => rule.id);

  return [...decisionRules, ...catalogRuleIds];
}
