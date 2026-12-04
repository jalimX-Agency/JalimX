import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function run(name, vp, mobile) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: mobile, isMobile: mobile });
  const p = await ctx.newPage();
  await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com");
  await p.fill('input[type="password"]', "password");
  await p.click('button[type="submit"]');
  await p.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 20000 });
  await p.goto("http://localhost:3200/admin/invoices", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500); await p.locator("button[aria-label=Dismiss]").click({timeout:3000}).catch(()=>{}); await p.waitForTimeout(300);
  await p.screenshot({ path: `/downloads/inv-${name}-list.png`, fullPage: !mobile }); if (mobile) { await p.evaluate(() => window.scrollTo(0, 700)); await p.waitForTimeout(300); await p.screenshot({ path: `/downloads/inv-${name}-rows.png` }); await p.evaluate(() => window.scrollTo(0, 0)); }
  await p.locator("button[aria-label^='Actions for FAC-2026-0044']").first().scrollIntoViewIfNeeded();
  await p.locator("button[aria-label^='Actions for FAC-2026-0041']").first().click(); await p.waitForTimeout(400);
  await p.screenshot({ path: `/downloads/inv-${name}-menu.png` });
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  await p.locator("button[aria-pressed]", { hasText: /^Late/ }).first().click(); await p.waitForTimeout(700);
  await p.screenshot({ path: `/downloads/inv-${name}-latefilter.png` });
  await p.locator("button[aria-pressed]", { hasText: /^Late/ }).first().click(); await p.waitForTimeout(500);
  await p.locator("button:visible", { hasText: /quick invoice/i }).first().click();
  await p.waitForTimeout(500);
  await p.locator('input[placeholder="Name or company"]').fill("Walk-in customer (demo)");
  await p.locator('input[aria-label="Line 1 description"]').fill("Logo design");
  await p.locator('input[aria-label="Line 1 price"]').fill("1800");
  await p.screenshot({ path: `/downloads/inv-${name}-modal.png` });
  await p.locator("button", { hasText: /create invoice/i }).click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `/downloads/inv-${name}-done.png` });
  await p.locator("button", { hasText: /^close$/i }).click();
  await p.waitForTimeout(500);
  await p.goto("http://localhost:3200/admin/reports", { waitUntil: "networkidle" });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `/downloads/inv-${name}-reports.png` });
  await ctx.close();
}
await run("desktop", { width: 1440, height: 900 }, false);
await run("phone", { width: 390, height: 844 }, true);
await b.close();
