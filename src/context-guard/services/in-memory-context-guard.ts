import type { EvidenceItem } from "../../domain/evidence-item";
import type { ConfluenceRepository } from "../../repositories/confluence-repository";
import type { JiraIssueRepository } from "../../repositories/jira-issue-repository";
import type { JsmRepository } from "../../repositories/jsm-repository";
import type { ContextGuard } from "../contracts/context-guard";

export class InMemoryContextGuard implements ContextGuard {
  public constructor(
    private readonly jiraIssueRepository: JiraIssueRepository,
    private readonly confluenceRepository: ConfluenceRepository,
    private readonly jsmRepository: JsmRepository,
  ) {}

  public async evaluate(issueKey: string): Promise<EvidenceItem[]> {
    const [jiraEvidence, confluenceEvidence, jsmEvidence] = await Promise.all([
      this.jiraIssueRepository.findMissingApprovalEvidence(issueKey),
      this.confluenceRepository.findArchitectureConflictEvidence(issueKey),
      this.jsmRepository.findOpenIncidentEvidence(issueKey),
    ]);

    return [...confluenceEvidence, ...jsmEvidence, ...jiraEvidence].map(
      (item) => ({ ...item }),
    );
  }
}
