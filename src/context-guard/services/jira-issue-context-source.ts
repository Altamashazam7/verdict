import api, { route } from "@forge/api";
import type { ContextSource } from "../contracts/context-source";
import type { AdrReference } from "../types/adr-reference";
import type {
  CollectedContext,
  TargetAssessmentContext,
} from "../types/assessment-context";
import type {
  ContextCollectionStatus,
  ContextCollectionStatusKind,
  ContextCollectionFailureKind,
} from "../types/context-collection-status";
import type { ProposedRequirement } from "../types/proposed-requirement";
import type { ServiceIdentifier } from "../types/service-identifier";
import { validateTargetAssessmentContext } from "../validation";

export interface JiraIssueContextRequester {
  (
    issueKey: string,
    fields: readonly string[],
  ): Promise<JiraIssueContextResponse>;
}

export interface JiraIssueContextResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export interface JiraRequirementConfiguration {
  key: string;
  fieldId: string;
  valueType: "string" | "enum-id";
  aliases?: Readonly<Record<string, string>>;
  normalizationRule?: string;
}

export interface JiraContextConfiguration {
  adrReferencesFieldId: string;
  applicableServicesFieldId: string;
  applicableServicesKind: "service" | "system";
  serviceAliases?: Readonly<Record<string, string>>;
  proposedRequirements: readonly JiraRequirementConfiguration[];
}

export class JiraContextConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "JiraContextConfigurationError";
  }
}

export class JiraIssueContextSourceError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "JiraIssueContextSourceError";
  }
}

