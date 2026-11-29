import { describe, expect, it } from "vitest";
import {
  AdrReferenceSchema,
  AssessmentContextSchema,
  ContextCollectionStatusSchema,
  ProposedRequirementSchema,
  ServiceIdentifierSchema,
  SnapshotMetadataSchema,
  TargetAssessmentContextSchema,
} from "../../schemas";
import {
  validateAssessmentContext,
  validateTargetAssessmentContext,
} from "../../validation";

const completeStatus = {
  status: "complete" as const,
  sourceFields: ["customfield_10001"],
};

const targetContext = {
  kind: "assessment-context-v1" as const,
  issueKey: "KAN-4",
  snapshot: {
    jiraIssueId: "10001",
    issueUpdatedAt: "2026-11-28T12:00:00.000Z",
    collectedAt: "2026-11-28T12:05:00.000Z",
  },
  adrReferences: {
    status: completeStatus,
    values: [
      {
        type: "content-id" as const,
        value: "12345",
        sourceField: "customfield_10001",
        relationshipType: "remote-issue-link",
        relationshipState: "active" as const,
      },
    ],
  },
  applicableServices: {
    status: completeStatus,
    values: [
      {
        id: "payments-api",
        kind: "service" as const,
        sourceField: "customfield_10002",
        displayName: "Payments API",
      },
    ],
  },
  proposedRequirements: {
    status: completeStatus,
    values: [
      {
        key: "oauth.protocol",
        normalizedValue: "2.0",
        valueType: "enum-id" as const,
        sourceField: "customfield_10003",
        rawValue: "OAuth 2.0",
        displayValue: "OAuth 2.0",
        normalizationRule: "oauth-protocol-enum-v1",
      },
    ],
  },
};

describe("AssessmentContext target model", () => {
  it("accepts a valid target context", () => {
    expect(TargetAssessmentContextSchema.parse(targetContext)).toEqual(
      targetContext,
    );
    expect(AssessmentContextSchema.parse(targetContext)).toEqual(targetContext);
  });

  it("accepts the legacy context shape for backward compatibility", () => {
    const legacyContext = {
      issueKey: "KAN-4",
      evidence: [],
    };

    expect(validateAssessmentContext(legacyContext)).toEqual(legacyContext);
  });

  it("validates all target context component types", () => {
    expect(
      SnapshotMetadataSchema.parse(targetContext.snapshot),
    ).toEqual(targetContext.snapshot);
    expect(
      AdrReferenceSchema.parse(targetContext.adrReferences.values[0]),
    ).toEqual(targetContext.adrReferences.values[0]);
    expect(
      ServiceIdentifierSchema.parse(
        targetContext.applicableServices.values[0],
      ),
    ).toEqual(targetContext.applicableServices.values[0]);
    expect(
      ProposedRequirementSchema.parse(
        targetContext.proposedRequirements.values[0],
      ),
    ).toEqual(targetContext.proposedRequirements.values[0]);
  });

  it("requires a failure kind for failed collections", () => {
    expect(() =>
      ContextCollectionStatusSchema.parse({
        status: "failed",
        sourceFields: ["customfield_10001"],
      }),
    ).toThrow(/failure kind/i);
  });

  it("rejects failure details on successful collections", () => {
    expect(() =>
      ContextCollectionStatusSchema.parse({
        status: "complete",
        sourceFields: ["customfield_10001"],
        failureKind: "field-unavailable",
      }),
    ).toThrow(/failed collections/i);
  });

  it("rejects values in failed collections", () => {
    expect(() =>
      validateTargetAssessmentContext({
        ...targetContext,
        adrReferences: {
          status: {
            status: "failed",
            sourceFields: ["customfield_10001"],
            failureKind: "unresolved-reference",
          },
          values: targetContext.adrReferences.values,
        },
      }),
    ).toThrow(/must not contain values/i);
  });

  it("rejects duplicate ADR references", () => {
    expect(() =>
      validateTargetAssessmentContext({
        ...targetContext,
        adrReferences: {
          ...targetContext.adrReferences,
          values: [
            targetContext.adrReferences.values[0],
            targetContext.adrReferences.values[0],
          ],
        },
      }),
    ).toThrow(/unique/i);
  });

  it("rejects duplicate service identifiers", () => {
    expect(() =>
      validateTargetAssessmentContext({
        ...targetContext,
        applicableServices: {
          ...targetContext.applicableServices,
          values: [
            targetContext.applicableServices.values[0],
            targetContext.applicableServices.values[0],
          ],
        },
      }),
    ).toThrow(/unique/i);
  });

  it("rejects duplicate proposed requirement keys", () => {
    expect(() =>
      validateTargetAssessmentContext({
        ...targetContext,
        proposedRequirements: {
          ...targetContext.proposedRequirements,
          values: [
            targetContext.proposedRequirements.values[0],
            targetContext.proposedRequirements.values[0],
          ],
        },
      }),
    ).toThrow(/unique/i);
  });

  it("rejects unknown fields and invalid enums", () => {
    expect(() =>
      AdrReferenceSchema.parse({
        ...targetContext.adrReferences.values[0],
        type: "unknown",
      }),
    ).toThrow();
    expect(() =>
      AssessmentContextSchema.parse({
        ...targetContext,
        extra: true,
      }),
    ).toThrow();
  });

  it("rejects invalid snapshot timestamps", () => {
    expect(() =>
      SnapshotMetadataSchema.parse({
        ...targetContext.snapshot,
        collectedAt: "not-a-timestamp",
      }),
    ).toThrow();
  });
});
