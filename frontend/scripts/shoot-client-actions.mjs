// Action shots for the client detail page: Remind toast, +Invoice deep-link.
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
  await page.waitForTimeout(900);
}

// 1. Remind quick action -> toast confirm (desktop).
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  await login(page);
  await page.getByRole("button", { name: /Remind ·/ }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/downloads/after-client-remind-desktop.png" });
  console.log("after-client-remind-desktop.png");
  await page.close();
}

// 2. "+ Invoice" quick action -> Money tab opens with the starter (desktop).
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  await login(page);
  await page.getByRole("button", { name: "+ Invoice", exact: true }).first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/downloads/after-client-invoice-desktop.png", fullPage: true });
  console.log("after-client-invoice-desktop.png");
  await page.close();
}

await browser.close();
