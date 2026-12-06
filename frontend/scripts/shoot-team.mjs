import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const B = "http://localhost:3200";
for (const [n, w, h, t] of [["desktop", 1280, 860, false], ["phone", 390, 844, true]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: t });
  const p = await ctx.newPage();
  await p.goto(B + "/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com"); await p.fill('input[type="password"]', "password"); await p.keyboard.press("Enter");
  await p.waitForURL(/admin\/(?!login)/);
  await p.goto(B + "/admin/security", { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  await p.screenshot({ path: `/downloads/team-built-security-${n}.png`, fullPage: true });
  await p.goto(B + "/admin/settings/team", { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  await p.getByRole("button", { name: "Devices" }).nth(1).click(); await p.waitForTimeout(1200);
  await p.screenshot({ path: `/downloads/team-built-devices-${n}.png` });
  await ctx.close();
}
await b.close();
