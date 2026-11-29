import type { EvidenceItem } from "../domain/evidence-item";
import type { AssessmentContext } from "../context-guard/types/assessment-context";

export type ConfluenceRepositoryInput = string | AssessmentContext;

export interface ConfluenceRepository {
  /**
   * Returns architecture-conflict evidence associated with the Jira issue.
   * The issue-key overload is retained for backward-compatible demo callers.
   */
  findArchitectureConflictEvidence(
    context: AssessmentContext,
  ): Promise<EvidenceItem[]>;
  findArchitectureConflictEvidence(
    issueKey: string,
  ): Promise<EvidenceItem[]>;
  findArchitectureConflictEvidence(
    input: ConfluenceRepositoryInput,
  ): Promise<EvidenceItem[]>;
}
