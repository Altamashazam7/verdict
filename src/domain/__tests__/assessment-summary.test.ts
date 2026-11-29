import { describe, expect, it } from "vitest";
import { formatAssessmentSummary } from "../assessment-summary";
import type { VerdictAssessment } from "../verdict-assessment";

const blockedAssessment: VerdictAssessment = {
  issueKey: "KAN-4",
  status: "BLOCKED",
  evidence: [
    {
      id: "adr-conflict:KAN-4:12345:oauth.protocol",
      type: "ADR_CONFLICT",
      title: "ADR Conflict",
      source: "CONFLUENCE",
      sourceId: "12345",
      description:
        "ADR-21 requires oauth.protocol=2.1. KAN-4 proposes oauth.protocol=2.0.",
      blocking: true,
    },
  ],
  remediationActions: [
    {
      id: "resolve-adr-conflict",
      title: "Resolve the ADR conflict",
      description:
        "Update or reconcile the conflicting architecture decision.",
    },
  ],
  evaluatedAt: "2026-11-28T12:00:00.000Z",
  decisionTrace: {
    status: "BLOCKED",
    blockingEvidenceIds: ["adr-conflict:KAN-4:12345:oauth.protocol"],
    evaluatedRules: ["ANY_BLOCKING_EVIDENCE", "ADR_CONFLICT"],
    generatedAt: "2026-11-28T12:00:00.000Z",
  },
};

describe("formatAssessmentSummary", () => {
  it("formats blocked assessments for demos", () => {
    const summary = formatAssessmentSummary(blockedAssessment);

    expect(summary).toContain("Verdict: BLOCKED");
    expect(summary).toContain("Issue: KAN-4");
    expect(summary).toContain(
      "Blocking evidence:\n- ADR Conflict (CONFLUENCE: 12345)",
    );
    expect(summary).toContain(
      "Remediation actions:\n- Resolve the ADR conflict",
    );
    expect(summary).toContain(
      "- Blocking evidence IDs: adr-conflict:KAN-4:12345:oauth.protocol",
    );
    expect(summary).toContain(
      "- Evaluated rules: ANY_BLOCKING_EVIDENCE, ADR_CONFLICT",
    );
  });

  it("prints None for ready assessments", () => {
    const readyAssessment: VerdictAssessment = {
      issueKey: "KAN-999",
      status: "READY",
      evidence: [],
      remediationActions: [],
      evaluatedAt: "2026-11-28T12:00:00.000Z",
      decisionTrace: {
        status: "READY",
        blockingEvidenceIds: [],
        evaluatedRules: ["NO_EVIDENCE"],
        generatedAt: "2026-11-28T12:00:00.000Z",
      },
    };

    const summary = formatAssessmentSummary(readyAssessment);

    expect(summary).toContain("Verdict: READY");
    expect(summary).toContain("Blocking evidence:\n- None");
    expect(summary).toContain("Remediation actions:\n- None");
    expect(summary).toContain("- Blocking evidence IDs: None");
  });

  it("includes only blocking evidence", () => {
    const assessment: VerdictAssessment = {
      ...blockedAssessment,
      evidence: [
        {
          id: "non-blocking",
          type: "OPEN_INCIDENT",
          title: "Open incident",
          source: "JSM",
          sourceId: "INC-1",
          description: "This item does not block.",
          blocking: false,
        },
        blockedAssessment.evidence[0],
      ],
      status: "BLOCKED",
    };

    const summary = formatAssessmentSummary(assessment);

    expect(summary).not.toContain("Open incident");
    expect(summary).toContain("ADR Conflict");
  });

  it("does not mutate the assessment", () => {
    const evidenceCopy = [...blockedAssessment.evidence];
    const actionCopy = [...blockedAssessment.remediationActions];

    formatAssessmentSummary(blockedAssessment);

    expect(blockedAssessment.evidence).toEqual(evidenceCopy);
    expect(blockedAssessment.remediationActions).toEqual(actionCopy);
  });
});
