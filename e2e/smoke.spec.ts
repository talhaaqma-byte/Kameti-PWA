import { expect, test } from "@playwright/test";

test("renders the Kameti foundation", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: "Reliable records for every rupee.",
    }),
  ).toBeVisible();
});
