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

export interface AssessmentPresentationModel {
  statusBanner: StatusBannerPresentation;
  evidenceCards: readonly EvidenceCardPresentation[];
  remediationCards: readonly RemediationCardPresentation[];
  decisionTrace: DecisionTraceSectionPresentation;
}

function statusBannerFor(
  status: VerdictStatus,
  issueKey: string,
): StatusBannerPresentation {
  switch (status) {
    case "READY":
      return {
        status,
        title: "Ready",
        message: `No blocking or review evidence was found for ${issueKey}.`,
        tone: "success",
        issueKey,
      };
    case "NEEDS_REVIEW":
      return {
        status,
        title: "Needs review",
        message: `Review the supporting evidence for ${issueKey} before proceeding.`,
        tone: "warning",
        issueKey,
      };
    case "BLOCKED":
      return {
        status,
        title: "Blocked",
        message: `Blocking evidence requires action for ${issueKey}.`,
        tone: "danger",
        issueKey,
      };
  }
}

export function createAssessmentPresentationModel(
  assessment: VerdictAssessment,
): AssessmentPresentationModel {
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

  return {
    statusBanner: statusBannerFor(
      assessment.status,
      assessment.issueKey,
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
  };
}
