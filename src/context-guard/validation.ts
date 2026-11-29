import type { AdrReference } from "./types/adr-reference";
import type {
  AssessmentContext,
  TargetAssessmentContext,
} from "./types/assessment-context";
import type { ContextCollectionStatus } from "./types/context-collection-status";
import type { ProposedRequirement } from "./types/proposed-requirement";
import type { ServiceIdentifier } from "./types/service-identifier";
import type { SnapshotMetadata } from "./types/snapshot-metadata";
import {
  AdrReferenceSchema,
  AssessmentContextSchema,
  ContextCollectionStatusSchema,
  ProposedRequirementSchema,
  ServiceIdentifierSchema,
  SnapshotMetadataSchema,
  TargetAssessmentContextSchema,
} from "./schemas";

export function validateContextCollectionStatus(
  value: unknown,
): ContextCollectionStatus {
  return ContextCollectionStatusSchema.parse(value);
}

export function validateSnapshotMetadata(value: unknown): SnapshotMetadata {
  return SnapshotMetadataSchema.parse(value);
}

export function validateAdrReference(value: unknown): AdrReference {
  return AdrReferenceSchema.parse(value);
}

export function validateServiceIdentifier(
  value: unknown,
): ServiceIdentifier {
  return ServiceIdentifierSchema.parse(value);
}

export function validateProposedRequirement(
  value: unknown,
): ProposedRequirement {
  return ProposedRequirementSchema.parse(value);
}

export function validateTargetAssessmentContext(
  value: unknown,
): TargetAssessmentContext {
  return TargetAssessmentContextSchema.parse(value);
}

export function validateAssessmentContext(
  value: unknown,
): AssessmentContext {
  return AssessmentContextSchema.parse(value);
}
