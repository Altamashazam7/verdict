import type { EvidenceItem } from "../../domain/evidence-item";
import type { AdrReference } from "./adr-reference";
import type {
  ContextCollectionStatus,
} from "./context-collection-status";
import type { ProposedRequirement } from "./proposed-requirement";
import type { ServiceIdentifier } from "./service-identifier";
import type { SnapshotMetadata } from "./snapshot-metadata";

export interface CollectedContext<T> {
  status: ContextCollectionStatus;
  values: readonly T[];
}

export interface LegacyAssessmentContext {
  issueKey: string;
  evidence: EvidenceItem[];
}

export interface TargetAssessmentContext {
  kind: "assessment-context-v1";
  issueKey: string;
  snapshot: SnapshotMetadata;
  adrReferences: CollectedContext<AdrReference>;
  applicableServices: CollectedContext<ServiceIdentifier>;
  proposedRequirements: CollectedContext<ProposedRequirement>;
}

export type AssessmentContext =
  | LegacyAssessmentContext
  | TargetAssessmentContext;
