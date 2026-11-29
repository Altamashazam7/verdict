import type { EvidenceItem } from "../../domain/evidence-item";
import type { ConfluenceRepository } from "../confluence-repository";

const KAN_4_ARCHITECTURE_CONFLICT: readonly EvidenceItem[] = [
  {
    id: "adr-conflict",
    type: "ADR_CONFLICT",
    title: "ADR Conflict",
    source: "CONFLUENCE",
    sourceId: "KAN-4-ADR-CONFLICT",
    description:
      "ADR-21 requires OAuth 2.1. This work item references OAuth 2.0.",
    blocking: true,
  },
];

export class InMemoryConfluenceRepository implements ConfluenceRepository {
  public async findArchitectureConflictEvidence(
    issueKey: string,
  ): Promise<EvidenceItem[]> {
    if (issueKey !== "KAN-4") {
      return [];
    }

    return KAN_4_ARCHITECTURE_CONFLICT.map((item) => ({ ...item }));
  }
}
