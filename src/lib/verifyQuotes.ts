import type { Point, PointQuoteSource } from "./types";

export interface QuoteSpan {
  start: number;
  end: number;
  source?: PointQuoteSource;
}

export interface VerifiedPointResult {
  point: Point;
  span: QuoteSpan | null;
}

export interface VerifyQuotesResult {
  points: Point[];
  spans: Record<string, QuoteSpan | null>;
}

const CURLY_QUOTE_MAP: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201C": '"',
  "\u201D": '"',
};

interface NormalizedText {
  text: string;
  origStarts: number[];
  origEnds: number[];
}

function normalizeWithMap(input: string): NormalizedText {
  const chars: string[] = [];
  const origStarts: number[] = [];
  const origEnds: number[] = [];

  for (let i = 0; i < input.length; i++) {
    const raw = input[i];

    if (/\s/.test(raw)) {
      if (chars.length > 0 && chars[chars.length - 1] !== " ") {
        chars.push(" ");
        origStarts.push(i);
        origEnds.push(i + 1);
      }
      continue;
    }

    const mapped = CURLY_QUOTE_MAP[raw] ?? raw;
    const lowered = mapped.toLowerCase();

    for (let j = 0; j < lowered.length; j++) {
      chars.push(lowered[j]);
      origStarts.push(i);
      origEnds.push(i + 1);
    }
  }

  if (chars.length > 0 && chars[chars.length - 1] === " ") {
    chars.pop();
    origStarts.pop();
    origEnds.pop();
  }

  return {
    text: chars.join(""),
    origStarts,
    origEnds,
  };
}

function normalizeQuote(quote: string): string {
  return normalizeWithMap(quote).text;
}

/**
 * Find a quote in sourceText, ignoring only case, repeated whitespace,
 * and straight versus curly quotes. Returns start and end offsets in
 * the original sourceText, or null if not found.
 */
export function findQuoteSpan(
  quote: string,
  sourceText: string
): QuoteSpan | null {
  const normalizedQuote = normalizeQuote(quote);
  if (normalizedQuote.length === 0) {
    return null;
  }

  const normalizedSource = normalizeWithMap(sourceText);
  const matchStart = normalizedSource.text.indexOf(normalizedQuote);
  if (matchStart === -1) {
    return null;
  }

  const matchEnd = matchStart + normalizedQuote.length;
  return {
    start: normalizedSource.origStarts[matchStart],
    end: normalizedSource.origEnds[matchEnd - 1],
  };
}

function buildConfirmQuestion(statement: string): string {
  const trimmed = statement.trim().replace(/[.?!]+$/, "");
  return `Can you confirm: ${trimmed}?`;
}

/**
 * Verify a single point's quote against sourceText and enforce confirmation rules:
 * - Missing points never have quotes.
 * - Confirmed/unclear points with an unfound or empty quote have quote set to null.
 * - Confirmed points with no valid quote become unclear with a confirmation question.
 */
export function verifyPoint(
  point: Point,
  sourceText: string
): VerifiedPointResult {
  if (point.label === "missing") {
    return {
      point: {
        ...point,
        quote: null,
      },
      span: null,
    };
  }

  const span =
    point.quote !== null ? findQuoteSpan(point.quote, sourceText) : null;

  if (span !== null) {
    return {
      point,
      span,
    };
  }

  if (point.label === "confirmed") {
    const existingQuestion = point.question?.trim();
    return {
      point: {
        ...point,
        label: "unclear",
        quote: null,
        question: existingQuestion
          ? point.question
          : buildConfirmQuestion(point.statement),
      },
      span: null,
    };
  }

  return {
    point: {
      ...point,
      quote: null,
    },
    span: null,
  };
}

/**
 * Verify all points against sourceText and return updated points
 * along with original-text start/end spans keyed by point ID.
 */
export function verifyQuotes(
  points: Point[],
  sourceText: string
): VerifyQuotesResult {
  const verifiedPoints: Point[] = [];
  const spans: Record<string, QuoteSpan | null> = {};

  for (const point of points) {
    const result = verifyPoint(point, sourceText);
    verifiedPoints.push(result.point);
    spans[result.point.id] = result.span;
  }

  return {
    points: verifiedPoints,
    spans,
  };
}

/**
 * Verify all points against both `request` and `reply` texts, tagging each
 * verified point with `source: "request" | "reply"` and recording spans.
 */
export function verifyQuotesAgainstSources(
  points: Point[],
  sources: { request: string; reply: string }
): VerifyQuotesResult {
  const verifiedPoints: Point[] = [];
  const spans: Record<string, QuoteSpan | null> = {};

  for (const point of points) {
    if (point.label === "missing") {
      const cleaned: Point = { ...point, quote: null };
      delete cleaned.source;
      verifiedPoints.push(cleaned);
      spans[cleaned.id] = null;
      continue;
    }

    const searchOrder: PointQuoteSource[] =
      point.source === "reply" ? ["reply", "request"] : ["request", "reply"];

    let matchedSpan: QuoteSpan | null = null;
    if (point.quote !== null) {
      for (const src of searchOrder) {
        const span = findQuoteSpan(point.quote, sources[src]);
        if (span !== null) {
          matchedSpan = { ...span, source: src };
          break;
        }
      }
    }

    if (matchedSpan !== null) {
      const verifiedPoint: Point = {
        ...point,
        source: matchedSpan.source,
      };
      verifiedPoints.push(verifiedPoint);
      spans[verifiedPoint.id] = matchedSpan;
      continue;
    }

    if (point.label === "confirmed") {
      const existingQuestion = point.question?.trim();
      const downgraded: Point = {
        ...point,
        label: "unclear",
        quote: null,
        question: existingQuestion
          ? point.question
          : buildConfirmQuestion(point.statement),
      };
      delete downgraded.source;
      verifiedPoints.push(downgraded);
      spans[downgraded.id] = null;
      continue;
    }

    const cleared: Point = { ...point, quote: null };
    delete cleared.source;
    verifiedPoints.push(cleared);
    spans[cleared.id] = null;
  }

  return {
    points: verifiedPoints,
    spans,
  };
}
