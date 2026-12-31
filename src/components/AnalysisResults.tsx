"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AnalyzeResult,
  Point,
  PointCategory,
  PointLabel,
  PointPriority,
} from "@/lib/types";
import type { QuoteSpan } from "@/lib/verifyQuotes";

const LABEL_ORDER: readonly PointLabel[] = ["confirmed", "unclear", "missing"];

export const LABEL_META: Record<
  PointLabel,
  {
    text: string;
    emptyText: string;
    badgeClass: string;
    headingIconClass: string;
    markClass: string;
    selectedCardClass: string;
  }
> = {
  confirmed: {
    text: "Confirmed",
    emptyText: "No confirmed points yet.",
    badgeClass:
      "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70",
    headingIconClass: "text-emerald-700 dark:text-emerald-400",
    markClass:
      "bg-emerald-200/80 ring-emerald-500/70 dark:bg-emerald-800/60 dark:ring-emerald-400/70",
    selectedCardClass:
      "border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/30 dark:border-emerald-400 dark:bg-emerald-950/30 dark:ring-emerald-400/30",
  },
  unclear: {
    text: "Unclear",
    emptyText: "No unclear points flagged.",
    badgeClass:
      "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70",
    headingIconClass: "text-amber-700 dark:text-amber-400",
    markClass:
      "bg-amber-200/85 ring-amber-500/75 dark:bg-amber-700/55 dark:ring-amber-400/75",
    selectedCardClass:
      "border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/30 dark:border-amber-400 dark:bg-amber-950/30 dark:ring-amber-400/30",
  },
  missing: {
    text: "Missing",
    emptyText: "No missing details flagged.",
    badgeClass:
      "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70",
    headingIconClass: "text-rose-700 dark:text-rose-400",
    markClass:
      "bg-rose-200/80 ring-rose-500/70 dark:bg-rose-800/60 dark:ring-rose-400/70",
    selectedCardClass:
      "border-rose-500 bg-rose-50/40 ring-2 ring-rose-500/30 dark:border-rose-400 dark:bg-rose-950/30 dark:ring-rose-400/30",
  },
};

export const CATEGORY_LABEL: Record<PointCategory, string> = {
  deliverable: "Deliverable",
  feature: "Feature",
  constraint: "Constraint",
  date: "Date",
  responsibility: "Responsibility",
  style: "Style",
  content: "Content",
};

const PRIORITY_META: Record<PointPriority, { text: string; className: string }> =
  {
    high: {
      text: "High priority",
      className: "text-rose-700 dark:text-rose-300",
    },
    medium: {
      text: "Medium priority",
      className: "text-amber-700 dark:text-amber-300",
    },
    low: {
      text: "Low priority",
      className: "text-zinc-600 dark:text-zinc-400",
    },
  };

export function LabelIcon({
  label,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  label: PointLabel;
  className?: string;
}) {
  if (label === "confirmed") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <circle cx="10" cy="10" r="7.25" />
        <path d="M6.75 10.25 9 12.5l4.5-4.75" />
      </svg>
    );
  }

  if (label === "unclear") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d="M10 3.25 17.5 16.5H2.5L10 3.25Z" />
        <path d="M10 8v3.75" />
        <circle cx="10" cy="14.25" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="10" cy="10" r="7.25" strokeDasharray="2.7 2.2" />
      <path d="M7 10h6" />
    </svg>
  );
}

function WarningIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M10 3.25 17.5 16.5H2.5L10 3.25Z" />
      <path d="M10 8v3.75" />
      <circle cx="10" cy="14.25" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function getValidSpan(
  span: QuoteSpan | null | undefined,
  textLength: number
): QuoteSpan | null {
  if (!span) return null;
  if (
    !Number.isInteger(span.start) ||
    !Number.isInteger(span.end) ||
    span.start < 0 ||
    span.end > textLength ||
    span.start >= span.end
  ) {
    return null;
  }
  return span;
}

interface AnalysisResultsProps {
  sourceText: string;
  replyText?: string;
  result: AnalyzeResult;
  spans: Record<string, QuoteSpan | null>;
  isSample: boolean;
}

