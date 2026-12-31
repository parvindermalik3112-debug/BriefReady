"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { z } from "zod";
import {
  QuoteSpanSchema,
  applyAcceptedUpdate,
  buildInitialBriefSections,
  buildInitialChecklist,
  clearDraft,
  createEmptyBriefSections,
  loadDraft,
  saveDraft,
  type BriefSections,
  type ChecklistItem,
  type ConflictChoice,
  type PendingUpdate,
} from "@/lib/draft";
import { MOCK_ANALYZE_RESULT, MOCK_REQUEST_TEXT } from "@/lib/mock";
import {
  AnalyzeResultSchema,
  ChangeSchema,
  type AnalyzeResult,
  type Point,
  type PointCategory,
} from "@/lib/types";
import {
  verifyQuotes,
  verifyQuotesAgainstSources,
  type QuoteSpan,
} from "@/lib/verifyQuotes";
import { AnalysisResults } from "@/components/AnalysisResults";
import { ClientReplyUpdate } from "@/components/ClientReplyUpdate";
import { DraftWorkspace } from "@/components/DraftWorkspace";

const AnalyzeResponseSchema = AnalyzeResultSchema.extend({
  spans: z.record(z.string(), QuoteSpanSchema.nullable()).optional(),
});

const UpdateResponseSchema = AnalyzeResultSchema.extend({
  changes: z.array(ChangeSchema),
  spans: z.record(z.string(), QuoteSpanSchema.nullable()).optional(),
});

interface AnalysisState {
  sourceText: string;
  replyText?: string;
  result: AnalyzeResult;
  spans: Record<string, QuoteSpan | null>;
  isSample?: boolean;
}

export const MAX_REQUEST_CHARS = 4000;

export const PRIVACY_NOTICE =
  "Your text is sent to Google Gemini. On the free tier Google may use it to improve its products and human reviewers may read it. Do not paste personal or confidential details.";

interface SampleRequest {
  id: string;
  label: string;
  summary: string;
  text: string;
}

const SAMPLE_REQUESTS: readonly SampleRequest[] = [
  {
    id: "bakery-website",
    label: "Bakery website redesign",
    summary: "Menu, two shop locations, vague timeline",
    text: "We want to refresh our neighbourhood bakery's website before the autumn rush. It needs to look warm and modern, work well on phones, and let people see our weekly menu and find our two shops. Maybe we'll add cake pre-orders later. Let's aim to launch soon—we'll send some photos when we get a chance.",
  },
  {
    id: "dog-walking-app",
    label: "Dog-walking app MVP",
    summary: "Bookings, chat, payments, unclear platform",
    text: "Looking to build a simple app for a local dog-walking collective. Walkers need to post availability and owners should be able to book walks, chat briefly, and pay online. Would love a first version ready by the end of next quarter. Not sure yet whether we need both iOS and Android or just a web app first.",
  },
  {
    id: "conference-brand-kit",
    label: "Conference brand kit",
    summary: "Logo, pitch deck, banners, missing copy",
    text: "Our small consulting studio is speaking at a trade event in six weeks and needs a sharper visual identity before then. Specifically a refreshed logo, a 12-slide pitch deck template, and a few LinkedIn banners. Keep it clean and trustworthy rather than flashy. We haven't finalised our tagline or colour palette yet.",
  },
];

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function buildSavedSampleState(): AnalysisState {
  const verified = verifyQuotes(MOCK_ANALYZE_RESULT.points, MOCK_REQUEST_TEXT);
  return {
    sourceText: MOCK_REQUEST_TEXT,
    result: {
      points: verified.points,
      warnings: MOCK_ANALYZE_RESULT.warnings,
    },
    spans: verified.spans,
    isSample: true,
  };
}

