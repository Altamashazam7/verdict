import { describe, expect, it } from "vitest";
import {
  createCompleteAssessmentContext,
  createConflictingAdrReferencesContext,
  createFailedAdrCollectionContext,
  createMissingAdrReferencesContext,
  createMissingProposedRequirementsContext,
  createMissingServiceIdentifiersContext,
  createMalformedAdrReferenceContext,
  createUnresolvedAdrReferencesContext,
} from "../../../context-guard/fixtures/assessment-context-fixtures";
import {
  InMemoryConfluenceRepository,
  InMemoryConfluenceRepositoryError,
} from "../in-memory-confluence-repository";

describe("InMemoryConfluenceRepository", () => {
  it("returns blocking ADR conflict evidence for KAN-4", async () => {
    const repository = new InMemoryConfluenceRepository();

    await expect(
      repository.findArchitectureConflictEvidence("KAN-4"),
    ).resolves.toEqual([
      {
        id: "adr-conflict",
        type: "ADR_CONFLICT",
        title: "ADR Conflict",
        source: "CONFLUENCE",
        sourceId: "KAN-4-ADR-CONFLICT",
        description:
          "ADR-21 requires OAuth 2.1. This work item references OAuth 2.0.",
        blocking: true,
      },
    ]);
  });

  it("returns no evidence for other issues", async () => {
    const repository = new InMemoryConfluenceRepository();

    await expect(
      repository.findArchitectureConflictEvidence("KAN-999"),
    ).resolves.toEqual([]);
  });

  it("returns independent evidence copies", async () => {
    const repository = new InMemoryConfluenceRepository();
    const firstResult =
      await repository.findArchitectureConflictEvidence("KAN-4");
    firstResult[0].title = "Changed by caller";

    const nextResult =
      await repository.findArchitectureConflictEvidence("KAN-4");

    expect(nextResult[0].title).toBe("ADR Conflict");
  });

  it("returns blocking evidence for a complete target context", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([
      {
        id: "adr-conflict:KAN-4:12345:oauth.protocol",
        type: "ADR_CONFLICT",
        title: "ADR Conflict",
        source: "CONFLUENCE",
        sourceId: "12345",
        description:
          'ADR-21 "OAuth Protocol Standard" (page 12345, version 7) requires oauth.protocol=2.1. KAN-4 proposes oauth.protocol=2.0.',
        blocking: true,
      },
    ]);
  });

  it("returns no evidence for a matching proposed requirement", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.proposedRequirements.values[0].normalizedValue = "2.1";

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
  });

  it("rejects an unrelated requirement key for the linked applicable ADR", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.proposedRequirements.values[0].key = "data.region";

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow("Proposed requirement oauth.protocol is missing");
  });

  it("returns conflict evidence for a canonical Confluence page URL", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values[0] = {
      type: "canonical-url",
      value:
        "https://example.atlassian.net/wiki/spaces/ADR/pages/12345",
      sourceField: "customfield_10001",
      relationshipType: "jira-field",
      relationshipState: "active",
    };

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([
      expect.objectContaining({
        id: "adr-conflict:KAN-4:12345:oauth.protocol",
        sourceId: "12345",
        blocking: true,
      }),
    ]);
  });

  it("returns no evidence for an unrelated ADR reference", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values[0].value = "99999";

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
  });

  it("returns no evidence for a historical ADR reference", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values[0].relationshipState = "historical";

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
  });

  it("returns no evidence when the service is outside ADR applicability", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.applicableServices.values[0].id = "orders-api";

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
  });

  it("rejects unsupported proposed requirement value types", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.proposedRequirements.values[0].valueType = "string";
    context.proposedRequirements.values[0].normalizedValue = "2.0";

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow("Unsupported proposed requirement value type");
  });

  it("returns no evidence for a context with missing ADR references", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createMissingAdrReferencesContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
  });

  it("rejects a context with failed ADR collection", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createFailedAdrCollectionContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow(InMemoryConfluenceRepositoryError);
  });

  it("rejects an unresolved ADR reference context", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createUnresolvedAdrReferencesContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow(InMemoryConfluenceRepositoryError);
  });

  it("rejects conflicting ADR reference contexts", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createConflictingAdrReferencesContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow(InMemoryConfluenceRepositoryError);
  });

  it("rejects direct conflicting active ADR references", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values.push({
      type: "adr-id",
      value: "ADR-22",
      sourceField: "customfield_10001",
      relationshipType: "jira-field",
      relationshipState: "active",
    });

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow("Conflicting ADR references");
  });

  it("returns no evidence for a context with missing service identifiers", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createMissingServiceIdentifiersContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
  });

  it("rejects a context with missing proposed requirements", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createMissingProposedRequirementsContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow("Proposed requirement oauth.protocol is missing");
  });

  it("rejects a malformed ADR reference context", async () => {
    const repository = new InMemoryConfluenceRepository();
    const context = createMalformedAdrReferenceContext("KAN-4");

    await expect(
      repository.findArchitectureConflictEvidence(context as never),
    ).rejects.toThrow();
  });

  it("preserves legacy AssessmentContext compatibility", async () => {
    const repository = new InMemoryConfluenceRepository();

    await expect(
      repository.findArchitectureConflictEvidence({
        issueKey: "KAN-4",
        evidence: [],
      }),
    ).resolves.toHaveLength(1);
  });
});
