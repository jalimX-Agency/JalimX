// After shots: Money tab with dialog-per-document. Order matters: the settle
// flow mutates mock state, so all "fresh" shots run before it.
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
  await page.getByRole("tab", { name: /Money/ }).click();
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

// Fresh state first.
await withPage(1440, 950, async (p) => shot(p, "after-money-list-desktop"));
await withPage(390, 844, async (p) => shot(p, "after-money-list-mobile"));
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /FAC-2026-036/ }).click();
  await p.waitForTimeout(700);
  await shot(p, "after-money-invoice-desktop");
});
await withPage(390, 844, async (p) => {
  await p.getByRole("button", { name: /FAC-2026-036/ }).click();
  await p.waitForTimeout(700);
  await shot(p, "after-money-invoice-mobile");
});
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /DEV-2026-018/ }).click();
  await p.waitForTimeout(700);
  await shot(p, "after-money-quote-desktop");
});
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /Extra photography/ }).click();
  await p.waitForTimeout(700);
  await shot(p, "after-money-draft-desktop");
});

// Settle flow last: pay swap, then the settled invoice.
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /FAC-2026-036/ }).click();
  await p.waitForTimeout(700);
  await p.getByRole("button", { name: "Record a payment" }).click();
  await p.waitForTimeout(500);
  await shot(p, "after-money-pay-desktop");
  await p.getByRole("button", { name: "Record it" }).click();
  await p.waitForTimeout(900);
  await shot(p, "after-money-settled-desktop");
});

await browser.close();
