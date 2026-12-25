// Shared setup for the end-to-end tests: a signed-in demo user with known data and a fixed clock.
import { expect, type Page } from "@playwright/test";

export const U = "00000000-0000-4000-8000-000000000001";
const NOW = "2026-12-22T08:00:00.000Z";
export const row = (k: Record<string, unknown>) => ({ user_id: U, created_at: NOW, updated_at: NOW, ...k });

export const profile = (extra: Record<string, unknown> = {}) => ({
  id: U, user_id: U, display_name: "Val", gender: "woman", onboarded_at: NOW, show_daily: true, show_food: true, show_presents: true,
  menu_pages: ["quarter", "clipboard"], show_clipboard: true, show_family: false, calm_mode: false, daily_layout: {}, food_layout: {},
  birth_month: null, birth_day: null, birth_year: null, share_birth_year: false, dismissed_prompts: [], area_colors: {}, show_area_colors: false,
  weekly_planning: false, weekly_planning_through: null, track_water: false, track_bowel: false, glass_ml: 300, water_unit: "ml",
  show_travel: true, show_ideas: true, created_at: NOW, updated_at: NOW, ...extra,
});

/** Fixed day (Thu Dec 24, 2026, 10:00), demo data in the browser, and errors collected. */
export async function start(page: Page, data: Record<string, unknown[]> = {}, opts: { at?: Date; theme?: "light" | "dark" } = {}) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    // Network refusals (Google sign-in, Expo dev hosts) aren't app errors.
    if (m.type() === "error" && !/Failed to load resource|net::ERR|accounts\.google|expo\.dev/.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  await page.clock.install({ time: opts.at ?? new Date(2026, 11, 24, 10, 0) });
  await page.goto("/");
  await page.evaluate(
    ([all, theme]) => {
      localStorage.clear();
      for (const [table, rows] of Object.entries(all as Record<string, unknown[]>)) localStorage.setItem(`fp.demo.${table}`, JSON.stringify(rows));
      if (theme) localStorage.setItem("fp.theme", theme as string);
    },
    [{ profiles: [profile()], ...data } as Record<string, unknown[]>, opts.theme ?? null] as [Record<string, unknown[]>, string | null],
  );
  return errors;
}

export async function scrollDown(page: Page, by = 2000) {
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, by);
  await page.waitForTimeout(300);
}

export const noErrors = (errors: string[]) => expect(errors, errors.join("\n")).toEqual([]);

/** The Week page (phones open on Today first). */
export async function openWeek(page: Page) {
  await page.goto("/");
  await page.waitForTimeout(1500);
  if (page.url().includes("/today")) await page.getByText("Week", { exact: true }).filter({ visible: true }).first().click();
  await page.waitForTimeout(1000);
}
