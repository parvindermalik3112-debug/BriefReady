import type {
  AnalyzeResult,
  PointCategory,
  PointLabel,
  PointPriority,
} from "@/lib/types";

const LABEL_META: Record<
  PointLabel,
  { text: string; badgeClass: string; dotClass: string }
> = {
  confirmed: {
    text: "Confirmed",
    badgeClass:
      "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70",
    dotClass: "bg-emerald-500",
  },
  unclear: {
    text: "Unclear",
    badgeClass:
      "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70",
    dotClass: "bg-amber-500",
  },
  missing: {
    text: "Missing",
    badgeClass:
      "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70",
    dotClass: "bg-rose-500",
  },
};

const CATEGORY_LABEL: Record<PointCategory, string> = {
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

interface AnalysisResultsProps {
  result: AnalyzeResult;
  isMock: boolean;
}

export function AnalysisResults({ result, isMock }: AnalysisResultsProps) {
  const confirmedCount = result.points.filter(
    (point) => point.label === "confirmed"
  ).length;
  const unclearCount = result.points.filter(
    (point) => point.label === "unclear"
  ).length;
  const missingCount = result.points.filter(
    (point) => point.label === "missing"
  ).length;

  return (
    <section
      aria-labelledby="analysis-results-heading"
      className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="analysis-results-heading"
              className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
            >
              Analysis breakdown
            </h2>
            {isMock && (
              <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700">
                Sample preview (mock data)
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Review what is clear, ambiguous, or missing before you quote or
            start work.
          </p>
        </div>

        <dl className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/70">
            <dt>Confirmed</dt>
            <dd className="tabular-nums">{confirmedCount}</dd>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/70">
            <dt>Unclear</dt>
            <dd className="tabular-nums">{unclearCount}</dd>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-rose-800 ring-1 ring-inset ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800/70">
            <dt>Missing</dt>
            <dd className="tabular-nums">{missingCount}</dd>
          </div>
        </dl>
      </div>

      {result.warnings.length > 0 && (
        <div
          aria-labelledby="analysis-warnings-heading"
          className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/70 dark:bg-amber-950/30"
        >
          <h3
            id="analysis-warnings-heading"
            className="text-sm font-semibold text-amber-900 dark:text-amber-200"
          >
            Watch-outs ({result.warnings.length})
          </h3>
          <ul className="space-y-1.5 text-sm leading-relaxed text-amber-900/90 dark:text-amber-200/90">
            {result.warnings.map((warning) => (
              <li key={warning.id} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                />
                <span>{warning.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.points.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No structured points were returned for this request.
        </p>
      ) : (
        <ul className="space-y-3">
          {result.points.map((point) => {
            const labelMeta = LABEL_META[point.label];
            const priorityMeta = PRIORITY_META[point.priority];

            return (
              <li
                key={point.id}
                className="space-y-2.5 rounded-xl border border-zinc-200/90 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-950/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${labelMeta.badgeClass}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${labelMeta.dotClass}`}
                      />
                      {labelMeta.text}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-xs font-medium text-zinc-700 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700">
                      {CATEGORY_LABEL[point.category]}
                    </span>
                  </div>
                  <span className={`text-xs font-medium ${priorityMeta.className}`}>
                    {priorityMeta.text}
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
                  {point.statement}
                </p>

                {point.quote && (
                  <blockquote className="border-l-2 border-zinc-300 pl-3 text-xs italic text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
                    “{point.quote}”
                  </blockquote>
                )}

                {point.question && (
                  <p className="rounded-lg bg-white px-3 py-2 text-xs leading-relaxed text-zinc-700 ring-1 ring-inset ring-zinc-200/80 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Ask:{" "}
                    </span>
                    {point.question}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
