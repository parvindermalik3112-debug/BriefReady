# BriefReady

Turn one vague client project request into a structured brief both sides can check.

**Live demo:** `https://your-briefready-deployment.vercel.app` *(placeholder — deploy on Vercel)*

---

## The Problem

Client project requests often arrive as a single vague message (for example, *"Build a modern website quickly."*). Key details—pages, features, content ownership, deadlines, and acceptance criteria—are missing or ambiguous, while subjective words like *"modern"* or *"ASAP"* create silent scope mismatches between client and builder.

## What BriefReady Does

- **Analyze a client request (`POST /api/analyze`)**: Paste a request (up to 4,000 characters), pick one of three built-in sample requests, or view a saved sample result without calling the API.
- **Side-by-side quote verification**: Points are grouped into **Confirmed**, **Unclear**, and **Missing** across seven categories (`deliverable`, `feature`, `constraint`, `date`, `responsibility`, `style`, `content`). Selecting a point highlights its verified quote directly in the original request.
- **Deterministic rules & contradiction warnings**:
  - Vague terms (`modern`, `simple`, `fast`, `quickly`, `soon`, `ASAP`, `clean`, `professional`, `user friendly`) are flagged as `unclear` with clarifying questions.
  - Missing essentials (`pages`, `features`, `content`, `deadline`, `definition of done`) are added automatically when uncovered.
  - Contradiction checks warn when urgent wording appears alongside 4+ features, when two different deadlines appear, or when the model reports clashing statements with two verified quotes.
- **Client reply diffing (`POST /api/update`)**: Paste a client's follow-up reply to see `added`, `updated`, and `removed` points (with quotes tagged as `request` or `reply`) before accepting changes into your brief.
- **Editable brief, checklist & copy**: Pre-fills brief sections only from `confirmed` points (leaving everything else as `To be confirmed`), provides an editable checklist and prioritized questions list, saves drafts locally in `localStorage`, and supports one-click clipboard copy.

---

## Setup

### Prerequisites

- Node.js 20+ and npm
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### Steps

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Edit `.env.local`:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```
   `.env.local` is git-ignored.

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Run checks & tests**
   ```bash
   npx tsc --noEmit
   npm test          # Vitest unit tests (src/)
   npm run test:e2e  # Playwright E2E test with mocked API (e2e/)
   npm run build     # Production build
   ```

---

## Architecture

No database and no login. All persistence for the active draft lives in the browser (`localStorage`), and all Gemini calls happen in Next.js Route Handlers on the server.

```text
src/
├── app/
│   ├── page.tsx                  # Entry page rendering HomePage
│   └── api/
│       ├── analyze/route.ts      # POST /api/analyze (initial extraction + rules + quote check)
│       └── update/route.ts       # POST /api/update (request + reply + diff)
├── components/
│   ├── HomePage.tsx              # Request input, sample picker, state & API orchestration
│   ├── AnalysisResults.tsx       # Side-by-side highlighted request & grouped points
│   ├── ClientReplyUpdate.tsx     # Follow-up reply form & diff review
│   └── DraftWorkspace.tsx        # Editable brief sections, checklist & copy actions
└── lib/
    ├── types.ts                  # Zod schemas & TypeScript types
    ├── mock.ts                   # Saved sample result for offline preview
    ├── rules.ts                  # Vague-word flagging & missing-topic rules
    ├── verifyQuotes.ts           # Deterministic quote matching & confirmation guard
    ├── contradictions.ts         # Urgent+scope, multi-deadline & clashing-quote warnings
    ├── diff.ts                   # Deterministic point diff (added / updated / removed)
    ├── draft.ts                  # Brief/checklist builders & localStorage helpers
    └── rateLimit.ts              # In-memory per-IP rate limiter
```

---

## How the Quote Check Works

Implemented in [src/lib/verifyQuotes.ts](file:///Users/yugmacbookair/Documents/BriefReady/src/lib/verifyQuotes.ts):

1. **No fuzzy matching**: `findQuoteSpan(quote, sourceText)` normalizes *only* letter case, runs of repeated whitespace, and straight vs. curly quotes (`‘`/`’` → `'`, `“`/`”` → `"`), then searches for an exact continuous substring and maps the match back to `start` and `end` character offsets in the original text.
2. **Code decides what stays `confirmed`**:
   - Any `confirmed` or `unclear` point whose quote is empty, `null`, or not found in the source text has its `quote` set to `null`.
   - Any `confirmed` point without a verified quote is downgraded to `unclear` with a confirmation question added.
   - `missing` points never carry a quote.
3. **Multi-source verification (`/api/update`)**: `verifyQuotesAgainstSources` checks both `request` and `reply` and tags each verified quote with `source: "request" | "reply"`.
4. **Warning verification**: Model-reported clashing-statement warnings are kept only when both quoted statements verify against the source text.

---

## Privacy Notes

- **Server-only API key**: `GEMINI_API_KEY` is read only in `src/app/api/*` and is never exposed to client bundles.
- **No request logging**: Server routes log only numeric HTTP error statuses, never pasted request or reply text.
- **Third-party processing notice**: Pasted text is sent to Google Gemini. The UI displays a notice reminding users not to paste personal or confidential information.
- **Client-only draft storage**: Brief edits and checklist items are stored locally in the browser (`localStorage`), with no backend database.

---

## Limits

- **Input length**: `4,000` characters max for `request` and `4,000` characters max for `reply` (enforced on both client and server); empty/whitespace-only inputs are rejected.
- **Rate limit**: In-memory per-IP limit of `20` requests per `60` seconds per server instance (`429` with `Retry-After` on overflow). In serverless deployments (such as Vercel), counts are per instance and reset on cold starts.
- **Model output validation**: Gemini responses are validated with Zod (`AnalyzeResultSchema`) and retried once on invalid output before returning an error.

---

## Team Roles

Defined in [AGENTS.md](file:///Users/yugmacbookair/Documents/BriefReady/AGENTS.md):

- **Frontend**: Owns `src/components/*` and `src/app` pages.
- **Backend**: Owns `src/lib/*`, `src/app/api/*`, and automated tests.

---

## AI & Library Disclosure

- **AI**: Uses the official `@google/genai` SDK (`^2.32.0`) with Google Gemini (`GEMINI_MODEL`, defaulting to `gemini-2.5-flash`) for structured JSON extraction. Final `confirmed` status, vague-word checks, missing-topic rules, contradiction checks, quote verification, and update diffs are enforced deterministically in TypeScript.
- **Libraries**: Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `^5`, Tailwind CSS `4.3.3`, Zod `^4.6.7`, Vitest `^4.1.12`, and Playwright `^1.66.1`.
