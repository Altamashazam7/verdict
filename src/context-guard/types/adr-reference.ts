export type AdrReferenceType =
  | "content-id"
  | "canonical-url"
  | "adr-id";

export type AdrRelationshipState = "active" | "historical";

export interface AdrReference {
  type: AdrReferenceType;
  value: string;
  sourceField: string;
  relationshipType: string;
  relationshipState?: AdrRelationshipState;
}

