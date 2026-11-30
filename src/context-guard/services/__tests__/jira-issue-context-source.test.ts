import { describe, expect, it, vi } from "vitest";
import {
  JiraContextConfigurationError,
  JiraIssueContextSource,
  JiraIssueContextSourceError,
  type JiraIssueContextResponse,
} from "../jira-issue-context-source";

function makeResponse(
  body: unknown,
  status = 200,
): JiraIssueContextResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

const configuration = {
  adrReferencesFieldId: "customfield_10001",
  applicableServicesFieldId: "customfield_10002",
  applicableServicesKind: "service" as const,
  serviceAliases: {
    "Payments API": "payments-api",
  },
  proposedRequirements: [
    {
      key: "oauth.protocol",
      fieldId: "customfield_10003",
      valueType: "enum-id" as const,
      aliases: {
        "OAuth 2.0": "2.0",
        "OAuth 2.1": "2.1",
      },
      normalizationRule: "oauth-protocol-enum-v1",
    },
  ],
};

describe("JiraIssueContextSource", () => {
  it("collects a complete target assessment context", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        key: "KAN-4",
        updated: "2026-11-28T12:00:00.000Z",
        fields: {
          customfield_10001: ["12345", "https://example.atlassian.net/wiki/spaces/ADR/pages/67890"],
          customfield_10002: [
            { id: "payments", value: "Payments API" },
          ],
          customfield_10003: {
            id: "oauth-20",
            value: "OAuth 2.0",
            name: "OAuth 2.0",
          },
        },
      }),
    );
    const source = new JiraIssueContextSource(
      configuration,
      requester,
      () => "2026-11-28T12:05:00.000Z",
    );

    await expect(source.collect("KAN-4")).resolves.toEqual({
      kind: "assessment-context-v1",
      issueKey: "KAN-4",
      snapshot: {
        jiraIssueId: "10001",
        issueUpdatedAt: "2026-11-28T12:00:00.000Z",
        collectedAt: "2026-11-28T12:05:00.000Z",
      },
      adrReferences: {
        status: {
          status: "complete",
          sourceFields: ["customfield_10001"],
        },
        values: [
          {
            type: "content-id",
            value: "12345",
            sourceField: "customfield_10001",
            relationshipType: "jira-field",
          },
          {
            type: "canonical-url",
            value:
              "https://example.atlassian.net/wiki/spaces/ADR/pages/67890",
            sourceField: "customfield_10001",
            relationshipType: "jira-field",
          },
        ],
      },
      applicableServices: {
        status: {
          status: "complete",
          sourceFields: ["customfield_10002"],
        },
        values: [
          {
            id: "payments-api",
            kind: "service",
            sourceField: "customfield_10002",
            displayName: "Payments API",
          },
        ],
      },
      proposedRequirements: {
        status: {
          status: "complete",
          sourceFields: ["customfield_10003"],
        },
        values: [
          {
            key: "oauth.protocol",
            normalizedValue: "2.0",
            valueType: "enum-id",
            sourceField: "customfield_10003",
            rawValue: "oauth-20",
            displayValue: "OAuth 2.0",
            normalizationRule: "oauth-protocol-enum-v1",
          },
        ],
      },
    });

    expect(requester).toHaveBeenCalledWith("KAN-4", [
      "id",
      "key",
      "updated",
      "customfield_10001",
      "customfield_10002",
      "customfield_10003",
    ]);
  });

  it("records no ADR references when the field is explicitly null", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10001: null,
          customfield_10002: null,
          customfield_10003: null,
        },
      }),
    );
    const source = new JiraIssueContextSource(
      configuration,
      requester,
      () => "2026-11-28T12:05:00.000Z",
    );

    const context = await source.collect("KAN-4");

    expect(context.adrReferences).toEqual({
      status: {
        status: "complete",
        sourceFields: ["customfield_10001"],
      },
      values: [],
    });
    expect(context.applicableServices.status.status).toBe("not-applicable");
  });

  it("collects stable ADR IDs as ADR references", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        key: "KAN-4",
        fields: {
          customfield_10001: ["ADR-21"],
          customfield_10002: [
            { id: "payments", value: "Payments API" },
          ],
          customfield_10003: {
            id: "oauth-20",
            value: "OAuth 2.0",
            name: "OAuth 2.0",
          },
        },
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    const context = await source.collect("KAN-4");

    expect(context.adrReferences.values).toEqual([
      {
        type: "adr-id",
        value: "ADR-21",
        sourceField: "customfield_10001",
        relationshipType: "jira-field",
      },
    ]);
  });

  it("marks an unavailable ADR field as failed", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10002: null,
          customfield_10003: null,
        },
      }),
    );
    const source = new JiraIssueContextSource(
      configuration,
      requester,
    );

    const context = await source.collect("KAN-4");

    expect(context.adrReferences.status).toEqual({
      status: "failed",
      sourceFields: ["customfield_10001"],
      failureKind: "field-unavailable",
      failureDescription:
        "Jira issue fields are missing configured ADR reference field customfield_10001.",
    });
  });

  it("marks unsupported ADR values as failed", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10001: { id: 123 },
          customfield_10002: null,
          customfield_10003: null,
        },
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    const context = await source.collect("KAN-4");

    expect(context.adrReferences.status.status).toBe("failed");
    expect(context.adrReferences.status.failureKind).toBe(
      "unsupported-value",
    );
  });

  it("fails normalizing an enum value outside configured aliases", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10001: null,
          customfield_10002: null,
          customfield_10003: {
            id: "oauth-30",
            value: "OAuth 3.0",
            name: "OAuth 3.0",
          },
        },
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    const context = await source.collect("KAN-4");

    expect(context.proposedRequirements.status.status).toBe("failed");
    expect(context.proposedRequirements.status.failureKind).toBe(
      "normalization-failed",
    );
  });

  it("accepts string requirement values for string fields", async () => {
    const stringConfiguration = {
      ...configuration,
      proposedRequirements: [
        {
          key: "data.region",
          fieldId: "customfield_10003",
          valueType: "string" as const,
        },
      ],
    };
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10001: null,
          customfield_10002: null,
          customfield_10003: " eu-west-1 ",
        },
      }),
    );
    const source = new JiraIssueContextSource(
      stringConfiguration,
      requester,
      () => "2026-11-28T12:05:00.000Z",
    );

    const context = await source.collect("KAN-4");

    expect(context.proposedRequirements.values[0].normalizedValue).toBe(
      "eu-west-1",
    );
  });

  it("records null proposed requirement values as no proposed value", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10001: null,
          customfield_10002: null,
          customfield_10003: null,
        },
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    const context = await source.collect("KAN-4");

    expect(context.proposedRequirements.status.status).toBe("complete");
    expect(context.proposedRequirements.values).toEqual([]);
  });

  it("rejects Jira API failures instead of returning a context", async () => {
    const requester = vi.fn(async () => makeResponse({}, 403));
    const source = new JiraIssueContextSource(configuration, requester);

    await expect(source.collect("KAN-4")).rejects.toThrow(
      JiraIssueContextSourceError,
    );
    await expect(source.collect("KAN-4")).rejects.toThrow(
      "Jira issue context request failed with status 403",
    );
  });

  it("rejects malformed issue responses", async () => {
    const requester = vi.fn(async () =>
      makeResponse({ fields: { customfield_10001: null } }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    await expect(source.collect("KAN-4")).rejects.toThrow(
      "Jira issue context is missing its issue ID",
    );
  });

  it("rejects a malformed issue update timestamp", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        updated: 123,
        fields: {},
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    await expect(source.collect("KAN-4")).rejects.toThrow(
      "Jira issue update timestamp is malformed",
    );
  });

  it("validates configuration", () => {
    expect(
      () =>
        new JiraIssueContextSource({
          ...configuration,
          adrReferencesFieldId: "adr-field",
        }),
    ).toThrow(JiraContextConfigurationError);

    expect(
      () =>
        new JiraIssueContextSource({
          ...configuration,
          proposedRequirements: [],
        }),
    ).toThrow("at least one proposed requirement");
  });

  it("deduplicates exact ADR references", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10001: ["12345", "12345"],
          customfield_10002: null,
          customfield_10003: null,
        },
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    const context = await source.collect("KAN-4");

    expect(context.adrReferences.values).toHaveLength(1);
  });

  it("rejects a Jira response for a different issue key", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10002",
        key: "KAN-999",
        fields: {
          customfield_10001: null,
          customfield_10002: null,
          customfield_10003: null,
        },
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    await expect(source.collect("KAN-4")).rejects.toThrow(
      "does not match requested issue KAN-4",
    );
  });

  it("fails closed for an unmapped service value", async () => {
    const requester = vi.fn(async () =>
      makeResponse({
        id: "10001",
        fields: {
          customfield_10001: null,
          customfield_10002: [
            { id: "unknown", value: "Unknown API" },
          ],
          customfield_10003: null,
        },
      }),
    );
    const source = new JiraIssueContextSource(configuration, requester);

    const context = await source.collect("KAN-4");

    expect(context.applicableServices.status.status).toBe("failed");
    expect(context.applicableServices.status.failureKind).toBe(
      "normalization-failed",
    );
  });
});
