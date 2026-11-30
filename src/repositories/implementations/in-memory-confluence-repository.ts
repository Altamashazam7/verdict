import type { EvidenceItem } from "../../domain/evidence-item";
import type {
  LegacyAssessmentContext,
  TargetAssessmentContext,
} from "../../context-guard/types/assessment-context";
import { validateAssessmentContext } from "../../context-guard/validation";
import { isAdrRequirementConflict } from "../adr-requirement-comparison";
import type {
  ConfluenceRepository,
  ConfluenceRepositoryInput,
} from "../confluence-repository";

const KAN_4_ARCHITECTURE_CONFLICT: readonly EvidenceItem[] = [
  {
    id: "adr-conflict",
    type: "ADR_CONFLICT",
    title: "ADR Conflict",
    source: "CONFLUENCE",
    sourceId: "KAN-4-ADR-CONFLICT",
    description:
      "ADR-21 requires OAuth 2.1. This work item references OAuth 2.0.",
    blocking: true,
  },
];

const KAN_7_ARCHITECTURE_CONFLICT: readonly EvidenceItem[] = [
  {
    id: "adr-conflict-kan-7",
    type: "ADR_CONFLICT",
    title: "ADR Conflict",
    source: "CONFLUENCE",
    sourceId: "ADR-32",
    description:
      "ADR-32 requires data.residency=eu. KAN-7 proposes data.residency=us.",
    blocking: true,
  },
];

interface InMemoryAdr {
  adrId: string;
  contentId: string;
  canonicalUrl: string;
  title: string;
  pageVersion: number;
  applicableServiceId: string;
  requirementKey: string;
  requiredValue: string;
}

const KAN_4_IN_MEMORY_ADR: InMemoryAdr = {
  adrId: "ADR-21",
  contentId: "12345",
  canonicalUrl:
    "https://example.atlassian.net/wiki/spaces/ADR/pages/12345",
  title: "OAuth Protocol Standard",
  pageVersion: 7,
  applicableServiceId: "payments-api",
  requirementKey: "oauth.protocol",
  requiredValue: "2.1",
};

export class InMemoryConfluenceRepositoryError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "InMemoryConfluenceRepositoryError";
  }
}

export class InMemoryConfluenceRepository implements ConfluenceRepository {
  public findArchitectureConflictEvidence(
    context: TargetAssessmentContext,
  ): Promise<EvidenceItem[]>;
  public findArchitectureConflictEvidence(
    context: LegacyAssessmentContext,
  ): Promise<EvidenceItem[]>;
  public findArchitectureConflictEvidence(
    issueKey: string,
  ): Promise<EvidenceItem[]>;
  public async findArchitectureConflictEvidence(
    input: ConfluenceRepositoryInput,
  ): Promise<EvidenceItem[]> {
    let issueKey: string;

    if (typeof input === "string") {
      issueKey = input;
    } else {
      const context = validateAssessmentContext(input);
      issueKey = context.issueKey;

      if ("kind" in context) {
        return this.findContextEvidence(context);
      }
    }

    switch (issueKey) {
      case "KAN-4":
        return KAN_4_ARCHITECTURE_CONFLICT.map((item) => ({ ...item }));
      case "KAN-7":
        return KAN_7_ARCHITECTURE_CONFLICT.map((item) => ({ ...item }));
      default:
        return [];
    }
  }