const requestJiraIssueContext: JiraIssueContextRequester =
  async (issueKey, fields) => {
    const fieldList = fields.join(",");
    return api
      .asUser()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=${fieldList}`);
  };

export class JiraIssueContextSource implements ContextSource {
  public constructor(
    private readonly configuration: JiraContextConfiguration,
    private readonly requester: JiraIssueContextRequester =
      requestJiraIssueContext,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    this.validateConfiguration(configuration);
  }

  public async collect(issueKey: string): Promise<TargetAssessmentContext> {
    const fieldIds = this.getRequestedFieldIds();
    const response = await this.requester(issueKey, fieldIds);

    if (!response.ok) {
      throw new JiraIssueContextSourceError(
        `Jira issue context request failed with status ${response.status}.`,
      );
    }

    const issue = this.asRecord(
      await response.json(),
      "Jira issue context response",
    );
    const fields = this.asRecord(
      issue.fields,
      "Jira issue context fields",
    );

    const jiraIssueId =
      typeof issue.id === "string"
        ? issue.id
        : typeof issue.key === "string"
          ? issue.key
          : undefined;
    if (!jiraIssueId) {
      throw new JiraIssueContextSourceError(
        "Jira issue context is missing its issue ID.",
      );
    }

    if (
      typeof issue.key === "string" &&
      issue.key !== issueKey
    ) {
      throw new JiraIssueContextSourceError(
        `Jira issue context key ${issue.key} does not match requested issue ${issueKey}.`,
      );
    }

    let issueUpdatedAt: string | undefined;
    if (issue.updated !== undefined) {
      if (typeof issue.updated !== "string") {
        throw new JiraIssueContextSourceError(
          "Jira issue update timestamp is malformed.",
        );
      }
      const parsedUpdatedAt = new Date(issue.updated);
      if (Number.isNaN(parsedUpdatedAt.getTime())) {
        throw new JiraIssueContextSourceError(
          "Jira issue update timestamp is malformed.",
        );
      }
      issueUpdatedAt = parsedUpdatedAt.toISOString();
    }

    const adrReferences = this.collectAdrReferences(fields);
    const applicableServices = this.collectApplicableServices(fields);
    const proposedRequirements = this.collectProposedRequirements(fields);

    return validateTargetAssessmentContext({
      kind: "assessment-context-v1",
      issueKey,
      snapshot: {
        jiraIssueId,
        ...(issueUpdatedAt ? { issueUpdatedAt } : {}),
        collectedAt: this.now(),
      },
      adrReferences,
      applicableServices,
      proposedRequirements,
    });
  }

  private getRequestedFieldIds(): readonly string[] {
    return [
      "id",
      "key",
      "updated",
      this.configuration.adrReferencesFieldId,
      this.configuration.applicableServicesFieldId,
      ...this.configuration.proposedRequirements.map(
        (requirement) => requirement.fieldId,
      ),
    ].filter((fieldId, index, values) => values.indexOf(fieldId) === index);
  }

  private validateConfiguration(
    configuration: JiraContextConfiguration,
  ): void {
    const fieldIds = [
      configuration.adrReferencesFieldId,
      configuration.applicableServicesFieldId,
      ...configuration.proposedRequirements.map(
        (requirement) => requirement.fieldId,
      ),
    ];

    for (const fieldId of fieldIds) {
      if (!/^customfield_\d+$/.test(fieldId)) {
        throw new JiraContextConfigurationError(
          `Jira context field IDs must use the customfield_<id> format: ${fieldId}`,
        );
      }
    }

    if (configuration.proposedRequirements.length === 0) {
      throw new JiraContextConfigurationError(
        "Jira context configuration must include at least one proposed requirement.",
      );
    }

    const keys = new Set<string>();
    for (const requirement of configuration.proposedRequirements) {
      if (!requirement.key.trim()) {
        throw new JiraContextConfigurationError(
          "Jira proposed requirement keys must be non-empty.",
        );
      }
      if (keys.has(requirement.key)) {
        throw new JiraContextConfigurationError(
          `Duplicate Jira proposed requirement key: ${requirement.key}`,
        );
      }
      keys.add(requirement.key);
    }
  }

  private collectAdrReferences(
    fields: Record<string, unknown>,
  ): CollectedContext<AdrReference> {
    const fieldId = this.configuration.adrReferencesFieldId;
    if (!Object.prototype.hasOwnProperty.call(fields, fieldId)) {
      return this.failedCollection(
        "adrReferences",
        [fieldId],
        "field-unavailable",
        `Jira issue fields are missing configured ADR reference field ${fieldId}.`,
      );
    }

    const fieldValue = fields[fieldId];
    if (fieldValue === null) {
      return {
        status: this.collectionStatus("complete", [fieldId]),
        values: [],
      };
    }

    const candidates = this.extractScalarStrings(fieldValue);
    if (candidates === null) {
      return this.failedCollection(
        "adrReferences",
        [fieldId],
        "unsupported-value",
        `ADR reference field ${fieldId} must contain strings or structured string values.`,
      );
    }

    const values: AdrReference[] = [];
    const uniqueValues = new Set<string>();
    for (const candidate of candidates) {
      const reference = this.parseAdrReference(candidate, fieldId);
      if (!reference) {
        return this.failedCollection(
          "adrReferences",
          [fieldId],
          "unsupported-value",
          `ADR reference ${candidate} is not a content ID or canonical Confluence URL.`,
        );
      }
      const deduplicationKey = `${reference.type}:${reference.value}`;
      if (!uniqueValues.has(deduplicationKey)) {
        uniqueValues.add(deduplicationKey);
        values.push(reference);
      }
    }

    return {
      status: this.collectionStatus("complete", [fieldId]),
      values,
    };
  }

  private collectApplicableServices(
    fields: Record<string, unknown>,
  ): CollectedContext<ServiceIdentifier> {
    const fieldId = this.configuration.applicableServicesFieldId;
    if (!Object.prototype.hasOwnProperty.call(fields, fieldId)) {
      return this.failedCollection(
        "applicableServices",
        [fieldId],
        "field-unavailable",
        `Jira issue fields are missing configured service field ${fieldId}.`,
      );
    }

    const fieldValue = fields[fieldId];
    if (fieldValue === null) {
      return {
        status: this.collectionStatus("not-applicable", [fieldId]),
        values: [],
      };
    }

    const candidates = this.extractFieldValues(fieldValue);
    if (candidates === null) {
      return this.failedCollection(
        "applicableServices",
        [fieldId],
        "unsupported-value",
        `Service field ${fieldId} must contain string or Jira option values.`,
      );
    }

    const values: ServiceIdentifier[] = [];
    const aliases = this.configuration.serviceAliases ?? {};
    for (const candidate of candidates) {
      const stableId =
        aliases[candidate.id ?? ""] ??
        aliases[candidate.value ?? ""] ??
        aliases[candidate.label ?? ""] ??
        (
          Object.keys(aliases).length === 0
            ? candidate.id ?? candidate.value ?? candidate.label
            : undefined
        );
      if (!stableId) {
        return this.failedCollection(
          "applicableServices",
          [fieldId],
          "normalization-failed",
          `Service field ${fieldId} contains a value that cannot be normalized.`,
        );
      }
      values.push({
        id: stableId,
        kind: this.configuration.applicableServicesKind,
        sourceField: fieldId,
        ...(candidate.label
          ? { displayName: candidate.label }
          : candidate.value
            ? { displayName: candidate.value }
            : {}),
      });
    }

    if (values.length === 0) {
      return this.failedCollection(
        "applicableServices",
        [fieldId],
        "unsupported-value",
        `Service field ${fieldId} is empty but was not null.`,
      );
    }

    return {
      status: this.collectionStatus("complete", [fieldId]),
      values,
    };
  }

  private collectProposedRequirements(
    fields: Record<string, unknown>,
  ): CollectedContext<ProposedRequirement> {
    const values: ProposedRequirement[] = [];
    const sourceFields: string[] = [];

    for (const requirement of this.configuration.proposedRequirements) {
      sourceFields.push(requirement.fieldId);
      if (!Object.prototype.hasOwnProperty.call(fields, requirement.fieldId)) {
        return this.failedCollection(
          "proposedRequirements",
          sourceFields,
          "field-unavailable",
          `Jira issue fields are missing configured requirement field ${requirement.fieldId}.`,
        );
      }

      const fieldValue = fields[requirement.fieldId];
      if (fieldValue === null) {
        continue;
      }

      const candidate = this.extractSingleFieldValue(fieldValue);
      if (!candidate) {
        return this.failedCollection(
          "proposedRequirements",
          sourceFields,
          "unsupported-value",
          `Proposed requirement field ${requirement.fieldId} has an unsupported value shape.`,
        );
      }

      const rawCandidates = [
        candidate.id,
        candidate.value,
        candidate.label,
      ].filter((value): value is string => typeof value === "string");
      const normalizedValue = this.normalizeRequirementValue(
        requirement,
        candidate,
      );
      if (!normalizedValue) {
        return this.failedCollection(
          "proposedRequirements",
          sourceFields,
          "normalization-failed",
          `Proposed requirement ${requirement.key} could not be normalized from ${rawCandidates.join(", ")}.`,
        );
      }

      values.push({
        key: requirement.key,
        normalizedValue,
        valueType: requirement.valueType,
        sourceField: requirement.fieldId,
        rawValue:
          typeof candidate.id === "string"
            ? candidate.id
            : candidate.value ??
              candidate.label,
        ...(candidate.label
          ? { displayValue: candidate.label }
          : candidate.value
            ? { displayValue: candidate.value }
            : {}),
        ...(requirement.normalizationRule
          ? { normalizationRule: requirement.normalizationRule }
          : {}),
      });
    }

    return {
      status: this.collectionStatus("complete", sourceFields),
      values,
    };
  }

  private normalizeRequirementValue(
    requirement: JiraRequirementConfiguration,
    candidate: {
      id?: string;
      value?: string;
      label?: string;
    },
  ): string | undefined {
    const rawValue =
      candidate.id ?? candidate.value ?? candidate.label;
    if (!rawValue) {
      return undefined;
    }

    if (requirement.valueType === "enum-id") {
      const aliasTarget =
        requirement.aliases?.[rawValue] ??
        requirement.aliases?.[candidate.value ?? ""] ??
        requirement.aliases?.[candidate.label ?? ""];
      if (aliasTarget) {
        return aliasTarget;
      }
      if (Object.keys(requirement.aliases ?? {}).length > 0) {
        return undefined;
      }
      return rawValue;
    }

    const stringValue = candidate.value ?? candidate.label ?? candidate.id;
    if (!stringValue) {
      return undefined;
    }
    return stringValue.trim();
  }

  private parseAdrReference(
    candidate: string,
    fieldId: string,
  ): AdrReference | undefined {
    const trimmed = candidate.trim();
    if (/^\d+$/.test(trimmed)) {
      return {
        type: "content-id",
        value: trimmed,
        sourceField: fieldId,
        relationshipType: "jira-field",
      };
    }
    if (/^ADR-[A-Za-z0-9._-]+$/.test(trimmed)) {
      return {
        type: "adr-id",
        value: trimmed,
        sourceField: fieldId,
        relationshipType: "jira-field",
      };
    }

    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return undefined;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return undefined;
    }

    return {
      type: "canonical-url",
      value: trimmed,
      sourceField: fieldId,
      relationshipType: "jira-field",
    };
  }

  private extractScalarStrings(
    value: unknown,
  ): string[] | null {
    if (typeof value === "string") {
      return [value];
    }
    if (!Array.isArray(value)) {
      const record = this.asOptionalRecord(value);
      if (!record) {
        return null;
      }
      const nested =
        typeof record.value === "string"
          ? record.value
          : typeof record.url === "string"
            ? record.url
            : typeof record.name === "string"
              ? record.name
              : null;
      return nested ? [nested] : null;
    }

    const values: string[] = [];
    for (const item of value) {
      if (typeof item === "string") {
        values.push(item);
        continue;
      }
      const record = this.asOptionalRecord(item);
      if (!record) {
        return null;
      }
      const nested =
        typeof record.value === "string"
          ? record.value
          : typeof record.url === "string"
            ? record.url
            : typeof record.name === "string"
              ? record.name
              : null;
      if (!nested) {
        return null;
      }
      values.push(nested);
    }
    return values;
  }

  private extractFieldValues(
    value: unknown,
  ): Array<{ id?: string; value?: string; label?: string }> | null {
    if (typeof value === "string") {
      return [{ value: value }];
    }
    if (typeof value === "number" || typeof value === "boolean") {
      return null;
    }

    const values = Array.isArray(value) ? value : [value];
    const extracted: Array<{ id?: string; value?: string; label?: string }> =
      [];
    for (const item of values) {
      if (typeof item === "string") {
        extracted.push({ value: item });
        continue;
      }
      const record = this.asOptionalRecord(item);
      if (!record) {
        return null;
      }
      const id = typeof record.id === "string"
        ? record.id
        : typeof record.id === "number"
          ? String(record.id)
          : undefined;
      const fieldValue =
        typeof record.value === "string" ? record.value : undefined;
      const label =
        typeof record.name === "string"
          ? record.name
          : typeof record.label === "string"
            ? record.label
            : undefined;
      if (!id && !fieldValue && !label) {
        return null;
      }
      extracted.push({ id, value: fieldValue, label });
    }
    return extracted;
  }

  private extractSingleFieldValue(
    value: unknown,
  ): { id?: string; value?: string; label?: string } | undefined {
    if (typeof value === "string") {
      return { value };
    }
    if (typeof value === "number" || typeof value === "boolean") {
      return { value: String(value) };
    }
    const values = this.extractFieldValues(value);
    if (!values || values.length !== 1) {
      return undefined;
    }
    return values[0];
  }

  private collectionStatus(
    status: ContextCollectionStatusKind,
    sourceFields: readonly string[],
  ): ContextCollectionStatus {
    return { status, sourceFields: [...sourceFields] };
  }

  private failedCollection<T>(
    _category:
      | "adrReferences"
      | "applicableServices"
      | "proposedRequirements",
    sourceFields: readonly string[],
    failureKind: ContextCollectionFailureKind,
    failureDescription: string,
  ): CollectedContext<T> {
    return {
      status: {
        status: "failed",
        sourceFields: [...sourceFields],
        failureKind,
        failureDescription,
      },
      values: [],
    };
  }

  private asRecord(
    value: unknown,
    description: string,
  ): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new JiraIssueContextSourceError(`${description} is malformed.`);
    }
    return value as Record<string, unknown>;
  }

  private asOptionalRecord(
    value: unknown,
  ): Record<string, unknown> | undefined {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return undefined;
    }
    return value as Record<string, unknown>;
  }
}
