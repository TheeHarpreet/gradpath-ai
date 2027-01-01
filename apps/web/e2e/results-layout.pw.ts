import { expect, test, type Page } from "@playwright/test";
import type { WorkflowResponse } from "../src/api";

const example = "Built a room booking app with React, Flask and MySQL.";
const longLink = "https://example.org/" + "a".repeat(120);

async function openReview(page: Page, withSuggestions = true) {
  const workflow: WorkflowResponse = {
    workflow_id: "layout-test",
    status: "awaiting_review",
    clarification_questions: [],
    privacy_redactions: 1,
    approved_cv_markdown: null,
    analysis: {
      requirements: Array.from({ length: 37 }, (_, i) => ({
        requirement: {
          requirement_id: String(i),
          priority: "essential",
          source_text: "Develop and maintain full-stack web applications.",
        },
        status: "partially_supported",
        rationale: "Development is evidenced, but maintenance is unclear.",
        citations: [
          {
            source_id: "cv",
            source_kind: "candidate_cv",
            quote: i === 0 ? longLink : example,
          },
        ],
      })),
      changes: Array.from({ length: withSuggestions ? 8 : 0 }, (_, i) => ({
        change_id: String(i),
        target: "Student room booking system",
        decision: "rewrite",
        suggested_text: example,
        reason: "Highlight the technologies used in this project.",
        confidence: 0.97,
        citations: [],
      })),
      unsupported_claim_warnings: withSuggestions
        ? ["Check the project dates."]
        : [],
      aligned_cv_markdown: example,
      strengths: [],
      gaps: [],
    },
  };
  await page.route("**/workflows", (route) =>
    route.fulfill({ json: workflow }),
  );
  await page.goto("/");
  await page.getByLabel("Your current CV").fill(example);
  await page.getByLabel("Job description").fill(example);
  await page.getByRole("button", { name: /Analyse my evidence/ }).click();
  await expect(page.locator(".requirement-card")).toHaveCount(37);
}

for (const width of [2540, 1440, 1024, 851, 850, 768, 390, 320]) {
  test(`results stay readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openReview(page);

    // A sticky heading can cover a card only after scrolling down the list.
    for (const selector of [".requirement-card", ".change-card"]) {
      const card = page.locator(selector).nth(5);
      const overlaps = await card.evaluate((element) => {
        window.scrollTo({
          top: window.scrollY + element.getBoundingClientRect().top - 100,
          behavior: "instant",
        });
        const rect = element.getBoundingClientRect();
        const heading = element
          .closest("section")!
          .querySelector(".section-copy")!
          .getBoundingClientRect();
        return (
          rect.left < heading.right &&
          rect.right > heading.left &&
          rect.top < heading.bottom &&
          rect.bottom > heading.top
        );
      });
      expect.soft(overlaps, selector).toBe(false);
    }

    await page.getByRole("radio", { name: "Edit" }).last().check();
    await expect(page.getByLabel("Your replacement wording")).toBeEditable();
    const editor = page.locator(".final-editor");
    const lastChange = (await page
      .locator(".change-card")
      .last()
      .boundingBox())!;
    const cv = (await editor.boundingBox())!;
    if (width > 850) {
      expect(cv.x).toBeGreaterThanOrEqual(lastChange.x + lastChange.width);
    } else {
      expect(cv.y).toBeGreaterThanOrEqual(lastChange.y + lastChange.height);
    }
    await page.getByRole("checkbox").check();
    const approval = (await page.locator(".approval-box").boundingBox())!;
    const finalPosition = (await editor.boundingBox())!;
    expect(approval.y).toBeGreaterThanOrEqual(
      finalPosition.y + finalPosition.height,
    );
    expect(approval.width).toBe(
      (await page.locator("main").boundingBox())!.width,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

test("the editor uses the full row without suggestions or warnings", async ({
  page,
}) => {
  await openReview(page, false);
  await expect(page.locator("#approved-cv")).toBeEditable();
  expect((await page.locator(".final-editor").boundingBox())!.width).toBe(
    (await page.locator("main").boundingBox())!.width,
  );
});