export function AnalysisResults({
  sourceText,
  replyText,
  result,
  spans,
  isSample,
}: AnalysisResultsProps) {
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const highlightRef = useRef<HTMLElement>(null);
  const pointButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const pointsById = useMemo(() => {
    const map = new Map<string, Point>();
    for (const point of result.points) {
      map.set(point.id, point);
    }
    return map;
  }, [result.points]);

  const groupedPoints = useMemo(() => {
    const groups: Record<PointLabel, Point[]> = {
      confirmed: [],
      unclear: [],
      missing: [],
    };
    for (const point of result.points) {
      groups[point.label].push(point);
    }
    return groups;
  }, [result.points]);

  const selectedPoint =
    selectedPointId !== null ? pointsById.get(selectedPointId) ?? null : null;

  const activeSpan = selectedPoint
    ? (() => {
        const rawSpan = spans[selectedPoint.id];
        if (!rawSpan) return null;
        const targetLength =
          rawSpan.source === "reply" && replyText !== undefined
            ? replyText.length
            : sourceText.length;
        return getValidSpan(rawSpan, targetLength);
      })()
    : null;

  const activeSpanSource =
    activeSpan?.source === "reply" && replyText !== undefined
      ? "reply"
      : "request";

  useEffect(() => {
    if (activeSpan && highlightRef.current) {
      highlightRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [activeSpan, selectedPointId]);

  function handleTogglePoint(pointId: string) {
    setSelectedPointId((current) => (current === pointId ? null : pointId));
  }

  function handleJumpToPoint(pointId: string) {
    setSelectedPointId(pointId);
    const button = pointButtonRefs.current[pointId];
    if (button) {
      button.focus({ preventScroll: false });
      button.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  return (
    <section
      aria-labelledby="analysis-results-heading"
      className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="analysis-results-heading"
              className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
            >
              Side-by-side review
            </h2>
            {isSample && (
              <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700">
                Saved sample result
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Select any point to highlight its verified quote in the original
            request.
          </p>
        </div>

        <dl className="flex flex-wrap items-center gap-2 text-xs font-medium">
          {LABEL_ORDER.map((label) => {
            const meta = LABEL_META[label];
            const count = groupedPoints[label].length;
            return (
              <div
                key={label}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ring-1 ring-inset ${meta.badgeClass}`}
              >
                <LabelIcon label={label} className="h-3.5 w-3.5 shrink-0" />
                <dt>{meta.text}</dt>
                <dd className="tabular-nums">{count}</dd>
              </div>
            );
          })}
        </dl>
      </div>

      <section
        aria-labelledby="analysis-warnings-heading"
        className={
          result.warnings.length > 0
            ? "space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/75 p-4 dark:border-amber-900/70 dark:bg-amber-950/30"
            : "flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-400"
        }
      >
        {result.warnings.length > 0 ? (
          <>
            <h3
              id="analysis-warnings-heading"
              className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200"
            >
              <WarningIcon className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>Warnings ({result.warnings.length})</span>
            </h3>
            <ul className="space-y-2 text-sm leading-relaxed text-amber-950 dark:text-amber-100">
              {result.warnings.map((warning) => {
                const linkedPoints = warning.pointIds
                  .map((id) => pointsById.get(id))
                  .filter((point): point is Point => point !== undefined);

                return (
                  <li key={warning.id} className="space-y-1.5">
                    <p className="whitespace-pre-wrap break-words">
                      {warning.message}
                    </p>
                    {warning.quotes && warning.quotes.length > 0 && (
                      <p className="text-xs italic whitespace-pre-wrap break-words text-amber-900/80 dark:text-amber-200/80">
                        Quotes:{" "}
                        {warning.quotes.map((q) => `“${q}”`).join(" vs. ")}
                      </p>
                    )}
                    {linkedPoints.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {linkedPoints.map((point) => {
                          const meta = LABEL_META[point.label];
                          return (
                            <button
                              key={point.id}
                              type="button"
                              onClick={() => handleJumpToPoint(point.id)}
                              className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${meta.badgeClass}`}
                              aria-label={`Select ${meta.text} ${CATEGORY_LABEL[point.category]} point: ${point.statement}`}
                            >
                              <LabelIcon
                                label={point.label}
                                className="h-3 w-3 shrink-0"
                              />
                              <span>{CATEGORY_LABEL[point.category]}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <>
            <WarningIcon className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <h3 id="analysis-warnings-heading" className="font-medium text-zinc-800 dark:text-zinc-200">
              Warnings:
            </h3>
            <span>None flagged for this request.</span>
          </>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section
          aria-labelledby="original-request-heading"
          className="space-y-3 lg:sticky lg:top-6 lg:self-start"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3
              id="original-request-heading"
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Original request
            </h3>
            {selectedPoint && (
              <button
                type="button"
                onClick={() => setSelectedPointId(null)}
                className="inline-flex min-h-8 items-center rounded-md px-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100"
              >
                Clear selection
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              {replyText !== undefined && (
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Initial request
                </p>
              )}
              <div className="max-h-[28rem] overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 lg:max-h-[calc(100dvh-12rem)] dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-zinc-900 dark:text-zinc-100">
                  {activeSpan &&
                  selectedPoint &&
                  activeSpanSource === "request" ? (
                    <>
                      {sourceText.slice(0, activeSpan.start)}
                      <mark
                        ref={highlightRef}
                        className={`rounded-sm px-0.5 text-inherit ring-1 ring-inset ${LABEL_META[selectedPoint.label].markClass}`}
                      >
                        {sourceText.slice(activeSpan.start, activeSpan.end)}
                      </mark>
                      {sourceText.slice(activeSpan.end)}
                    </>
                  ) : (
                    sourceText
                  )}
                </p>
              </div>
            </div>

            {replyText !== undefined && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Client reply
                </p>
                <div className="max-h-[20rem] overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <p className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-zinc-900 dark:text-zinc-100">
                    {activeSpan &&
                    selectedPoint &&
                    activeSpanSource === "reply" ? (
                      <>
                        {replyText.slice(0, activeSpan.start)}
                        <mark
                          ref={highlightRef}
                          className={`rounded-sm px-0.5 text-inherit ring-1 ring-inset ${LABEL_META[selectedPoint.label].markClass}`}
                        >
                          {replyText.slice(activeSpan.start, activeSpan.end)}
                        </mark>
                        {replyText.slice(activeSpan.end)}
                      </>
                    ) : (
                      replyText
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>

          <p
            role="status"
            aria-live="polite"
            className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400"
          >
            {selectedPoint === null ? (
              "Click or press Enter on a point to highlight its quote here."
            ) : activeSpan !== null ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${LABEL_META[selectedPoint.label].badgeClass}`}
                >
                  <LabelIcon
                    label={selectedPoint.label}
                    className="h-3 w-3 shrink-0"
                  />
                  {LABEL_META[selectedPoint.label].text}
                </span>
                <span>
                  Highlighting verified quote in{" "}
                  {activeSpanSource === "reply"
                    ? "client reply"
                    : "original request"}{" "}
                  (characters{" "}
                  <span className="tabular-nums">{activeSpan.start}</span>–
                  <span className="tabular-nums">{activeSpan.end}</span>).
                </span>
              </span>
            ) : (
              "The selected point does not have a matching quote in the original request."
            )}
          </p>
        </section>

        <section
          aria-labelledby="grouped-points-heading"
          className="space-y-5"
        >
          <h3 id="grouped-points-heading" className="sr-only">
            Extracted points grouped by status
          </h3>

          {LABEL_ORDER.map((label) => {
            const meta = LABEL_META[label];
            const points = groupedPoints[label];
            const headingId = `points-group-${label}`;

            return (
              <section
                key={label}
                aria-labelledby={headingId}
                className="space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-2 dark:border-zinc-800">
                  <h4
                    id={headingId}
                    className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                  >
                    <LabelIcon
                      label={label}
                      className={`h-4 w-4 shrink-0 ${meta.headingIconClass}`}
                    />
                    <span>{meta.text}</span>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                      {points.length}
                    </span>
                  </h4>
                </div>

                {points.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-200 px-3.5 py-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    {meta.emptyText}
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {points.map((point) => {
                      const isSelected = selectedPointId === point.id;
                      const rawSpan = spans[point.id];
                      const targetLength =
                        rawSpan?.source === "reply" && replyText !== undefined
                          ? replyText.length
                          : sourceText.length;
                      const span = getValidSpan(rawSpan, targetLength);
                      const hasVerifiedQuote = span !== null;
                      const priorityMeta = PRIORITY_META[point.priority];

                      return (
                        <li key={point.id}>
                          <button
                            ref={(el) => {
                              pointButtonRefs.current[point.id] = el;
                            }}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleTogglePoint(point.id)}
                            className={`flex w-full flex-col gap-2.5 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                              isSelected
                                ? meta.selectedCardClass
                                : "border-zinc-200/90 bg-zinc-50/50 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/40 dark:hover:border-zinc-700 dark:hover:bg-zinc-900/70"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.badgeClass}`}
                                >
                                  <LabelIcon
                                    label={point.label}
                                    className="h-3 w-3 shrink-0"
                                  />
                                  <span>{meta.text}</span>
                                </span>
                                <span className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-xs font-medium text-zinc-700 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700">
                                  {CATEGORY_LABEL[point.category]}
                                </span>
                                {replyText !== undefined && point.source && (
                                  <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700">
                                    {point.source === "reply"
                                      ? "From reply"
                                      : "From request"}
                                  </span>
                                )}
                                {isSelected && (
                                  <span className="inline-flex items-center rounded-md bg-zinc-900 px-2 py-0.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
                                    Selected
                                  </span>
                                )}
                              </div>
                              <span
                                className={`text-xs font-medium ${priorityMeta.className}`}
                              >
                                {priorityMeta.text}
                              </span>
                            </div>

                            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
                              {point.statement}
                            </p>

                            {point.quote && (
                              <p className="border-l-2 border-zinc-300 pl-3 text-xs italic whitespace-pre-wrap break-words text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
                                “{point.quote}”
                              </p>
                            )}

                            {point.question && (
                              <p className="w-full rounded-lg bg-white px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words text-zinc-700 ring-1 ring-inset ring-zinc-200/80 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800">
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                  Ask:{" "}
                                </span>
                                {point.question}
                              </p>
                            )}

                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                              {hasVerifiedQuote
                                ? isSelected
                                  ? "Quote highlighted in original request"
                                  : "Select to highlight quote in original"
                                : "No verified quote in original request"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </section>
      </div>
    </section>
  );
}
