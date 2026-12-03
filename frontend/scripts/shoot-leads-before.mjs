import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function login(page) {
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
}
async function withPage(width, height, fn) {
  const page = await browser.newPage({ viewport: { width, height } });
  await login(page);
  await fn(page);
  await page.close();
}
async function shot(p, name) {
  await p.screenshot({ path: `/downloads/${name}.png` });
  console.log(name);
}
await withPage(1440, 950, async (p) => {
  await p.goto(`${APP}/admin/leads`, { waitUntil: "networkidle" });
  await p.waitForTimeout(800);
  await shot(p, "before-leads-list-desktop");
});
await withPage(1440, 950, async (p) => {
  await p.goto(`${APP}/admin/leads/91`, { waitUntil: "networkidle" });
  await p.waitForTimeout(800);
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot(p, "before-leads-detail-desktop");
});
await withPage(390, 844, async (p) => {
  await p.goto(`${APP}/admin/leads`, { waitUntil: "networkidle" });
  await p.waitForTimeout(800);
  await shot(p, "before-leads-list-mobile");
});
await withPage(390, 844, async (p) => {
  await p.goto(`${APP}/admin/leads/91`, { waitUntil: "networkidle" });
  await p.waitForTimeout(800);
  await shot(p, "before-leads-detail-mobile");
});
await browser.close();
