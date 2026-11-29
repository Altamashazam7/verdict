import type { EvidenceType } from "./evidence-item";
import type { RuleDefinition } from "./rule-definition";

export const RULE_CATALOG = [
  {
    id: "ADR_CONFLICT",
    name: "ADR Conflict",
    description:
      "The work item conflicts with an approved architecture decision.",
    blocking: true,
    evidenceTypes: ["ADR_CONFLICT"],
  },
  {
    id: "OPEN_INCIDENT",
    name: "Open Incident",
    description: "An unresolved incident is related to the work item.",
    blocking: true,
    evidenceTypes: ["OPEN_INCIDENT"],
  },
  {
    id: "MISSING_APPROVAL",
    name: "Missing Approval",
    description: "A required approval has not been completed.",
    blocking: true,
    evidenceTypes: ["MISSING_APPROVAL"],
  },
] as const satisfies readonly RuleDefinition[];

export function getRulesForEvidenceTypes(
  evidenceTypes: readonly EvidenceType[],
): readonly RuleDefinition[] {
  const evidenceTypeSet = new Set(evidenceTypes);

  return RULE_CATALOG.filter((rule) =>
    rule.evidenceTypes.some((type) => evidenceTypeSet.has(type)),
  );
}
