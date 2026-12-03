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
const state = await page.evaluate(() => {
  const el = [...document.querySelectorAll("div.fixed")].find((d) => d.querySelector("button"));
  return { visible: el ? !el.className.includes("translate-y-full") : null, text: el?.querySelector("p")?.textContent };
});
console.log("clean load:", JSON.stringify(state));
await browser.close();
