export type ProposedRequirementValueType = "string" | "enum-id";

export interface ProposedRequirement {
  key: string;
  normalizedValue: string;
  valueType: ProposedRequirementValueType;
  sourceField: string;
  rawValue?: string | number | boolean;
  displayValue?: string;
  normalizationRule?: string;
}

