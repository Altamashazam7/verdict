import { describe, expect, it, vi } from "vitest";
import type { EvidenceItem } from "../../../domain/evidence-item";
import type { ConfluenceRepository } from "../../../repositories/confluence-repository";
import type { JiraIssueRepository } from "../../../repositories/jira-issue-repository";
import type { JsmRepository } from "../../../repositories/jsm-repository";
import { InMemoryContextGuard } from "../in-memory-context-guard";

const evidence = (
  id: string,
  source: EvidenceItem["source"],
): EvidenceItem => ({
  id,
  type:
    source === "CONFLUENCE"
      ? "ADR_CONFLICT"
      : source === "JSM"
        ? "OPEN_INCIDENT"
        : "MISSING_APPROVAL",
  title: id,
  source,
  sourceId: `${id}-source`,
  description: `${id} description`,
  blocking: true,
});

describe("InMemoryContextGuard", () => {
  it("requests and aggregates evidence from all repositories in stable source order", async () => {
    const jiraEvidence = evidence("jira-approval", "JIRA");
    const confluenceEvidence = evidence("confluence-adr", "CONFLUENCE");
    const jsmEvidence = evidence("jsm-incident", "JSM");
    const jiraRepository: JiraIssueRepository = {
      findMissingApprovalEvidence: vi.fn().mockResolvedValue([jiraEvidence]),
    };
    const confluenceRepository: ConfluenceRepository = {
      findArchitectureConflictEvidence: vi
        .fn()
        .mockResolvedValue([confluenceEvidence]),
    };
    const jsmRepository: JsmRepository = {
      findOpenIncidentEvidence: vi.fn().mockResolvedValue([jsmEvidence]),
    };
    const guard = new InMemoryContextGuard(
      jiraRepository,
      confluenceRepository,
      jsmRepository,
    );

    const result = await guard.evaluate("KAN-4");

    expect(result).toEqual([
      confluenceEvidence,
      jsmEvidence,
      jiraEvidence,
    ]);
    expect(jiraRepository.findMissingApprovalEvidence).toHaveBeenCalledWith(
      "KAN-4",
    );
    expect(
      confluenceRepository.findArchitectureConflictEvidence,
    ).toHaveBeenCalledWith("KAN-4");
    expect(jsmRepository.findOpenIncidentEvidence).toHaveBeenCalledWith(
      "KAN-4",
    );
  });

  it("returns independent evidence copies", async () => {
    const jiraEvidence = evidence("jira-approval", "JIRA");
    const jiraRepository: JiraIssueRepository = {
      findMissingApprovalEvidence: async () => [jiraEvidence],
    };
    const confluenceRepository: ConfluenceRepository = {
      findArchitectureConflictEvidence: async () => [],
    };
    const jsmRepository: JsmRepository = {
      findOpenIncidentEvidence: async () => [],
    };
    const guard = new InMemoryContextGuard(
      jiraRepository,
      confluenceRepository,
      jsmRepository,
    );

    const result = await guard.evaluate("KAN-4");
    result[0].title = "Changed by caller";

    expect(jiraEvidence.title).toBe("jira-approval");
  });

  it("returns an empty result when the repositories find no evidence", async () => {
    const guard = new InMemoryContextGuard(
      { findMissingApprovalEvidence: async () => [] },
      { findArchitectureConflictEvidence: async () => [] },
      { findOpenIncidentEvidence: async () => [] },
    );

    await expect(guard.evaluate("KAN-999")).resolves.toEqual([]);
  });
});
