import type { AssessmentContext } from "../context-guard/types/assessment-context";

export type AssessmentRepositoryInput = string | AssessmentContext;

export function getAssessmentIssueKey(
  input: AssessmentRepositoryInput,
): string {
  return typeof input === "string" ? input : input.issueKey;
}
