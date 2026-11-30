import type { EvidenceItem } from "../domain/evidence-item";
import type { AssessmentRepositoryInput } from "./assessment-repository-input";

export interface JsmRepository {
  /** Returns open-incident evidence for the supplied issue or snapshot. */
  findOpenIncidentEvidence(
    input: AssessmentRepositoryInput,
  ): Promise<EvidenceItem[]>;
}
