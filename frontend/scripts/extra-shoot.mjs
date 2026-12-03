// Modal + toast shots for the Clients page, against the mock API.
import { chromium } from "playwright";

const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function pageAt(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
  await page.goto(`${APP}/admin/clients`, { waitUntil: "networkidle" });
  await page.waitForSelector("main h1", { timeout: 15000 });
  await page.waitForTimeout(700);
  return page;
}

// 1. The New client modal, desktop.
let page = await pageAt(1440, 950);
await page.click('text=+ New client');
await page.waitForSelector("dialog[open]", { timeout: 8000 });
await page.waitForTimeout(500);
await page.screenshot({ path: "/downloads/after-clients-modal-desktop.png" });
await page.close();
console.log("modal desktop done");

// 2. The New client modal, mobile.
page = await pageAt(390, 844);
await page.click('text=+ New client');
await page.waitForSelector("dialog[open]", { timeout: 8000 });
await page.waitForTimeout(500);
await page.screenshot({ path: "/downloads/after-clients-modal-mobile.png", fullPage: true });
await page.close();
console.log("modal mobile done");

// 3. Saved: toast + the new row in the list (desktop).
page = await pageAt(1440, 950);
await page.click('text=+ New client');
await page.waitForSelector("dialog[open]", { timeout: 8000 });
await page.fill('dialog input[aria-label="Business name"]', "Villa Serena");
await page.click('dialog button[type="submit"]');
await page.waitForSelector("text=Added - Villa Serena", { timeout: 8000 });
await page.waitForTimeout(400);
await page.screenshot({ path: "/downloads/after-clients-toast-desktop.png" });
await page.close();
console.log("toast done");

await browser.close();
