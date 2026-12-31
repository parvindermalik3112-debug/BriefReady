"use client";

import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  TO_BE_CONFIRMED,
  getBriefConflicts,
  getChecklistConflicts,
  type BriefSections,
  type ChecklistItem,
  type ConflictChoice,
  type PendingUpdate,
} from "@/lib/draft";
import type { Change, ChangeType, Point, PointCategory, PointPriority } from "@/lib/types";
import {
  CATEGORY_LABEL,
  LABEL_META,
  LabelIcon,
} from "@/components/AnalysisResults";

const MAX_REPLY_CHARS = 4000;

const CHANGE_META: Record<
  ChangeType,
  { text: string; badgeClass: string; cardClass: string }
> = {
  added: {
    text: "Added",
    badgeClass:
      "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70",
    cardClass:
      "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/70 dark:bg-emerald-950/20",
  },
  updated: {
    text: "Updated",
    badgeClass:
      "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70",
    cardClass:
      "border-sky-200 bg-sky-50/40 dark:border-sky-900/70 dark:bg-sky-950/20",
  },
  removed: {
    text: "Removed",
    badgeClass:
      "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70",
    cardClass:
      "border-rose-200 bg-rose-50/40 dark:border-rose-900/70 dark:bg-rose-950/20",
  },
};

const PRIORITY_TEXT: Record<PointPriority, string> = {
  high: "High priority",
  medium: "Medium priority",
  low: "Low priority",
};

function ChangeIcon({
  type,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  type: ChangeType;
  className?: string;
}) {
  if (type === "added") {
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
        <path d="M10 6.75v6.5M6.75 10h6.5" />
      </svg>
    );
  }

  if (type === "updated") {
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
        <path d="M15.75 8.5A6 6 0 0 0 5.3 5.8L4 7" />
        <path d="M4 3.75V7h3.25" />
        <path d="M4.25 11.5A6 6 0 0 0 14.7 14.2L16 13" />
        <path d="M16 16.25V13h-3.25" />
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
      <circle cx="10" cy="10" r="7.25" />
      <path d="M6.75 10h6.5" />
    </svg>
  );
}

