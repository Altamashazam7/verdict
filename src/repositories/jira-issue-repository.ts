import type { EvidenceItem } from "../domain/evidence-item";

export interface JiraIssueRepository {
  /** Returns missing-approval evidence associated with the Jira issue. */
  findMissingApprovalEvidence(issueKey: string): Promise<EvidenceItem[]>;
}
