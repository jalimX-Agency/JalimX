// Screenshot runner for the client detail page, one shot per tab.
// Usage: node scripts/shoot-detail.mjs <out-prefix> [client-id]
import { chromium } from "playwright";

const prefix = process.argv[2] ?? "/downloads/client-detail";
const clientId = process.argv[3] ?? "1";
const APP = "http://localhost:3200";
const TABS = ["Work", "Money", "Logins", "Details"];

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

async function shot(name, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
  await page.goto(`${APP}/admin/clients/${clientId}`, { waitUntil: "networkidle" });
  await page.waitForSelector("main h1", { timeout: 15000 });
  await page.waitForTimeout(900);
  for (const tab of TABS) {
    const btn = page.getByRole("tab", { name: tab });
    if (!(await btn.count())) continue;
    await btn.click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${prefix}-${tab.toLowerCase()}-${name}.png`, fullPage: true });
    console.log(`${prefix}-${tab.toLowerCase()}-${name}.png`);
  }
  await page.close();
}

await shot("desktop", 1440, 950);
await shot("mobile", 390, 844);
await browser.close();
