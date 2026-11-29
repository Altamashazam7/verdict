import { describe, expect, it } from "vitest";
import { InMemoryJiraIssueRepository } from "../in-memory-jira-issue-repository";

describe("InMemoryJiraIssueRepository", () => {
  it("returns blocking Jira approval evidence for KAN-4", async () => {
    const repository = new InMemoryJiraIssueRepository();

    await expect(repository.findMissingApprovalEvidence("KAN-4")).resolves.toEqual([
      {
        id: "missing-security-approval",
        type: "MISSING_APPROVAL",
        title: "Missing Security Approval",
        source: "JIRA",
        sourceId: "KAN-4-SECURITY-APPROVAL",
        description: "The Security Approval workflow step is incomplete.",
        blocking: true,
      },
    ]);
  });

  it("returns no evidence for other issues", async () => {
    const repository = new InMemoryJiraIssueRepository();

    await expect(repository.findMissingApprovalEvidence("KAN-999")).resolves.toEqual(
      [],
    );
  });

  it("returns independent evidence copies", async () => {
    const repository = new InMemoryJiraIssueRepository();
    const firstResult = await repository.findMissingApprovalEvidence("KAN-4");
    firstResult[0].title = "Changed by caller";

    const nextResult = await repository.findMissingApprovalEvidence("KAN-4");

    expect(nextResult[0].title).toBe("Missing Security Approval");
  });
});
