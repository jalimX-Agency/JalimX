import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const fails = [];
async function login(p) {
  await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com");
  await p.fill('input[type="password"]', "demo-password");
  await p.click('button[type="submit"]');
  await p.waitForURL("**/admin**", { timeout: 15000 });
}
// MOBILE: compact header + header menu + link modal + playback
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
m.on("console", (msg) => { if (msg.type() === "warning" && msg.text().includes("voice note")) console.log("CONSOLE:", msg.text()); });
await login(m);
await m.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await m.waitForTimeout(2500);
await m.getByText("Atlas Trek Co.").first().click();
await m.waitForTimeout(2500);
const headerH = await m.evaluate(() => document.querySelector("header")?.getBoundingClientRect().height);
console.log("mobile header height:", headerH);
if (headerH > 90) fails.push(`header too tall: ${headerH}px`);
// header has no flag/clock/check action buttons anymore
const hdrBtns = await m.evaluate(() => [...document.querySelectorAll("header button[title]")].map(x => x.title).filter(t => /Follow up|Later|Done/.test(t)));
if (hdrBtns.length) fails.push("header still has action buttons: " + hdrBtns.join(","));
// open header dots menu
await m.locator("header").getByRole("button", { name: "More actions" }).click();
await m.waitForTimeout(400);
const items = await m.getByRole("menu").getByRole("menuitem").allTextContents();
console.log("header menu items:", JSON.stringify(items));
for (const want of ["Follow up", "Later · back tomorrow 9:00", "Done", "Open client"])
  if (!items.some((t) => t.toLowerCase().includes(want.toLowerCase()))) fails.push("missing header menu item: " + want);
await m.screenshot({ path: "/downloads/app-inbox-v5-headermenu-mobile.png" });
await m.keyboard.press("Escape");
await m.waitForTimeout(300);
// playback: open the Riad thread (has a voice note), press play, expect time to advance
await m.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await m.waitForTimeout(2500);
await m.getByText("Riad Dar Zellige").first().click();
await m.waitForTimeout(2500);
const pill = m.getByRole("button", { name: "Play", exact: true }).first();
await pill.click();
await m.waitForTimeout(1600);
const played = await m.evaluate(() => {
  const t = [...document.querySelectorAll("span")].find(s => /^0:0[1-9]/.test(s.textContent ?? ""));
  return t?.textContent ?? null;
});
console.log("playback timer after 1.6s:", played);
if (!played) fails.push("voice note did not start playing in Chromium");
const broken = await m.getByRole("button", { name: /would not play/ }).count();
if (broken) fails.push("player went to broken state");
await m.screenshot({ path: "/downloads/app-inbox-v5-thread-mobile.png" });
await m.close();
// DESKTOP: header one line with visible dots
const d = await b.newPage({ viewport: { width: 1440, height: 950 } });
await login(d);
await d.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await d.waitForTimeout(2500);
await d.getByText("Atlas Trek Co.").first().click();
await d.waitForTimeout(2000);
const dotsVisible = await d.locator("header").getByRole("button", { name: "More actions" }).isVisible();
console.log("desktop header dots visible:", dotsVisible);
if (!dotsVisible) fails.push("desktop header dots not visible");
await d.locator("header").getByRole("button", { name: "More actions" }).click();
await d.waitForTimeout(400);
await d.screenshot({ path: "/downloads/app-inbox-v5-headermenu-desktop.png" });
await d.keyboard.press("Escape");
await d.close();
await b.close();
if (fails.length) { console.log("FAILURES:", fails.join(" | ")); process.exit(1); }
console.log("all header + audio checks passed");
