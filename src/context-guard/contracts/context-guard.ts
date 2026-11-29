import type { EvidenceItem } from "../../domain/evidence-item";

export interface ContextGuard {
  evaluate(issueKey: string): Promise<EvidenceItem[]>;
}
