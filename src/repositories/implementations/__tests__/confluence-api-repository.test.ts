import { describe, expect, it, vi } from "vitest";
import {
  createCompleteAssessmentContext,
  createFailedAdrCollectionContext,
} from "../../../context-guard/fixtures/assessment-context-fixtures";
import type {
  ConfluenceApiRequest,
  ConfluenceApiResponse,
} from "../confluence-api-repository";
import {
  ConfluenceApiRepository,
  ConfluenceApiRepositoryConfigurationError,
  ConfluenceApiRepositoryError,
  type ConfluenceApiRequester,
} from "../confluence-api-repository";

const configuration = {
  adrSpaceKey: "ADR",
  metadataPropertyKey: "verdict-adr",
};

function makeResponse(
  body: unknown,
  status = 200,
): ConfluenceApiResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function makePage(
  id = "12345",
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    type: "page",
    status: "current",
    title: "OAuth Protocol Standard",
    space: { key: "ADR" },
    version: { number: 7 },
    ...overrides,
  };
}

function makeAdrProperty(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    key: "verdict-adr",
    value: {
      schemaVersion: 1,
      adrId: "ADR-21",
      decisionState: "accepted",
      isCurrent: true,
      applicableServices: [{ id: "payments-api", kind: "service" }],
      requirements: [
        {
          key: "oauth.protocol",
          operator: "equals",
          valueType: "enum-id",
          requiredValue: "2.1",
        },
      ],
      ...overrides,
    },
  };
}

function makeRequester(
  handlers: (request: ConfluenceApiRequest) => ConfluenceApiResponse,
): ConfluenceApiRequester {
  return vi.fn(async (request) => handlers(request));
}

