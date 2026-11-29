import { describe, expect, it } from "vitest";
import { InMemoryConfluenceRepository } from "../in-memory-confluence-repository";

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
});
