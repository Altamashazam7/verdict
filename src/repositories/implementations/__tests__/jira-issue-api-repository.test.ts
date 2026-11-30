import { describe, expect, it, vi } from "vitest";
import { createCompleteAssessmentContext } from "../../../context-guard/fixtures/assessment-context-fixtures";
import {
  JiraApprovalConfigurationError,
  JiraIssueApiRepository,
  type JiraIssueApiResponse,
} from "../jira-issue-api-repository";

const forgeApi = vi.hoisted(() => ({
  asUser: vi.fn(),
  requestJira: vi.fn(),
  route: vi.fn(
    (parts: TemplateStringsArray, ...values: string[]) =>
      parts.reduce(
        (path, part, index) => `${path}${part}${values[index] ?? ""}`,
        "",
      ),
  ),
}));

vi.mock("@forge/api", () => ({
  default: { asUser: forgeApi.asUser },
  route: forgeApi.route,
}));

function makeResponse(
  body: unknown,
  status = 200,
): JiraIssueApiResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe("JiraIssueApiRepository", () => {
  it("fails closed when approval-state configuration is missing", async () => {
    const requestJira = vi.fn();
    const repository = new JiraIssueApiRepository(undefined, requestJira);

    await expect(
      repository.findMissingApprovalEvidence("KAN-4"),
    ).rejects.toThrow(JiraApprovalConfigurationError);
    expect(requestJira).not.toHaveBeenCalled();
  });

  it("returns blocking evidence for a configured incomplete workflow status", async () => {
    const requestJira = vi.fn(async () =>
      makeResponse({ fields: { status: { id: "10001" } } }),
    );
    const repository = new JiraIssueApiRepository(
      {
        kind: "workflow-status",
        incompleteValues: ["10001"],
        completeValues: ["10002"],
      },
      requestJira,
    );

    await expect(
      repository.findMissingApprovalEvidence("KAN-4"),
    ).resolves.toEqual([
      {
        id: "jira-missing-approval:KAN-4:status",
        type: "MISSING_APPROVAL",
        title: "Missing Security Approval",
        source: "JIRA",
        sourceId: "KAN-4:status",
        description:
          "Jira workflow status 10001 is configured as an incomplete Security Approval state.",
        blocking: true,
      },
    ]);
    expect(requestJira).toHaveBeenCalledWith("KAN-4", "status");
  });

  it("uses the issue key from an AssessmentContext snapshot", async () => {
    const requestJira = vi.fn(async () =>
      makeResponse({ fields: { status: { id: "10001" } } }),
    );
    const repository = new JiraIssueApiRepository(
      {
        kind: "workflow-status",
        incompleteValues: ["10001"],
        completeValues: ["10002"],
      },
      requestJira,
    );

    await repository.findMissingApprovalEvidence(
      createCompleteAssessmentContext("KAN-7"),
    );

    expect(requestJira).toHaveBeenCalledWith("KAN-7", "status");
  });

  it("returns no evidence for a configured complete workflow status", async () => {
    const requestJira = vi.fn(async () =>
      makeResponse({ fields: { status: { id: "10002" } } }),
    );
    const repository = new JiraIssueApiRepository(
      {
        kind: "workflow-status",
        incompleteValues: ["10001"],
        completeValues: ["10002"],
      },
      requestJira,
    );

    await expect(
      repository.findMissingApprovalEvidence("KAN-4"),
    ).resolves.toEqual([]);
  });

  it("treats a configured empty custom field as incomplete", async () => {
    const requestJira = vi.fn(async () =>
      makeResponse({ fields: { customfield_12345: null } }),
    );
    const repository = new JiraIssueApiRepository(
      {
        kind: "custom-field",
        fieldId: "customfield_12345",
        incompleteValues: [null],
        completeValues: ["Approved"],
      },
      requestJira,
    );

    const evidence = await repository.findMissingApprovalEvidence("KAN-4");

    expect(evidence[0].description).toBe(
      "Security Approval field customfield_12345 is unset.",
    );
    expect(requestJira).toHaveBeenCalledWith("KAN-4", "customfield_12345");
  });

  it("rejects Jira states that the configuration does not classify", async () => {
    const requestJira = vi.fn(async () =>
      makeResponse({ fields: { status: { id: "10003" } } }),
    );
    const repository = new JiraIssueApiRepository(
      {
        kind: "workflow-status",
        incompleteValues: ["10001"],
        completeValues: ["10002"],
      },
      requestJira,
    );

    await expect(
      repository.findMissingApprovalEvidence("KAN-4"),
    ).rejects.toThrow("is not classified as complete or incomplete");
  });

  it("rejects Jira API failures instead of returning empty evidence", async () => {
    const requestJira = vi.fn(async () => makeResponse({}, 403));
    const repository = new JiraIssueApiRepository(
      {
        kind: "workflow-status",
        incompleteValues: ["10001"],
        completeValues: ["10002"],
      },
      requestJira,
    );

    await expect(
      repository.findMissingApprovalEvidence("KAN-4"),
    ).rejects.toThrow("Jira issue request failed with status 403");
  });

  it("uses the Forge user-context Jira API when no requester is injected", async () => {
    forgeApi.requestJira.mockResolvedValue(
      makeResponse({ fields: { status: { id: "10001" } } }),
    );
    forgeApi.asUser.mockReturnValue({
      requestJira: forgeApi.requestJira,
    });
    const repository = new JiraIssueApiRepository({
      kind: "workflow-status",
      incompleteValues: ["10001"],
      completeValues: ["10002"],
    });

    await repository.findMissingApprovalEvidence("KAN-4");

    expect(forgeApi.asUser).toHaveBeenCalledOnce();
    expect(forgeApi.requestJira).toHaveBeenCalledWith(
      "/rest/api/3/issue/KAN-4?fields=status",
    );
  });
});
