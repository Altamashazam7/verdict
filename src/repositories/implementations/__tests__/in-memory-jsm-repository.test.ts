import { describe, expect, it } from "vitest";
import { InMemoryJsmRepository } from "../in-memory-jsm-repository";

describe("InMemoryJsmRepository", () => {
  it("returns blocking P1 incident evidence for KAN-4", async () => {
    const repository = new InMemoryJsmRepository();

    await expect(repository.findOpenIncidentEvidence("KAN-4")).resolves.toEqual([
      {
        id: "open-p1-incident",
        type: "OPEN_INCIDENT",
        title: "Open P1 Incident",
        source: "JSM",
        sourceId: "KAN-4-P1-INCIDENT",
        description: "INC-92 remains open and impacts the authentication platform.",
        blocking: true,
      },
    ]);
  });

  it("returns no evidence for other issues", async () => {
    const repository = new InMemoryJsmRepository();

    await expect(repository.findOpenIncidentEvidence("KAN-999")).resolves.toEqual(
      [],
    );
  });

  it("returns independent evidence copies", async () => {
    const repository = new InMemoryJsmRepository();
    const firstResult = await repository.findOpenIncidentEvidence("KAN-4");
    firstResult[0].title = "Changed by caller";

    const nextResult = await repository.findOpenIncidentEvidence("KAN-4");

    expect(nextResult[0].title).toBe("Open P1 Incident");
  });
});
