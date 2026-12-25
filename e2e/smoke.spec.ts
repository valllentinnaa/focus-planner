// End-to-end checks of the main flows on desktop and phone. Every test also fails on any uncaught
// error in the page. Add a test here with every feature or fix.
import { expect, test } from "@playwright/test";
import { noErrors, openWeek, profile, row, scrollDown, start } from "./helpers";

const PAGES = ["/", "/today", "/quarter", "/month", "/food", "/presents", "/clipboard", "/ideas", "/vision", "/travel", "/settings"];

for (const theme of ["light", "dark"] as const) {
  test(`every page opens without errors (${theme})`, async ({ page }) => {
    const errors = await start(page, { quarters: [row({ id: "q1", start_date: "2026-11-02", theme: "Arrive", planned: false, theme_done: false })] }, { theme });
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForTimeout(1200);
      // Screens stay mounted when you move on, so look for the one on show.
      await expect(page.locator("#fp-screen:visible").first(), path).toBeVisible();
    }
    noErrors(errors);
  });
}

test("Today: back and forward work, even after opening an old date", async ({ page }) => {
  const errors = await start(page);
  await page.goto("/today?date=2026-12-22");
  await expect(page.getByText("Dec 24, 2026").first()).toBeVisible();
  const prev = page.locator('[aria-label="Previous"]:visible').first();
  await prev.click();
  await expect(page).toHaveURL(/date=2026-12-23/);
  await prev.click();
  await expect(page).toHaveURL(/date=2026-12-22/);
  noErrors(errors);
});

test("Vacation: switching off ends every vacation on today", async ({ page }) => {
  const errors = await start(page, {
    away_periods: [
      row({ id: "a1", kind: "vacation", start_date: "2026-12-23", end_date: null, title: "", source_key: null, countries: [] }),
      row({ id: "a2", kind: "vacation", start_date: "2026-12-20", end_date: "2027-01-02", title: "", source_key: "gcal:x", countries: [] }),
    ],
  });
  await page.goto("/today");
  await expect(page.getByLabel("Vacation mode").filter({ visible: true }).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.vacation)).toBe("1");
  await page.goto("/settings");
  const toggle = page.getByText("Vacation", { exact: true }).first();
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.vacation ?? null)).toBeNull();
  await page.reload();
  await page.goto("/today");
  await expect(page.getByLabel("Vacation mode").filter({ visible: true })).toHaveCount(0);
  noErrors(errors);
});

test("Vacation that ended yesterday: the week is back to normal, with Welcome back", async ({ page }) => {
  const errors = await start(
    page,
    {
      away_periods: [
        row({ id: "a1", kind: "vacation", start_date: "2026-12-20", end_date: "2026-12-24", title: "", source_key: "gcal:x", countries: [] }),
        row({ id: "a2", kind: "vacation", start_date: "2026-12-24", end_date: "2026-12-24", title: "", source_key: null, countries: [] }),
      ],
    },
    { at: new Date(2026, 11, 25, 8, 0) },
  );
  await openWeek(page);
  await expect(page.getByText(/Welcome back/)).toBeVisible();
  await expect(page.getByLabel("Vacation mode").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText("Vacation Dec 24")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.dataset.vacation ?? null)).toBeNull();
  noErrors(errors);
});

test("Vacation look: the bottom bar and dialogs stay solid", async ({ page, isMobile }) => {
  const errors = await start(page, { away_periods: [row({ id: "a1", kind: "vacation", start_date: "2026-12-20", end_date: null, title: "", source_key: null, countries: [] })] });
  await page.goto("/today");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.vacation)).toBe("1");
  // rgb(), not rgba(): nothing shows through.
  if (isMobile) await expect(page.locator("#fp-bottom-nav:visible").first()).toHaveCSS("background-color", /^rgb\(/);
  const card = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--fp-card").trim());
  expect(card).toMatch(/^#[0-9a-f]{6}$/i);
  noErrors(errors);
});

