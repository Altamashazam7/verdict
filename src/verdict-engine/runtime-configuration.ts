import type {
  JiraContextConfiguration,
  JiraRequirementConfiguration,
} from "../context-guard/services/jira-issue-context-source";
import type { JiraApprovalConfiguration } from "../repositories/implementations/jira-issue-api-repository";
import type { ConfluenceApiRepositoryConfiguration } from "../repositories/implementations/confluence-api-repository";
import type { JsmIncidentConfiguration } from "../repositories/implementations/jsm-request-api-repository";
import type { LiveVerdictEngineConfiguration } from "./verdict-engine-factory";

export type RuntimeEnvironment = Readonly<
  Record<string, string | undefined>
>;

export class RuntimeConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "RuntimeConfigurationError";
  }
}

export function loadLiveVerdictEngineConfiguration(
  environment: RuntimeEnvironment,
): LiveVerdictEngineConfiguration | undefined {
  const approvalMode = readValue(environment, "VERDICT_JIRA_APPROVAL_MODE");
  if (!approvalMode) {
    return undefined;
  }
  if (approvalMode !== "workflow-status" && approvalMode !== "custom-field") {
    throw new RuntimeConfigurationError(
      "VERDICT_JIRA_APPROVAL_MODE must be workflow-status or custom-field.",
    );
  }

  const requiredValues = [
    "VERDICT_JIRA_APPROVAL_COMPLETE_VALUES",
    "VERDICT_JIRA_APPROVAL_INCOMPLETE_VALUES",
    "VERDICT_JIRA_ADR_FIELD_ID",
    "VERDICT_JIRA_SERVICE_FIELD_ID",
    "VERDICT_JIRA_REQUIREMENT_FIELDS",
    "VERDICT_JSM_PROJECT_KEY",
    "VERDICT_JSM_INCIDENT_ISSUE_TYPE_ID",
    "VERDICT_JSM_BLOCKING_PRIORITIES",
    "VERDICT_JSM_REVIEW_PRIORITIES",
    "VERDICT_JSM_SERVICE_COMPONENT_IDS",
    "VERDICT_CONFLUENCE_SPACE_KEY",
    "VERDICT_CONFLUENCE_ADR_PROPERTY_KEY",
    "VERDICT_CONFLUENCE_ADR_SCHEMA_VERSION",
  ];
  if (
    requiredValues.some((name) => !readValue(environment, name)) ||
    (approvalMode === "custom-field" &&
      !readValue(environment, "VERDICT_JIRA_APPROVAL_FIELD_ID"))
  ) {
    return undefined;
  }

  if (environment.VERDICT_CONFLUENCE_ADR_SCHEMA_VERSION !== "1") {
    throw new RuntimeConfigurationError(
      "VERDICT_CONFLUENCE_ADR_SCHEMA_VERSION must be 1.",
    );
  }

  const completeValues = parseApprovalValues(
    readRequiredValue(
      environment,
      "VERDICT_JIRA_APPROVAL_COMPLETE_VALUES",
    ),
    "VERDICT_JIRA_APPROVAL_COMPLETE_VALUES",
  );
  const incompleteValues = parseApprovalValues(
    readRequiredValue(
      environment,
      "VERDICT_JIRA_APPROVAL_INCOMPLETE_VALUES",
    ),
    "VERDICT_JIRA_APPROVAL_INCOMPLETE_VALUES",
  );
  if (
    approvalMode === "workflow-status" &&
    [...completeValues, ...incompleteValues].includes(null)
  ) {
    throw new RuntimeConfigurationError(
      "Workflow status approval values cannot include __NULL__.",
    );
  }
  const approvalConfiguration: JiraApprovalConfiguration =
    approvalMode === "workflow-status"
      ? { kind: "workflow-status", completeValues, incompleteValues }
      : {
          kind: "custom-field",
          fieldId: readRequiredValue(
            environment,
            "VERDICT_JIRA_APPROVAL_FIELD_ID",
          ),
          completeValues,
          incompleteValues,
        };

  const serviceKind =
    readValue(environment, "VERDICT_JIRA_SERVICE_KIND") ?? "service";
  if (serviceKind !== "service" && serviceKind !== "system") {
    throw new RuntimeConfigurationError(
      "VERDICT_JIRA_SERVICE_KIND must be service or system.",
    );
  }

  const jiraContext: JiraContextConfiguration = {
    adrReferencesFieldId: readRequiredValue(
      environment,
      "VERDICT_JIRA_ADR_FIELD_ID",
    ),
    applicableServicesFieldId: readRequiredValue(
      environment,
      "VERDICT_JIRA_SERVICE_FIELD_ID",
    ),
    applicableServicesKind: serviceKind,
    proposedRequirements: parseRequirementFields(
      readRequiredValue(environment, "VERDICT_JIRA_REQUIREMENT_FIELDS"),
    ),
    ...(environment.VERDICT_JIRA_SERVICE_ALIASES
      ? {
          serviceAliases: parseStringMap(
            environment.VERDICT_JIRA_SERVICE_ALIASES,
            "VERDICT_JIRA_SERVICE_ALIASES",
          ),
        }
      : {}),
  };

  const blockingPriorities = parsePriorityValues(
    readRequiredValue(environment, "VERDICT_JSM_BLOCKING_PRIORITIES"),
    "VERDICT_JSM_BLOCKING_PRIORITIES",
  );
  const reviewPriorities = parsePriorityValues(
    readRequiredValue(environment, "VERDICT_JSM_REVIEW_PRIORITIES"),
    "VERDICT_JSM_REVIEW_PRIORITIES",
  );
  const jsmIncident: JsmIncidentConfiguration = {
    serviceProjectKey: readRequiredValue(
      environment,
      "VERDICT_JSM_PROJECT_KEY",
    ),
    incidentIssueTypeId: readRequiredValue(
      environment,
      "VERDICT_JSM_INCIDENT_ISSUE_TYPE_ID",
    ),
    blockingPriorityIds: blockingPriorities.ids,
    reviewPriorityIds: reviewPriorities.ids,
    blockingPriorityNames: blockingPriorities.names,
    reviewPriorityNames: reviewPriorities.names,
    authenticationServiceComponentIds: parseCsv(
      readRequiredValue(
        environment,
        "VERDICT_JSM_SERVICE_COMPONENT_IDS",
      ),
      "VERDICT_JSM_SERVICE_COMPONENT_IDS",
    ),
    authenticationServiceName:
      readValue(environment, "VERDICT_JSM_SERVICE_NAME") ??
      "configured service",
  };

  const confluence: ConfluenceApiRepositoryConfiguration = {
    adrSpaceKey: readRequiredValue(
      environment,
      "VERDICT_CONFLUENCE_SPACE_KEY",
    ),
    metadataPropertyKey: readRequiredValue(
      environment,
      "VERDICT_CONFLUENCE_ADR_PROPERTY_KEY",
    ),
  };

  return {
    jiraApproval: approvalConfiguration,
    jsmIncident,
    jiraContext,
    confluence,
  };
}

