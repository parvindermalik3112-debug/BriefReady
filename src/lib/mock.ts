import { AnalyzeResultSchema, type AnalyzeResult } from "./types";

export const MOCK_REQUEST_TEXT = "Build a modern website quickly.";

export const MOCK_ANALYZE_RESULT: AnalyzeResult = AnalyzeResultSchema.parse({
  points: [
    {
      id: "p1",
      category: "deliverable",
      label: "confirmed",
      statement: "Build a website as the core project deliverable.",
      quote: "Build a modern website",
      question: null,
      priority: "high",
    },
    {
      id: "p2",
      category: "style",
      label: "unclear",
      statement:
        "The website should feel modern, but no concrete visual references or brand guidelines are provided.",
      quote: "modern",
      question:
        "What does 'modern' look like to you—can you share 2–3 reference websites, brand colors, or a style guide?",
      priority: "medium",
    },
    {
      id: "p3",
      category: "date",
      label: "unclear",
      statement:
        "The project needs to be delivered quickly, without a specific target launch date or milestone schedule.",
      quote: "quickly",
      question:
        "What is your target launch date, and are there any fixed external deadlines?",
      priority: "high",
    },
    {
      id: "p4",
      category: "feature",
      label: "missing",
      statement:
        "Required pages, core functionality, and integrations (such as forms, CMS, or analytics) are not specified.",
      quote: null,
      question:
        "Which pages and key features must be included for the initial launch?",
      priority: "high",
    },
    {
      id: "p5",
      category: "content",
      label: "missing",
      statement:
        "Copywriting, photography, logo, and other brand assets are not mentioned.",
      quote: null,
      question:
        "Will you provide the final text, images, and brand assets, or should content creation be included?",
      priority: "medium",
    },
    {
      id: "p6",
      category: "responsibility",
      label: "missing",
      statement:
        "Ownership of domain registration, hosting setup, and post-launch maintenance is unspecified.",
      quote: null,
      question:
        "Who will handle domain purchase, hosting setup, and ongoing maintenance after launch?",
      priority: "medium",
    },
    {
      id: "p7",
      category: "constraint",
      label: "missing",
      statement:
        "Budget range and any platform or technical constraints are not stated.",
      quote: null,
      question:
        "What is your target budget range, and do you have any required platform or technical constraints?",
      priority: "high",
    },
  ],
  warnings: [
    {
      id: "w1",
      message:
        "Timeline is described only as 'quickly' while page count, features, and content ownership remain undefined.",
      pointIds: ["p3", "p4", "p5"],
    },
    {
      id: "w2",
      message:
        "Visual direction ('modern') is subjective and needs concrete references before design work starts.",
      pointIds: ["p2"],
    },
  ],
});
