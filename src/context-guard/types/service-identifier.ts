export type ServiceScopeKind = "service" | "system";

export interface ServiceIdentifier {
  id: string;
  kind: ServiceScopeKind;
  sourceField: string;
  displayName?: string;
}

