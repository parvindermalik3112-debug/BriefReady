import type { AnalyzeResult, Point, PointCategory } from "./types";

interface VagueTermRule {
  term: string;
  pattern: RegExp;
  category: PointCategory;
  question: string;
}

const VAGUE_TERMS: VagueTermRule[] = [
  {
    term: "modern",
    pattern: /\bmodern\b/i,
    category: "style",
    question:
      "What does 'modern' mean for your brand—can you share 2–3 reference sites or a style guide?",
  },
  {
    term: "simple",
    pattern: /\bsimple\b/i,
    category: "style",
    question:
      "What does 'simple' mean in practice—fewer pages, minimal styling, or limited features?",
  },
  {
    term: "fast",
    pattern: /\bfast\b/i,
    category: "constraint",
    question:
      "Does 'fast' refer to a tight delivery timeline or specific page-speed/performance targets?",
  },
  {
    term: "quickly",
    pattern: /\bquickly\b/i,
    category: "date",
    question:
      "What is your target launch date, and are there any fixed external deadlines?",
  },
  {
    term: "soon",
    pattern: /\bsoon\b/i,
    category: "date",
    question: "Which specific date or week do you need this launched by?",
  },
  {
    term: "ASAP",
    pattern: /\bASAP\b/i,
    category: "date",
    question:
      "What is the exact target date for 'ASAP', and what happens if it takes longer?",
  },
  {
    term: "clean",
    pattern: /\bclean\b/i,
    category: "style",
    question:
      "Can you share examples of what a 'clean' visual layout looks like to you?",
  },
  {
    term: "professional",
    pattern: /\bprofessional\b/i,
    category: "style",
    question:
      "What tone or visual references feel 'professional' for your audience?",
  },
  {
    term: "user friendly",
    pattern: /\buser[\s-]+friendly\b/i,
    category: "style",
    question:
      "Which user journeys or accessibility needs matter most for making it user friendly?",
  },
];

interface RequiredCoverageRule {
  id: string;
  category: PointCategory;
  priority: "high" | "medium" | "low";
  statement: string;
  question: string;
  isCovered: (points: Point[]) => boolean;
}

function anyPointMatches(points: Point[], pattern: RegExp): boolean {
  return points.some(
    (p) =>
      pattern.test(p.statement) ||
      (p.quote !== null && pattern.test(p.quote))
  );
}

const REQUIRED_COVERAGE_RULES: RequiredCoverageRule[] = [
  {
    id: "rule-missing-pages",
    category: "deliverable",
    priority: "high",
    statement: "Required pages or screens for the project are not specified.",
    question:
      "Which specific pages or screens need to be included in the initial launch?",
    isCovered: (points) =>
      anyPointMatches(
        points,
        /\b(page|pages|screen|screens|view|views|route|routes|sitemap|landing\s+page)\b/i
      ),
  },
  {
    id: "rule-missing-features",
    category: "feature",
    priority: "high",
    statement: "Core features and functional requirements are not specified.",
    question:
      "What key features, interactions, or integrations must be included?",
    isCovered: (points) =>
      points.some((p) => p.category === "feature") ||
      anyPointMatches(
        points,
        /\b(feature|features|functionality|integration|integrations|form|forms|auth|login|search|payment|cms|analytics)\b/i
      ),
  },
  {
    id: "rule-missing-content",
    category: "content",
    priority: "medium",
    statement:
      "Content ownership (copywriting, images, logo, and media assets) is not specified.",
    question:
      "Who will provide the text, images, and brand assets, and when will they be ready?",
    isCovered: (points) =>
      points.some((p) => p.category === "content") ||
      anyPointMatches(
        points,
        /\b(content|copy|copywriting|text|image|images|photo|photos|photography|video|logo|branding|assets)\b/i
      ),
  },
  {
    id: "rule-missing-deadline",
    category: "date",
    priority: "high",
    statement: "Target launch date and project deadline are not specified.",
    question:
      "What is the target launch date or hard deadline for this project?",
    isCovered: (points) =>
      points.some((p) => p.category === "date") ||
      anyPointMatches(
        points,
        /\b(deadline|date|launch|timeline|schedule|milestone|due)\b/i
      ),
  },
  {
    id: "rule-missing-dod",
    category: "constraint",
    priority: "medium",
    statement:
      "Definition of done and acceptance criteria for sign-off are not specified.",
    question:
      "What acceptance criteria or sign-off checks define this project as complete?",
    isCovered: (points) =>
      anyPointMatches(
        points,
        /\b(definition of done|acceptance|criteria|sign-?off|approval|launch criteria|testing)\b/i
      ),
  },
];

function nextUniqueId(baseId: string, existingIds: Set<string>): string {
  if (!existingIds.has(baseId)) {
    existingIds.add(baseId);
    return baseId;
  }
  let idx = 2;
  while (existingIds.has(`${baseId}-${idx}`)) {
    idx++;
  }
  const unique = `${baseId}-${idx}`;
  existingIds.add(unique);
  return unique;
}

/**
 * Apply deterministic brief rules after model extraction:
 * 1. Flag vague words as unclear (downgrading confirmed points or adding unclear points).
 * 2. Add missing points for pages, features, content, deadline, and definition of done
 *    when nothing in the brief covers them.
 */
export function applyRules(
  result: AnalyzeResult,
  sourceText: string
): AnalyzeResult {
  const existingIds = new Set(result.points.map((p) => p.id));

  const updatedModelPoints: Point[] = result.points.map((point) => {
    if (point.label !== "confirmed") {
      return point;
    }

    const matchedRule = VAGUE_TERMS.find(
      (rule) =>
        (point.quote !== null && rule.pattern.test(point.quote)) ||
        rule.pattern.test(point.statement)
    );

    if (!matchedRule) {
      return point;
    }

    return {
      ...point,
      label: "unclear",
      question: point.question?.trim()
        ? point.question
        : matchedRule.question,
    };
  });

  const ruleAddedPoints: Point[] = [];

  for (const rule of VAGUE_TERMS) {
    const match = sourceText.match(rule.pattern);
    if (!match) {
      continue;
    }

    const alreadyFlagged = updatedModelPoints.some(
      (p) =>
        p.label === "unclear" &&
        ((p.quote !== null && rule.pattern.test(p.quote)) ||
          rule.pattern.test(p.statement))
    );

    if (!alreadyFlagged) {
      ruleAddedPoints.push({
        id: nextUniqueId(`rule-vague-${rule.term.replace(/\s+/g, "-")}`, existingIds),
        category: rule.category,
        label: "unclear",
        statement: `The request uses the vague term "${match[0]}" without concrete criteria.`,
        quote: match[0],
        question: rule.question,
        priority: "medium",
      });
    }
  }

  for (const coverageRule of REQUIRED_COVERAGE_RULES) {
    if (!coverageRule.isCovered(updatedModelPoints)) {
      ruleAddedPoints.push({
        id: nextUniqueId(coverageRule.id, existingIds),
        category: coverageRule.category,
        label: "missing",
        statement: coverageRule.statement,
        quote: null,
        question: coverageRule.question,
        priority: coverageRule.priority,
      });
    }
  }

  return {
    points: [...updatedModelPoints, ...ruleAddedPoints],
    warnings: result.warnings,
  };
}
