import type { EvidenceItem } from "../domain/evidence-item";
import type { AssessmentRepositoryInput } from "./assessment-repository-input";

export type ConfluenceRepositoryInput = AssessmentRepositoryInput;

export interface ConfluenceRepository {
  /**
   * Returns architecture-conflict evidence associated with the Jira issue.
   * Demo callers may continue passing an issue key instead of a snapshot.
   */
  findArchitectureConflictEvidence(
    input: ConfluenceRepositoryInput,
  ): Promise<EvidenceItem[]>;
}
