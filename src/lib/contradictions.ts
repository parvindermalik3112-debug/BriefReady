import type { Point, Warning } from "./types";
import { findQuoteSpan } from "./verifyQuotes";

const URGENT_WORDING_PATTERN =
  /\b(urgent|urgently|asap|immediately|right away|quickly|soon|fast|rush)\b/i;

const DEADLINE_PATTERN =
  /\b(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|(?:by|before)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|tonight|end\s+of\s+(?:day|week|month|quarter))|(?:this|next)\s+(?:week|month|quarter|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|in\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:days?|weeks?|months?)|q[1-4](?:\s+\d{4})?)\b/gi;

function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Keep a model-reported warning only if it provides two exact quotes
 * and both quotes verify against sourceText.
 */
export function verifyModelWarnings(
  warnings: Warning[],
  sourceText: string | { request: string; reply: string }
): Warning[] {
  const texts =
    typeof sourceText === "string"
      ? [sourceText]
      : [sourceText.request, sourceText.reply];

  return warnings.filter((warning) => {
    if (!warning.quotes || warning.quotes.length !== 2) {
      return false;
    }
    const [firstQuote, secondQuote] = warning.quotes;
    const firstValid = texts.some((t) => findQuoteSpan(firstQuote, t) !== null);
    const secondValid = texts.some(
      (t) => findQuoteSpan(secondQuote, t) !== null
    );
    return firstValid && secondValid;
  });
}

function extractDistinctDeadlines(sourceText: string): string[] {
  const matches = sourceText.match(DEADLINE_PATTERN) ?? [];
  const seen = new Set<string>();
  const distinct: string[] = [];

  for (const raw of matches) {
    const norm = normalizeText(raw);
    if (!seen.has(norm)) {
      seen.add(norm);
      distinct.push(raw.trim());
    }
  }

  return distinct;
}

/**
 * Detect deterministic contradiction warnings in code:
 * 1. Urgent wording appears alongside four or more features.
 * 2. Two different deadlines appear in the source text or date points.
 * Never modifies or resolves the underlying points silently.
 */
export function detectContradictions(
  points: Point[],
  sourceText: string
): Warning[] {
  const warnings: Warning[] = [];

  const urgentMatch = sourceText.match(URGENT_WORDING_PATTERN);
  const featurePoints = points.filter(
    (p) => p.category === "feature" && p.label !== "missing"
  );

  if (urgentMatch && featurePoints.length >= 4) {
    const urgentPointIds = points
      .filter(
        (p) =>
          p.label !== "missing" &&
          (p.category === "date" || p.category === "constraint") &&
          ((p.quote !== null && URGENT_WORDING_PATTERN.test(p.quote)) ||
            URGENT_WORDING_PATTERN.test(p.statement))
      )
      .map((p) => p.id);

    const pointIds = Array.from(
      new Set([...urgentPointIds, ...featurePoints.map((p) => p.id)])
    );

    warnings.push({
      id: "contradiction-urgent-features",
      message: `Urgent wording ("${urgentMatch[0]}") conflicts with ${featurePoints.length} requested features. Confirm whether scope should be phased or the timeline adjusted.`,
      pointIds,
    });
  }

  const datePoints = points.filter(
    (p) => p.category === "date" && p.label !== "missing"
  );
  const distinctSourceDeadlines = extractDistinctDeadlines(sourceText);

  const distinctPointDeadlines = new Set(
    datePoints.map((p) => normalizeText(p.quote ?? p.statement))
  );

  if (distinctSourceDeadlines.length >= 2 || distinctPointDeadlines.size >= 2) {
    const deadlineLabels =
      distinctSourceDeadlines.length >= 2
        ? `${distinctSourceDeadlines[0]} vs. ${distinctSourceDeadlines[1]}`
        : "multiple conflicting timelines";

    warnings.push({
      id: "contradiction-two-deadlines",
      message: `Two different deadlines were detected (${deadlineLabels}). Both remain open until the client confirms which date applies.`,
      pointIds: datePoints.map((p) => p.id),
      ...(distinctSourceDeadlines.length >= 2
        ? { quotes: [distinctSourceDeadlines[0], distinctSourceDeadlines[1]] }
        : {}),
    });
  }

  return warnings;
}
