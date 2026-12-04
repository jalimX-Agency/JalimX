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
  await p.goto("http://localhost:3200/admin", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  await p.locator("button", { hasText: /^Issue invoice$/ }).first().click();
  await p.waitForTimeout(500);
  await p.locator("dialog[open] button").last().click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `/downloads/guard-${name}-dialog.png` });
  await ctx.close();
}
await run("desktop", { width: 1440, height: 900 }, false);
await run("phone", { width: 390, height: 844 }, true);
await b.close();
