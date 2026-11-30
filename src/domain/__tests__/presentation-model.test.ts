import { describe, expect, it } from "vitest";
import { createAssessmentPresentationModel } from "../presentation-model";
import type { VerdictAssessment } from "../verdict-assessment";

const blockedAssessment: VerdictAssessment = {
  issueKey: "KAN-7",
  status: "BLOCKED",
  evidence: [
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
  ],
  remediationActions: [
    {
      id: "resolve-adr-conflict",
      title: "Resolve the ADR conflict",
      description:
        "Update or reconcile the conflicting architecture decision.",
    },
  ],
  evaluatedAt: "2026-11-29T21:53:01.000Z",
  decisionTrace: {
    status: "BLOCKED",
    blockingEvidenceIds: ["adr-conflict-kan-7"],
    evaluatedRules: ["ANY_BLOCKING_EVIDENCE", "ADR_CONFLICT"],
    generatedAt: "2026-11-29T21:53:01.000Z",
  },
};

describe("createAssessmentPresentationModel", () => {
  it("maps a blocked assessment into banner, cards, and trace", () => {
    const model = createAssessmentPresentationModel(blockedAssessment);

    expect(model.statusBanner).toEqual({
      status: "BLOCKED",
      title: "Blocked",
      message: "Blocking evidence requires action for KAN-7.",
      tone: "danger",
      issueKey: "KAN-7",
      blockerCount: 1,
      whyThisVerdict:
        "1 blocking item prevented approval under the Verdict rules.",
    });
    expect(model.evidenceCards).toEqual([
      {
        id: "adr-conflict-kan-7",
        title: "ADR Conflict",
        source: "CONFLUENCE",
        sourceId: "ADR-32",
        description:
          "ADR-32 requires data.residency=eu. KAN-7 proposes data.residency=us.",
        blocking: true,
        tone: "danger",
        badgeLabel: "Blocking",
      },
    ]);
    expect(model.remediationCards).toEqual([
      {
        id: "resolve-adr-conflict",
        title: "Resolve the ADR conflict",
        description:
          "Update or reconcile the conflicting architecture decision.",
        tone: "action",
      },
    ]);
    expect(model.decisionTrace).toEqual({
      title: "Decision trace",
      status: "BLOCKED",
      blockingEvidenceIds: ["adr-conflict-kan-7"],
      evaluatedRules: ["ANY_BLOCKING_EVIDENCE", "ADR_CONFLICT"],
      generatedAt: "2026-11-29T21:53:01.000Z",
    });
    expect(model.whyThisVerdict).toEqual({
      summary:
        "1 blocking item prevented approval under the Verdict rules.",
      blockerCount: 1,
      evidenceCount: 1,
      sourceCount: 1,
      remediationCount: 1,
    });
    expect(model.demoStory).toEqual({
      issueKey: "KAN-7",
      status: "BLOCKED",
      heading: "KAN-7 is blocked",
      summary:
        "One or more blocking evidence items prevent this demo scenario from passing.",
      blockers: [
        {
          title: "ADR Conflict",
          description:
            "ADR-32 requires data.residency=eu. KAN-7 proposes data.residency=us.",
        },
      ],
      recommendedActions: ["Resolve the ADR conflict"],
    });
  });

  it("maps ready assessments to success presentation", () => {
    const model = createAssessmentPresentationModel({
      issueKey: "KAN-5",
      status: "READY",
      evidence: [],
      remediationActions: [],
      evaluatedAt: "2026-11-29T21:53:01.000Z",
      decisionTrace: {
        status: "READY",
        blockingEvidenceIds: [],
        evaluatedRules: ["NO_EVIDENCE"],
        generatedAt: "2026-11-29T21:53:01.000Z",
      },
    });

    expect(model.statusBanner.status).toBe("READY");
    expect(model.statusBanner.tone).toBe("success");
    expect(model.evidenceCards).toEqual([]);
    expect(model.remediationCards).toEqual([]);
    expect(model.demoStory).toEqual({
      issueKey: "KAN-5",
      status: "READY",
      heading: "KAN-5 passed",
      summary:
        "This scenario passed because no blocking or review evidence remains.",
      blockers: [],
      recommendedActions: ["No remediation is required."],
    });
  });

  it("maps the judge-focused KAN-4 story", () => {
    const model = createAssessmentPresentationModel({
      issueKey: "KAN-4",
      status: "BLOCKED",
      evidence: [],
      remediationActions: [],
      evaluatedAt: "2026-11-29T21:53:01.000Z",
      decisionTrace: {
        status: "BLOCKED",
        blockingEvidenceIds: [
          "adr-conflict",
          "open-p1-incident",
          "missing-security-approval",
        ],
        evaluatedRules: [
          "ANY_BLOCKING_EVIDENCE",
          "ADR_CONFLICT",
          "OPEN_INCIDENT",
          "MISSING_APPROVAL",
        ],
        generatedAt: "2026-11-29T21:53:01.000Z",
      },
    });

    expect(model.demoStory).toEqual({
      issueKey: "KAN-4",
      status: "BLOCKED",
      heading: "KAN-4 demo story",
      summary:
        "KAN-4 is blocked because three independent concerns remain unresolved.",
      blockers: [
        {
          title: "ADR conflict",
          description: "ADR-21 conflicts with OAuth 2.0 usage.",
        },
        {
          title: "Open P1 incident",
          description: "INC-92 remains open.",
        },
        {
          title: "Missing security approval",
          description: "Security approval is missing.",
        },
      ],
      recommendedActions: [
        "Resolve the ADR conflict.",
        "Resolve the incident.",
        "Complete security approval.",
      ],
    });
  });

  it("maps needs-review evidence to warning presentation", () => {
    const model = createAssessmentPresentationModel({
      issueKey: "KAN-6",
      status: "NEEDS_REVIEW",
      evidence: [
        {
          id: "open-p2-incident",
          type: "OPEN_INCIDENT",
          title: "Open P2 Incident",
          source: "JSM",
          sourceId: "KAN-6-P2-INCIDENT",
          description: "Review the open incident.",
          blocking: false,
        },
      ],
      remediationActions: [],
      evaluatedAt: "2026-11-29T21:53:01.000Z",
      decisionTrace: {
        status: "NEEDS_REVIEW",
        blockingEvidenceIds: [],
        evaluatedRules: ["EVIDENCE_EXISTS", "OPEN_INCIDENT"],
        generatedAt: "2026-11-29T21:53:01.000Z",
      },
    });

    expect(model.statusBanner.tone).toBe("warning");
    expect(model.evidenceCards[0].tone).toBe("warning");
    expect(model.evidenceCards[0].badgeLabel).toBe("Review");
  });

  it("returns independent copies of trace and card arrays", () => {
    const model = createAssessmentPresentationModel(blockedAssessment);
    model.decisionTrace.blockingEvidenceIds[0] = "changed";
    model.evidenceCards[0].title = "Changed";

    expect(blockedAssessment.decisionTrace.blockingEvidenceIds[0]).toBe(
      "adr-conflict-kan-7",
    );
    expect(blockedAssessment.evidence[0].title).toBe("ADR Conflict");
  });
});