function PointSnapshotCard({
  heading,
  point,
}: {
  heading: string;
  point: Point;
}) {
  const labelMeta = LABEL_META[point.label];

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        {heading}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${labelMeta.badgeClass}`}
        >
          <LabelIcon label={point.label} className="h-3 w-3 shrink-0" />
          <span>{labelMeta.text}</span>
        </span>
        <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          {CATEGORY_LABEL[point.category]}
        </span>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {PRIORITY_TEXT[point.priority]}
        </span>
        {point.source && (
          <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {point.source === "reply" ? "From reply" : "From request"}
          </span>
        )}
      </div>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
        {point.statement}
      </p>
      {point.quote && (
        <p className="border-l-2 border-zinc-300 pl-2.5 text-xs italic whitespace-pre-wrap break-words text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          “{point.quote}”
        </p>
      )}
      {point.question && (
        <p className="rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs leading-relaxed whitespace-pre-wrap break-words text-zinc-700 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            Ask:{" "}
          </span>
          {point.question}
        </p>
      )}
    </div>
  );
}

interface ClientReplyUpdateProps {
  replyText: string;
  isUpdating: boolean;
  updateError: string | null;
  pendingUpdate: PendingUpdate | null;
  lastAppliedNotice: string | null;
  briefSections: BriefSections;
  manualBriefCategories: PointCategory[];
  checklist: ChecklistItem[];
  onChangeReplyText: (value: string) => void;
  onSubmitReply: () => void;
  onAcceptUpdate: (resolutions: {
    briefResolutions: Partial<Record<PointCategory, ConflictChoice>>;
    checklistResolutions: Partial<Record<string, ConflictChoice>>;
  }) => void;
  onRejectUpdate: () => void;
}

export function ClientReplyUpdate({
  replyText,
  isUpdating,
  updateError,
  pendingUpdate,
  lastAppliedNotice,
  briefSections,
  manualBriefCategories,
  checklist,
  onChangeReplyText,
  onSubmitReply,
  onAcceptUpdate,
  onRejectUpdate,
}: ClientReplyUpdateProps) {
  const [briefResolutions, setBriefResolutions] = useState<
    Partial<Record<PointCategory, ConflictChoice>>
  >({});
  const [checklistResolutions, setChecklistResolutions] = useState<
    Partial<Record<string, ConflictChoice>>
  >({});
  const formRef = useRef<HTMLFormElement>(null);

  const groupedChanges = useMemo(() => {
    const groups: Record<ChangeType, Change[]> = {
      added: [],
      updated: [],
      removed: [],
    };
    if (!pendingUpdate) return groups;
    for (const change of pendingUpdate.changes) {
      groups[change.type].push(change);
    }
    return groups;
  }, [pendingUpdate]);

  const briefConflicts = useMemo(
    () =>
      pendingUpdate
        ? getBriefConflicts(
            briefSections,
            manualBriefCategories,
            pendingUpdate.points
          )
        : [],
    [pendingUpdate, briefSections, manualBriefCategories]
  );

  const checklistConflicts = useMemo(
    () =>
      pendingUpdate
        ? getChecklistConflicts(checklist, pendingUpdate.points)
        : [],
    [pendingUpdate, checklist]
  );

  const charCount = replyText.length;
  const isNearLimit = charCount >= MAX_REPLY_CHARS - 400;
  const isAtLimit = charCount >= MAX_REPLY_CHARS;
  const canSubmit = replyText.trim().length > 0 && !isUpdating;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBriefResolutions({});
    setChecklistResolutions({});
    onSubmitReply();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (formRef.current) {
        formRef.current.requestSubmit();
      } else {
        onSubmitReply();
      }
    }
  }

  function handleAccept() {
    onAcceptUpdate({
      briefResolutions,
      checklistResolutions,
    });
    setBriefResolutions({});
    setChecklistResolutions({});
  }

  function handleReject() {
    setBriefResolutions({});
    setChecklistResolutions({});
    onRejectUpdate();
  }

  const totalConflicts = briefConflicts.length + checklistConflicts.length;

  return (
    <section
      aria-labelledby="client-reply-heading"
      className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="space-y-1">
        <h2
          id="client-reply-heading"
          className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
        >
          Paste client reply
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Check what changed before updating your brief. Nothing updates until
          you accept the changes.
        </p>
      </div>

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        aria-busy={isUpdating}
        className="space-y-3"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="client-reply"
              className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
            >
              Client reply
            </label>
            {charCount > 0 && (
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => onChangeReplyText("")}
                className="inline-flex min-h-8 items-center rounded-md px-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100"
              >
                Clear
              </button>
            )}
          </div>
          <textarea
            id="client-reply"
            name="reply"
            value={replyText}
            onChange={(event) => onChangeReplyText(event.target.value)}
            onKeyDown={handleKeyDown}
            readOnly={isUpdating}
            maxLength={MAX_REPLY_CHARS}
            rows={5}
            placeholder="Paste the client's follow-up email or answers here..."
            aria-describedby="reply-char-count reply-privacy-note"
            aria-keyshortcuts="Control+Enter Meta+Enter"
            className="block w-full resize-y rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-base leading-relaxed text-zinc-900 placeholder:text-zinc-400 transition-colors focus-visible:border-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 read-only:bg-zinc-50 read-only:text-zinc-700 sm:text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:border-zinc-100 dark:focus-visible:outline-zinc-100 dark:read-only:bg-zinc-900/70 dark:read-only:text-zinc-300"
          />
          <div className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:justify-between">
            <span
              id="reply-privacy-note"
              className="text-zinc-500 dark:text-zinc-400"
            >
              Sent to Google Gemini along with the original request. Do not
              paste personal or confidential details.
            </span>
            <span
              id="reply-char-count"
              className={`self-end tabular-nums sm:self-auto ${
                isAtLimit
                  ? "font-medium text-rose-600 dark:text-rose-400"
                  : isNearLimit
                    ? "font-medium text-amber-700 dark:text-amber-400"
                    : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              {charCount} / {MAX_REPLY_CHARS}
            </span>
          </div>
        </div>

        {updateError && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <p className="leading-relaxed">
              {updateError} Your reply text has been kept above.
            </p>
            {replyText.trim().length > 0 && (
              <button
                type="button"
                onClick={onSubmitReply}
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-rose-300 bg-white px-3 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900/60 dark:focus-visible:outline-rose-300"
              >
                Try again
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          {isUpdating && (
            <p
              role="status"
              aria-live="polite"
              className="text-sm text-zinc-600 sm:mr-auto dark:text-zinc-400"
            >
              Checking reply for changes… Your reply text is kept above.
            </p>
          )}
          <button
            type="submit"
            disabled={!canSubmit}
            aria-busy={isUpdating}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 sm:w-auto dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:outline-zinc-100 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
          >
            {isUpdating && (
              <svg
                aria-hidden="true"
                className="h-4 w-4 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z"
                />
              </svg>
            )}
            <span>{isUpdating ? "Checking reply…" : "Check updates"}</span>
          </button>
        </div>
      </form>

      {lastAppliedNotice && !pendingUpdate && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {lastAppliedNotice}
        </p>
      )}

      {pendingUpdate && (
        <div
          aria-labelledby="proposed-changes-heading"
          className="space-y-5 border-t border-zinc-200 pt-5 dark:border-zinc-800"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h3
                id="proposed-changes-heading"
                className="text-base font-semibold text-zinc-900 dark:text-zinc-50"
              >
                Review proposed changes
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Your brief and checklist have not been updated yet. Review each
                change before accepting.
              </p>
            </div>
            <dl className="flex flex-wrap items-center gap-2 text-xs font-medium">
              {(["added", "updated", "removed"] as const).map((type) => {
                const meta = CHANGE_META[type];
                return (
                  <div
                    key={type}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ring-1 ring-inset ${meta.badgeClass}`}
                  >
                    <ChangeIcon type={type} className="h-3.5 w-3.5 shrink-0" />
                    <dt>{meta.text}</dt>
                    <dd className="tabular-nums">
                      {groupedChanges[type].length}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>

          {pendingUpdate.warnings.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                Warnings after this reply ({pendingUpdate.warnings.length})
              </p>
              <ul className="space-y-1 leading-relaxed">
                {pendingUpdate.warnings.map((warning) => (
                  <li key={warning.id} className="space-y-0.5">
                    <p className="whitespace-pre-wrap break-words">
                      {warning.message}
                    </p>
                    {warning.quotes && warning.quotes.length > 0 && (
                      <p className="italic text-amber-900/80 dark:text-amber-200/80">
                        Quotes:{" "}
                        {warning.quotes.map((q) => `“${q}”`).join(" vs. ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pendingUpdate.changes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 px-4 py-3 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
              No point-level changes were detected in this reply. You can still
              accept to attach the reply and warnings, or reject to dismiss.
            </p>
          ) : (
            <div className="space-y-4">
              {(["added", "updated", "removed"] as const).map((type) => {
                const items = groupedChanges[type];
                if (items.length === 0) return null;
                const meta = CHANGE_META[type];

                return (
                  <section
                    key={type}
                    aria-labelledby={`changes-group-${type}`}
                    className="space-y-2.5"
                  >
                    <h4
                      id={`changes-group-${type}`}
                      className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                    >
                      <ChangeIcon type={type} className="h-4 w-4 shrink-0" />
                      <span>
                        {meta.text} ({items.length})
                      </span>
                    </h4>
                    <ul className="space-y-3">
                      {items.map((change) => (
                        <li
                          key={`${change.type}-${change.pointId}`}
                          className={`space-y-2 rounded-xl border p-3.5 ${meta.cardClass}`}
                        >
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${meta.badgeClass}`}
                          >
                            <ChangeIcon
                              type={change.type}
                              className="h-3 w-3 shrink-0"
                            />
                            <span>{meta.text}</span>
                          </span>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {change.before ? (
                              <PointSnapshotCard
                                heading="Before"
                                point={change.before}
                              />
                            ) : (
                              <div className="flex items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 p-3 text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950/40 dark:text-zinc-400">
                                Before: Not present
                              </div>
                            )}

                            {change.after ? (
                              <PointSnapshotCard
                                heading="After"
                                point={change.after}
                              />
                            ) : (
                              <div className="flex items-center justify-center rounded-xl border border-dashed border-rose-300 bg-white/60 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-zinc-950/40 dark:text-rose-300">
                                After: Removed from brief
                              </div>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}

          {totalConflicts > 0 && (
            <section
              aria-labelledby="manual-conflicts-heading"
              className="space-y-4 rounded-xl border border-amber-300 bg-amber-50/75 p-4 dark:border-amber-800 dark:bg-amber-950/35"
            >
              <div className="space-y-1">
                <h4
                  id="manual-conflicts-heading"
                  className="text-sm font-semibold text-amber-950 dark:text-amber-100"
                >
                  Manually edited fields ({totalConflicts})
                </h4>
                <p className="text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                  These fields were edited manually and differ from the proposed
                  update. Both versions are shown below—your edited version is
                  kept by default unless you choose the proposed update.
                </p>
              </div>

              {briefConflicts.map((conflict) => {
                const choice: ConflictChoice =
                  briefResolutions[conflict.category] ?? "keep_mine";
                const radioName = `conflict-brief-${conflict.category}`;

                return (
                  <fieldset
                    key={conflict.category}
                    className="space-y-2.5 rounded-xl border border-amber-200 bg-white p-3.5 dark:border-amber-900/70 dark:bg-zinc-950"
                  >
                    <legend className="px-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Brief section: {conflict.heading}
                    </legend>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label
                        className={`flex cursor-pointer flex-col gap-2 rounded-xl border p-3 text-xs transition-colors ${
                          choice === "keep_mine"
                            ? "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900/20 dark:border-zinc-100 dark:bg-zinc-900 dark:ring-zinc-100/20"
                            : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                        }`}
                      >
                        <span className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                          <input
                            type="radio"
                            name={radioName}
                            value="keep_mine"
                            checked={choice === "keep_mine"}
                            onChange={() =>
                              setBriefResolutions((prev) => ({
                                ...prev,
                                [conflict.category]: "keep_mine",
                              }))
                            }
                            className="accent-zinc-900 dark:accent-zinc-100"
                          />
                          <span>Keep your edited version</span>
                        </span>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                          {conflict.currentValue.trim() || TO_BE_CONFIRMED}
                        </p>
                      </label>

                      <label
                        className={`flex cursor-pointer flex-col gap-2 rounded-xl border p-3 text-xs transition-colors ${
                          choice === "use_proposed"
                            ? "border-sky-600 bg-sky-50/50 ring-1 ring-sky-600/20 dark:border-sky-400 dark:bg-sky-950/30 dark:ring-sky-400/20"
                            : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                        }`}
                      >
                        <span className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                          <input
                            type="radio"
                            name={radioName}
                            value="use_proposed"
                            checked={choice === "use_proposed"}
                            onChange={() =>
                              setBriefResolutions((prev) => ({
                                ...prev,
                                [conflict.category]: "use_proposed",
                              }))
                            }
                            className="accent-sky-600 dark:accent-sky-400"
                          />
                          <span>Use proposed update</span>
                        </span>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                          {conflict.proposedValue}
                        </p>
                      </label>
                    </div>
                  </fieldset>
                );
              })}

              {checklistConflicts.map((conflict) => {
                const choice: ConflictChoice =
                  checklistResolutions[conflict.id] ?? "keep_mine";
                const radioName = `conflict-checklist-${conflict.id}`;

                return (
                  <fieldset
                    key={conflict.id}
                    className="space-y-2.5 rounded-xl border border-amber-200 bg-white p-3.5 dark:border-amber-900/70 dark:bg-zinc-950"
                  >
                    <legend className="px-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Checklist item ({conflict.heading})
                    </legend>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label
                        className={`flex cursor-pointer flex-col gap-2 rounded-xl border p-3 text-xs transition-colors ${
                          choice === "keep_mine"
                            ? "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900/20 dark:border-zinc-100 dark:bg-zinc-900 dark:ring-zinc-100/20"
                            : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                        }`}
                      >
                        <span className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                          <input
                            type="radio"
                            name={radioName}
                            value="keep_mine"
                            checked={choice === "keep_mine"}
                            onChange={() =>
                              setChecklistResolutions((prev) => ({
                                ...prev,
                                [conflict.id]: "keep_mine",
                              }))
                            }
                            className="accent-zinc-900 dark:accent-zinc-100"
                          />
                          <span>Keep your edited item</span>
                        </span>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                          {conflict.currentItem.text}
                        </p>
                      </label>

                      <label
                        className={`flex cursor-pointer flex-col gap-2 rounded-xl border p-3 text-xs transition-colors ${
                          choice === "use_proposed"
                            ? "border-sky-600 bg-sky-50/50 ring-1 ring-sky-600/20 dark:border-sky-400 dark:bg-sky-950/30 dark:ring-sky-400/20"
                            : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                        }`}
                      >
                        <span className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                          <input
                            type="radio"
                            name={radioName}
                            value="use_proposed"
                            checked={choice === "use_proposed"}
                            onChange={() =>
                              setChecklistResolutions((prev) => ({
                                ...prev,
                                [conflict.id]: "use_proposed",
                              }))
                            }
                            className="accent-sky-600 dark:accent-sky-400"
                          />
                          <span>
                            {conflict.proposedText !== null
                              ? "Use proposed update"
                              : "Remove this item"}
                          </span>
                        </span>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                          {conflict.proposedText ??
                            "This item is no longer confirmed after the reply."}
                        </p>
                      </label>
                    </div>
                  </fieldset>
                );
              })}
            </section>
          )}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={handleReject}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-zinc-300 bg-white px-5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 sm:w-auto dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
            >
              Reject changes
            </button>
            <button
              type="button"
              onClick={handleAccept}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-zinc-900 px-5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 sm:w-auto dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:outline-zinc-100"
            >
              Accept changes
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
