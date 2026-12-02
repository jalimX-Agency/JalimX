import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
await page.fill('input[type="email"]', "jalimxagency@gmail.com");
await page.fill('input[type="password"]', "password");
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
await page.goto(`${APP}/admin/tasks`, { waitUntil: "networkidle" });
await page.waitForSelector("main h1", { timeout: 15000 });
await page.waitForTimeout(600);
// Board view
await page.getByRole("button", { name: "Board" }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: "/downloads/after-tasks-board.png", fullPage: true });
// Task drawer
await page.getByRole("button", { name: "List" }).click();
await page.waitForTimeout(400);
await page.getByText("Send the November invoice").first().click();
await page.waitForTimeout(800);
await page.screenshot({ path: "/downloads/after-tasks-drawer.png" });
await browser.close();
console.log("ok");
