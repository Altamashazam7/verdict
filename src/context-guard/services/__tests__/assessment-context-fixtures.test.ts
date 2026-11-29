import { describe, expect, it } from "vitest";
import {
  createCompleteAssessmentContext,
  createConflictingAdrReferencesContext,
  createFailedAssessmentContext,
  createFailedAdrCollectionContext,
  createMalformedAdrReferenceContext,
  createMalformedRequirementsContext,
  createMissingAdrReferencesContext,
  createMissingProposedRequirementsContext,
  createMissingServiceIdentifiersContext,
  createUnresolvedAdrReferencesContext,
} from "../../fixtures/assessment-context-fixtures";
import {
  validateAssessmentContext,
  validateTargetAssessmentContext,
} from "../../validation";

describe("in-memory AssessmentContext fixtures", () => {
  it("creates a complete context fixture", () => {
    const context = createCompleteAssessmentContext();

    expect(validateTargetAssessmentContext(context)).toEqual(context);
    expect(context.adrReferences.values).toHaveLength(1);
    expect(context.applicableServices.values).toHaveLength(1);
    expect(context.proposedRequirements.values).toHaveLength(1);
  });

  it("creates a missing ADR references fixture", () => {
    const context = createMissingAdrReferencesContext();

    expect(context.adrReferences.status.status).toBe("complete");
    expect(context.adrReferences.values).toEqual([]);
    expect(validateTargetAssessmentContext(context)).toEqual(context);
  });

  it("creates a failed ADR collection fixture", () => {
    const context = createFailedAdrCollectionContext();

    expect(context.adrReferences.status.status).toBe("failed");
    expect(context.adrReferences.status.failureKind).toBe(
      "unresolved-reference",
    );
    expect(context.adrReferences.values).toEqual([]);
    expect(validateTargetAssessmentContext(context)).toEqual(context);
  });

  it("creates a fully failed assessment context fixture", () => {
    const context = createFailedAssessmentContext();

    expect(context.adrReferences.status.status).toBe("failed");
    expect(context.adrReferences.status.failureKind).toBe(
      "jira-read-failed",
    );
    expect(context.adrReferences.values).toEqual([]);
    expect(validateTargetAssessmentContext(context)).toEqual(context);
  });

  it("creates an unresolved ADR reference fixture", () => {
    const context = createUnresolvedAdrReferencesContext();

    expect(context.adrReferences.status.status).toBe("failed");
    expect(context.adrReferences.status.failureKind).toBe(
      "unresolved-reference",
    );
    expect(context.adrReferences.values).toEqual([]);
    expect(validateTargetAssessmentContext(context)).toEqual(context);
  });

  it("creates a conflicting ADR reference fixture", () => {
    const context = createConflictingAdrReferencesContext();

    expect(context.adrReferences.status.status).toBe("failed");
    expect(context.adrReferences.status.failureKind).toBe("ambiguous");
    expect(context.adrReferences.values).toEqual([]);
    expect(validateTargetAssessmentContext(context)).toEqual(context);
  });

  it("creates a missing service identifiers fixture", () => {
    const context = createMissingServiceIdentifiersContext();

    expect(context.applicableServices.status.status).toBe("not-applicable");
    expect(context.applicableServices.values).toEqual([]);
    expect(validateTargetAssessmentContext(context)).toEqual(context);
  });

  it("creates a missing proposed requirements fixture", () => {
    const context = createMissingProposedRequirementsContext();

    expect(context.proposedRequirements.status.status).toBe("complete");
    expect(context.proposedRequirements.values).toEqual([]);
    expect(validateTargetAssessmentContext(context)).toEqual(context);
  });

  it("creates a malformed ADR reference fixture that validation rejects", () => {
    const context = createMalformedAdrReferenceContext();

    expect(() => validateAssessmentContext(context)).toThrow();
  });

  it("creates a malformed requirements fixture that validation rejects", () => {
    const context = createMalformedRequirementsContext();

    expect(() => validateAssessmentContext(context)).toThrow();
  });

  it("creates independent fixture copies", () => {
    const first = createCompleteAssessmentContext();
    first.adrReferences.values[0].value = "changed";

    const next = createCompleteAssessmentContext();

    expect(next.adrReferences.values[0].value).toBe("12345");
  });

  it("supports issue-key-specific fixture instances", () => {
    expect(createCompleteAssessmentContext("KAN-999").issueKey).toBe(
      "KAN-999",
    );
  });
});
