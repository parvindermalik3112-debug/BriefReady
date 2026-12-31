"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BRIEF_SECTIONS,
  TO_BE_CONFIRMED,
  createChecklistItemId,
  formatBriefForCopy,
  formatQuestionsForCopy,
  getSortedQuestions,
  type BriefSections,
  type ChecklistItem,
} from "@/lib/draft";
import type { Point, PointCategory, PointPriority } from "@/lib/types";
import {
  CATEGORY_LABEL,
  LABEL_META,
  LabelIcon,
} from "@/components/AnalysisResults";

const PRIORITY_BADGE: Record<PointPriority, { text: string; className: string }> =
  {
    high: {
      text: "High",
      className:
        "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70",
    },
    medium: {
      text: "Medium",
      className:
        "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70",
    },
    low: {
      text: "Low",
      className:
        "bg-zinc-100 text-zinc-700 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700",
    },
  };

function CopyIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="7" y="7" width="9.5" height="9.5" rx="1.75" />
      <path d="M5 12.5h-.75A1.75 1.75 0 0 1 2.5 10.75V4.25A1.75 1.75 0 0 1 4.25 2.5h6.5a1.75 1.75 0 0 1 1.75 1.75V5" />
    </svg>
  );
}

function CheckIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M4.5 10.5 8 14l7.5-8" />
    </svg>
  );
}

type CopyTarget = "brief" | "questions";

interface DraftWorkspaceProps {
  points: Point[];
  briefSections: BriefSections;
  checklist: ChecklistItem[];
  saveStatus: "idle" | "saved" | "error";
  onChangeBriefSection: (category: PointCategory, value: string) => void;
  onChangeChecklist: (next: ChecklistItem[]) => void;
}

