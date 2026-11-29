import type { TargetAssessmentContext } from "../types/assessment-context";

export interface ContextSource {
  collect(issueKey: string): Promise<TargetAssessmentContext>;
}