test("Travel: add a trip with the range calendar, day plan and packing list", async ({ page, isMobile }) => {
  const errors = await start(page, { profiles: [profile({ menu_pages: ["quarter", "travel"] })] });
  await page.goto("/travel");
  await page.getByText("+ New trip").click();
  await page.keyboard.type("Lisbon & Madrid");
  await expect(page.getByLabel(/Choose the flags/)).toContainText("🇵🇹");
  await page.getByText("+ Add dates").click();
  await page.getByLabel("Next month").click();
  await page.getByLabel("Thursday, January 7, 2027").click();
  await page.getByLabel("Saturday, January 9, 2027").click();
  await expect(page.getByText("3 days")).toBeVisible();
  await page.getByPlaceholder("Add a name or an email").fill("Ana");
  await page.keyboard.press("Enter");
  await page.getByText("Add trip", { exact: true }).click();
  await expect(page.getByText("Lisbon & Madrid")).toBeVisible();
  await expect(page.getByText("With Ana")).toBeVisible();
  await expect(page.getByPlaceholder("Something to pack", { exact: true })).toHaveCount(12); // the example list
  await expect(page.getByText(/Saturday\s+Jan 9/)).toBeVisible();
  // Sections stack (phone) or sit side by side (desktop), never on top of each other.
  const packing = await page.getByText("Packing", { exact: true }).boundingBox();
  const before = await page.getByText("Before you go", { exact: true }).boundingBox();
  if (isMobile) expect(before!.y).toBeGreaterThan(packing!.y + 300);
  else expect(before!.x).toBeGreaterThan(packing!.x + 100);
  // Survives a reload.
  await page.reload();
  await expect(page.getByText("Lisbon & Madrid")).toBeVisible();
  await expect(page.getByPlaceholder("Something to pack", { exact: true })).toHaveCount(12);
  noErrors(errors);
});

test("12W: completing early asks first", async ({ page }) => {
  const errors = await start(page, { quarters: [row({ id: "q1", start_date: "2026-11-02", theme: "Arrive", planned: false, theme_done: false })] });
  await page.goto("/quarter");
  await page.getByText("Complete 12W", { exact: true }).first().click();
  await expect(page.getByText("Complete your 12W now?")).toBeVisible();
  await page.getByText("Keep going").click();
  await expect(page.getByText("Complete your 12W now?")).toHaveCount(0);
  noErrors(errors);
});

test("12W started mid-week: this week is week 1, no planning prompt", async ({ page }) => {
  const errors = await start(page, { quarters: [row({ id: "q1", start_date: "2026-12-21", theme: "", planned: false, theme_done: false })] });
  await page.goto("/?started=2026-12-21");
  await expect(page.getByText("This week is week 1")).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.getByText("Plan your week")).toHaveCount(0);
  noErrors(errors);
});

test("Vision: make a board on the 12W page and open it on the Vision page", async ({ page }) => {
  const errors = await start(page, { quarters: [row({ id: "q1", start_date: "2026-11-02", theme: "Arrive", planned: false, theme_done: false })] });
  await page.goto("/quarter");
  await scrollDown(page, 4000);
  await page.getByText("+ Vision board").click();
  await page.getByText("Create a board").click();
  await page.getByPlaceholder("Name it (e.g. 2027, Spring)").fill("2027");
  await page.waitForTimeout(1000); // let the save land before leaving
  await page.goto("/vision");
  await expect(page.getByPlaceholder("Name it (e.g. 2027, Spring)").filter({ visible: true }).first()).toHaveValue("2027");
  noErrors(errors);
});

test("Settings: Accessibility sits at the bottom and text size sticks", async ({ page }) => {
  const errors = await start(page);
  await page.goto("/settings");
  await scrollDown(page, 8000);
  await page.getByText("Large", { exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).not.toBe("");
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("fp.textSize"))).toBe("large");
  noErrors(errors);
});

test("Dates are picked on a calendar (vacation end date, Today)", async ({ page }) => {
  const errors = await start(page, { away_periods: [row({ id: "a1", kind: "vacation", start_date: "2026-12-23", end_date: null, title: "", source_key: null, countries: [] })] });
  await page.goto("/settings");
  const until = page.getByText("Until", { exact: true }).filter({ visible: true }).first();
  await until.scrollIntoViewIfNeeded();
  await page.getByLabel(/No end date\. Pick a date/).filter({ visible: true }).first().click();
  await expect(page.getByText("Tap a day")).toBeVisible();
  await page.getByLabel("Thursday, December 31, 2026").click();
  await expect(page.getByText("Dec 31, 2026").filter({ visible: true }).first()).toBeVisible();
  await page.goto("/today");
  await page.getByLabel("Edit date").filter({ visible: true }).first().click();
  await page.getByLabel("Monday, December 21, 2026").click();
  await expect(page).toHaveURL(/date=2026-12-21/);
  noErrors(errors);
});
