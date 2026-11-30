import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("Forge manifest Jira module", () => {
  const manifest = readFileSync(
    resolve(process.cwd(), "manifest.yml"),
    "utf8",
  );

  it("renders Verdict as a Jira issue context module", () => {
    expect(manifest).toContain("jira:issueContext:");
    expect(manifest).not.toContain("jira:issuePanel:");
  });

  it("preserves the existing resource and resolver wiring", () => {
    expect(manifest).toContain("key: verdict-hello-world-panel");
    expect(manifest).toContain("resource: main");
    expect(manifest).toContain("function: resolver");
  });

  it("declares only the required read and search Confluence scopes", () => {
    expect(manifest).toContain("search:confluence");
    expect(manifest).toContain("read:confluence-content.all");
    expect(manifest).not.toContain("write:confluence");
  });
});
