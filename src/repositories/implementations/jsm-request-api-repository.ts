import api, { route } from "@forge/api";
import type { EvidenceItem } from "../../domain/evidence-item";
import {
  getAssessmentIssueKey,
  type AssessmentRepositoryInput,
} from "../assessment-repository-input";
import type { JsmRepository } from "../jsm-repository";

interface JsmSearchRequest {
  jql: string;
  fields: string[];
  maxResults: number;
}

interface JsmSearchResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export interface JsmIncidentConfiguration {
  serviceProjectKey: string;
  incidentIssueTypeId: string;
  blockingPriorityIds: readonly string[];
  reviewPriorityIds: readonly string[];
  blockingPriorityNames?: readonly string[];
  reviewPriorityNames?: readonly string[];
  authenticationServiceComponentIds: readonly string[];
  authenticationServiceName: string;
}

type JsmSearchRequester = (
  request: JsmSearchRequest,
) => Promise<JsmSearchResponse>;

const requestJiraAsUser: JsmSearchRequester = (request) =>
  api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
  });

const MAX_RESULTS = 100;
const INCIDENT_FIELDS = [
  "key",
  "summary",
  "issuetype",
  "status",
  "priority",
  "issuelinks",
  "components",
];

export class JsmRequestConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "JsmRequestConfigurationError";
  }
}

export class JsmRequestRepositoryError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "JsmRequestRepositoryError";
  }
}

export class JsmRequestApiRepository implements JsmRepository {
  public constructor(
    private readonly configuration: JsmIncidentConfiguration | undefined,
    private readonly searchJira: JsmSearchRequester = requestJiraAsUser,
  ) {
    if (configuration) {
      this.validateConfiguration(configuration);
    }
  }

