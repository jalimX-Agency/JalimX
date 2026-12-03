// Before shots: open states inside the Work and Logins tabs.
import { chromium } from "playwright";

const APP = "http://localhost:3200";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

async function login(page) {
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
  await page.goto(`${APP}/admin/clients/1`, { waitUntil: "networkidle" });
  await page.waitForSelector("main h1", { timeout: 15000 });
  await page.waitForTimeout(700);
}

async function shot(page, name) {
  await page.screenshot({ path: `/downloads/${name}.png`, fullPage: true });
  console.log(`${name}.png`);
}

async function withPage(width, height, fn) {
  const page = await browser.newPage({ viewport: { width, height } });
  await login(page);
  await fn(page);
  await page.close();
}

// Work row opened: the inline editor.
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /Website redesign/ }).click();
  await p.waitForTimeout(700);
  await shot(p, "before-tabs-work-open-desktop");
});

// Work editor, Tasks section.
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /Website redesign/ }).click();
  await p.waitForTimeout(700);
  await p.getByRole("button", { name: /^Tasks/ }).click();
  await p.waitForTimeout(500);
  await shot(p, "before-tabs-work-tasks-desktop");
});

// Work editor on mobile.
await withPage(390, 844, async (p) => {
  await p.getByRole("button", { name: /Website redesign/ }).click();
  await p.waitForTimeout(700);
  await shot(p, "before-tabs-work-open-mobile");
});

// Logins: one selected, the handover bar.
await withPage(1440, 950, async (p) => {
  await p.getByRole("tab", { name: /Logins/ }).click();
  await p.waitForTimeout(500);
  await p.locator("ul li").first().locator('input[type="checkbox"]').check();
  await p.waitForTimeout(400);
  await shot(p, "before-tabs-logins-selected-desktop");
});

// Logins: editing one.
await withPage(1440, 950, async (p) => {
  await p.getByRole("tab", { name: /Logins/ }).click();
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: "Edit" }).first().click();
  await p.waitForTimeout(500);
  await shot(p, "before-tabs-logins-edit-desktop");
});

await browser.close();