export function DraftWorkspace({
  points,
  briefSections,
  checklist,
  saveStatus,
  onChangeBriefSection,
  onChangeChecklist,
}: DraftWorkspaceProps) {
  const [newItemText, setNewItemText] = useState("");
  const [newItemCategory, setNewItemCategory] =
    useState<PointCategory>("deliverable");
  const [copyFeedback, setCopyFeedback] = useState<{
    target: CopyTarget;
    status: "copied" | "error";
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const confirmedCategories = useMemo(() => {
    const set = new Set<PointCategory>();
    for (const point of points) {
      if (point.label === "confirmed") {
        set.add(point.category);
      }
    }
    return set;
  }, [points]);

  const sortedQuestions = useMemo(() => getSortedQuestions(points), [points]);

  async function handleCopy(target: CopyTarget, text: string) {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard ||
        typeof navigator.clipboard.writeText !== "function"
      ) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(text);
      setCopyFeedback({ target, status: "copied" });
    } catch {
      setCopyFeedback({ target, status: "error" });
    }

    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(null);
      copyTimerRef.current = null;
    }, 2500);
  }

  function handleToggleItem(id: string) {
    onChangeChecklist(
      checklist.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      )
    );
  }

  function handleEditItemText(id: string, text: string) {
    onChangeChecklist(
      checklist.map((item) =>
        item.id === id
          ? {
              ...item,
              text,
              ...(item.isCustom ? {} : { edited: true }),
            }
          : item
      )
    );
  }

  function handleRemoveItem(id: string) {
    onChangeChecklist(checklist.filter((item) => item.id !== id));
  }

  function handleAddChecklistItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;

    onChangeChecklist([
      ...checklist,
      {
        id: createChecklistItemId(),
        category: newItemCategory,
        text: trimmed,
        checked: false,
        isCustom: true,
      },
    ]);
    setNewItemText("");
  }

  const completedCount = checklist.filter((item) => item.checked).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="editable-brief-heading"
          className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-zinc-800">
            <div className="space-y-1">
              <h2
                id="editable-brief-heading"
                className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
              >
                Editable brief
              </h2>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                Pre-filled only from confirmed points. Every other section reads{" "}
                “{TO_BE_CONFIRMED}”.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleCopy(
                  "brief",
                  formatBriefForCopy(briefSections, checklist)
                )
              }
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
            >
              {copyFeedback?.target === "brief" &&
              copyFeedback.status === "copied" ? (
                <CheckIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {copyFeedback?.target === "brief" &&
                copyFeedback.status === "copied"
                  ? "Copied brief"
                  : "Copy brief"}
              </span>
            </button>
          </div>

          {copyFeedback?.target === "brief" && (
            <p
              role="status"
              aria-live="polite"
              className={`text-xs font-medium ${
                copyFeedback.status === "copied"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-700 dark:text-rose-400"
              }`}
            >
              {copyFeedback.status === "copied"
                ? "Brief and checklist copied to clipboard."
                : "Could not copy automatically. Please select the text and copy manually."}
            </p>
          )}

          <div className="space-y-4">
            {BRIEF_SECTIONS.map(({ category, heading }) => {
              const inputId = `brief-section-${category}`;
              const value = briefSections[category];
              const isConfirmed = confirmedCategories.has(category);
              const lineCount = Math.max(2, value.split("\n").length);

              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={inputId}
                      className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
                    >
                      {heading}
                    </label>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                        isConfirmed
                          ? LABEL_META.confirmed.badgeClass
                          : value.trim().length > 0 &&
                              value.trim() !== TO_BE_CONFIRMED
                            ? "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70"
                            : "bg-zinc-100 text-zinc-600 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700"
                      }`}
                    >
                      {isConfirmed && (
                        <LabelIcon
                          label="confirmed"
                          className="h-3 w-3 shrink-0"
                        />
                      )}
                      <span>
                        {isConfirmed
                          ? "From confirmed"
                          : value.trim().length > 0 &&
                              value.trim() !== TO_BE_CONFIRMED
                            ? "Edited"
                            : TO_BE_CONFIRMED}
                      </span>
                    </span>
                  </div>
                  <textarea
                    id={inputId}
                    rows={lineCount}
                    value={value}
                    onChange={(event) =>
                      onChangeBriefSection(category, event.target.value)
                    }
                    className="block w-full resize-y rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm leading-relaxed text-zinc-900 transition-colors focus-visible:border-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus-visible:border-zinc-100 dark:focus-visible:outline-zinc-100"
                  />
                </div>
              );
            })}
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <section
            aria-labelledby="editable-checklist-heading"
            className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-4 dark:border-zinc-800">
              <div className="space-y-1">
                <h2
                  id="editable-checklist-heading"
                  className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
                >
                  Editable checklist
                </h2>
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Built only from confirmed points. Edit, tick off, or add items
                  as decisions come in.
                </p>
              </div>
              {checklist.length > 0 && (
                <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                  {completedCount} / {checklist.length} done
                </span>
              )}
            </div>

            <div className="space-y-3">
              {BRIEF_SECTIONS.map(({ category, heading }) => {
                const items = checklist.filter(
                  (item) => item.category === category
                );

                return (
                  <div
                    key={category}
                    className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3 dark:border-zinc-800 dark:bg-zinc-950/40"
                  >
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
                      {heading}
                    </h3>

                    {items.length === 0 ? (
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        {TO_BE_CONFIRMED}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {items.map((item) => {
                          const checkboxId = `checklist-done-${item.id}`;
                          const textId = `checklist-text-${item.id}`;

                          return (
                            <li
                              key={item.id}
                              className="flex items-start gap-2.5"
                            >
                              <input
                                id={checkboxId}
                                type="checkbox"
                                checked={item.checked}
                                onChange={() => handleToggleItem(item.id)}
                                aria-label={`Mark "${item.text}" as done`}
                                className="mt-2 h-4 w-4 shrink-0 rounded border-zinc-300 accent-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-600 dark:accent-zinc-100 dark:focus-visible:outline-zinc-100"
                              />
                              <label htmlFor={textId} className="sr-only">
                                Checklist item for {heading}
                              </label>
                              <input
                                id={textId}
                                type="text"
                                value={item.text}
                                onChange={(event) =>
                                  handleEditItemText(
                                    item.id,
                                    event.target.value
                                  )
                                }
                                className={`min-h-9 w-full min-w-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm transition-colors focus-visible:border-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-visible:border-zinc-100 dark:focus-visible:outline-zinc-100 ${
                                  item.checked
                                    ? "text-zinc-500 line-through dark:text-zinc-500"
                                    : "text-zinc-900 dark:text-zinc-100"
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(item.id)}
                                aria-label={`Remove checklist item "${item.text}"`}
                                className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-2 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100"
                              >
                                Remove
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddChecklistItem}
              className="flex flex-col gap-2 border-t border-zinc-100 pt-3 sm:flex-row dark:border-zinc-800"
            >
              <label htmlFor="new-checklist-category" className="sr-only">
                Checklist section
              </label>
              <select
                id="new-checklist-category"
                value={newItemCategory}
                onChange={(event) =>
                  setNewItemCategory(event.target.value as PointCategory)
                }
                className="min-h-10 rounded-xl border border-zinc-300 bg-white px-2.5 text-xs font-medium text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus-visible:outline-zinc-100"
              >
                {BRIEF_SECTIONS.map(({ category, heading }) => (
                  <option key={category} value={category}>
                    {heading}
                  </option>
                ))}
              </select>
              <label htmlFor="new-checklist-item" className="sr-only">
                Add a checklist item
              </label>
              <input
                id="new-checklist-item"
                type="text"
                value={newItemText}
                onChange={(event) => setNewItemText(event.target.value)}
                placeholder="Add a checklist item..."
                className="min-h-10 min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:outline-zinc-100"
              />
              <button
                type="submit"
                disabled={newItemText.trim().length === 0}
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:outline-zinc-100 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
              >
                Add item
              </button>
            </form>
          </section>

          <section
            aria-labelledby="questions-list-heading"
            className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-zinc-800">
              <div className="space-y-1">
                <h2
                  id="questions-list-heading"
                  className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
                >
                  Questions for the client
                </h2>
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Sorted by priority (High, Medium, Low).
                </p>
              </div>
              <button
                type="button"
                disabled={sortedQuestions.length === 0}
                onClick={() =>
                  void handleCopy(
                    "questions",
                    formatQuestionsForCopy(sortedQuestions)
                  )
                }
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
              >
                {copyFeedback?.target === "questions" &&
                copyFeedback.status === "copied" ? (
                  <CheckIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <CopyIcon className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {copyFeedback?.target === "questions" &&
                  copyFeedback.status === "copied"
                    ? "Copied questions"
                    : "Copy questions"}
                </span>
              </button>
            </div>

            {copyFeedback?.target === "questions" && (
              <p
                role="status"
                aria-live="polite"
                className={`text-xs font-medium ${
                  copyFeedback.status === "copied"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-700 dark:text-rose-400"
                }`}
              >
                {copyFeedback.status === "copied"
                  ? "Questions copied to clipboard."
                  : "Could not copy automatically. Please select the text and copy manually."}
              </p>
            )}

            {sortedQuestions.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No open questions flagged for this request.
              </p>
            ) : (
              <ol className="space-y-3">
                {sortedQuestions.map((point, index) => {
                  const priorityMeta = PRIORITY_BADGE[point.priority];
                  const labelMeta = LABEL_META[point.label];

                  return (
                    <li
                      key={point.id}
                      className="space-y-2 rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-zinc-500 tabular-nums dark:text-zinc-400">
                          {index + 1}.
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${priorityMeta.className}`}
                        >
                          {priorityMeta.text} priority
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${labelMeta.badgeClass}`}
                        >
                          <LabelIcon
                            label={point.label}
                            className="h-3 w-3 shrink-0"
                          />
                          <span>{labelMeta.text}</span>
                        </span>
                        <span className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700">
                          {CATEGORY_LABEL[point.category]}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
                        {point.question}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>

      {saveStatus !== "idle" && (
        <p
          role={saveStatus === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`text-right text-xs ${
            saveStatus === "error"
              ? "font-medium text-rose-700 dark:text-rose-400"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          {saveStatus === "saved"
            ? "Draft saved locally in this browser."
            : "Could not save draft to local storage."}
        </p>
      )}
    </div>
  );
}
