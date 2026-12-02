import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
await page.fill('input[type="email"]', "jalimxagency@gmail.com");
await page.fill('input[type="password"]', "password");
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
await page.goto(`${APP}/admin`, { waitUntil: "networkidle" });
await page.waitForSelector("main h1", { timeout: 15000 });
await page.waitForTimeout(600);
// Drill-down modal
await page.getByText("Where from").first().click();
await page.waitForSelector("dialog[open]", { timeout: 10000 });
await page.waitForTimeout(700);
await page.screenshot({ path: "/downloads/ui-today-modal.png" });
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
// Quick-action confirm
await page.getByRole("button", { name: "Mark paid" }).first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: "/downloads/ui-today-confirm.png" });
await browser.close();
console.log("ok");
