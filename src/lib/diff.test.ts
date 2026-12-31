import { describe, expect, it } from "vitest";
import { computePointChanges } from "./diff";
import type { Point } from "./types";
import { verifyQuotesAgainstSources } from "./verifyQuotes";

function makePoint(overrides: Partial<Point> = {}): Point {
  return {
    id: "p1",
    category: "deliverable",
    label: "confirmed",
    statement: "Build a website.",
    quote: "website",
    question: null,
    priority: "high",
    ...overrides,
  };
}

describe("computePointChanges", () => {
  it("returns empty changes when points are identical", () => {
    const prev = [makePoint({ id: "p1", source: "request" })];
    const next = [makePoint({ id: "p1", source: "request" })];

    expect(computePointChanges(prev, next)).toEqual([]);
  });

  it("detects added, updated, and removed points", () => {
    const unchanged = makePoint({ id: "p1", source: "request" });
    const prevUpdated = makePoint({
      id: "p2",
      category: "date",
      label: "missing",
      statement: "Deadline is missing.",
      quote: null,
      question: "When is the deadline?",
    });
    const nextUpdated = makePoint({
      id: "p2",
      category: "date",
      label: "confirmed",
      statement: "Launch by May 15.",
      quote: "May 15",
      source: "reply",
      question: null,
    });
    const removed = makePoint({
      id: "p3",
      category: "content",
      label: "missing",
      statement: "Content is missing.",
      quote: null,
      question: "Who writes the copy?",
    });
    const added = makePoint({
      id: "p4",
      category: "feature",
      label: "confirmed",
      statement: "Include a contact form.",
      quote: "contact form",
      source: "reply",
      question: null,
    });

    const changes = computePointChanges(
      [unchanged, prevUpdated, removed],
      [unchanged, nextUpdated, added]
    );

    expect(changes).toEqual([
      {
        pointId: "p2",
        type: "updated",
        before: prevUpdated,
        after: nextUpdated,
      },
      {
        pointId: "p4",
        type: "added",
        after: added,
      },
      {
        pointId: "p3",
        type: "removed",
        before: removed,
      },
    ]);
  });

  it("treats source changes as an update", () => {
    const prev = [makePoint({ id: "p1", source: "request" })];
    const next = [makePoint({ id: "p1", source: "reply" })];

    const changes = computePointChanges(prev, next);

    expect(changes).toHaveLength(1);
    expect(changes[0].type).toBe("updated");
  });
});

describe("verifyQuotesAgainstSources", () => {
  it("tags each verified quote with request or reply and clears unfound quotes", () => {
    const sources = {
      request: "Build a modern website.",
      reply: "Launch by May 15 with a contact form.",
    };

    const points: Point[] = [
      makePoint({
        id: "p1",
        quote: "website",
        source: "request",
      }),
      makePoint({
        id: "p2",
        category: "date",
        quote: "May 15",
        source: "request",
        statement: "Launch by May 15.",
      }),
      makePoint({
        id: "p3",
        category: "feature",
        label: "confirmed",
        quote: "invented feature",
        statement: "Include billing.",
        question: null,
      }),
    ];

    const result = verifyQuotesAgainstSources(points, sources);

    expect(result.points[0].source).toBe("request");
    expect(result.spans.p1).toEqual({ start: 15, end: 22, source: "request" });

    expect(result.points[1].source).toBe("reply");
    expect(result.spans.p2).toEqual({ start: 10, end: 16, source: "reply" });

    expect(result.points[2].label).toBe("unclear");
    expect(result.points[2].quote).toBeNull();
    expect(result.points[2].source).toBeUndefined();
    expect(result.spans.p3).toBeNull();
  });
});
