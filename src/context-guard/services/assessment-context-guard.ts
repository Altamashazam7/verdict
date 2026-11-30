import type { EvidenceItem } from "../../domain/evidence-item";
import type { ConfluenceRepository } from "../../repositories/confluence-repository";
import type { JiraIssueRepository } from "../../repositories/jira-issue-repository";
import type { JsmRepository } from "../../repositories/jsm-repository";
import type { ContextGuard } from "../contracts/context-guard";
import type { ContextSource } from "../contracts/context-source";

export class AssessmentContextGuard implements ContextGuard {
  public constructor(
    private readonly contextSource: ContextSource,
    private readonly jiraIssueRepository: JiraIssueRepository,
    private readonly confluenceRepository: ConfluenceRepository,
    private readonly jsmRepository: JsmRepository,
  ) {}

  public async evaluate(issueKey: string): Promise<EvidenceItem[]> {
    const context = await this.contextSource.collect(issueKey);
    const [jiraEvidence, confluenceEvidence, jsmEvidence] = await Promise.all([
      this.jiraIssueRepository.findMissingApprovalEvidence(context),
      this.confluenceRepository.findArchitectureConflictEvidence(context),
      this.jsmRepository.findOpenIncidentEvidence(context),
    ]);

    return [...confluenceEvidence, ...jsmEvidence, ...jiraEvidence].map(
      (item) => ({ ...item }),
    );
  }
}
