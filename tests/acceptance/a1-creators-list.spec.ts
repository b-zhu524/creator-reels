import { expect, test } from "./support/app";
import { clickAndSave, creatorRow, creatorRows, sync } from "./support/pages";

test("A1: the first run lists the creators from creators.yaml", async ({ page }) => {
  await page.goto("/creators");
  await expect(creatorRows(page)).toHaveCount(3);

  await sync(page);
  await page.reload();
  await expect(creatorRows(page)).toHaveCount(3);
  for (const name of ["Veritasium", "Vsauce", "MIT OpenCourseWare"]) {
    await expect(creatorRow(page, name)).toHaveCount(1);
  }
});

test("A1: later runs keep the saved list instead of seeding again", async ({ app, page }) => {
  await page.goto("/creators");
  await expect(creatorRows(page)).toHaveCount(3);
  await clickAndSave(page, creatorRows(page).first().getByRole("button", { name: "Remove" }));
  await expect(creatorRows(page)).toHaveCount(2);

  await app.restart();
  await page.goto("/creators");
  await expect(creatorRows(page)).toHaveCount(2);
});
