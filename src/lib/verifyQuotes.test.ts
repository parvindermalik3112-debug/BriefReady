import { describe, expect, it } from "vitest";
import type { Point } from "./types";
import { findQuoteSpan, verifyQuotes } from "./verifyQuotes";

function makePoint(overrides: Partial<Point> = {}): Point {
  return {
    id: "p1",
    category: "deliverable",
    label: "confirmed",
    statement: "Build a modern website.",
    quote: "Build a modern website",
    question: null,
    priority: "high",
    ...overrides,
  };
}

describe("verifyQuotes", () => {
  it("matches an exact quote and returns original start/end offsets", () => {
    const source = "Please Build a modern website quickly.";
    const point = makePoint({ quote: "Build a modern website" });

    const result = verifyQuotes([point], source);

    expect(result.points[0].label).toBe("confirmed");
    expect(result.points[0].quote).toBe("Build a modern website");
    expect(result.spans.p1).toEqual({ start: 7, end: 29 });
    expect(source.slice(result.spans.p1!.start, result.spans.p1!.end)).toBe(
      "Build a modern website"
    );
  });

  it("matches when case and repeated whitespace differ and returns original offsets", () => {
    const source = "  We need   A\n  MODERN   website  soon. ";
    const point = makePoint({ quote: "a modern website" });

    const result = verifyQuotes([point], source);

    expect(result.points[0].label).toBe("confirmed");
    expect(result.spans.p1).toEqual({ start: 12, end: 32 });
    expect(source.slice(result.spans.p1!.start, result.spans.p1!.end)).toBe(
      "A\n  MODERN   website"
    );
  });

  it("matches straight quotes against curly quotes in source text", () => {
    const source = "Make it look \u201Cclean & modern\u201D for our client\u2019s launch.";
    const point = makePoint({
      category: "style",
      statement: "Use a clean and modern style.",
      quote: '"clean & modern" for our client\'s launch',
    });

    const result = verifyQuotes([point], source);

    expect(result.points[0].label).toBe("confirmed");
    expect(result.spans.p1).not.toBeNull();
    expect(source.slice(result.spans.p1!.start, result.spans.p1!.end)).toBe(
      "\u201Cclean & modern\u201D for our client\u2019s launch"
    );
  });

  it("downgrades a confirmed point with an invented quote to unclear and adds a question", () => {
    const source = "Build a modern website quickly.";
    const point = makePoint({
      label: "confirmed",
      statement: "Include an e-commerce checkout.",
      quote: "e-commerce checkout with Stripe",
      question: null,
    });

    const result = verifyQuotes([point], source);

    expect(result.points[0].label).toBe("unclear");
    expect(result.points[0].quote).toBeNull();
    expect(result.points[0].question).toBeTruthy();
    expect(result.spans.p1).toBeNull();
  });

  it("rejects non-continuous quotes joined with '...' (no fuzzy matching)", () => {
    const source = "Build a modern website quickly.";
    const point = makePoint({
      label: "confirmed",
      statement: "Build a website quickly.",
      quote: "Build ... quickly",
      question: null,
    });

    const result = verifyQuotes([point], source);

    expect(result.points[0].label).toBe("unclear");
    expect(result.points[0].quote).toBeNull();
    expect(result.points[0].question).toBeTruthy();
    expect(result.spans.p1).toBeNull();
  });

  it("treats an empty or whitespace-only quote as not found and downgrades confirmed to unclear", () => {
    const source = "Build a modern website quickly.";
    const emptyQuotePoint = makePoint({
      id: "p1",
      label: "confirmed",
      quote: "",
      question: null,
    });
    const whitespaceQuotePoint = makePoint({
      id: "p2",
      label: "confirmed",
      quote: "   ",
      question: null,
    });
    const nullQuotePoint = makePoint({
      id: "p3",
      label: "confirmed",
      quote: null,
      question: null,
    });

    const result = verifyQuotes(
      [emptyQuotePoint, whitespaceQuotePoint, nullQuotePoint],
      source
    );

    for (const p of result.points) {
      expect(p.label).toBe("unclear");
      expect(p.quote).toBeNull();
      expect(p.question).toBeTruthy();
      expect(result.spans[p.id]).toBeNull();
    }
  });

  it("clears unfound quote on unclear points and strips any quote on missing points", () => {
    const source = "Build a modern website quickly.";
    const unclearPoint = makePoint({
      id: "p1",
      label: "unclear",
      quote: "not in source",
      question: "What is your deadline?",
    });
    const missingPoint = makePoint({
      id: "p2",
      label: "missing",
      quote: "website",
      question: "What is the budget?",
    });

    const result = verifyQuotes([unclearPoint, missingPoint], source);

    expect(result.points[0].label).toBe("unclear");
    expect(result.points[0].quote).toBeNull();
    expect(result.points[0].question).toBe("What is your deadline?");
    expect(result.spans.p1).toBeNull();

    expect(result.points[1].label).toBe("missing");
    expect(result.points[1].quote).toBeNull();
    expect(result.spans.p2).toBeNull();
  });

  it("returns null from findQuoteSpan when quote is empty", () => {
    expect(findQuoteSpan("", "Build a modern website.")).toBeNull();
    expect(findQuoteSpan("   \n\t ", "Build a modern website.")).toBeNull();
  });
});
