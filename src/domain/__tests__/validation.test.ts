import { describe, expect, it } from "vitest";
import {
  DecisionTraceSchema,
  EvidenceItemSchema,
  RemediationActionSchema,
  VerdictAssessmentSchema,
} from "../schemas";
import {
  validateDecisionTrace,
  validateEvidenceItem,
  validateRemediationAction,
  validateVerdictAssessment,
} from "../validation";
import {
  createDecisionTrace,
  createVerdictAssessment,
} from "../assessment-factory";
import type { EvidenceItem } from "../evidence-item";
import type { VerdictAssessment } from "../verdict-assessment";

const evidenceItem: EvidenceItem = {
  id: "blocking-evidence",
  type: "ADR_CONFLICT",
  title: "ADR conflict",
  source: "CONFLUENCE",
  sourceId: "ADR-21",
  description: "The linked work item conflicts with the approved ADR.",
  blocking: true,
};

const assessment: VerdictAssessment = {
  issueKey: "KAN-4",
  status: "BLOCKED",
  evidence: [evidenceItem],
  remediationActions: [
    {
      id: "resolve-adr-conflict",
      title: "Resolve the ADR conflict",
      description: "Update the work item or revise the conflicting decision.",
    },
  ],
  evaluatedAt: "2026-11-28T12:00:00.000Z",
  decisionTrace: {
    status: "BLOCKED",
    blockingEvidenceIds: ["blocking-evidence"],
    evaluatedRules: ["ANY_BLOCKING_EVIDENCE"],
    generatedAt: "2026-11-28T12:00:00.000Z",
  },
};

describe("domain schemas", () => {
  it("accepts valid instances of all domain models", () => {
    expect(EvidenceItemSchema.parse(evidenceItem)).toEqual(evidenceItem);
    expect(
      RemediationActionSchema.parse(assessment.remediationActions[0]),
    ).toEqual(assessment.remediationActions[0]);
    expect(DecisionTraceSchema.parse(assessment.decisionTrace)).toEqual(
      assessment.decisionTrace,
    );
    expect(VerdictAssessmentSchema.parse(assessment)).toEqual(assessment);
  });

  it("rejects invalid enum values, empty strings, and unknown fields", () => {
    expect(() =>
      validateEvidenceItem({ ...evidenceItem, type: "UNKNOWN" }),
    ).toThrow();
    expect(() =>
      validateRemediationAction({
        id: " ",
        title: "Fix",
        description: "Fix it",
      }),
    ).toThrow();
    expect(() =>
      validateDecisionTrace({ ...assessment.decisionTrace, extra: true }),
    ).toThrow();
  });

  it("rejects an assessment whose trace contradicts its evidence or timestamp", () => {
    expect(() =>
      validateVerdictAssessment({
        ...assessment,
        status: "READY",
      }),
    ).toThrow(/status must match its evidence/);
    expect(() =>
      validateVerdictAssessment({
        ...assessment,
        decisionTrace: {
          ...assessment.decisionTrace,
          blockingEvidenceIds: [],
        },
      }),
    ).toThrow();
    expect(() =>
      validateVerdictAssessment({
        ...assessment,
        evaluatedAt: "2026-11-28T13:00:00.000Z",
      }),
    ).toThrow();
  });

  it("rejects duplicate evidence IDs in an assessment", () => {
    expect(() =>
      VerdictAssessmentSchema.parse({
        ...assessment,
        evidence: [evidenceItem, evidenceItem],
        decisionTrace: {
          ...assessment.decisionTrace,
          blockingEvidenceIds: ["blocking-evidence", "blocking-evidence"],
        },
      }),
    ).toThrow(/unique/);
  });
});

describe("assessment factories", () => {
  it("creates a trace with blocking evidence IDs in evidence order", () => {
    const trace = createDecisionTrace({
      status: "BLOCKED",
      evidence: [evidenceItem, { ...evidenceItem, id: "non-blocking", blocking: false }],
      evaluatedRules: ["ANY_BLOCKING_EVIDENCE"],
      generatedAt: assessment.evaluatedAt,
    });

    expect(trace).toEqual(assessment.decisionTrace);
  });

  it("creates a validated assessment and synchronizes trace timestamps", () => {
    const created = createVerdictAssessment({
      issueKey: assessment.issueKey,
      status: assessment.status,
      evidence: assessment.evidence,
      remediationActions: assessment.remediationActions,
      evaluatedRules: assessment.decisionTrace.evaluatedRules,
      evaluatedAt: assessment.evaluatedAt,
    });

    expect(created).toEqual(assessment);
    expect(created.decisionTrace.generatedAt).toBe(created.evaluatedAt);
  });
});
