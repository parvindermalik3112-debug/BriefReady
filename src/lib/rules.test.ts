import { describe, expect, it } from "vitest";
import { applyRules } from "./rules";
import type { AnalyzeResult } from "./types";

describe("applyRules", () => {
  it('reports missing pages, features, content, deadline, and definition of done for "Build a simple website."', () => {
    const sourceText = "Build a simple website.";
    const modelResult: AnalyzeResult = {
      points: [
        {
          id: "p1",
          category: "deliverable",
          label: "confirmed",
          statement: "Build a website.",
          quote: "Build a simple website",
          question: null,
          priority: "high",
        },
      ],
      warnings: [],
    };

    const result = applyRules(modelResult, sourceText);
    const missingIds = result.points
      .filter((p) => p.label === "missing")
      .map((p) => p.id);

    expect(missingIds).toEqual(
      expect.arrayContaining([
        "rule-missing-pages",
        "rule-missing-features",
        "rule-missing-content",
        "rule-missing-deadline",
        "rule-missing-dod",
      ])
    );

    const p1 = result.points.find((p) => p.id === "p1");
    expect(p1?.label).toBe("unclear");
  });

  it('reports a missing deadline for "Need a website." even when a model question mentions deadline', () => {
    const sourceText = "Need a website.";
    const modelResult: AnalyzeResult = {
      points: [
        {
          id: "p1",
          category: "deliverable",
          label: "confirmed",
          statement: "Build a website.",
          quote: "website",
          question: "What is the target deadline or launch date?",
          priority: "high",
        },
      ],
      warnings: [],
    };

    const result = applyRules(modelResult, sourceText);
    const missingIds = result.points
      .filter((p) => p.label === "missing")
      .map((p) => p.id);

    expect(missingIds).toContain("rule-missing-deadline");
  });

  it("ignores rule-added points when checking coverage", () => {
    const sourceText = "Launch ASAP.";
    const modelResult: AnalyzeResult = {
      points: [
        {
          id: "p1",
          category: "deliverable",
          label: "confirmed",
          statement: "Launch a site.",
          quote: "Launch",
          question: null,
          priority: "high",
        },
      ],
      warnings: [],
    };

    const result = applyRules(modelResult, sourceText);
    const ids = result.points.map((p) => p.id);

    // Even if rule-vague-ASAP is added with category "date", coverage checks
    // only model points; here p1's statement mentions "Launch" so deadline is covered,
    // while pages/features/content/dod are still missing.
    expect(ids).toContain("rule-missing-pages");
    expect(ids).toContain("rule-missing-features");
    expect(ids).toContain("rule-missing-content");
    expect(ids).toContain("rule-missing-dod");
  });
});
