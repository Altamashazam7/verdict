import { AssessmentContextGuard } from "../context-guard/services/assessment-context-guard";
import { InMemoryContextGuard } from "../context-guard/services/in-memory-context-guard";
import {
  JiraIssueContextSource,
  type JiraContextConfiguration,
} from "../context-guard/services/jira-issue-context-source";
import { InMemoryConfluenceRepository } from "../repositories/implementations/in-memory-confluence-repository";
import {
  ConfluenceApiRepository,
  type ConfluenceApiRepositoryConfiguration,
} from "../repositories/implementations/confluence-api-repository";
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

export interface LiveVerdictEngineConfiguration {
  jiraApproval: JiraApprovalConfiguration;
  jsmIncident: JsmIncidentConfiguration;
  jiraContext: JiraContextConfiguration;
  confluence: ConfluenceApiRepositoryConfiguration;
}

export function createVerdictEngine(
  configuration: LiveVerdictEngineConfiguration,
): VerdictEngine {
  const contextSource = new JiraIssueContextSource(configuration.jiraContext);
  const contextGuard = new AssessmentContextGuard(
    contextSource,
    new JiraIssueApiRepository(configuration.jiraApproval),
    new ConfluenceApiRepository(configuration.confluence),
    new JsmRequestApiRepository(configuration.jsmIncident),
  );
  return new VerdictEngine(contextGuard);
}

export function createDemoVerdictEngine(): VerdictEngine {
  return createEngine(
    new InMemoryJiraIssueRepository(),
    new InMemoryJsmRepository(),
  );
}
