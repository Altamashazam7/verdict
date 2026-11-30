import type { EvidenceItem } from "../domain/evidence-item";
import type { AssessmentRepositoryInput } from "./assessment-repository-input";

export interface JiraIssueRepository {
  /** Returns missing-approval evidence for the supplied issue or snapshot. */
  findMissingApprovalEvidence(
    input: AssessmentRepositoryInput,
  ): Promise<EvidenceItem[]>;
}
