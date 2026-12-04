import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
await p.fill('input[type="email"]', "jalimxagency@gmail.com");
await p.fill('input[type="password"]', "demo-password");
await p.click('button[type="submit"]');
await p.waitForURL("**/admin**", { timeout: 15000 });
await p.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await p.waitForTimeout(2500);
await p.evaluate(() => {
  window.__clicks = 0;
  window.__closes = 0;
  document.querySelectorAll('button[aria-label="More actions"]').forEach((el) =>
    el.addEventListener("click", () => window.__clicks++)
  );
  document.addEventListener("scroll", () => window.__closes++, true);
});
const trigger = p.getByRole("button", { name: "More actions", exact: true }).nth(1);
await trigger.focus();
await p.keyboard.press("Enter");
await p.waitForTimeout(120);
const probe = await p.evaluate(() => ({
  clicks: window.__clicks,
  scrolls: window.__closes,
  items: document.querySelectorAll('[role="menuitem"]').length,
  active: document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.slice(0, 20),
}));
console.log("t+120ms:", JSON.stringify(probe));
await p.waitForTimeout(400);
const probe2 = await p.evaluate(() => ({ items: document.querySelectorAll('[role="menuitem"]').length, scrolls: window.__closes }));
console.log("t+520ms:", JSON.stringify(probe2));
await b.close();
