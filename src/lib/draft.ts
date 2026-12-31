import { z } from "zod";
import {
  AnalyzeResultSchema,
  ChangeSchema,
  PointCategorySchema,
  PointQuoteSourceSchema,
  PointSchema,
  WarningSchema,
  type Point,
  type PointCategory,
  type PointPriority,
} from "./types";

export const DRAFT_STORAGE_KEY = "briefready:draft:v1";
export const TO_BE_CONFIRMED = "To be confirmed";

export const BRIEF_SECTIONS: readonly {
  category: PointCategory;
  heading: string;
}[] = [
  { category: "deliverable", heading: "Deliverables" },
  { category: "feature", heading: "Features" },
  { category: "content", heading: "Content" },
  { category: "style", heading: "Style" },
  { category: "date", heading: "Dates & Timeline" },
  { category: "responsibility", heading: "Responsibilities" },
  { category: "constraint", heading: "Constraints" },
];

export const QuoteSpanSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  source: PointQuoteSourceSchema.optional(),
});

export const ChecklistItemSchema = z.object({
  id: z.string(),
  category: PointCategorySchema,
  text: z.string(),
  checked: z.boolean(),
  edited: z.boolean().optional(),
  isCustom: z.boolean().optional(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const BriefSectionsSchema = z.object({
  deliverable: z.string(),
  feature: z.string(),
  constraint: z.string(),
  date: z.string(),
  responsibility: z.string(),
  style: z.string(),
  content: z.string(),
});
export type BriefSections = z.infer<typeof BriefSectionsSchema>;

export const AnalysisSnapshotSchema = z.object({
  sourceText: z.string(),
  replyText: z.string().optional(),
  result: AnalyzeResultSchema,
  spans: z.record(z.string(), QuoteSpanSchema.nullable()),
  isSample: z.boolean().optional(),
});
export type AnalysisSnapshot = z.infer<typeof AnalysisSnapshotSchema>;

export const PendingUpdateSchema = z.object({
  replyText: z.string(),
  points: z.array(PointSchema),
  warnings: z.array(WarningSchema),
  changes: z.array(ChangeSchema),
  spans: z.record(z.string(), QuoteSpanSchema.nullable()),
});
export type PendingUpdate = z.infer<typeof PendingUpdateSchema>;

export const DraftDataSchema = z.object({
  version: z.literal(1),
  request: z.string(),
  analysis: AnalysisSnapshotSchema.nullable(),
  briefSections: BriefSectionsSchema,
  manualBriefCategories: z.array(PointCategorySchema).optional(),
  checklist: z.array(ChecklistItemSchema),
  replyDraft: z.string().optional(),
  pendingUpdate: PendingUpdateSchema.nullable().optional(),
});
export type DraftData = z.infer<typeof DraftDataSchema>;

export type ConflictChoice = "keep_mine" | "use_proposed";

export interface BriefConflict {
  category: PointCategory;
  heading: string;
  currentValue: string;
  proposedValue: string;
}

export interface ChecklistConflict {
  id: string;
  category: PointCategory;
  heading: string;
  currentItem: ChecklistItem;
  proposedText: string | null; // null means removed or no longer confirmed
}

const PRIORITY_RANK: Record<PointPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function createEmptyBriefSections(): BriefSections {
  return {
    deliverable: TO_BE_CONFIRMED,
    feature: TO_BE_CONFIRMED,
    constraint: TO_BE_CONFIRMED,
    date: TO_BE_CONFIRMED,
    responsibility: TO_BE_CONFIRMED,
    style: TO_BE_CONFIRMED,
    content: TO_BE_CONFIRMED,
  };
}

/**
 * Fill each brief section strictly from confirmed points.
 * Every section with no confirmed points reads "To be confirmed".
 */
export function buildInitialBriefSections(points: Point[]): BriefSections {
  const sections = createEmptyBriefSections();
  const grouped: Record<PointCategory, string[]> = {
    deliverable: [],
    feature: [],
    constraint: [],
    date: [],
    responsibility: [],
    style: [],
    content: [],
  };

  for (const point of points) {
    if (point.label !== "confirmed") continue;
    const statement = point.statement.trim();
    if (statement.length > 0) {
      grouped[point.category].push(statement);
    }
  }

  for (const { category } of BRIEF_SECTIONS) {
    if (grouped[category].length > 0) {
      sections[category] = grouped[category]
        .map((line) => `- ${line}`)
        .join("\n");
    }
  }

  return sections;
}

/**
 * Build initial checklist items strictly from confirmed points.
 */
export function buildInitialChecklist(points: Point[]): ChecklistItem[] {
  return points
    .filter(
      (point) =>
        point.label === "confirmed" && point.statement.trim().length > 0
    )
    .map((point) => ({
      id: `check-${point.id}`,
      category: point.category,
      text: point.statement.trim(),
      checked: false,
    }));
}

/**
 * Identify brief sections that were manually edited by the user and would
 * change under the proposed update.
 */
export function getBriefConflicts(
  currentBriefSections: BriefSections,
  manualBriefCategories: PointCategory[],
  proposedPoints: Point[]
): BriefConflict[] {
  const manualSet = new Set<PointCategory>(manualBriefCategories);
  const proposedSections = buildInitialBriefSections(proposedPoints);
  const conflicts: BriefConflict[] = [];

  for (const { category, heading } of BRIEF_SECTIONS) {
    if (!manualSet.has(category)) continue;
    const currentValue = currentBriefSections[category];
    const proposedValue = proposedSections[category];
    if (currentValue.trim() !== proposedValue.trim()) {
      conflicts.push({
        category,
        heading,
        currentValue,
        proposedValue,
      });
    }
  }

  return conflicts;
}

/**
 * Identify manually edited checklist items whose text differs from or is
 * removed by the proposed update.
 */
export function getChecklistConflicts(
  currentChecklist: ChecklistItem[],
  proposedPoints: Point[]
): ChecklistConflict[] {
  const proposedChecklist = buildInitialChecklist(proposedPoints);
  const proposedById = new Map<string, ChecklistItem>();
  for (const item of proposedChecklist) {
    proposedById.set(item.id, item);
  }

  const headingByCategory = new Map<PointCategory, string>();
  for (const section of BRIEF_SECTIONS) {
    headingByCategory.set(section.category, section.heading);
  }

  const conflicts: ChecklistConflict[] = [];
  for (const item of currentChecklist) {
    if (!item.edited || item.isCustom) continue;
    const proposed = proposedById.get(item.id);
    const proposedText = proposed ? proposed.text : null;
    if (proposedText === null || item.text.trim() !== proposedText.trim()) {
      conflicts.push({
        id: item.id,
        category: item.category,
        heading: headingByCategory.get(item.category) ?? item.category,
        currentItem: item,
        proposedText,
      });
    }
  }

  return conflicts;
}

/**
 * Merge accepted update into the brief and checklist while respecting
 * per-field choices for manually edited content (defaulting to keep_mine).
 */
export function applyAcceptedUpdate(params: {
  currentBriefSections: BriefSections;
  manualBriefCategories: PointCategory[];
  currentChecklist: ChecklistItem[];
  proposedPoints: Point[];
  briefResolutions: Partial<Record<PointCategory, ConflictChoice>>;
  checklistResolutions: Partial<Record<string, ConflictChoice>>;
}): {
  briefSections: BriefSections;
  manualBriefCategories: PointCategory[];
  checklist: ChecklistItem[];
} {
  const {
    currentBriefSections,
    manualBriefCategories,
    currentChecklist,
    proposedPoints,
    briefResolutions,
    checklistResolutions,
  } = params;

  const manualSet = new Set<PointCategory>(manualBriefCategories);
  const proposedSections = buildInitialBriefSections(proposedPoints);
  const nextBriefSections: BriefSections = { ...proposedSections };
  const nextManualCategories = new Set<PointCategory>();

  for (const { category } of BRIEF_SECTIONS) {
    if (!manualSet.has(category)) {
      continue;
    }

    const currentValue = currentBriefSections[category];
    const proposedValue = proposedSections[category];
    const differs = currentValue.trim() !== proposedValue.trim();

    if (!differs) {
      nextManualCategories.add(category);
      continue;
    }

    const choice: ConflictChoice = briefResolutions[category] ?? "keep_mine";
    if (choice === "keep_mine") {
      nextBriefSections[category] = currentValue;
      nextManualCategories.add(category);
    }
  }

  const currentById = new Map<string, ChecklistItem>();
  for (const item of currentChecklist) {
    currentById.set(item.id, item);
  }

  const proposedChecklist = buildInitialChecklist(proposedPoints);
  const proposedIds = new Set<string>(proposedChecklist.map((i) => i.id));
  const nextChecklist: ChecklistItem[] = [];

  for (const proposedItem of proposedChecklist) {
    const existing = currentById.get(proposedItem.id);
    if (!existing) {
      nextChecklist.push(proposedItem);
      continue;
    }

    if (
      existing.edited &&
      existing.text.trim() !== proposedItem.text.trim()
    ) {
      const choice: ConflictChoice =
        checklistResolutions[existing.id] ?? "keep_mine";
      if (choice === "keep_mine") {
        nextChecklist.push({
          ...existing,
          category: proposedItem.category,
        });
      } else {
        nextChecklist.push({
          ...proposedItem,
          checked: existing.checked,
        });
      }
      continue;
    }

    nextChecklist.push({
      ...proposedItem,
      checked: existing.checked,
      ...(existing.edited ? { edited: true } : {}),
    });
  }

  for (const existing of currentChecklist) {
    if (existing.isCustom) {
      nextChecklist.push(existing);
      continue;
    }

    if (existing.edited && !proposedIds.has(existing.id)) {
      const choice: ConflictChoice =
        checklistResolutions[existing.id] ?? "keep_mine";
      if (choice === "keep_mine") {
        nextChecklist.push(existing);
      }
    }
  }

  return {
    briefSections: nextBriefSections,
    manualBriefCategories: Array.from(nextManualCategories),
    checklist: nextChecklist,
  };
}

/**
 * Return points with a non-empty question, sorted high -> medium -> low.
 */
export function getSortedQuestions(points: Point[]): Point[] {
  return points
    .filter(
      (point) => point.question !== null && point.question.trim().length > 0
    )
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
}

function formatPriorityLabel(priority: PointPriority): string {
  if (priority === "high") return "High";
  if (priority === "medium") return "Medium";
  return "Low";
}

export function formatBriefForCopy(
  briefSections: BriefSections,
  checklist: ChecklistItem[]
): string {
  const lines: string[] = ["Brief"];

  for (const section of BRIEF_SECTIONS) {
    const content = briefSections[section.category].trim();
    lines.push(
      "",
      section.heading,
      content.length > 0 ? content : TO_BE_CONFIRMED
    );
  }

  lines.push("", "Checklist");
  for (const section of BRIEF_SECTIONS) {
    const items = checklist.filter(
      (item) => item.category === section.category
    );
    if (items.length === 0) {
      lines.push(`${section.heading}: ${TO_BE_CONFIRMED}`);
      continue;
    }

    lines.push(`${section.heading}:`);
    for (const item of items) {
      const text = item.text.trim() || TO_BE_CONFIRMED;
      lines.push(`- [${item.checked ? "x" : " "}] ${text}`);
    }
  }

  return lines.join("\n");
}

export function formatQuestionsForCopy(questions: Point[]): string {
  if (questions.length === 0) {
    return "Questions for the client\n\nNone flagged.";
  }

  const lines = ["Questions for the client", ""];
  questions.forEach((point, index) => {
    const text = (point.question ?? "").trim();
    lines.push(`${index + 1}. [${formatPriorityLabel(point.priority)}] ${text}`);
  });

  return lines.join("\n");
}

export function loadDraft(): DraftData | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    const validated = DraftDataSchema.safeParse(parsed);
    if (!validated.success) {
      return null;
    }
    return validated.data;
  } catch {
    return null;
  }
}

export function saveDraft(draft: DraftData): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return;
    }
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors (e.g. private browsing restrictions).
  }
}

export function createChecklistItemId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `check-${crypto.randomUUID()}`;
  }
  return `check-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
