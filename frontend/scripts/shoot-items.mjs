import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const B = "http://localhost:3200";
for (const [n, w, h, t] of [["desktop", 1280, 900, false], ["phone", 390, 844, true]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: t });
  const p = await ctx.newPage();
  await p.goto(B + "/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com"); await p.fill('input[type="password"]', "password"); await p.keyboard.press("Enter");
  await p.waitForURL(/admin\/(?!login)/);
  await p.goto(B + "/admin/settings/team", { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  await p.getByRole("button", { name: "What they can do per client" }).click(); await p.waitForTimeout(500);
  await p.getByRole("button", { name: /Client A.*Custom/ }).click(); await p.waitForTimeout(800);
  await p.evaluate(() => { document.querySelector("dialog").scrollTop = 99999; }); await p.waitForTimeout(300);
  await p.screenshot({ path: `/downloads/items-built-edit-${n}.png` });
  await p.getByRole("button", { name: /Choose logins/ }).click(); await p.waitForTimeout(800);
  await p.screenshot({ path: `/downloads/items-built-picker-${n}.png` });
  await p.getByLabel("Select all").check(); await p.waitForTimeout(300);
  await p.screenshot({ path: `/downloads/items-built-all-${n}.png` });
  await ctx.close();
}
await b.close();
