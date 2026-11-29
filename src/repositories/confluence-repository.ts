import type { EvidenceItem } from "../domain/evidence-item";

export interface ConfluenceRepository {
  /** Returns architecture-conflict evidence associated with the Jira issue. */
  findArchitectureConflictEvidence(issueKey: string): Promise<EvidenceItem[]>;
}
