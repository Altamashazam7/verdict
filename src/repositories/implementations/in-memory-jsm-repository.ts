import type { EvidenceItem } from "../../domain/evidence-item";
import {
  getAssessmentIssueKey,
  type AssessmentRepositoryInput,
} from "../assessment-repository-input";
import type { JsmRepository } from "../jsm-repository";

const KAN_4_OPEN_INCIDENT: readonly EvidenceItem[] = [
  {
    id: "open-p1-incident",
    type: "OPEN_INCIDENT",
    title: "Open P1 Incident",
    source: "JSM",
    sourceId: "KAN-4-P1-INCIDENT",
    description: "INC-92 remains open and impacts the authentication platform.",
    blocking: true,
  },
];

const KAN_6_OPEN_INCIDENT: readonly EvidenceItem[] = [
  {
    id: "open-p2-incident",
    type: "OPEN_INCIDENT",
    title: "Open P2 Incident",
    source: "JSM",
    sourceId: "KAN-6-P2-INCIDENT",
    description:
      "INC-64 remains open and needs review before the release proceeds.",
    blocking: false,
  },
];

export class InMemoryJsmRepository implements JsmRepository {
  public async findOpenIncidentEvidence(
    input: AssessmentRepositoryInput,
  ): Promise<EvidenceItem[]> {
    const issueKey = getAssessmentIssueKey(input);
    switch (issueKey) {
      case "KAN-4":
        return KAN_4_OPEN_INCIDENT.map((item) => ({ ...item }));
      case "KAN-6":
        return KAN_6_OPEN_INCIDENT.map((item) => ({ ...item }));
      default:
        return [];
    }
  }
}
