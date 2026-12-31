import { describe, expect, it } from "vitest";
import {
  TO_BE_CONFIRMED,
  applyAcceptedUpdate,
  buildInitialBriefSections,
  buildInitialChecklist,
  getBriefConflicts,
  getChecklistConflicts,
  getSortedQuestions,
  type ChecklistItem,
} from "./draft";
import type { Point } from "./types";

function makePoint(overrides: Partial<Point> = {}): Point {
  return {
    id: "p1",
    category: "deliverable",
    label: "confirmed",
    statement: "Build a marketing website.",
    quote: "marketing website",
    question: null,
    priority: "high",
    ...overrides,
  };
}

describe("draft helpers", () => {
  it("fills brief sections and checklist only from confirmed points", () => {
    const points: Point[] = [
      makePoint({ id: "p1", category: "deliverable", label: "confirmed" }),
      makePoint({
        id: "p2",
        category: "style",
        label: "unclear",
        statement: "Modern look",
        question: "Share examples?",
      }),
      makePoint({
        id: "p3",
        category: "constraint",
        label: "missing",
        statement: "Budget missing",
        quote: null,
        question: "What is the budget?",
      }),
    ];

    const sections = buildInitialBriefSections(points);
    expect(sections.deliverable).toBe("- Build a marketing website.");
    expect(sections.style).toBe(TO_BE_CONFIRMED);
    expect(sections.constraint).toBe(TO_BE_CONFIRMED);
    expect(sections.feature).toBe(TO_BE_CONFIRMED);
    expect(sections.date).toBe(TO_BE_CONFIRMED);
    expect(sections.content).toBe(TO_BE_CONFIRMED);
    expect(sections.responsibility).toBe(TO_BE_CONFIRMED);

    const checklist = buildInitialChecklist(points);
    expect(checklist).toHaveLength(1);
    expect(checklist[0].text).toBe("Build a marketing website.");
  });

  it("sorts questions by priority (high, medium, low)", () => {
    const points: Point[] = [
      makePoint({ id: "low", label: "missing", priority: "low", quote: null, question: "Low Q?" }),
      makePoint({ id: "med", label: "unclear", priority: "medium", question: "Med Q?" }),
      makePoint({ id: "high", label: "missing", priority: "high", quote: null, question: "High Q?" }),
      makePoint({ id: "none", label: "confirmed", priority: "high", question: null }),
    ];

    expect(getSortedQuestions(points).map((p) => p.id)).toEqual([
      "high",
      "med",
      "low",
    ]);
  });

  it("detects manually edited brief conflicts and never overwrites by default", () => {
    const initial = [makePoint({ id: "p1", category: "deliverable" })];
    const currentBrief = {
      ...buildInitialBriefSections(initial),
      feature: "User-edited contact form and map.",
    };
    const manualCategories = ["feature" as const];

    const proposedPoints = [
      makePoint({ id: "p1", category: "deliverable" }),
      makePoint({
        id: "p2",
        category: "feature",
        label: "confirmed",
        statement: "Add online booking.",
      }),
    ];

    const conflicts = getBriefConflicts(
      currentBrief,
      manualCategories,
      proposedPoints
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      category: "feature",
      currentValue: "User-edited contact form and map.",
      proposedValue: "- Add online booking.",
    });

    const kept = applyAcceptedUpdate({
      currentBriefSections: currentBrief,
      manualBriefCategories: manualCategories,
      currentChecklist: buildInitialChecklist(initial),
      proposedPoints,
      briefResolutions: {},
      checklistResolutions: {},
    });
    expect(kept.briefSections.feature).toBe("User-edited contact form and map.");
    expect(kept.manualBriefCategories).toContain("feature");

    const replaced = applyAcceptedUpdate({
      currentBriefSections: currentBrief,
      manualBriefCategories: manualCategories,
      currentChecklist: buildInitialChecklist(initial),
      proposedPoints,
      briefResolutions: { feature: "use_proposed" },
      checklistResolutions: {},
    });
    expect(replaced.briefSections.feature).toBe("- Add online booking.");
    expect(replaced.manualBriefCategories).not.toContain("feature");
  });

  it("detects manually edited checklist conflicts and preserves custom items", () => {
    const currentChecklist: ChecklistItem[] = [
      {
        id: "check-p1",
        category: "deliverable",
        text: "Custom wording for website.",
        checked: true,
        edited: true,
      },
      {
        id: "check-custom",
        category: "content",
        text: "Collect team bios",
        checked: false,
        isCustom: true,
      },
    ];

    const proposedPoints = [
      makePoint({
        id: "p1",
        category: "deliverable",
        label: "confirmed",
        statement: "Build a 5-page marketing website.",
      }),
    ];

    const conflicts = getChecklistConflicts(currentChecklist, proposedPoints);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].currentItem.text).toBe("Custom wording for website.");
    expect(conflicts[0].proposedText).toBe("Build a 5-page marketing website.");

    const kept = applyAcceptedUpdate({
      currentBriefSections: buildInitialBriefSections(proposedPoints),
      manualBriefCategories: [],
      currentChecklist,
      proposedPoints,
      briefResolutions: {},
      checklistResolutions: {},
    });
    expect(kept.checklist.find((i) => i.id === "check-p1")?.text).toBe(
      "Custom wording for website."
    );
    expect(kept.checklist.find((i) => i.id === "check-p1")?.checked).toBe(true);
    expect(kept.checklist.find((i) => i.id === "check-custom")?.text).toBe(
      "Collect team bios"
    );

    const updated = applyAcceptedUpdate({
      currentBriefSections: buildInitialBriefSections(proposedPoints),
      manualBriefCategories: [],
      currentChecklist,
      proposedPoints,
      briefResolutions: {},
      checklistResolutions: { "check-p1": "use_proposed" },
    });
    expect(updated.checklist.find((i) => i.id === "check-p1")?.text).toBe(
      "Build a 5-page marketing website."
    );
    expect(updated.checklist.find((i) => i.id === "check-p1")?.checked).toBe(
      true
    );
  });

  it("keeps manually edited removed checklist items unless user chooses removal", () => {
    const currentChecklist: ChecklistItem[] = [
      {
        id: "check-p1",
        category: "deliverable",
        text: "Edited deliverable item.",
        checked: false,
        edited: true,
      },
    ];
    const proposedPoints: Point[] = [];

    const conflicts = getChecklistConflicts(currentChecklist, proposedPoints);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].proposedText).toBeNull();

    const kept = applyAcceptedUpdate({
      currentBriefSections: buildInitialBriefSections(proposedPoints),
      manualBriefCategories: [],
      currentChecklist,
      proposedPoints,
      briefResolutions: {},
      checklistResolutions: {},
    });
    expect(kept.checklist).toHaveLength(1);

    const removed = applyAcceptedUpdate({
      currentBriefSections: buildInitialBriefSections(proposedPoints),
      manualBriefCategories: [],
      currentChecklist,
      proposedPoints,
      briefResolutions: {},
      checklistResolutions: { "check-p1": "use_proposed" },
    });
    expect(removed.checklist).toHaveLength(0);
  });
});
