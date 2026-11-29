import type {
  CollectedContext,
  TargetAssessmentContext,
} from "../types/assessment-context";
import type { AdrReference } from "../types/adr-reference";
import type { ProposedRequirement } from "../types/proposed-requirement";
import type { ServiceIdentifier } from "../types/service-identifier";

const SNAPSHOT = {
  jiraIssueId: "10001",
  issueUpdatedAt: "2026-11-28T12:00:00.000Z",
  collectedAt: "2026-11-28T12:05:00.000Z",
} as const;

const COMPLETE_ADR_REFERENCE: AdrReference = {
  type: "content-id",
  value: "12345",
  sourceField: "customfield_10001",
  relationshipType: "remote-issue-link",
  relationshipState: "active",
};

const COMPLETE_SERVICE: ServiceIdentifier = {
  id: "payments-api",
  kind: "service",
  sourceField: "customfield_10002",
  displayName: "Payments API",
};

const COMPLETE_REQUIREMENT: ProposedRequirement = {
  key: "oauth.protocol",
  normalizedValue: "2.0",
  valueType: "enum-id",
  sourceField: "customfield_10003",
  rawValue: "OAuth 2.0",
  displayValue: "OAuth 2.0",
  normalizationRule: "oauth-protocol-enum-v1",
};

function createCompleteCollection<T extends object>(
  sourceField: string,
  values: readonly T[],
) {
  return {
    status: {
      status: "complete" as const,
      sourceFields: [sourceField],
    },
    values: values.map((value) => ({ ...value })),
  };
}

export function createCompleteAssessmentContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  return {
    kind: "assessment-context-v1",
    issueKey,
    snapshot: {
      ...SNAPSHOT,
    },
    adrReferences: createCompleteCollection(
      "customfield_10001",
      [COMPLETE_ADR_REFERENCE],
    ),
    applicableServices: createCompleteCollection(
      "customfield_10002",
      [COMPLETE_SERVICE],
    ),
    proposedRequirements: createCompleteCollection(
      "customfield_10003",
      [COMPLETE_REQUIREMENT],
    ),
  };
}

export function createMissingAdrReferencesContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    adrReferences: {
      status: {
        status: "complete",
        sourceFields: ["customfield_10001"],
      },
      values: [],
    },
  };
}

export function createFailedAdrCollectionContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    adrReferences: {
      status: {
        status: "failed",
        sourceFields: ["customfield_10001"],
        failureKind: "unresolved-reference",
        failureDescription:
          "The Jira ADR relationship could not resolve to a Confluence page.",
      },
      values: [],
    },
  };
}

export function createFailedAssessmentContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    adrReferences: {
      status: {
        status: "failed",
        sourceFields: ["customfield_10001"],
        failureKind: "jira-read-failed",
        failureDescription:
          "The Jira issue response could not be read completely.",
      },
      values: [],
    },
  };
}

export function createUnresolvedAdrReferencesContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    adrReferences: {
      status: {
        status: "failed",
        sourceFields: ["customfield_10001"],
        failureKind: "unresolved-reference",
        failureDescription:
          "The Jira ADR reference did not resolve to a Confluence page.",
      },
      values: [],
    },
  };
}

export function createConflictingAdrReferencesContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    adrReferences: {
      status: {
        status: "failed",
        sourceFields: ["customfield_10001"],
        failureKind: "ambiguous",
        failureDescription:
          "The Jira issue contains conflicting ADR references.",
      },
      values: [],
    },
  };
}

export function createMissingServiceIdentifiersContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    applicableServices: {
      status: {
        status: "not-applicable",
        sourceFields: ["customfield_10002"],
      },
      values: [],
    },
  };
}

export function createMissingProposedRequirementsContext(
  issueKey = "KAN-4",
): TargetAssessmentContext {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    proposedRequirements: {
      status: {
        status: "complete",
        sourceFields: ["customfield_10003"],
      },
      values: [],
    },
  };
}

export function createMalformedAdrReferenceContext(
  issueKey = "KAN-4",
): unknown {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    adrReferences: {
      status: {
        status: "complete",
        sourceFields: ["customfield_10001"],
      },
      values: [
        {
          type: "unsupported-reference-type",
          value: "",
          sourceField: "",
          relationshipType: "",
        },
      ],
    } as CollectedContext<unknown>,
  };
}

export function createMalformedRequirementsContext(
  issueKey = "KAN-4",
): unknown {
  const context = createCompleteAssessmentContext(issueKey);
  return {
    ...context,
    snapshot: { ...context.snapshot },
    proposedRequirements: {
      status: {
        status: "complete",
        sourceFields: ["customfield_10003"],
      },
      values: [
        {
          key: "",
          normalizedValue: "",
          valueType: "unsupported",
          sourceField: "",
        },
      ],
    },
  };
}
