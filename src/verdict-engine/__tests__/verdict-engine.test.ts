import { describe, expect, it } from "vitest";
import type { EvidenceItem } from "../../domain/evidence-item";
import type { ContextGuard } from "../../context-guard/contracts/context-guard";
import { createDemoVerdictEngine } from "../verdict-engine-factory";
import { VerdictEngine, deriveVerdictStatus } from "../verdict-engine";
import { createAssessmentPresentationModel } from "../../domain/presentation-model";

const evidenceItem = (
  overrides: Partial<EvidenceItem> = {},
): EvidenceItem => ({
  id: "test-evidence",
  type: "MISSING_APPROVAL",
  title: "Test evidence",
  source: "JIRA",
  sourceId: "TEST-1",
  description: "Test evidence description",
  blocking: false,
  ...overrides,
});

describe("VerdictEngine", () => {
  it("derives blocked when any evidence is blocking", () => {
    expect(
      deriveVerdictStatus([
        evidenceItem({ blocking: false }),
        evidenceItem({ id: "blocking", blocking: true }),
      ]),
    ).toBe("BLOCKED");
  });

  it("derives needs review when evidence exists without blocking evidence", () => {
    expect(deriveVerdictStatus([evidenceItem()])).toBe("NEEDS_REVIEW");
  });

  it("derives ready when evidence does not exist", () => {
    expect(deriveVerdictStatus([])).toBe("READY");
  });

  it("assembles an assessment from evidence returned by a context guard", async () => {
    const contextGuard: ContextGuard = {
      evaluate: async () => [evidenceItem()],
    };
    const verdictEngine = new VerdictEngine(contextGuard);

    const assessment = await verdictEngine.evaluate("TEST-1");

    expect(assessment.status).toBe("NEEDS_REVIEW");
    expect(assessment.evidence).toEqual([evidenceItem()]);
    expect(assessment.decisionTrace).toEqual({
      status: "NEEDS_REVIEW",
      blockingEvidenceIds: [],
      evaluatedRules: ["EVIDENCE_EXISTS", "MISSING_APPROVAL"],
      generatedAt: assessment.evaluatedAt,
    });
  });

  it("returns a blocked assessment for KAN-4 with the required evidence", async () => {
    const verdictEngine = createDemoVerdictEngine();
    const assessment = await verdictEngine.evaluate("KAN-4");

    expect(assessment.issueKey).toBe("KAN-4");
    expect(assessment.status).toBe("BLOCKED");
    expect(assessment.evidence).toHaveLength(3);
    expect(
      assessment.evidence.map((evidenceItem) => evidenceItem.title),
    ).toEqual(
      expect.arrayContaining([
        "ADR Conflict",
        "Open P1 Incident",
        "Missing Security Approval",
      ]),
    );
    expect(
      assessment.evidence.map((evidenceItem) => evidenceItem.source),
    ).toEqual(["CONFLUENCE", "JSM", "JIRA"]);
    expect(
      assessment.evidence.every((evidenceItem) => evidenceItem.blocking),
    ).toBe(true);
    expect(assessment.decisionTrace.status).toBe("BLOCKED");
    expect(assessment.decisionTrace.blockingEvidenceIds).toEqual([
      "adr-conflict",
      "open-p1-incident",
      "missing-security-approval",
    ]);
    expect(assessment.decisionTrace.evaluatedRules).toEqual([
      "ANY_BLOCKING_EVIDENCE",
      "ADR_CONFLICT",
      "OPEN_INCIDENT",
      "MISSING_APPROVAL",
    ]);
    expect(assessment.decisionTrace.generatedAt).toBe(assessment.evaluatedAt);
    expect(assessment.remediationActions.map((action) => action.title)).toEqual(
      expect.arrayContaining(["Address the open incident"]),
    );
  });

  it("returns ready for an issue without evidence", async () => {
    const verdictEngine = createDemoVerdictEngine();
    const assessment = await verdictEngine.evaluate("KAN-999");

    expect(assessment.issueKey).toBe("KAN-999");
    expect(assessment.status).toBe("READY");
    expect(assessment.evidence).toEqual([]);
    expect(assessment.remediationActions).toEqual([]);
    expect(assessment.decisionTrace).toEqual({
      status: "READY",
      blockingEvidenceIds: [],
      evaluatedRules: ["NO_EVIDENCE"],
      generatedAt: assessment.evaluatedAt,
    });
  });

  it("returns READY for demo issue KAN-5", async () => {
    const verdictEngine = createDemoVerdictEngine();
    const assessment = await verdictEngine.evaluate("KAN-5");

    expect(assessment.status).toBe("READY");
    expect(assessment.evidence).toEqual([]);
    expect(assessment.decisionTrace.evaluatedRules).toEqual(["NO_EVIDENCE"]);
  });

  it("returns NEEDS_REVIEW for demo issue KAN-6", async () => {
    const verdictEngine = createDemoVerdictEngine();
    const assessment = await verdictEngine.evaluate("KAN-6");

    expect(assessment.status).toBe("NEEDS_REVIEW");
    expect(assessment.evidence).toHaveLength(1);
    expect(assessment.evidence[0].type).toBe("OPEN_INCIDENT");
    expect(assessment.evidence[0].blocking).toBe(false);
    expect(assessment.decisionTrace.evaluatedRules).toEqual([
      "EVIDENCE_EXISTS",
      "OPEN_INCIDENT",
    ]);
    expect(assessment.remediationActions).toEqual([
      {
        id: "address-open-incident",
        title: "Address the open incident",
        description:
          "Review the incident and take the appropriate action before proceeding with approval.",
      },
    ]);

    const presentation = createAssessmentPresentationModel(assessment);
    expect(presentation.statusBanner.status).toBe("NEEDS_REVIEW");
    expect(presentation.remediationCards[0].title).toBe(
      "Address the open incident",
    );
    expect(presentation.demoStory.recommendedActions).toEqual([
      "Address the open incident",
    ]);
  });

  it("returns BLOCKED for demo issue KAN-7", async () => {
    const verdictEngine = createDemoVerdictEngine();
    const assessment = await verdictEngine.evaluate("KAN-7");

    expect(assessment.status).toBe("BLOCKED");
    expect(assessment.evidence).toHaveLength(1);
    expect(assessment.evidence[0].type).toBe("ADR_CONFLICT");
    expect(assessment.evidence[0].blocking).toBe(true);
    expect(assessment.decisionTrace.evaluatedRules).toEqual([
      "ANY_BLOCKING_EVIDENCE",
      "ADR_CONFLICT",
    ]);
  });
});