async function requestAnalysis(
  sourceText: string,
  signal?: AbortSignal
): Promise<AnalysisState> {
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ request: sourceText }),
    signal,
  });

  if (!response.ok) {
    let message = `Could not analyse your request (error ${response.status}). Please try again.`;
    try {
      const payload: unknown = await response.json();
      if (
        payload &&
        typeof payload === "object" &&
        "error" in payload &&
        typeof payload.error === "string" &&
        payload.error.trim().length > 0
      ) {
        message = payload.error.trim();
      }
    } catch {
      // Keep the fallback message when the response body is not JSON.
    }
    throw new Error(message);
  }

  const data: unknown = await response.json();
  const parsed = AnalyzeResponseSchema.parse(data);

  if (parsed.spans) {
    return {
      sourceText,
      result: {
        points: parsed.points,
        warnings: parsed.warnings,
      },
      spans: parsed.spans,
      isSample: false,
    };
  }

  const verified = verifyQuotes(parsed.points, sourceText);
  return {
    sourceText,
    result: {
      points: verified.points,
      warnings: parsed.warnings,
    },
    spans: verified.spans,
    isSample: false,
  };
}

async function requestBriefUpdate(
  params: {
    request: string;
    reply: string;
    previousPoints: Point[];
  },
  signal?: AbortSignal
): Promise<PendingUpdate> {
  const response = await fetch("/api/update", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params),
    signal,
  });

  if (!response.ok) {
    let message = `Could not check the client reply (error ${response.status}). Please try again.`;
    try {
      const payload: unknown = await response.json();
      if (
        payload &&
        typeof payload === "object" &&
        "error" in payload &&
        typeof payload.error === "string" &&
        payload.error.trim().length > 0
      ) {
        message = payload.error.trim();
      }
    } catch {
      // Keep the fallback message when the response body is not JSON.
    }
    throw new Error(message);
  }

  const data: unknown = await response.json();
  const parsed = UpdateResponseSchema.parse(data);

  const spans =
    parsed.spans ??
    verifyQuotesAgainstSources(parsed.points, {
      request: params.request,
      reply: params.reply,
    }).spans;

  return {
    replyText: params.reply,
    points: parsed.points,
    warnings: parsed.warnings,
    changes: parsed.changes,
    spans,
  };
}

