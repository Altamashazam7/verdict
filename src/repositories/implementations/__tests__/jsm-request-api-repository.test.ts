import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCompleteAssessmentContext } from "../../../context-guard/fixtures/assessment-context-fixtures";
import {
  JsmRequestApiRepository,
  JsmRequestConfigurationError,
  type JsmIncidentConfiguration,
} from "../jsm-request-api-repository";

const forgeApi = vi.hoisted(() => ({
  asUser: vi.fn(),
  requestJira: vi.fn(),
  route: vi.fn((parts: TemplateStringsArray) => parts.join("")),
}));

vi.mock("@forge/api", () => ({
  default: { asUser: forgeApi.asUser },
  route: forgeApi.route,
}));

const CONFIGURATION: JsmIncidentConfiguration = {
  serviceProjectKey: "HELP",
  incidentIssueTypeId: "10020",
  blockingPriorityIds: ["1"],
  reviewPriorityIds: ["2", "3"],
  authenticationServiceComponentIds: ["42"],
  authenticationServiceName: "the authentication platform",
};

function makeResponse(
  body: unknown,
  status = 200,
): { ok: boolean; status: number; json(): Promise<unknown> } {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function makeIncident(overrides: Record<string, unknown> = {}) {
  return {
    key: "INC-92",
    fields: {
      summary: "Authentication platform remains impacted",
      issuetype: { id: "10020" },
      status: { statusCategory: { key: "indeterminate" } },
      priority: { id: "1", name: "P1" },
      issuelinks: [{ inwardIssue: { key: "KAN-4" } }],
      components: [{ id: "42" }],
      ...overrides,
    },
  };
}

describe("JsmRequestApiRepository", () => {
  beforeEach(() => {
    forgeApi.asUser.mockReset();
    forgeApi.requestJira.mockReset();
    forgeApi.route.mockClear();
    forgeApi.asUser.mockReturnValue({
      requestJira: forgeApi.requestJira,
    });
  });

  it("fails closed when incident configuration is missing", async () => {
    const searchJira = vi.fn();
    const repository = new JsmRequestApiRepository(undefined, searchJira);

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).rejects.toThrow(JsmRequestConfigurationError);
    expect(searchJira).not.toHaveBeenCalled();
  });

  it("maps a linked open P1 authentication-platform incident to evidence", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse({ issues: [makeIncident()], isLast: true }),
    );
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).resolves.toEqual([
      {
        id: "jsm-open-incident:INC-92",
        type: "OPEN_INCIDENT",
        title: "Open P1 Incident",
        source: "JSM",
        sourceId: "INC-92",
        description:
          "INC-92 remains open at P1, is linked to KAN-4, and is associated with the authentication platform. Summary: Authentication platform remains impacted",
        blocking: true,
      },
    ]);

    expect(searchJira).toHaveBeenCalledWith({
      jql: 'project = HELP AND issuetype = 10020 AND issue in linkedIssues("KAN-4")',
      fields: [
        "key",
        "summary",
        "issuetype",
        "status",
        "priority",
        "issuelinks",
        "components",
      ],
      maxResults: 100,
    });
  });

  it("returns no evidence for resolved incidents", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse(
        {
          issues: [
            makeIncident({
              status: { statusCategory: { key: "done" } },
            }),
          ],
          isLast: true,
        },
      ),
    );
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).resolves.toEqual([]);
  });

  it("returns non-blocking review evidence for a configured review priority", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse(
        {
          issues: [
            makeIncident({ priority: { id: "2", name: "P2" } }),
          ],
          isLast: true,
        },
      ),
    );
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).resolves.toMatchObject([
      {
        title: "Open P2 Incident",
        blocking: false,
      },
    ]);
  });

  it("matches configured priority names and uses the snapshot issue key", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse(
        {
          issues: [
            makeIncident({
              priority: { id: "50", name: "P1" },
              issuelinks: [{ inwardIssue: { key: "KAN-7" } }],
            }),
          ],
          isLast: true,
        },
      ),
    );
    const repository = new JsmRequestApiRepository(
      {
        ...CONFIGURATION,
        blockingPriorityIds: [],
        reviewPriorityIds: [],
        blockingPriorityNames: ["P1"],
        reviewPriorityNames: ["P2"],
      },
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence(
        createCompleteAssessmentContext("KAN-7"),
      ),
    ).resolves.toHaveLength(1);
    expect(searchJira).toHaveBeenCalledWith(
      expect.objectContaining({
        jql: 'project = HELP AND issuetype = 10020 AND issue in linkedIssues("KAN-7")',
      }),
    );
  });

  it("returns incident evidence in stable key order", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse(
        {
          issues: [
            { ...makeIncident(), key: "INC-93" },
            { ...makeIncident(), key: "INC-91" },
          ],
          isLast: true,
        },
      ),
    );
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    const evidence = await repository.findOpenIncidentEvidence("KAN-4");

    expect(evidence.map((item) => item.sourceId)).toEqual([
      "INC-91",
      "INC-93",
    ]);
  });

  it("rejects search results without the requested issue link", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse(
        { issues: [makeIncident({ issuelinks: [] })], isLast: true },
      ),
    );
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).rejects.toThrow("without the configured issue link");
  });

  it("rejects incomplete search results instead of returning partial evidence", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse({ issues: [], isLast: false, nextPageToken: "next" }),
    );
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).rejects.toThrow("results are incomplete");
  });

  it("rejects a priority that is not explicitly classified", async () => {
    const searchJira = vi.fn(async () =>
      makeResponse(
        { issues: [makeIncident({ priority: { id: "9" } })], isLast: true },
      ),
    );
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).rejects.toThrow("not classified as P1 or non-P1");
  });

  it("rejects failed Jira searches instead of returning empty evidence", async () => {
    const searchJira = vi.fn(async () => makeResponse({}, 403));
    const repository = new JsmRequestApiRepository(
      CONFIGURATION,
      searchJira,
    );

    await expect(
      repository.findOpenIncidentEvidence("KAN-4"),
    ).rejects.toThrow("failed with status 403");
  });

  it("uses the Forge user-context Jira search API by default", async () => {
    forgeApi.requestJira.mockResolvedValue(
      makeResponse({ issues: [makeIncident()], isLast: true }),
    );
    const repository = new JsmRequestApiRepository(CONFIGURATION);

    await repository.findOpenIncidentEvidence("KAN-4");

    expect(forgeApi.asUser).toHaveBeenCalledOnce();
    expect(forgeApi.route).toHaveBeenCalledOnce();
    expect(forgeApi.requestJira).toHaveBeenCalledWith(
      "/rest/api/3/search/jql",
      expect.objectContaining({ method: "POST" }),
    );
    const requestOptions = forgeApi.requestJira.mock.calls[0][1];
    expect(JSON.parse(requestOptions.body)).toMatchObject({
      jql: 'project = HELP AND issuetype = 10020 AND issue in linkedIssues("KAN-4")',
      maxResults: 100,
    });
  });
});
