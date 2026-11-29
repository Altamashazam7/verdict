import type { EvidenceItem } from "../domain/evidence-item";

export interface JsmRepository {
  /** Returns open-incident evidence associated with the Jira issue. */
  findOpenIncidentEvidence(issueKey: string): Promise<EvidenceItem[]>;
}
