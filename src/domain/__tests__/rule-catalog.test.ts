import { describe, expect, it } from "vitest";
import { RULE_CATALOG, getRulesForEvidenceTypes } from "../rule-catalog";

describe("rule catalog", () => {
  it("defines one blocking rule for each supported evidence type", () => {
    expect(RULE_CATALOG).toEqual([
      expect.objectContaining({
        id: "ADR_CONFLICT",
        name: "ADR Conflict",
        blocking: true,
        evidenceTypes: ["ADR_CONFLICT"],
      }),
      expect.objectContaining({
        id: "OPEN_INCIDENT",
        name: "Open Incident",
        blocking: true,
        evidenceTypes: ["OPEN_INCIDENT"],
      }),
      expect.objectContaining({
        id: "MISSING_APPROVAL",
        name: "Missing Approval",
        blocking: true,
        evidenceTypes: ["MISSING_APPROVAL"],
      }),
    ]);
    expect(RULE_CATALOG.every((rule) => rule.description.length > 0)).toBe(true);
  });

  it("returns matching rules once, in catalog order", () => {
    expect(
      getRulesForEvidenceTypes([
        "MISSING_APPROVAL",
        "ADR_CONFLICT",
        "MISSING_APPROVAL",
      ]).map((rule) => rule.id),
    ).toEqual(["ADR_CONFLICT", "MISSING_APPROVAL"]);
  });
});