  public async findOpenIncidentEvidence(
    input: AssessmentRepositoryInput,
  ): Promise<EvidenceItem[]> {
    const issueKey = getAssessmentIssueKey(input);
    const configuration = this.configuration;
    if (!configuration) {
      throw new JsmRequestConfigurationError(
        "JSM incident configuration is required before evidence can be evaluated.",
      );
    }

    if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey)) {
      throw new JsmRequestRepositoryError(
        "The Jira issue key is malformed.",
      );
    }

    const searchResponse = await this.searchJira({
      jql: `project = ${configuration.serviceProjectKey} AND issuetype = ${configuration.incidentIssueTypeId} AND issue in linkedIssues("${issueKey}")`,
      fields: [...INCIDENT_FIELDS],
      maxResults: MAX_RESULTS,
    });

    if (!searchResponse.ok) {
      throw new JsmRequestRepositoryError(
        `Jira incident search failed with status ${searchResponse.status}.`,
      );
    }

    const searchResult = this.asRecord(
      await searchResponse.json(),
      "Jira incident search response",
    );
    if (searchResult.isLast !== true) {
      throw new JsmRequestRepositoryError(
        "Jira incident search results are incomplete; refusing to return partial evidence.",
      );
    }

    const issues = this.asArray(
      searchResult.issues,
      "Jira incident search issues",
    );
    const evidence = issues
      .map((issue) =>
        this.toEvidenceItem(issue, issueKey, configuration),
      )
      .filter((item): item is EvidenceItem => item !== undefined);

    return evidence.sort((left, right) =>
      left.sourceId < right.sourceId
        ? -1
        : left.sourceId > right.sourceId
          ? 1
          : 0,
    );
  }

  private validateConfiguration(
    configuration: JsmIncidentConfiguration,
  ): void {
    if (!/^[A-Z][A-Z0-9_]*$/.test(configuration.serviceProjectKey)) {
      throw new JsmRequestConfigurationError(
        "The JSM service project key is invalid.",
      );
    }

    if (!/^\d+$/.test(configuration.incidentIssueTypeId)) {
      throw new JsmRequestConfigurationError(
        "The JSM incident issue type must use its numeric ID.",
      );
    }

    this.validatePriorityValues(
      configuration.blockingPriorityIds,
      configuration.blockingPriorityNames ?? [],
      "blocking priority",
    );
    this.validatePriorityValues(
      configuration.reviewPriorityIds,
      configuration.reviewPriorityNames ?? [],
      "review priority",
    );
    this.validateIdList(
      configuration.authenticationServiceComponentIds,
      "authentication service component",
    );

    const blockingPriorityIds = new Set(configuration.blockingPriorityIds);
    const blockingPriorityNames = new Set(
      configuration.blockingPriorityNames ?? [],
    );
    if (
      configuration.reviewPriorityIds.some((id) =>
        blockingPriorityIds.has(id),
      ) ||
      (configuration.reviewPriorityNames ?? []).some((name) =>
        blockingPriorityNames.has(name),
      )
    ) {
      throw new JsmRequestConfigurationError(
        "A Jira priority cannot be configured as both blocking and review.",
      );
    }

    if (configuration.authenticationServiceName.trim().length === 0) {
      throw new JsmRequestConfigurationError(
        "The authentication service name is required.",
      );
    }
  }

  private validateIdList(values: readonly string[], label: string): void {
    if (
      values.length === 0 ||
      values.some((value) => !/^\d+$/.test(value))
    ) {
      throw new JsmRequestConfigurationError(
        `At least one valid numeric ID is required for ${label}.`,
      );
    }
  }

  private validatePriorityValues(
    ids: readonly string[],
    names: readonly string[],
    label: string,
  ): void {
    if (ids.length > 0) {
      this.validateIdList(ids, label);
    }
    if (
      ids.length === 0 &&
      names.length === 0
    ) {
      throw new JsmRequestConfigurationError(
        `At least one priority ID or name is required for ${label}.`,
      );
    }
    if (names.some((name) => name.trim().length === 0)) {
      throw new JsmRequestConfigurationError(
        `Priority names for ${label} must be non-empty.`,
      );
    }
  }

  private toEvidenceItem(
    issueValue: unknown,
    issueKey: string,
    configuration: JsmIncidentConfiguration,
  ): EvidenceItem | undefined {
    const issue = this.asRecord(issueValue, "Jira incident");
    const incidentKey = this.asString(issue.key, "Jira incident key");
    const fields = this.asRecord(issue.fields, "Jira incident fields");
    const issueType = this.asRecord(fields.issuetype, "Jira incident issue type");

    if (issueType.id !== configuration.incidentIssueTypeId) {
      throw new JsmRequestRepositoryError(
        `Jira search returned an unexpected issue type for ${incidentKey}.`,
      );
    }

    if (!this.isLinkedTo(fields.issuelinks, issueKey)) {
      throw new JsmRequestRepositoryError(
        `Jira search returned ${incidentKey} without the configured issue link to ${issueKey}.`,
      );
    }

    const status = this.asRecord(fields.status, "Jira incident status");
    const statusCategory = this.asRecord(
      status.statusCategory,
      "Jira incident status category",
    );
    const categoryKey = this.asString(
      statusCategory.key,
      "Jira incident status category key",
    );

    if (categoryKey === "done") {
      return undefined;
    }
    if (categoryKey !== "new" && categoryKey !== "indeterminate") {
      throw new JsmRequestRepositoryError(
        `Jira incident ${incidentKey} has an unrecognized status category.`,
      );
    }

    const priority = this.asRecord(fields.priority, "Jira incident priority");
    const priorityId = this.asString(priority.id, "Jira incident priority ID");
    const priorityName =
      typeof priority.name === "string" ? priority.name : undefined;
    const isBlockingPriority =
      configuration.blockingPriorityIds.includes(priorityId) ||
      (priorityName !== undefined &&
        (configuration.blockingPriorityNames ?? []).includes(priorityName));
    const isReviewPriority =
      configuration.reviewPriorityIds.includes(priorityId) ||
      (priorityName !== undefined &&
        (configuration.reviewPriorityNames ?? []).includes(priorityName));
    if (isBlockingPriority && isReviewPriority) {
      throw new JsmRequestConfigurationError(
        `Jira priority ${priorityName ?? priorityId} is classified as both blocking and review.`,
      );
    }
    if (!isBlockingPriority && !isReviewPriority) {
      throw new JsmRequestConfigurationError(
        `Jira priority ${priorityName ?? priorityId} is not classified as P1 or non-P1 (blocking or review).`,
      );
    }

    const components = this.asArray(
      fields.components,
      "Jira incident components",
    );
    const componentIds = components.map((component) =>
      this.asString(
        this.asRecord(component, "Jira incident component").id,
        "Jira incident component ID",
      ),
    );
    if (
      !componentIds.some((id) =>
        configuration.authenticationServiceComponentIds.includes(id),
      )
    ) {
      return undefined;
    }

    const summary = this.asString(fields.summary, "Jira incident summary");
    const priorityLabel = priorityName ?? `configured priority ${priorityId}`;

    return {
      id: `jsm-open-incident:${incidentKey}`,
      type: "OPEN_INCIDENT",
      title: priorityName
        ? `Open ${priorityName} Incident`
        : isBlockingPriority
          ? "Open Blocking Incident"
          : "Open Review Incident",
      source: "JSM",
      sourceId: incidentKey,
      description: `${incidentKey} remains open at ${priorityLabel}, is linked to ${issueKey}, and is associated with ${configuration.authenticationServiceName}. Summary: ${summary}`,
      blocking: isBlockingPriority,
    };
  }

  private isLinkedTo(issueLinks: unknown, issueKey: string): boolean {
    const links = this.asArray(issueLinks, "Jira issue links");

    return links.some((linkValue) => {
      const link = this.asRecord(linkValue, "Jira issue link");
      return ["inwardIssue", "outwardIssue"].some((direction) => {
        const linkedIssueValue = link[direction];
        if (linkedIssueValue === undefined) {
          return false;
        }

        const linkedIssue = this.asRecord(
          linkedIssueValue,
          "Linked Jira issue",
        );
        return linkedIssue.key === issueKey;
      });
    });
  }

  private asRecord(
    value: unknown,
    description: string,
  ): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new JsmRequestRepositoryError(`${description} is malformed.`);
    }
    return value as Record<string, unknown>;
  }

  private asArray(value: unknown, description: string): unknown[] {
    if (!Array.isArray(value)) {
      throw new JsmRequestRepositoryError(`${description} is malformed.`);
    }
    return value;
  }

  private asString(value: unknown, description: string): string {
    if (typeof value !== "string" || value.length === 0) {
      throw new JsmRequestRepositoryError(`${description} is malformed.`);
    }
    return value;
  }
}
