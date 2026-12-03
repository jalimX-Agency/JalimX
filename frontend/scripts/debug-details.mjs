import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
await page.fill('input[type="email"]', "jalimxagency@gmail.com");
await page.fill('input[type="password"]', "password");
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
await page.goto(`${APP}/admin/clients/1`, { waitUntil: "networkidle" });
await page.getByRole("tab", { name: /details/i }).click();
await page.waitForTimeout(900);
const bar = await page.evaluate(() => {
  const el = [...document.querySelectorAll("div.fixed")].find((d) => d.textContent?.includes("Unsaved changes") || d.textContent?.includes("Save"));
  return el ? { visible: !el.className.includes("translate-y-full"), text: el.textContent?.trim().slice(0, 80) } : null;
});
console.log("save bar on load:", JSON.stringify(bar));
await page.screenshot({ path: "/downloads/debug-details-load.png", fullPage: false });
await browser.close();
