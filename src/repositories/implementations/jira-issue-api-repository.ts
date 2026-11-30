import api, { route } from "@forge/api";
import type { EvidenceItem } from "../../domain/evidence-item";
import {
  getAssessmentIssueKey,
  type AssessmentRepositoryInput,
} from "../assessment-repository-input";
import type { JiraIssueRepository } from "../jira-issue-repository";

type ApprovalStateValue = string | null;

interface ApprovalStateConfiguration {
  incompleteValues: readonly ApprovalStateValue[];
  completeValues: readonly ApprovalStateValue[];
}

export type JiraApprovalConfiguration =
  | (ApprovalStateConfiguration & {
      kind: "workflow-status";
    })
  | (ApprovalStateConfiguration & {
      kind: "custom-field";
      fieldId: string;
    });

export interface JiraIssueApiResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type JiraIssueRequester = (
  issueKey: string,
  field: string,
) => Promise<JiraIssueApiResponse>;

const requestJiraAsUser: JiraIssueRequester = (issueKey, field) =>
  api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=${field}`);

export class JiraIssueRepositoryError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "JiraIssueRepositoryError";
  }
}

export class JiraApprovalConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "JiraApprovalConfigurationError";
  }
}

export class JiraIssueApiRepository implements JiraIssueRepository {
  public constructor(
    private readonly approvalConfiguration:
      | JiraApprovalConfiguration
      | undefined,
    private readonly requestJira: JiraIssueRequester = requestJiraAsUser,
  ) {
    if (approvalConfiguration) {
      this.validateConfiguration(approvalConfiguration);
    }
  }

  public async findMissingApprovalEvidence(
    input: AssessmentRepositoryInput,
  ): Promise<EvidenceItem[]> {
    const issueKey = getAssessmentIssueKey(input);
    const configuration = this.approvalConfiguration;
    if (!configuration) {
      throw new JiraApprovalConfigurationError(
        "Jira approval configuration is required before evidence can be evaluated.",
      );
    }

    const field = configuration.kind === "workflow-status"
      ? "status"
      : configuration.fieldId;
    const response = await this.requestJira(issueKey, field);

    if (!response.ok) {
      throw new JiraIssueRepositoryError(
        `Jira issue request failed with status ${response.status}.`,
      );
    }

    const issue = this.asRecord(await response.json(), "Jira issue response");
    const fields = this.asRecord(issue.fields, "Jira issue fields");
    const observedValue = this.readApprovalState(fields, configuration);

    if (configuration.completeValues.includes(observedValue)) {
      return [];
    }

    if (!configuration.incompleteValues.includes(observedValue)) {
      throw new JiraApprovalConfigurationError(
        `Jira approval state ${this.formatState(observedValue)} is not classified as complete or incomplete.`,
      );
    }

    const approvalIdentifier =
      configuration.kind === "workflow-status"
        ? "status"
        : configuration.fieldId;

    return [
      {
        id: `jira-missing-approval:${issueKey}:${approvalIdentifier}`,
        type: "MISSING_APPROVAL",
        title: "Missing Security Approval",
        source: "JIRA",
        sourceId: `${issueKey}:${approvalIdentifier}`,
        description: this.describeIncompleteState(
          observedValue,
          configuration,
        ),
        blocking: true,
      },
    ];
  }

  private validateConfiguration(
    configuration: JiraApprovalConfiguration,
  ): void {
    if (
      configuration.incompleteValues.length === 0 ||
      configuration.completeValues.length === 0
    ) {
      throw new JiraApprovalConfigurationError(
        "Jira approval configuration must classify at least one complete and one incomplete state.",
      );
    }

    const incompleteValues = new Set(configuration.incompleteValues);
    if (
      configuration.completeValues.some((value) =>
        incompleteValues.has(value),
      )
    ) {
      throw new JiraApprovalConfigurationError(
        "Jira approval states cannot be both complete and incomplete.",
      );
    }

    if (
      configuration.kind === "custom-field" &&
      !/^customfield_\d+$/.test(configuration.fieldId)
    ) {
      throw new JiraApprovalConfigurationError(
        "Jira approval custom field must use its customfield_<id> identifier.",
      );
    }
  }

  private readApprovalState(
    fields: Record<string, unknown>,
    configuration: JiraApprovalConfiguration,
  ): ApprovalStateValue {
    if (configuration.kind === "workflow-status") {
      const status = this.asRecord(fields.status, "Jira issue status");
      if (typeof status.id !== "string") {
        throw new JiraIssueRepositoryError(
          "Jira issue status is missing its stable ID.",
        );
      }
      return status.id;
    }

    if (!Object.prototype.hasOwnProperty.call(fields, configuration.fieldId)) {
      throw new JiraIssueRepositoryError(
        `Jira issue response is missing configured field ${configuration.fieldId}.`,
      );
    }

    const value = fields[configuration.fieldId];
    if (value === null) {
      return null;
    }
    if (typeof value === "string") {
      return value;
    }

    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      const fieldValue = (value as Record<string, unknown>).value;
      if (fieldValue === null) {
        return null;
      }
      if (typeof fieldValue === "string") {
        return fieldValue;
      }
    }

    throw new JiraIssueRepositoryError(
      `Jira approval field ${configuration.fieldId} must contain a string or null value.`,
    );
  }

  private asRecord(
    value: unknown,
    description: string,
  ): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new JiraIssueRepositoryError(`${description} is malformed.`);
    }
    return value as Record<string, unknown>;
  }

  private describeIncompleteState(
    value: ApprovalStateValue,
    configuration: JiraApprovalConfiguration,
  ): string {
    if (value === null) {
      return configuration.kind === "workflow-status"
        ? "Jira issue status is unset and configured as an incomplete Security Approval state."
        : `Security Approval field ${configuration.fieldId} is unset.`;
    }

    return configuration.kind === "workflow-status"
      ? `Jira workflow status ${value} is configured as an incomplete Security Approval state.`
      : `Security Approval field ${configuration.fieldId} has the incomplete value ${value}.`;
  }

  private formatState(value: ApprovalStateValue): string {
    return value === null ? "unset" : `"${value}"`;
  }
}
