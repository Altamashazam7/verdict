import type { EvidenceType } from "./evidence-item";

export interface RuleDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly blocking: boolean;
  readonly evidenceTypes: readonly EvidenceType[];
}
