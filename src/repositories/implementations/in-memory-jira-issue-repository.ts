import type { EvidenceItem } from "../../domain/evidence-item";
import type { JiraIssueRepository } from "../jira-issue-repository";

const KAN_4_MISSING_APPROVAL: readonly EvidenceItem[] = [
  {
    id: "missing-security-approval",
    type: "MISSING_APPROVAL",
    title: "Missing Security Approval",
    source: "JIRA",
    sourceId: "KAN-4-SECURITY-APPROVAL",
    description: "The Security Approval workflow step is incomplete.",
    blocking: true,
  },
];

export class InMemoryJiraIssueRepository implements JiraIssueRepository {
  public async findMissingApprovalEvidence(
    issueKey: string,
  ): Promise<EvidenceItem[]> {
    if (issueKey !== "KAN-4") {
      return [];
    }

    return KAN_4_MISSING_APPROVAL.map((item) => ({ ...item }));
  }
}
