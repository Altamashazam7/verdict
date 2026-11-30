import { describe, expect, it, vi } from "vitest";
import type { EvidenceItem } from "../../../domain/evidence-item";
import type { ConfluenceRepository } from "../../../repositories/confluence-repository";
import type { JiraIssueRepository } from "../../../repositories/jira-issue-repository";
import type { JsmRepository } from "../../../repositories/jsm-repository";
import { createCompleteAssessmentContext } from "../../fixtures/assessment-context-fixtures";
import type { ContextSource } from "../../contracts/context-source";
import { AssessmentContextGuard } from "../assessment-context-guard";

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

describe("AssessmentContextGuard", () => {
  it("passes the collected AssessmentContext to Confluence and aggregates evidence", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    const callOrder: string[] = [];
    const contextSource: ContextSource = {
      collect: vi.fn(async () => {
        callOrder.push("context");
        return context;
      }),
    };
    const confluenceEvidence = evidence("confluence-adr", "CONFLUENCE");
    const jsmEvidence = evidence("jsm-incident", "JSM");
    const jiraEvidence = evidence("jira-approval", "JIRA");
    const jiraRepository: JiraIssueRepository = {
      findMissingApprovalEvidence: vi.fn(async () => {
        callOrder.push("jira");
        return [jiraEvidence];
      }),
    };
    const confluenceRepository: ConfluenceRepository = {
      findArchitectureConflictEvidence: vi
        .fn(async () => {
          callOrder.push("confluence");
          return [confluenceEvidence];
        }),
    };
    const jsmRepository: JsmRepository = {
      findOpenIncidentEvidence: vi.fn(async () => {
        callOrder.push("jsm");
        return [jsmEvidence];
      }),
    };
    const guard = new AssessmentContextGuard(
      contextSource,
      jiraRepository,
      confluenceRepository,
      jsmRepository,
    );

    await expect(guard.evaluate("KAN-4")).resolves.toEqual([
      confluenceEvidence,
      jsmEvidence,
      jiraEvidence,
    ]);

    expect(contextSource.collect).toHaveBeenCalledWith("KAN-4");
    expect(callOrder[0]).toBe("context");
    expect(callOrder).toHaveLength(4);
    expect(
      confluenceRepository.findArchitectureConflictEvidence,
    ).toHaveBeenCalledWith(context);
    expect(jiraRepository.findMissingApprovalEvidence).toHaveBeenCalledWith(context);
    expect(jsmRepository.findOpenIncidentEvidence).toHaveBeenCalledWith(context);
  });

  it("rejects assessment when context collection fails", async () => {
    const contextError = new Error("Context collection failed.");
    const contextSource: ContextSource = {
      collect: vi.fn().mockRejectedValue(contextError),
    };
    const guard = new AssessmentContextGuard(
      contextSource,
      { findMissingApprovalEvidence: vi.fn() },
      { findArchitectureConflictEvidence: vi.fn() },
      { findOpenIncidentEvidence: vi.fn() },
    );

    await expect(guard.evaluate("KAN-4")).rejects.toBe(contextError);
  });
});
