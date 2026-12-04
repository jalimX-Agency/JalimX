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
  await p.goto("http://localhost:3200/admin/reports", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500); await p.locator("button[aria-label=Dismiss]").click({timeout:3000}).catch(()=>{}); await p.waitForTimeout(300);
  await p.screenshot({ path: `/downloads/reports-${name}-top.png`, fullPage: !mobile });
  if (mobile) { await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(400); await p.screenshot({ path: `/downloads/reports-${name}-bottom.png` }); await p.evaluate(() => window.scrollTo(0, 0)); }
  await p.locator("button:visible", { hasText: /\+ expense/i }).first().click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `/downloads/reports-${name}-modal.png` });
  await ctx.close();
}
await run("desktop", { width: 1440, height: 900 }, false);
await run("phone", { width: 390, height: 844 }, true);
await b.close();
