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
  await page.getByRole("tab", { name: /Logins/ }).click();
  await page.waitForTimeout(700);
}
async function withPage(width, height, fn) {
  const page = await browser.newPage({ viewport: { width, height } });
  await login(page);
  await fn(page);
  await page.close();
}
await withPage(1440, 950, async (p) => {
  await p.getByRole("checkbox", { name: /Select Booking engine/ }).check();
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/downloads/before-tabs-logins-selected-desktop.png", fullPage: true });
  console.log("selected");
});
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: "Edit" }).first().click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: "/downloads/before-tabs-logins-edit-desktop.png", fullPage: true });
  console.log("edit");
});
await browser.close();
