import type { VerdictStatus } from "./verdict-status";

export interface DecisionTrace {
  status: VerdictStatus;
  blockingEvidenceIds: string[];
  evaluatedRules: string[];
  generatedAt: string;
}
