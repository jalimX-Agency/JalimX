// Screenshot runner for the admin UI against the mock API.
// Usage: node scripts/ux-shoot.mjs <out-prefix> [path]
import { chromium } from "playwright";

const prefix = process.argv[2] ?? "/downloads/ui";
const route = process.argv[3] ?? "/admin";
const APP = "http://localhost:3200";

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

async function shot(name, width, height, actions) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  // Sign in through the real form (mock API accepts anything).
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
  await page.goto(`${APP}${route}`, { waitUntil: "networkidle" });
  await page.waitForSelector("main h1", { timeout: 15000 });
  await page.waitForTimeout(800);
  if (actions) await actions(page);
  await page.screenshot({ path: `${prefix}-${name}.png`, fullPage: true });
  await page.close();
  console.log(`${prefix}-${name}.png`);
}

await shot("desktop", 1440, 950);
await shot("mobile", 390, 844);
await browser.close();
