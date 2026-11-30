import { describe, expect, it } from "vitest";

import {
  DEMO_SCENARIOS,
  getBlockerCount,
  getBlockerBadgeLabel,
  getSourceBadge,
  getWhyThisVerdict,
  isDemoScenario,
} from "../../static/hello-world/src/presentation-helpers.js";

describe("Verdict UI presentation helpers", () => {
  it("counts only blocking evidence cards", () => {
    expect(
      getBlockerCount([
        { blocking: true },
        { blocking: false },
        { blocking: true },
      ]),
    ).toBe(2);
  });

  it("explains a singular blocked verdict", () => {
    expect(getWhyThisVerdict("BLOCKED", 1)).toBe(
      "1 blocking item prevented approval under the Verdict rules.",
    );
  });

  it("explains a plural blocked verdict", () => {
    expect(getWhyThisVerdict("BLOCKED", 3)).toBe(
      "3 blocking items prevented approval under the Verdict rules.",
    );
  });

  it("explains review and ready verdicts", () => {
    expect(getWhyThisVerdict("NEEDS_REVIEW", 0)).toContain(
      "human review",
    );
    expect(getWhyThisVerdict("READY", 0)).toContain("No evidence");
  });

  it("formats singular and plural blocker badges", () => {
    expect(getBlockerBadgeLabel(0)).toBe("0 blockers");
    expect(getBlockerBadgeLabel(1)).toBe("1 blocker");
    expect(getBlockerBadgeLabel(3)).toBe("3 blockers");
  });

  it("provides Jira-native source badge colors", () => {
    expect(getSourceBadge("CONFLUENCE").label).toBe("CONFLUENCE");
    expect(getSourceBadge("CONFLUENCE").colors.color).toBe("#0747a6");
    expect(getSourceBadge("JSM").label).toBe("JSM");
  });

  it("defines the configured demo scenarios", () => {
    expect(DEMO_SCENARIOS).toEqual(["KAN-4", "KAN-5", "KAN-6", "KAN-7"]);
  });

  it("accepts only configured demo scenarios", () => {
    expect(isDemoScenario("KAN-4")).toBe(true);
    expect(isDemoScenario("KAN-7")).toBe(true);
    expect(isDemoScenario("KAN-999")).toBe(false);
  });
});
