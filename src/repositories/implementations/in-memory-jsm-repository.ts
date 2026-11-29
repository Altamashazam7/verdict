import type { EvidenceItem } from "../../domain/evidence-item";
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

export class InMemoryJsmRepository implements JsmRepository {
  public async findOpenIncidentEvidence(
    issueKey: string,
  ): Promise<EvidenceItem[]> {
    if (issueKey !== "KAN-4") {
      return [];
    }

    return KAN_4_OPEN_INCIDENT.map((item) => ({ ...item }));
  }
}
