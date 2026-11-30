import type { EvidenceItem } from "./evidence-item";
import type { RemediationAction } from "./remediation-action";
import type { VerdictAssessment } from "./verdict-assessment";
import { createVerdictAssessment } from "./assessment-factory";

const FIXTURE_TIMESTAMP = "2026-11-29T21:53:01.000Z";

const KAN_6_EVIDENCE: EvidenceItem = {
  id: "open-p2-incident",
  type: "OPEN_INCIDENT",
  title: "Open P2 Incident",
  source: "JSM",
  sourceId: "KAN-6-P2-INCIDENT",
  description:
    "INC-64 remains open and needs review before the release proceeds.",
  blocking: false,
};

const KAN_7_EVIDENCE: EvidenceItem = {
  id: "adr-conflict-kan-7",
  type: "ADR_CONFLICT",
  title: "ADR Conflict",
  source: "CONFLUENCE",
  sourceId: "ADR-32",
  description:
    "ADR-32 requires data.residency=eu. KAN-7 proposes data.residency=us.",
  blocking: true,
};

const ADR_REMEDIATION: RemediationAction = {
  id: "resolve-adr-conflict",
  title: "Resolve the ADR conflict",
  description:
    "Update or reconcile the conflicting architecture decision.",
};

const INCIDENT_REMEDIATION: RemediationAction = {
  id: "address-open-incident",
  title: "Address the open incident",
  description:
    "Review the incident and take the appropriate action before proceeding with approval.",
};

export function createKan5ReadyFixture(): VerdictAssessment {
  return createVerdictAssessment({
    issueKey: "KAN-5",
    status: "READY",
    evidence: [],
    remediationActions: [],
    evaluatedRules: ["NO_EVIDENCE"],
    evaluatedAt: FIXTURE_TIMESTAMP,
  });
}

export function createKan6NeedsReviewFixture(): VerdictAssessment {
  return createVerdictAssessment({
    issueKey: "KAN-6",
    status: "NEEDS_REVIEW",
    evidence: [{ ...KAN_6_EVIDENCE }],
    remediationActions: [{ ...INCIDENT_REMEDIATION }],
    evaluatedRules: ["EVIDENCE_EXISTS", "OPEN_INCIDENT"],
    evaluatedAt: FIXTURE_TIMESTAMP,
  });
}

export function createKan7BlockedFixture(): VerdictAssessment {
  return createVerdictAssessment({
    issueKey: "KAN-7",
    status: "BLOCKED",
    evidence: [{ ...KAN_7_EVIDENCE }],
    remediationActions: [{ ...ADR_REMEDIATION }],
    evaluatedRules: ["ANY_BLOCKING_EVIDENCE", "ADR_CONFLICT"],
    evaluatedAt: FIXTURE_TIMESTAMP,
  });
}

export function createDemoAssessmentFixture(
  issueKey: string,
): VerdictAssessment | undefined {
  switch (issueKey) {
    case "KAN-5":
      return createKan5ReadyFixture();
    case "KAN-6":
      return createKan6NeedsReviewFixture();
    case "KAN-7":
      return createKan7BlockedFixture();
    default:
      return undefined;
  }
}
