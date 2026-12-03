import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function login(page) {
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
  await page.goto(`${APP}/admin/clients/1`, { waitUntil: "networkidle" });
  await page.waitForSelector("main h1", { timeout: 15000 });
  await page.getByRole("tab", { name: /logins/i }).click();
  await page.waitForTimeout(700);
}
async function withPage(width, height, fn) {
  const page = await browser.newPage({ viewport: { width, height } });
  await login(page);
  await fn(page);
  await page.close();
}
async function shot(p, name) {
  await p.screenshot({ path: `/downloads/${name}.png`, fullPage: true });
  console.log(name);
}
await withPage(1440, 950, async (p) => shot(p, "after-logins-list-desktop"));
await withPage(1440, 950, async (p) => {
  await p.getByText("Search ⌕").click();
  await p.waitForTimeout(400);
  await shot(p, "after-logins-search-desktop");
});
await withPage(1440, 950, async (p) => {
  await p.getByText("Booking engine (Cloudbeds)").click();
  await p.waitForSelector("dialog[open]", { timeout: 8000 });
  await p.waitForTimeout(400);
  await shot(p, "after-logins-modal-desktop");
});
await withPage(390, 844, async (p) => {
  await p.getByText("Booking engine (Cloudbeds)").click();
  await p.waitForSelector("dialog[open]", { timeout: 8000 });
  await p.waitForTimeout(400);
  await shot(p, "after-logins-modal-mobile");
});
await withPage(1440, 950, async (p) => {
  await p.getByText("Booking engine (Cloudbeds)").click();
  await p.waitForSelector("dialog[open]", { timeout: 8000 });
  await p.locator("dialog[open]").getByText("Show", { exact: true }).click();
  await p.waitForTimeout(700);
  await shot(p, "after-logins-reveal-desktop");
});
await withPage(1440, 950, async (p) => {
  await p.getByText("Booking engine (Cloudbeds)").click();
  await p.waitForSelector("dialog[open]", { timeout: 8000 });
  await p.locator("dialog[open]").getByRole("button", { name: "Edit" }).click();
  await p.waitForTimeout(500);
  await shot(p, "after-logins-edit-desktop");
});
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: "Send to client" }).click();
  await p.waitForSelector("dialog[open]", { timeout: 8000 });
  await p.waitForTimeout(400);
  await shot(p, "after-logins-send-desktop");
});
await browser.close();
