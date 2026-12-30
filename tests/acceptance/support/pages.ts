import { type Locator, type Page, expect } from "@playwright/test";

export const creatorRows = (page: Page): Locator =>
  page.getByRole("list", { name: "Creators" }).getByRole("listitem");

export const creatorRow = (page: Page, name: string): Locator =>
  creatorRows(page).filter({ hasText: name });

export const feedItems = (page: Page, creator: string): Locator =>
  page.getByRole("article").filter({ hasText: creator });

export async function submitCreator(page: Page, input: string): Promise<void> {
  await page.getByRole("textbox", { name: "YouTube channel" }).fill(input);
  await page.getByRole("button", { name: "Add creator" }).click();
}

/** Does something that changes data and waits until the server has answered. */
async function andSave(page: Page, action: () => Promise<unknown>): Promise<void> {
  const [saved] = await Promise.all([
    page.waitForResponse((response) => response.request().method() !== "GET"),
    action(),
  ]);
  expect(saved.ok()).toBe(true);
}

export const clickAndSave = (page: Page, control: Locator): Promise<void> =>
  andSave(page, () => control.click());

export const selectAndSave = (page: Page, control: Locator, label: string): Promise<void> =>
  andSave(page, () => control.selectOption({ label }));

export async function sync(page: Page): Promise<void> {
  const response = await page.request.post("/api/sync");
  expect(response.ok(), "POST /api/sync succeeds").toBe(true);
}
