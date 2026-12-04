// Row actions menu: open on desktop + mobile, screenshots, basic checks.
import { chromium } from "playwright";

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const failures = [];

async function login(p) {
  await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com");
  await p.fill('input[type="password"]', "demo-password");
  await p.click('button[type="submit"]');
  await p.waitForURL("**/admin**", { timeout: 15000 });
  await p.waitForTimeout(3500);
}

async function run(p, label, shot) {
  await login(p);
  await p.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  const more = p.getByRole("button", { name: "More actions", exact: true }).nth(1);
  await more.click();
  await p.waitForTimeout(400);
  const menu = p.getByRole("menu");
  const items = await menu.getByRole("menuitem").allTextContents();
  console.log(label, "menu items:", JSON.stringify(items));
  for (const want of ["in", "ollow up", "Later · back tomorrow 9:00", "one"])
    if (!items.some((t) => t.includes(want))) failures.push(`${label}: missing menu item ${want}`);
  const r = await p.evaluate(() => ({ scroll: document.scrollingElement.scrollWidth, inner: window.innerWidth }));
  if (r.scroll > r.inner + 1) failures.push(`${label}: horizontal overflow with menu open ${r.scroll}>${r.inner}`);
  await p.screenshot({ path: shot });
  console.log("shot", shot);
  // Action works and closes the menu.
  await menu.getByRole("menuitem").first().dispatchEvent("click");
  await p.waitForTimeout(800);
  if (await menu.isVisible().catch(() => false)) failures.push(`${label}: menu stayed open after action`);
  const pinned = await p.evaluate(() => document.body.innerText.includes("Unpin"));
  console.log(label, "pin applied (menu offers Unpin somewhere):", pinned);
  await p.close();
}

await run(await b.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 }), "desktop", "/downloads/app-inbox-v4-rowmenu-desktop.png");
await run(await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), "mobile", "/downloads/app-inbox-v4-rowmenu-mobile.png");
await b.close();
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
console.log("done, all checks passed");