describe("ConfluenceApiRepository", () => {
  it("emits blocking evidence for a linked accepted ADR conflict", async () => {
    const requester = makeRequester((request) => {
      if (request.kind === "content") {
        return makeResponse(makePage(request.contentId));
      }
      if (request.kind === "content-property") {
        return makeResponse(makeAdrProperty());
      }
      throw new Error("Unexpected content search request.");
    });
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(
        createCompleteAssessmentContext("KAN-4"),
      ),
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

  it("returns no evidence when the proposed enum value matches the ADR", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    context.proposedRequirements.values[0].normalizedValue = "2.1";
    const requester = makeRequester((request) =>
      request.kind === "content"
        ? makeResponse(makePage(request.contentId))
        : makeResponse(makeAdrProperty()),
    );
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
  });

  it("resolves canonical Confluence URLs to content IDs", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values[0] = {
      type: "canonical-url",
      value:
        "https://example.atlassian.net/wiki/spaces/ADR/pages/12345/OAuth",
      sourceField: "customfield_10001",
      relationshipType: "jira-field",
      relationshipState: "active",
    };
    const requester = makeRequester((request) =>
      request.kind === "content"
        ? makeResponse(makePage(request.contentId))
        : makeResponse(makeAdrProperty()),
    );
    const repository = new ConfluenceApiRepository(configuration, requester);

    await repository.findArchitectureConflictEvidence(context);

    expect(requester).toHaveBeenCalledWith({
      kind: "content",
      contentId: "12345",
    });
  });

  it("resolves ADR IDs by search and verifies the returned metadata", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values[0] = {
      type: "adr-id",
      value: "ADR-21",
      sourceField: "customfield_10001",
      relationshipType: "jira-field",
      relationshipState: "active",
    };
    const requester = makeRequester((request) => {
      if (request.kind === "content-search") {
        return makeResponse({
          results: [{ id: "12345" }],
        });
      }
      if (request.kind === "content") {
        return makeResponse(makePage(request.contentId));
      }
      return makeResponse(makeAdrProperty());
    });
    const repository = new ConfluenceApiRepository(configuration, requester);

    const evidence =
      await repository.findArchitectureConflictEvidence(context);

    expect(evidence).toHaveLength(1);
    expect(requester).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "content-search",
        cql: 'type = page AND space = "ADR" AND title ~ "ADR-21"',
        start: 0,
        limit: 100,
      }),
    );
  });

  it("follows Confluence search pagination when resolving ADR IDs", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values[0] = {
      type: "adr-id",
      value: "ADR-21",
      sourceField: "customfield_10001",
      relationshipType: "jira-field",
      relationshipState: "active",
    };
    const requester = makeRequester((request) => {
      if (request.kind === "content-search" && request.start === 0) {
        return makeResponse({
          results: [{ id: "99999" }],
          _links: { next: "/wiki/rest/api/content/search?start=1" },
        });
      }
      if (request.kind === "content-search" && request.start === 1) {
        return makeResponse({
          results: [{ id: "12345" }],
          _links: { next: null },
        });
      }
      if (request.kind === "content" && request.contentId === "99999") {
        return makeResponse(makePage("99999"));
      }
      if (
        request.kind === "content-property" &&
        request.contentId === "99999"
      ) {
        return makeResponse({}, 404);
      }
      if (request.kind === "content") {
        return makeResponse(makePage(request.contentId));
      }
      return makeResponse(makeAdrProperty());
    });
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toHaveLength(1);
    expect(requester).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "content-search", start: 1 }),
    );
  });

  it("rejects an ADR ID when search candidates do not match page metadata", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    context.adrReferences.values[0] = {
      type: "adr-id",
      value: "ADR-21",
      sourceField: "customfield_10001",
      relationshipType: "jira-field",
    };
    const requester = makeRequester((request) => {
      if (request.kind === "content-search") {
        return makeResponse({ results: [{ id: "12345" }] });
      }
      if (request.kind === "content") {
        return makeResponse(makePage(request.contentId));
      }
      return makeResponse(makeAdrProperty({ adrId: "ADR-22" }));
    });
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow("did not resolve to a page with matching metadata");
  });

  it("does not compare draft, superseded, or historical ADRs", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    const requester = makeRequester((request) =>
      request.kind === "content"
        ? makeResponse(makePage(request.contentId))
        : makeResponse(
            makeAdrProperty({
              decisionState: "superseded",
              isCurrent: false,
            }),
          ),
    );
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);

    context.adrReferences.values[0].relationshipState = "historical";
    const historicalRequester = makeRequester(() => {
      throw new Error("Historical reference should not be fetched.");
    });
    const historicalRepository = new ConfluenceApiRepository(
      configuration,
      historicalRequester,
    );
    await expect(
      historicalRepository.findArchitectureConflictEvidence(context),
    ).resolves.toEqual([]);
    expect(historicalRequester).not.toHaveBeenCalled();
  });

  it("ignores ADRs that do not apply to the assessment services", async () => {
    const requester = makeRequester((request) =>
      request.kind === "content"
        ? makeResponse(makePage(request.contentId))
        : makeResponse(
            makeAdrProperty({
              applicableServices: [
                { id: "orders-api", kind: "service" },
              ],
            }),
          ),
    );
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(
        createCompleteAssessmentContext("KAN-4"),
      ),
    ).resolves.toEqual([]);
  });

  it("fails closed when AssessmentContext collection failed", async () => {
    const requester = vi.fn();
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(
        createFailedAdrCollectionContext("KAN-4"),
      ),
    ).rejects.toThrow(ConfluenceApiRepositoryError);
    expect(requester).not.toHaveBeenCalled();
  });

  it("fails closed when linked ADRs have no collected applicable services", async () => {
    const context = createCompleteAssessmentContext("KAN-4");
    context.applicableServices.values = [];
    const requester = vi.fn();
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(context),
    ).rejects.toThrow(
      "Applicable services are required to evaluate linked ADR references",
    );
    expect(requester).not.toHaveBeenCalled();
  });

  it("requires AssessmentContext instead of silently returning no evidence", async () => {
    const requester = vi.fn();
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence("KAN-4"),
    ).rejects.toThrow("A complete AssessmentContext is required");
    expect(requester).not.toHaveBeenCalled();
  });

  it("rejects Confluence API errors rather than returning empty evidence", async () => {
    const requester = makeRequester(() => makeResponse({}, 403));
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(
        createCompleteAssessmentContext("KAN-4"),
      ),
    ).rejects.toThrow("failed with status 403");
  });

  it("rejects malformed ADR metadata", async () => {
    const requester = makeRequester((request) =>
      request.kind === "content"
        ? makeResponse(makePage(request.contentId))
        : makeResponse(makeAdrProperty({ decisionState: "approved-ish" })),
    );
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(
        createCompleteAssessmentContext("KAN-4"),
      ),
    ).rejects.toThrow("ADR metadata on page 12345 is malformed");
  });

  it("rejects duplicate requirement keys in ADR metadata", async () => {
    const requirement = {
      key: "oauth.protocol",
      operator: "equals",
      valueType: "enum-id",
      requiredValue: "2.1",
    };
    const requester = makeRequester((request) =>
      request.kind === "content"
        ? makeResponse(makePage(request.contentId))
        : makeResponse(
            makeAdrProperty({
              requirements: [
                requirement,
                { ...requirement, requiredValue: "2.2" },
              ],
            }),
          ),
    );
    const repository = new ConfluenceApiRepository(configuration, requester);

    await expect(
      repository.findArchitectureConflictEvidence(
        createCompleteAssessmentContext("KAN-4"),
      ),
    ).rejects.toThrow("ADR metadata on page 12345 is malformed");
  });

  it("requires configured ADR metadata property keys", () => {
    expect(
      () =>
        new ConfluenceApiRepository({
          adrSpaceKey: "ADR",
          metadataPropertyKey: "invalid/key",
        }),
    ).toThrow(ConfluenceApiRepositoryConfigurationError);
  });
});