export function HomePage() {
  const [request, setRequest] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisState | null>(null);
  const [briefSections, setBriefSections] = useState<BriefSections>(
    createEmptyBriefSections
  );
  const [manualBriefCategories, setManualBriefCategories] = useState<
    PointCategory[]
  >([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [replyDraft, setReplyDraft] = useState("");
  const [isUpdatingReply, setIsUpdatingReply] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<PendingUpdate | null>(
    null
  );
  const [lastAppliedNotice, setLastAppliedNotice] = useState<string | null>(
    null
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">(
    "idle"
  );

  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const updateAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadDraft();
      if (saved) {
        setRequest(saved.request.slice(0, MAX_REQUEST_CHARS));
        setAnalysis(saved.analysis);
        setBriefSections(saved.briefSections);
        setManualBriefCategories(saved.manualBriefCategories ?? []);
        setChecklist(saved.checklist);
        setReplyDraft(saved.replyDraft ?? "");
        setPendingUpdate(saved.pendingUpdate ?? null);
        setSaveStatus("saved");
      }
      setIsHydrated(true);
    });
    return () => {
      cancelled = true;
      abortControllerRef.current?.abort();
      updateAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    const hasContent =
      request.length > 0 ||
      analysis !== null ||
      checklist.length > 0 ||
      replyDraft.length > 0 ||
      pendingUpdate !== null;
    if (!hasContent) {
      clearDraft();
      return;
    }

    const ok = saveDraft({
      version: 1,
      request,
      analysis,
      briefSections,
      manualBriefCategories,
      checklist,
      replyDraft,
      pendingUpdate,
    });
    queueMicrotask(() => {
      if (!cancelled) {
        setSaveStatus(ok ? "saved" : "error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    isHydrated,
    request,
    analysis,
    briefSections,
    manualBriefCategories,
    checklist,
    replyDraft,
    pendingUpdate,
  ]);

  const charCount = request.length;
  const isNearLimit = charCount >= MAX_REQUEST_CHARS - 400;
  const isAtLimit = charCount >= MAX_REQUEST_CHARS;
  const trimmedRequest = request.trim();
  const canSubmit = trimmedRequest.length > 0 && !isLoading;

  const describedByIds = [
    "request-char-count",
    "privacy-notice",
    ...(error ? ["request-error"] : []),
  ].join(" ");

  async function runAnalysis() {
    if (isLoading) return;

    if (trimmedRequest.length === 0) {
      setError("Paste a client request or choose one of the samples first.");
      textareaRef.current?.focus();
      return;
    }

    if (request.length > MAX_REQUEST_CHARS) {
      setError(
        `Please shorten your request to ${MAX_REQUEST_CHARS} characters or fewer.`
      );
      textareaRef.current?.focus();
      return;
    }

    abortControllerRef.current?.abort();
    updateAbortRef.current?.abort();
    updateAbortRef.current = null;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setIsUpdatingReply(false);
    setError(null);
    setUpdateError(null);
    setPendingUpdate(null);
    setLastAppliedNotice(null);
    setAnalysis(null);

    try {
      const data = await requestAnalysis(request, controller.signal);
      if (!controller.signal.aborted) {
        setAnalysis(data);
        setBriefSections(buildInitialBriefSections(data.result.points));
        setManualBriefCategories([]);
        setChecklist(buildInitialChecklist(data.result.points));
      }
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : "Something went wrong while analysing your request. Please try again.";
      setError(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAnalysis();
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (formRef.current) {
        formRef.current.requestSubmit();
      } else {
        void runAnalysis();
      }
    }
  }

  function handleSelectSample(sampleText: string) {
    if (isLoading) return;
    updateAbortRef.current?.abort();
    updateAbortRef.current = null;
    setRequest(sampleText.slice(0, MAX_REQUEST_CHARS));
    setError(null);
    setUpdateError(null);
    setIsUpdatingReply(false);
    setPendingUpdate(null);
    setLastAppliedNotice(null);
    setReplyDraft("");
    setAnalysis(null);
    setBriefSections(createEmptyBriefSections());
    setManualBriefCategories([]);
    setChecklist([]);
    textareaRef.current?.focus();
  }

  function handleViewSavedSample() {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    updateAbortRef.current?.abort();
    updateAbortRef.current = null;
    setIsLoading(false);
    setIsUpdatingReply(false);
    setError(null);
    setUpdateError(null);
    setPendingUpdate(null);
    setLastAppliedNotice(null);
    setReplyDraft("");
    const sample = buildSavedSampleState();
    setRequest(sample.sourceText);
    setAnalysis(sample);
    setBriefSections(buildInitialBriefSections(sample.result.points));
    setManualBriefCategories([]);
    setChecklist(buildInitialChecklist(sample.result.points));
  }

  function handleClear() {
    if (isLoading) return;
    setRequest("");
    setError(null);
    textareaRef.current?.focus();
  }

  function handleStartOver() {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    updateAbortRef.current?.abort();
    updateAbortRef.current = null;
    setIsLoading(false);
    setIsUpdatingReply(false);
    setRequest("");
    setError(null);
    setUpdateError(null);
    setReplyDraft("");
    setPendingUpdate(null);
    setLastAppliedNotice(null);
    setAnalysis(null);
    setBriefSections(createEmptyBriefSections());
    setManualBriefCategories([]);
    setChecklist([]);
    setSaveStatus("idle");
    clearDraft();
    textareaRef.current?.focus();
  }

  function handleChangeBriefSection(category: PointCategory, value: string) {
    setBriefSections((prev) => ({
      ...prev,
      [category]: value,
    }));
    setManualBriefCategories((prev) =>
      prev.includes(category) ? prev : [...prev, category]
    );
  }

  async function handleSubmitReply() {
    if (!analysis || isUpdatingReply) return;

    if (replyDraft.trim().length === 0) {
      setUpdateError("Paste the client's reply before checking for updates.");
      return;
    }

    if (replyDraft.length > MAX_REQUEST_CHARS) {
      setUpdateError(
        `Please shorten the client reply to ${MAX_REQUEST_CHARS} characters or fewer.`
      );
      return;
    }

    updateAbortRef.current?.abort();
    const controller = new AbortController();
    updateAbortRef.current = controller;

    setIsUpdatingReply(true);
    setUpdateError(null);
    setLastAppliedNotice(null);

    try {
      const nextPending = await requestBriefUpdate(
        {
          request: analysis.sourceText,
          reply: replyDraft,
          previousPoints: analysis.result.points,
        },
        controller.signal
      );
      if (!controller.signal.aborted) {
        setPendingUpdate(nextPending);
      }
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : "Something went wrong while checking the client reply. Please try again.";
      setUpdateError(message);
    } finally {
      if (updateAbortRef.current === controller) {
        updateAbortRef.current = null;
        setIsUpdatingReply(false);
      }
    }
  }

  function handleAcceptPendingUpdate(resolutions: {
    briefResolutions: Partial<Record<PointCategory, ConflictChoice>>;
    checklistResolutions: Partial<Record<string, ConflictChoice>>;
  }) {
    if (!analysis || !pendingUpdate) return;

    const merged = applyAcceptedUpdate({
      currentBriefSections: briefSections,
      manualBriefCategories,
      currentChecklist: checklist,
      proposedPoints: pendingUpdate.points,
      briefResolutions: resolutions.briefResolutions,
      checklistResolutions: resolutions.checklistResolutions,
    });

    const changeCount = pendingUpdate.changes.length;
    setAnalysis({
      sourceText: analysis.sourceText,
      replyText: pendingUpdate.replyText,
      result: {
        points: pendingUpdate.points,
        warnings: pendingUpdate.warnings,
      },
      spans: pendingUpdate.spans,
      isSample: false,
    });
    setBriefSections(merged.briefSections);
    setManualBriefCategories(merged.manualBriefCategories);
    setChecklist(merged.checklist);
    setPendingUpdate(null);
    setReplyDraft("");
    setUpdateError(null);
    setLastAppliedNotice(
      changeCount === 0
        ? "Client reply attached. No point changes were needed."
        : `Accepted ${changeCount} ${changeCount === 1 ? "change" : "changes"} and updated your brief.`
    );
  }

  function handleRejectPendingUpdate() {
    setPendingUpdate(null);
    setLastAppliedNotice(
      "Proposed changes rejected. Your brief and checklist were not modified."
    );
  }

  const hasDraft =
    request.length > 0 ||
    analysis !== null ||
    checklist.length > 0 ||
    replyDraft.length > 0 ||
    pendingUpdate !== null;

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
              BriefReady
            </h1>
            {hasDraft && (
              <button
                type="button"
                onClick={handleStartOver}
                className="inline-flex min-h-9 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
              >
                Start over
              </button>
            )}
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
            Paste a client request to spot what is confirmed, unclear, or
            missing before you commit to scope or deadlines.
          </p>
        </header>

        <section
          aria-labelledby="samples-heading"
          className="space-y-2.5"
        >
          <p
            id="samples-heading"
            className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
          >
            Try a sample request
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {SAMPLE_REQUESTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isLoading}
                onClick={() => handleSelectSample(sample.text)}
                className="flex min-h-11 flex-col items-start justify-center rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80 dark:focus-visible:outline-zinc-100"
              >
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {sample.label}
                </span>
                <span className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {sample.summary}
                </span>
              </button>
            ))}
          </div>
        </section>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          aria-busy={isLoading}
          className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="client-request"
                className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
              >
                Client request
              </label>
              {charCount > 0 && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleClear}
                  className="inline-flex min-h-8 items-center rounded-md px-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100"
                >
                  Clear
                </button>
              )}
            </div>

            <textarea
              ref={textareaRef}
              id="client-request"
              name="request"
              value={request}
              onChange={(event) => {
                setRequest(event.target.value);
                if (error) setError(null);
              }}
              onKeyDown={handleTextareaKeyDown}
              readOnly={isLoading}
              maxLength={MAX_REQUEST_CHARS}
              rows={8}
              placeholder="Paste the email, message, or rough brief you received..."
              aria-describedby={describedByIds}
              aria-invalid={error ? true : undefined}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              className="block w-full resize-y rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-base leading-relaxed text-zinc-900 placeholder:text-zinc-400 transition-colors focus-visible:border-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 read-only:bg-zinc-50 read-only:text-zinc-700 sm:text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus-visible:border-zinc-100 dark:focus-visible:outline-zinc-100 dark:read-only:bg-zinc-900/70 dark:read-only:text-zinc-300"
            />

            <div className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="text-zinc-500 dark:text-zinc-400">
                Tip: press{" "}
                <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Ctrl
                </kbd>
                {" / "}
                <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  ⌘
                </kbd>
                {" + "}
                <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Enter
                </kbd>{" "}
                to analyse.
              </span>
              <span
                id="request-char-count"
                aria-live={isNearLimit ? "polite" : "off"}
                className={`self-end tabular-nums sm:self-auto ${
                  isAtLimit
                    ? "font-medium text-rose-600 dark:text-rose-400"
                    : isNearLimit
                      ? "font-medium text-amber-700 dark:text-amber-400"
                      : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                {charCount} / {MAX_REQUEST_CHARS}
                {isAtLimit ? " (limit reached)" : ""}
              </span>
            </div>
          </div>

          {error && (
            <div
              id="request-error"
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <p className="leading-relaxed">
                {error}
                {trimmedRequest.length > 0
                  ? " Your text has been kept above."
                  : ""}
                {" If the AI service is unavailable or out of quota, you can select "}
                <span className="font-medium">View a saved sample result</span>
                {" below."}
              </p>
              {trimmedRequest.length > 0 && (
                <button
                  type="button"
                  onClick={() => void runAnalysis()}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-rose-300 bg-white px-3 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900/60 dark:focus-visible:outline-rose-300"
                >
                  Try again
                </button>
              )}
            </div>
          )}

          <p
            id="privacy-notice"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                clipRule="evenodd"
              />
            </svg>
            <span>{PRIVACY_NOTICE}</span>
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {isLoading ? (
              <p
                role="status"
                aria-live="polite"
                className="text-sm text-zinc-600 dark:text-zinc-400"
              >
                Analysing your request. Your text is kept above.
              </p>
            ) : (
              <button
                type="button"
                onClick={handleViewSavedSample}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 sm:w-auto dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100"
              >
                View a saved sample result
              </button>
            )}
            <button
              type="submit"
              disabled={!canSubmit}
              aria-busy={isLoading}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-6 text-sm font-medium text-white transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 sm:w-auto dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:outline-zinc-100 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
            >
              {isLoading && (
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
              <span>{isLoading ? "Analysing…" : "Analyse"}</span>
            </button>
          </div>
        </form>
        </div>

        {isLoading && (
          <section
            aria-label="Loading analysis"
            className="mx-auto w-full max-w-3xl space-y-3 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="h-5 w-40 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800/70" />
            <div className="space-y-2 pt-2">
              <div className="h-16 w-full animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800/60" />
              <div className="h-16 w-full animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800/60" />
            </div>
          </section>
        )}

        {!isLoading && analysis && (
          <>
            <AnalysisResults
              sourceText={analysis.sourceText}
              replyText={analysis.replyText}
              result={analysis.result}
              spans={analysis.spans}
              isSample={analysis.isSample === true}
            />
            <ClientReplyUpdate
              replyText={replyDraft}
              isUpdating={isUpdatingReply}
              updateError={updateError}
              pendingUpdate={pendingUpdate}
              lastAppliedNotice={lastAppliedNotice}
              briefSections={briefSections}
              manualBriefCategories={manualBriefCategories}
              checklist={checklist}
              onChangeReplyText={(value) => {
                setReplyDraft(value);
                if (updateError) setUpdateError(null);
                if (lastAppliedNotice) setLastAppliedNotice(null);
              }}
              onSubmitReply={() => void handleSubmitReply()}
              onAcceptUpdate={handleAcceptPendingUpdate}
              onRejectUpdate={handleRejectPendingUpdate}
            />
            <DraftWorkspace
              points={analysis.result.points}
              briefSections={briefSections}
              checklist={checklist}
              saveStatus={saveStatus}
              onChangeBriefSection={handleChangeBriefSection}
              onChangeChecklist={setChecklist}
            />
          </>
        )}
      </main>
    </div>
  );
}
