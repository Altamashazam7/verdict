import { InMemoryContextGuard } from "../context-guard/services/in-memory-context-guard";
import { InMemoryConfluenceRepository } from "../repositories/implementations/in-memory-confluence-repository";
import { InMemoryJiraIssueRepository } from "../repositories/implementations/in-memory-jira-issue-repository";
import { InMemoryJsmRepository } from "../repositories/implementations/in-memory-jsm-repository";
import type { JiraIssueRepository } from "../repositories/jira-issue-repository";
import {
  JiraIssueApiRepository,
  type JiraApprovalConfiguration,
} from "../repositories/implementations/jira-issue-api-repository";
import {
  JsmRequestApiRepository,
  type JsmIncidentConfiguration,
} from "../repositories/implementations/jsm-request-api-repository";
import type { JsmRepository } from "../repositories/jsm-repository";
import { VerdictEngine } from "./verdict-engine";

function createEngine(
  jiraIssueRepository: JiraIssueRepository,
  jsmRepository: JsmRepository,
): VerdictEngine {
  const contextGuard = new InMemoryContextGuard(
    jiraIssueRepository,
    new InMemoryConfluenceRepository(),
    jsmRepository,
  );

  return new VerdictEngine(contextGuard);
}

export function createVerdictEngine(
  approvalConfiguration: JiraApprovalConfiguration,
  jsmConfiguration: JsmIncidentConfiguration,
): VerdictEngine {
  return createEngine(
    new JiraIssueApiRepository(approvalConfiguration),
    new JsmRequestApiRepository(jsmConfiguration),
  );
}

export function createDemoVerdictEngine(): VerdictEngine {
  return createEngine(
    new InMemoryJiraIssueRepository(),
    new InMemoryJsmRepository(),
  );
}
