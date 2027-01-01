import { expect, test } from "@playwright/test";

const MOCK_REQUEST = "Build a modern website quickly.";

const MOCK_API_RESPONSE = {
  points: [
    {
      id: "p1",
      category: "deliverable",
      label: "confirmed",
      statement: "Build a website as the core deliverable.",
      quote: "Build a modern website",
      question: null,
      priority: "high",
    },
    {
      id: "p2",
      category: "style",
      label: "unclear",
      statement: "The website should feel modern, without concrete references.",
      quote: "modern",
      question: "Can you share 2-3 reference websites for the modern style?",
      priority: "medium",
    },
    {
      id: "p3",
      category: "date",
      label: "unclear",
      statement: "The project needs to be delivered quickly.",
      quote: "quickly",
      question: "What is your target launch date?",
      priority: "high",
    },
    {
      id: "p4",
      category: "feature",
      label: "missing",
      statement: "Core pages and features are not specified.",
      quote: null,
      question: "Which pages and key features must be included?",
      priority: "high",
    },
  ],
  warnings: [
    {
      id: "w1",
      message: "Timeline is vague while scope and features remain undefined.",
      pointIds: ["p3", "p4"],
    },
  ],
  spans: {
    p1: { start: 0, end: 22 },
    p2: { start: 8, end: 14 },
    p3: { start: 23, end: 30 },
    p4: null,
  },
};

test("paste, analyse, select a point, check highlight, edit brief, and copy", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  await page.route("**/api/analyze", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_API_RESPONSE),
    });
  });

  await page.goto("/");

  // 1. Paste project request
  const requestBox = page.locator("#client-request");
  await requestBox.fill(MOCK_REQUEST);

  // 2. Analyse
  const analyseButton = page.getByRole("button", { name: /^Analyse$/ });
  await analyseButton.click();

  // Wait for analysis results to render
  await expect(
    page.getByRole("heading", { name: /Side-by-side review/i })
  ).toBeVisible();

  // 3. Select a point
  const confirmedPointBtn = page.getByRole("button", {
    name: /Confirmed Deliverable.*Build a website as the core deliverable\./i,
  });
  await confirmedPointBtn.click();

  // 4. Check the highlight in the original request panel
  const highlight = page.locator("mark", { hasText: "Build a modern website" });
  await expect(highlight).toBeVisible();

  // 5. Edit the brief
  const deliverablesBrief = page.locator("#brief-section-deliverable");
  await expect(deliverablesBrief).toBeVisible();
  const editedDeliverable = "Build a modern 5-page marketing website.";
  await deliverablesBrief.fill(editedDeliverable);
  await expect(deliverablesBrief).toHaveValue(editedDeliverable);

  // 6. Copy the brief and verify clipboard contents
  const copyBriefButton = page.getByRole("button", { name: /Copy brief/i });
  await copyBriefButton.click();
  await expect(page.getByRole("button", { name: /Copied/i })).toBeVisible();

  const clipboardText = await page.evaluate(() =>
    navigator.clipboard.readText()
  );
  expect(clipboardText).toContain(editedDeliverable);
});
