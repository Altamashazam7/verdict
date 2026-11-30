import type { VerdictStatus } from "./verdict-status";
import type { VerdictAssessment } from "./verdict-assessment";

export type PresentationTone =
  | "success"
  | "warning"
  | "danger"
  | "neutral";

export interface StatusBannerPresentation {
  status: VerdictStatus;
  title: string;
  message: string;
  tone: PresentationTone;
  issueKey: string;
  blockerCount: number;
  whyThisVerdict: string;
}

export interface EvidenceCardPresentation {
  id: string;
  title: string;
  source: "JIRA" | "CONFLUENCE" | "JSM" | "TEAMWORK_GRAPH";
  sourceId: string;
  description: string;
  blocking: boolean;
  tone: PresentationTone;
  badgeLabel: "Blocking" | "Review";
}

export interface RemediationCardPresentation {
  id: string;
  title: string;
  description: string;
  tone: "action";
}

export interface DecisionTraceSectionPresentation {
  title: "Decision trace";
  status: VerdictStatus;
  blockingEvidenceIds: readonly string[];
  evaluatedRules: readonly string[];
  generatedAt: string;
}

export interface WhyThisVerdictPresentation {
  summary: string;
  blockerCount: number;
  evidenceCount: number;
  sourceCount: number;
  remediationCount: number;
}

export interface DemoStoryBlocker {
  title: string;
  description: string;
}

export interface DemoStoryPresentation {
  issueKey: string;
  status: VerdictStatus;
  heading: string;
  summary: string;
  blockers: readonly DemoStoryBlocker[];
  recommendedActions: readonly string[];
}

export interface AssessmentPresentationModel {
  statusBanner: StatusBannerPresentation;
  evidenceCards: readonly EvidenceCardPresentation[];
  remediationCards: readonly RemediationCardPresentation[];
  decisionTrace: DecisionTraceSectionPresentation;
  whyThisVerdict: WhyThisVerdictPresentation;
  demoStory: DemoStoryPresentation;
}

function demoStoryFor(
  issueKey: string,
  status: VerdictStatus,
  evidenceCards: readonly EvidenceCardPresentation[],
  remediationCards: readonly RemediationCardPresentation[],
): DemoStoryPresentation {
  if (issueKey === "KAN-4") {
    return {
      issueKey,
      status,
      heading: "KAN-4 demo story",
      summary: "KAN-4 is blocked because three independent concerns remain unresolved.",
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
    };
  }

  if (status === "READY") {
    return {
      issueKey,
      status,
      heading: `${issueKey} passed`,
      summary:
        "This scenario passed because no blocking or review evidence remains.",
      blockers: [],
      recommendedActions: [
        "No remediation is required.",
      ],
    };
  }

  if (status === "NEEDS_REVIEW") {
    return {
      issueKey,
      status,
      heading: `${issueKey} needs review`,
      summary:
        "Evidence is present, but the demo rules did not trigger a blocker.",
      blockers: evidenceCards
        .filter((card) => card.blocking)
        .map((card) => ({
          title: card.title,
          description: card.description,
        })),
      recommendedActions: remediationCards.map((action) => action.title),
    };
  }

  return {
    issueKey,
    status,
    heading: `${issueKey} is blocked`,
    summary:
      "One or more blocking evidence items prevent this demo scenario from passing.",
    blockers: evidenceCards
      .filter((card) => card.blocking)
      .map((card) => ({
        title: card.title,
        description: card.description,
      })),
    recommendedActions: remediationCards.map((action) => action.title),
  };
}

function statusBannerFor(
  status: VerdictStatus,
  issueKey: string,
  blockerCount: number,
): StatusBannerPresentation {
  switch (status) {
    case "READY":
      return {
        status,
        title: "Ready",
        message: `No blocking or review evidence was found for ${issueKey}.`,
        tone: "success",
        issueKey,
        blockerCount,
        whyThisVerdict:
          "No evidence is blocking or requiring review; the demo rules return READY.",
      };
    case "NEEDS_REVIEW":
      return {
        status,
        title: "Needs review",
        message: `Review the supporting evidence for ${issueKey} before proceeding.`,
        tone: "warning",
        issueKey,
        blockerCount,
        whyThisVerdict:
          "Evidence exists, but no blocking rule was triggered, so human review is needed.",
      };
    case "BLOCKED":
      return {
        status,
        title: "Blocked",
        message: `Blocking evidence requires action for ${issueKey}.`,
        tone: "danger",
        issueKey,
        blockerCount,
        whyThisVerdict:
          blockerCount === 1
            ? "1 blocking item prevented approval under the Verdict rules."
            : `${blockerCount} blocking items prevented approval under the Verdict rules.`,
      };
  }
}

export function createAssessmentPresentationModel(
  assessment: VerdictAssessment,
): AssessmentPresentationModel {
  const blockerCount = assessment.evidence.filter(
    (item) => item.blocking,
  ).length;
  const evidenceCards: EvidenceCardPresentation[] = assessment.evidence.map(
    (item) => ({
      id: item.id,
      title: item.title,
      source: item.source,
      sourceId: item.sourceId,
      description: item.description,
      blocking: item.blocking,
      tone: item.blocking ? "danger" : "warning",
      badgeLabel: item.blocking ? "Blocking" : "Review",
    }),
  );

  const remediationCards: RemediationCardPresentation[] =
    assessment.remediationActions.map((action) => ({
      id: action.id,
      title: action.title,
      description: action.description,
      tone: "action",
    }));
  const sourceCount = new Set(
    evidenceCards.map((card) => card.source),
  ).size;

  return {
    statusBanner: statusBannerFor(
      assessment.status,
      assessment.issueKey,
      blockerCount,
    ),
    evidenceCards,
    remediationCards,
    decisionTrace: {
      title: "Decision trace",
      status: assessment.decisionTrace.status,
      blockingEvidenceIds: [
        ...assessment.decisionTrace.blockingEvidenceIds,
      ],
      evaluatedRules: [...assessment.decisionTrace.evaluatedRules],
      generatedAt: assessment.decisionTrace.generatedAt,
    },
    whyThisVerdict: {
      summary: statusBannerFor(
        assessment.status,
        assessment.issueKey,
        blockerCount,
      ).whyThisVerdict,
      blockerCount,
      evidenceCount: evidenceCards.length,
      sourceCount,
      remediationCount: remediationCards.length,
    },
    demoStory: demoStoryFor(
      assessment.issueKey,
      assessment.status,
      evidenceCards,
      remediationCards,
    ),
  };
}