  private async findContextEvidence(
    context: TargetAssessmentContext,
  ): Promise<EvidenceItem[]> {
    if (context.adrReferences.status.status === "failed") {
      throw new InMemoryConfluenceRepositoryError(
        "ADR reference collection failed.",
      );
    }

    if (context.applicableServices.status.status === "failed") {
      throw new InMemoryConfluenceRepositoryError(
        "Service identifier collection failed.",
      );
    }

    if (context.proposedRequirements.status.status === "failed") {
      throw new InMemoryConfluenceRepositoryError(
        "Proposed requirement collection failed.",
      );
    }

    if (context.adrReferences.status.status === "not-applicable") {
      return [];
    }

    if (context.adrReferences.values.length === 0) {
      return [];
    }

    if (context.applicableServices.status.status === "not-applicable") {
      return [];
    }

    if (context.applicableServices.values.length === 0) {
      return [];
    }

    const activeAdrReferences = context.adrReferences.values.filter(
      (reference) => reference.relationshipState !== "historical",
    );
    const resolvedAdrReferences = new Set(
      activeAdrReferences.map((reference) => {
        if (
          (reference.type === "content-id" &&
            reference.value === KAN_4_IN_MEMORY_ADR.contentId) ||
          (reference.type === "adr-id" &&
            reference.value === KAN_4_IN_MEMORY_ADR.adrId) ||
          (reference.type === "canonical-url" &&
            reference.value === KAN_4_IN_MEMORY_ADR.canonicalUrl)
        ) {
          return KAN_4_IN_MEMORY_ADR.contentId;
        }
        return `${reference.type}:${reference.value}`;
      }),
    );
    if (resolvedAdrReferences.size > 1) {
      throw new InMemoryConfluenceRepositoryError(
        "Conflicting ADR references were found in the assessment context.",
      );
    }

    const isActiveAdrReference =
      resolvedAdrReferences.has(KAN_4_IN_MEMORY_ADR.contentId);
    if (!isActiveAdrReference) {
      return [];
    }

    const appliesToIssue = context.applicableServices.values.some(
      (service) =>
        service.kind === "service" &&
        service.id === KAN_4_IN_MEMORY_ADR.applicableServiceId,
    );
    if (!appliesToIssue) {
      return [];
    }

    if (context.proposedRequirements.values.length === 0) {
      throw new InMemoryConfluenceRepositoryError(
        `Proposed requirement ${KAN_4_IN_MEMORY_ADR.requirementKey} is missing for the linked applicable ADR.`,
      );
    }

    const proposedRequirement =
      context.proposedRequirements.values.find(
        (requirement) =>
          requirement.key === KAN_4_IN_MEMORY_ADR.requirementKey,
      );
    if (!proposedRequirement) {
      throw new InMemoryConfluenceRepositoryError(
        `Proposed requirement ${KAN_4_IN_MEMORY_ADR.requirementKey} is missing for the linked applicable ADR.`,
      );
    }

    if (
      !isAdrRequirementConflict(
        KAN_4_IN_MEMORY_ADR.requiredValue,
        proposedRequirement.normalizedValue,
      )
    ) {
      return [];
    }

    if (proposedRequirement.valueType !== "enum-id") {
      throw new InMemoryConfluenceRepositoryError(
        `Unsupported proposed requirement value type: ${proposedRequirement.valueType}`,
      );
    }

    return [
      {
        id:
          `adr-conflict:${context.issueKey}:` +
          `${KAN_4_IN_MEMORY_ADR.contentId}:` +
          KAN_4_IN_MEMORY_ADR.requirementKey,
        type: "ADR_CONFLICT",
        title: "ADR Conflict",
        source: "CONFLUENCE",
        sourceId: KAN_4_IN_MEMORY_ADR.contentId,
        description:
          `${KAN_4_IN_MEMORY_ADR.adrId} "` +
          `${KAN_4_IN_MEMORY_ADR.title}" ` +
          `(page ${KAN_4_IN_MEMORY_ADR.contentId}, ` +
          `version ${KAN_4_IN_MEMORY_ADR.pageVersion}) ` +
          `requires ${KAN_4_IN_MEMORY_ADR.requirementKey}=` +
          `${KAN_4_IN_MEMORY_ADR.requiredValue}. ` +
          `${context.issueKey} proposes ` +
          `${KAN_4_IN_MEMORY_ADR.requirementKey}=` +
          `${proposedRequirement.normalizedValue}.`,
        blocking: true,
      },
    ];
  }
}
