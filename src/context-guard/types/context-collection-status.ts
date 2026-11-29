export type ContextCollectionStatusKind =
  | "complete"
  | "not-applicable"
  | "failed";

export type ContextCollectionFailureKind =
  | "jira-read-failed"
  | "field-unavailable"
  | "unsupported-value"
  | "normalization-failed"
  | "ambiguous"
  | "unresolved-reference";

export interface ContextCollectionStatus {
  status: ContextCollectionStatusKind;
  sourceFields: readonly string[];
  failureKind?: ContextCollectionFailureKind;
  failureDescription?: string;
}

