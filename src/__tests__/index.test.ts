import { beforeEach, describe, expect, it, vi } from "vitest";

const resolverDefinitions = vi.hoisted(() => new Map<string, Function>());
const resolver = vi.hoisted(() => ({
  define: vi.fn((name: string, handler: Function) => {
    resolverDefinitions.set(name, handler);
  }),
  getDefinitions: vi.fn(() => resolverDefinitions),
}));

vi.mock("@forge/resolver", () => ({
  default: vi.fn(
    function ForgeResolverMock() {
      return resolver;
    },
  ),
}));

vi.mock("@forge/api", () => ({
  default: {
    asUser: vi.fn(),
  },
  route: vi.fn(),
}));

import {
  evaluateIssueVerdict,
} from "../index.js";

describe("Forge demo resolver", () => {
  beforeEach(() => {
    resolver.define.mockClear();
  });

  it("returns a presentation model for KAN-4", async () => {
    const model = await evaluateIssueVerdict("KAN-4");

    expect(model.statusBanner.status).toBe("BLOCKED");
    expect(model.runtimeMode).toBe("demo");
    expect(model.evidenceCards).toHaveLength(3);
    expect(model.remediationCards).toHaveLength(3);
    expect(model.decisionTrace.status).toBe("BLOCKED");
  });

  it("returns READY presentation for KAN-5", async () => {
    const model = await evaluateIssueVerdict("KAN-5");

    expect(model.statusBanner.status).toBe("READY");
    expect(model.runtimeMode).toBe("demo");
    expect(model.evidenceCards).toEqual([]);
    expect(model.remediationCards).toEqual([]);
  });

  it("returns NEEDS_REVIEW presentation for KAN-6", async () => {
    const model = await evaluateIssueVerdict("KAN-6");

    expect(model.statusBanner.status).toBe("NEEDS_REVIEW");
    expect(model.evidenceCards[0].badgeLabel).toBe("Review");
  });

  it("returns BLOCKED presentation for KAN-7", async () => {
    const model = await evaluateIssueVerdict("KAN-7");

    expect(model.statusBanner.status).toBe("BLOCKED");
    expect(model.evidenceCards[0].badgeLabel).toBe("Blocking");
  });

  it("rejects a missing issue key", async () => {
    await expect(evaluateIssueVerdict("")).rejects.toThrow(
      "A Jira issue key is required",
    );
  });

  it("registers evaluateVerdict for demo scenario payloads", () => {
    expect(resolverDefinitions.has("evaluateVerdict")).toBe(true);
  });

  it("evaluates a demo scenario key supplied in the resolver payload", async () => {
    const evaluateVerdict = resolverDefinitions.get("evaluateVerdict");
    expect(evaluateVerdict).toBeDefined();

    const model = await evaluateVerdict?.({
      payload: { issueKey: "KAN-7" },
      context: {
        extension: {
          issue: {
            key: "KAN-4",
          },
        },
      },
    });

    expect(model.statusBanner.status).toBe("BLOCKED");
    expect(model.statusBanner.issueKey).toBe("KAN-7");
  });
});
