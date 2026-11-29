import { z } from "zod";
import type { DecisionTrace } from "./decision-trace";
import type { EvidenceItem } from "./evidence-item";
import type { RemediationAction } from "./remediation-action";
import type { VerdictAssessment } from "./verdict-assessment";

const NonEmptyStringSchema = z.string().refine((value) => value.trim().length > 0);

export const EvidenceItemSchema: z.ZodType<EvidenceItem> = z
  .object({
    id: NonEmptyStringSchema,
    type: z.enum(["ADR_CONFLICT", "OPEN_INCIDENT", "MISSING_APPROVAL"]),
    title: NonEmptyStringSchema,
    source: z.enum(["JIRA", "CONFLUENCE", "JSM", "TEAMWORK_GRAPH"]),
    sourceId: NonEmptyStringSchema,
    description: NonEmptyStringSchema,
    blocking: z.boolean(),
  })
  .strict();

export const RemediationActionSchema: z.ZodType<RemediationAction> = z
  .object({
    id: NonEmptyStringSchema,
    title: NonEmptyStringSchema,
    description: NonEmptyStringSchema,
  })
  .strict();

export const DecisionTraceSchema: z.ZodType<DecisionTrace> = z
  .object({
    status: z.enum(["READY", "NEEDS_REVIEW", "BLOCKED"]),
    blockingEvidenceIds: z.array(NonEmptyStringSchema),
    evaluatedRules: z.array(NonEmptyStringSchema).min(1),
    generatedAt: z.iso.datetime(),
  })
  .strict();

export const VerdictAssessmentSchema: z.ZodType<VerdictAssessment> = z
  .object({
    issueKey: NonEmptyStringSchema,
    status: z.enum(["READY", "NEEDS_REVIEW", "BLOCKED"]),
    evidence: z.array(EvidenceItemSchema),
    remediationActions: z.array(RemediationActionSchema),
    evaluatedAt: z.iso.datetime(),
    decisionTrace: DecisionTraceSchema,
  })
  .strict()
  .superRefine((assessment, context) => {
    const blockingEvidenceIds = assessment.evidence
      .filter((item) => item.blocking)
      .map((item) => item.id);
    const expectedStatus =
      blockingEvidenceIds.length > 0
        ? "BLOCKED"
        : assessment.evidence.length > 0
          ? "NEEDS_REVIEW"
          : "READY";

    if (assessment.status !== expectedStatus) {
      context.addIssue({
        code: "custom",
        path: ["status"],
        message: "Assessment status must match its evidence.",
      });
    }

    if (assessment.decisionTrace.status !== assessment.status) {
      context.addIssue({
        code: "custom",
        path: ["decisionTrace", "status"],
        message: "Decision trace status must match the assessment status.",
      });
    }

    if (
      JSON.stringify(assessment.decisionTrace.blockingEvidenceIds) !==
      JSON.stringify(blockingEvidenceIds)
    ) {
      context.addIssue({
        code: "custom",
        path: ["decisionTrace", "blockingEvidenceIds"],
        message: "Decision trace blocking evidence must match the assessment evidence.",
      });
    }

    if (assessment.decisionTrace.generatedAt !== assessment.evaluatedAt) {
      context.addIssue({
        code: "custom",
        path: ["decisionTrace", "generatedAt"],
        message: "Decision trace and assessment timestamps must match.",
      });
    }

    const evidenceIds = assessment.evidence.map((item) => item.id);
    if (new Set(evidenceIds).size !== evidenceIds.length) {
      context.addIssue({
        code: "custom",
        path: ["evidence"],
        message: "Evidence IDs must be unique within an assessment.",
      });
    }

    const remediationActionIds = assessment.remediationActions.map(
      (action) => action.id,
    );
    if (new Set(remediationActionIds).size !== remediationActionIds.length) {
      context.addIssue({
        code: "custom",
        path: ["remediationActions"],
        message: "Remediation action IDs must be unique within an assessment.",
      });
    }
  });
