import { describe, expect, it } from "vitest";
import { detectContradictions, verifyModelWarnings } from "./contradictions";
import type { Point, Warning } from "./types";

function makePoint(overrides: Partial<Point>): Point {
  return {
    id: "p1",
    category: "feature",
    label: "confirmed",
    statement: "Feature",
    quote: "feature",
    question: null,
    priority: "medium",
    ...overrides,
  };
}

describe("detectContradictions", () => {
  it("warns when urgent wording appears with four or more features", () => {
    const source =
      "We need login, search, billing, and analytics ASAP.";
    const points: Point[] = [
      makePoint({ id: "f1", quote: "login", statement: "User login" }),
      makePoint({ id: "f2", quote: "search", statement: "Search" }),
      makePoint({ id: "f3", quote: "billing", statement: "Billing" }),
      makePoint({ id: "f4", quote: "analytics", statement: "Analytics" }),
      makePoint({
        id: "d1",
        category: "date",
        label: "unclear",
        quote: "ASAP",
        statement: "Deliver ASAP",
        question: "What is the exact date?",
      }),
    ];

    const warnings = detectContradictions(points, source);

    expect(warnings).toHaveLength(1);
    expect(warnings[0].id).toBe("contradiction-urgent-features");
    expect(warnings[0].pointIds).toEqual(["d1", "f1", "f2", "f3", "f4"]);
  });

  it("does not warn for urgent wording when fewer than four features exist", () => {
    const source = "We need login, search, and billing ASAP.";
    const points: Point[] = [
      makePoint({ id: "f1", quote: "login" }),
      makePoint({ id: "f2", quote: "search" }),
      makePoint({ id: "f3", quote: "billing" }),
      makePoint({
        id: "r1",
        category: "feature",
        label: "missing",
        quote: null,
        statement: "Missing feature details",
      }),
    ];

    const warnings = detectContradictions(points, source);

    expect(warnings).toHaveLength(0);
  });

  it("warns when two different deadlines are present and never resolves them silently", () => {
    const source =
      "Launch the marketing site by May 1, though we actually need it live on April 15.";
    const points: Point[] = [
      makePoint({
        id: "d1",
        category: "date",
        label: "confirmed",
        quote: "May 1",
        statement: "Launch by May 1.",
      }),
      makePoint({
        id: "d2",
        category: "date",
        label: "confirmed",
        quote: "April 15",
        statement: "Live on April 15.",
      }),
    ];

    const warnings = detectContradictions(points, source);

    expect(warnings).toHaveLength(1);
    expect(warnings[0].id).toBe("contradiction-two-deadlines");
    expect(warnings[0].pointIds).toEqual(["d1", "d2"]);
    expect(warnings[0].quotes).toEqual(["May 1", "April 15"]);
    expect(points).toHaveLength(2);
  });

  it("does not warn when the same deadline is repeated", () => {
    const source = "We launch on May 1. Everything must be ready by May 1.";
    const points: Point[] = [
      makePoint({
        id: "d1",
        category: "date",
        label: "confirmed",
        quote: "May 1",
        statement: "Launch on May 1.",
      }),
    ];

    const warnings = detectContradictions(points, source);

    expect(warnings).toHaveLength(0);
  });
});

describe("verifyModelWarnings", () => {
  it("keeps a model warning only when both quotes verify against the source text", () => {
    const source =
      "Keep the budget under $500, and build a custom \u201Creal-time\u201D video editor.";
    const validWarning: Warning = {
      id: "w1",
      message: "Budget under $500 clashes with building a custom video editor.",
      pointIds: ["p1", "p2"],
      quotes: ["budget under $500", 'custom "real-time" video editor'],
    };

    const result = verifyModelWarnings([validWarning], source);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("w1");
  });

  it("drops model warnings if either quote fails verification or quotes are missing", () => {
    const source = "Keep the budget under $500 and launch next week.";
    const warnings: Warning[] = [
      {
        id: "w-invented",
        message: "Clashing requirements.",
        pointIds: ["p1", "p2"],
        quotes: ["budget under $500", "enterprise SSO integration"],
      },
      {
        id: "w-one-quote",
        message: "Only one quote provided.",
        pointIds: ["p1"],
        quotes: ["budget under $500"],
      },
      {
        id: "w-no-quotes",
        message: "No quotes provided.",
        pointIds: ["p1"],
      },
    ];

    const result = verifyModelWarnings(warnings, source);

    expect(result).toHaveLength(0);
  });
});
