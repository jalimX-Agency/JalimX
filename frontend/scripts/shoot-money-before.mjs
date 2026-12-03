// Before shots of the Money tab's open states: issued invoice panel, draft editor.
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
  await page.getByRole("tab", { name: /Money/ }).click();
  await page.waitForTimeout(700);
}

async function run(name, width, height) {
  // Issued invoice, opened.
  {
    const page = await browser.newPage({ viewport: { width, height } });
    await login(page);
    await page.getByRole("button", { name: /FAC-2026-036/ }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `/downloads/before-money-issued-${name}.png`, fullPage: true });
    console.log(`before-money-issued-${name}.png`);
    await page.close();
  }
  // Draft quote, opened (the draft editor).
  {
    const page = await browser.newPage({ viewport: { width, height } });
    await login(page);
    await page.getByRole("button", { name: /Website redesign - phase 2/ }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `/downloads/before-money-draft-${name}.png`, fullPage: true });
    console.log(`before-money-draft-${name}.png`);
    await page.close();
  }
}

await run("desktop", 1440, 950);
await run("mobile", 390, 844);
await browser.close();
