import { test } from "../acceptance/support/app";

const pages = [
  { name: "home", path: "/" },
  { name: "creators", path: "/creators" },
  { name: "stats", path: "/stats" },
];

for (const { name, path } of pages) {
  // No status checks: pages that don't exist yet are saved as their 404 page.
  test(`screenshot ${path}`, async ({ page }) => {
    await page.request.post("/api/sync");
    await page.goto(path);
    await page.screenshot({ path: `artifacts/screens/${name}.png` });
  });
}
