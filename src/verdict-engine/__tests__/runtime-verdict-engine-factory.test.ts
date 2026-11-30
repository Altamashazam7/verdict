import { describe, expect, it } from "vitest";
import {
  loadLiveVerdictEngineConfiguration,
  RuntimeConfigurationError,
  type RuntimeEnvironment,
} from "../runtime-configuration";
import { createRuntimeVerdictEngine } from "../runtime-verdict-engine-factory";

const liveEnvironment: RuntimeEnvironment = {
  VERDICT_JIRA_APPROVAL_MODE: "workflow-status",
  VERDICT_JIRA_APPROVAL_COMPLETE_VALUES: "10001",
  VERDICT_JIRA_APPROVAL_INCOMPLETE_VALUES: "10002",
  VERDICT_JIRA_ADR_FIELD_ID: "customfield_10001",
  VERDICT_JIRA_SERVICE_FIELD_ID: "customfield_10002",
  VERDICT_JIRA_REQUIREMENT_FIELDS: JSON.stringify([
    {
      key: "oauth.protocol",
      fieldId: "customfield_10003",
      valueType: "enum-id",
      aliases: { "OAuth 2.0": "2.0" },
    },
  ]),
  VERDICT_JSM_PROJECT_KEY: "HELP",
  VERDICT_JSM_INCIDENT_ISSUE_TYPE_ID: "10020",
  VERDICT_JSM_BLOCKING_PRIORITIES: "P1",
  VERDICT_JSM_REVIEW_PRIORITIES: "P2",
  VERDICT_JSM_SERVICE_COMPONENT_IDS: "42",
  VERDICT_CONFLUENCE_SPACE_KEY: "ADR",
  VERDICT_CONFLUENCE_ADR_PROPERTY_KEY: "verdict-adr",
  VERDICT_CONFLUENCE_ADR_SCHEMA_VERSION: "1",
};

describe("runtime Verdict engine selection", () => {
  it("preserves the demo engine when live configuration is incomplete", async () => {
    const runtime = createRuntimeVerdictEngine({});

    expect(runtime.mode).toBe("demo");
    await expect(runtime.engine.evaluate("KAN-4")).resolves.toMatchObject({
      issueKey: "KAN-4",
      status: "BLOCKED",
    });
  });

  it("creates the live engine only when all required settings are present", () => {
    const runtime = createRuntimeVerdictEngine(liveEnvironment);

    expect(runtime.mode).toBe("live");
  });

  it("loads the supplied P1 and P2 priority names", () => {
    const configuration =
      loadLiveVerdictEngineConfiguration(liveEnvironment);

    expect(configuration?.jsmIncident.blockingPriorityNames).toEqual(["P1"]);
    expect(configuration?.jsmIncident.reviewPriorityNames).toEqual(["P2"]);
  });

  it("supports an unset custom approval field without allowing null workflow states", () => {
    const customFieldEnvironment = {
      ...liveEnvironment,
      VERDICT_JIRA_APPROVAL_MODE: "custom-field",
      VERDICT_JIRA_APPROVAL_FIELD_ID: "customfield_12345",
      VERDICT_JIRA_APPROVAL_INCOMPLETE_VALUES: "__NULL__",
    };

    expect(
      loadLiveVerdictEngineConfiguration(customFieldEnvironment)
        ?.jiraApproval,
    ).toMatchObject({
      kind: "custom-field",
      incompleteValues: [null],
    });

    expect(() =>
      loadLiveVerdictEngineConfiguration({
        ...liveEnvironment,
        VERDICT_JIRA_APPROVAL_INCOMPLETE_VALUES: "__NULL__",
      }),
    ).toThrow("Workflow status approval values cannot include __NULL__");
  });

  it("rejects malformed configuration instead of silently selecting demo", () => {
    expect(() =>
      loadLiveVerdictEngineConfiguration({
        ...liveEnvironment,
        VERDICT_JIRA_APPROVAL_MODE: "unknown",
      }),
    ).toThrow(RuntimeConfigurationError);

    expect(() =>
      loadLiveVerdictEngineConfiguration({
        ...liveEnvironment,
        VERDICT_JIRA_REQUIREMENT_FIELDS: "{",
      }),
    ).toThrow("must be valid JSON");
  });
});
