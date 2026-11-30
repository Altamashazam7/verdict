import { describe, expect, it } from "vitest";
import {
  createDemoAssessmentFixture,
  createKan5ReadyFixture,
  createKan6NeedsReviewFixture,
  createKan7BlockedFixture,
} from "../demo-assessment-fixtures";

describe("demo assessment fixtures", () => {
  it("creates a READY KAN-5 fixture exercising NO_EVIDENCE", () => {
    const fixture = createKan5ReadyFixture();

    expect(fixture.issueKey).toBe("KAN-5");
    expect(fixture.status).toBe("READY");
    expect(fixture.evidence).toEqual([]);
    expect(fixture.remediationActions).toEqual([]);
    expect(fixture.decisionTrace.evaluatedRules).toEqual(["NO_EVIDENCE"]);
  });

  it("creates a NEEDS_REVIEW KAN-6 fixture exercising EVIDENCE_EXISTS", () => {
    const fixture = createKan6NeedsReviewFixture();

    expect(fixture.issueKey).toBe("KAN-6");
    expect(fixture.status).toBe("NEEDS_REVIEW");
    expect(fixture.evidence).toHaveLength(1);
    expect(fixture.evidence[0].type).toBe("OPEN_INCIDENT");
    expect(fixture.evidence[0].blocking).toBe(false);
    expect(fixture.remediationActions).toEqual([
      {
        id: "address-open-incident",
        title: "Address the open incident",
        description:
          "Review the incident and take the appropriate action before proceeding with approval.",
      },
    ]);
    expect(fixture.decisionTrace.evaluatedRules).toEqual([
      "EVIDENCE_EXISTS",
      "OPEN_INCIDENT",
    ]);
  });

  it("creates a BLOCKED KAN-7 fixture exercising ANY_BLOCKING_EVIDENCE", () => {
    const fixture = createKan7BlockedFixture();

    expect(fixture.issueKey).toBe("KAN-7");
    expect(fixture.status).toBe("BLOCKED");
    expect(fixture.evidence).toHaveLength(1);
    expect(fixture.evidence[0].type).toBe("ADR_CONFLICT");
    expect(fixture.evidence[0].blocking).toBe(true);
    expect(fixture.decisionTrace.evaluatedRules).toEqual([
      "ANY_BLOCKING_EVIDENCE",
      "ADR_CONFLICT",
    ]);
  });

  it("creates independent copies for fixture calls", () => {
    const first = createKan6NeedsReviewFixture();
    first.evidence[0].title = "Changed";

    expect(createKan6NeedsReviewFixture().evidence[0].title).toBe(
      "Open P2 Incident",
    );
  });

  it("resolves known demo keys and ignores unrelated keys", () => {
    expect(createDemoAssessmentFixture("KAN-5")?.issueKey).toBe("KAN-5");
    expect(createDemoAssessmentFixture("KAN-6")?.issueKey).toBe("KAN-6");
    expect(createDemoAssessmentFixture("KAN-7")?.issueKey).toBe("KAN-7");
    expect(createDemoAssessmentFixture("KAN-999")).toBeUndefined();
  });
});