function readValue(
  environment: RuntimeEnvironment,
  name: string,
): string | undefined {
  const value = environment[name]?.trim();
  return value ? value : undefined;
}

function readRequiredValue(
  environment: RuntimeEnvironment,
  name: string,
): string {
  const value = readValue(environment, name);
  if (!value) {
    throw new RuntimeConfigurationError(`${name} is required.`);
  }
  return value;
}

function parseCsv(
  value: string | undefined,
  name: string,
): string[] {
  if (!value) {
    throw new RuntimeConfigurationError(`${name} is required.`);
  }
  const values = value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (values.length === 0) {
    throw new RuntimeConfigurationError(`${name} must contain a value.`);
  }
  return values;
}

function parseApprovalValues(
  value: string | undefined,
  name: string,
): (string | null)[] {
  return parseCsv(value, name).map((item) =>
    item === "__NULL__" ? null : item,
  );
}

function parsePriorityValues(
  value: string,
  name: string,
): { ids: string[]; names: string[] } {
  const values = parseCsv(value, name);
  return {
    ids: values.filter((item) => /^\d+$/.test(item)),
    names: values.filter((item) => !/^\d+$/.test(item)),
  };
}

function parseRequirementFields(
  value: string,
): JiraRequirementConfiguration[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new RuntimeConfigurationError(
      "VERDICT_JIRA_REQUIREMENT_FIELDS must be valid JSON.",
    );
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new RuntimeConfigurationError(
      "VERDICT_JIRA_REQUIREMENT_FIELDS must be a non-empty JSON array.",
    );
  }

  return parsed.map((item, index) => {
    if (!isRecord(item)) {
      throw new RuntimeConfigurationError(
        `VERDICT_JIRA_REQUIREMENT_FIELDS entry ${index} must be an object.`,
      );
    }

    const requirement = item;
    if (
      typeof requirement.key !== "string" ||
      typeof requirement.fieldId !== "string" ||
      requirement.valueType !== "enum-id"
    ) {
      throw new RuntimeConfigurationError(
        `VERDICT_JIRA_REQUIREMENT_FIELDS entry ${index} needs key, fieldId, and the supported valueType enum-id.`,
      );
    }
    const aliases =
      requirement.aliases === undefined
        ? undefined
        : readStringMap(
            requirement.aliases,
            `VERDICT_JIRA_REQUIREMENT_FIELDS entry ${index} aliases`,
          );
    if (
      requirement.normalizationRule !== undefined &&
      typeof requirement.normalizationRule !== "string"
    ) {
      throw new RuntimeConfigurationError(
        `VERDICT_JIRA_REQUIREMENT_FIELDS entry ${index} normalizationRule must be a string.`,
      );
    }

    return {
      key: requirement.key,
      fieldId: requirement.fieldId,
      valueType: requirement.valueType,
      ...(aliases ? { aliases } : {}),
      ...(requirement.normalizationRule
        ? { normalizationRule: requirement.normalizationRule }
        : {}),
    };
  });
}

function parseStringMap(value: string, name: string): Record<string, string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new RuntimeConfigurationError(`${name} must be valid JSON.`);
  }
  return readStringMap(parsed, name);
}

function readStringMap(value: unknown, name: string): Record<string, string> {
  if (!isStringMap(value)) {
    throw new RuntimeConfigurationError(
      `${name} must map non-empty strings to non-empty strings.`,
    );
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isStringMap(value: unknown): value is Record<string, string> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([key, item]) =>
        key.trim().length > 0 &&
        typeof item === "string" &&
        item.trim().length > 0,
    )
  );
}
