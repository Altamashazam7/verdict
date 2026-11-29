import { z } from "zod";
import type { AdrReference } from "./types/adr-reference";
import type { AssessmentContext, TargetAssessmentContext } from "./types/assessment-context";
import type { ContextCollectionStatus } from "./types/context-collection-status";
import type { ProposedRequirement } from "./types/proposed-requirement";
import type { ServiceIdentifier } from "./types/service-identifier";
import type { SnapshotMetadata } from "./types/snapshot-metadata";
import type { EvidenceItem } from "../domain/evidence-item";
import { EvidenceItemSchema } from "../domain/schemas";

const NonEmptyStringSchema = z.string().refine(
  (value) => value.trim().length > 0,
);

export const ContextCollectionStatusSchema: z.ZodType<ContextCollectionStatus> =
  z
    .object({
      status: z.enum(["complete", "not-applicable", "failed"]),
      sourceFields: z.array(NonEmptyStringSchema),
      failureKind: z
        .enum([
          "jira-read-failed",
          "field-unavailable",
          "unsupported-value",
          "normalization-failed",
          "ambiguous",
          "unresolved-reference",
        ])
        .optional(),
      failureDescription: NonEmptyStringSchema.optional(),
    })
    .strict()
    .superRefine((collection, context) => {
      if (
        collection.status === "failed" &&
        collection.failureKind === undefined
      ) {
        context.addIssue({
          code: "custom",
          path: ["failureKind"],
          message: "A failed collection must identify its failure kind.",
        });
      }
      if (
        collection.status !== "failed" &&
        (collection.failureKind !== undefined ||
          collection.failureDescription !== undefined)
      ) {
        context.addIssue({
          code: "custom",
          path: ["failureKind"],
          message: "Failure details are allowed only for failed collections.",
        });
      }
    });

export const SnapshotMetadataSchema: z.ZodType<SnapshotMetadata> = z
  .object({
    jiraIssueId: NonEmptyStringSchema,
    issueUpdatedAt: z.iso.datetime().optional(),
    collectedAt: z.iso.datetime(),
  })
  .strict();

export const AdrReferenceSchema: z.ZodType<AdrReference> = z
  .object({
    type: z.enum(["content-id", "canonical-url", "adr-id"]),
    value: NonEmptyStringSchema,
    sourceField: NonEmptyStringSchema,
    relationshipType: NonEmptyStringSchema,
    relationshipState: z.enum(["active", "historical"]).optional(),
  })
  .strict();

export const ServiceIdentifierSchema: z.ZodType<ServiceIdentifier> = z
  .object({
    id: NonEmptyStringSchema,
    kind: z.enum(["service", "system"]),
    sourceField: NonEmptyStringSchema,
    displayName: NonEmptyStringSchema.optional(),
  })
  .strict();

export const ProposedRequirementSchema: z.ZodType<ProposedRequirement> = z
  .object({
    key: NonEmptyStringSchema,
    normalizedValue: NonEmptyStringSchema,
    valueType: z.enum(["string", "enum-id"]),
    sourceField: NonEmptyStringSchema,
    rawValue: z.union([z.string(), z.number(), z.boolean()]).optional(),
    displayValue: NonEmptyStringSchema.optional(),
    normalizationRule: NonEmptyStringSchema.optional(),
  })
  .strict();

const AdrReferenceCollectionSchema = z
  .object({
    status: ContextCollectionStatusSchema,
    values: z.array(AdrReferenceSchema),
  })
  .strict();

const ServiceIdentifierCollectionSchema = z
  .object({
    status: ContextCollectionStatusSchema,
    values: z.array(ServiceIdentifierSchema),
  })
  .strict();

const ProposedRequirementCollectionSchema = z
  .object({
    status: ContextCollectionStatusSchema,
    values: z.array(ProposedRequirementSchema),
  })
  .strict();

export const LegacyAssessmentContextSchema = z
  .object({
    issueKey: NonEmptyStringSchema,
    evidence: z.array(EvidenceItemSchema),
  })
  .strict();

export const TargetAssessmentContextSchema: z.ZodType<TargetAssessmentContext> =
  z
    .object({
      kind: z.literal("assessment-context-v1"),
      issueKey: NonEmptyStringSchema,
      snapshot: SnapshotMetadataSchema,
      adrReferences: AdrReferenceCollectionSchema,
      applicableServices: ServiceIdentifierCollectionSchema,
      proposedRequirements: ProposedRequirementCollectionSchema,
    })
    .strict()
    .superRefine((context, zodContext) => {
      if (
        context.adrReferences.status.status === "failed" &&
        context.adrReferences.values.length > 0
      ) {
        zodContext.addIssue({
          code: "custom",
          path: ["adrReferences", "values"],
          message: "Failed ADR reference collections must not contain values.",
        });
      }
      if (
        context.applicableServices.status.status === "failed" &&
        context.applicableServices.values.length > 0
      ) {
        zodContext.addIssue({
          code: "custom",
          path: ["applicableServices", "values"],
          message: "Failed service collections must not contain values.",
        });
      }
      if (
        context.proposedRequirements.status.status === "failed" &&
        context.proposedRequirements.values.length > 0
      ) {
        zodContext.addIssue({
          code: "custom",
          path: ["proposedRequirements", "values"],
          message: "Failed proposed requirement collections must not contain values.",
        });
      }

      const adrValues = context.adrReferences.values;
      const adrKeys = adrValues.map((reference) =>
        `${reference.type}:${reference.value}`,
      );
      if (new Set(adrKeys).size !== adrKeys.length) {
        zodContext.addIssue({
          code: "custom",
          path: ["adrReferences", "values"],
          message: "ADR references must be unique after collection.",
        });
      }

      const serviceIds = context.applicableServices.values.map(
        (service) => `${service.kind}:${service.id}`,
      );
      if (new Set(serviceIds).size !== serviceIds.length) {
        zodContext.addIssue({
          code: "custom",
          path: ["applicableServices", "values"],
          message: "Applicable service identifiers must be unique.",
        });
      }

      const requirementKeys = context.proposedRequirements.values.map(
        (requirement) => requirement.key,
      );
      if (new Set(requirementKeys).size !== requirementKeys.length) {
        zodContext.addIssue({
          code: "custom",
          path: ["proposedRequirements", "values"],
          message: "Proposed requirement keys must be unique.",
        });
      }
    });

export const AssessmentContextSchema: z.ZodType<AssessmentContext> =
  z.union([LegacyAssessmentContextSchema, TargetAssessmentContextSchema]);
