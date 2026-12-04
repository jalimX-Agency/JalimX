import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
await p.fill('input[type="email"]', "jalimxagency@gmail.com");
await p.fill('input[type="password"]', "password");
await p.click('button[type="submit"]');
await p.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 20000 });
await p.waitForTimeout(2500);
const pages = [["Tasks", "/admin/tasks"], ["Clients", "/admin/clients"], ["Inbox", "/admin/inbox"], ["Today", "/admin"]];
const out = {};
for (let round = 1; round <= 2; round++) {
  for (const [label, href] of pages) {
    const link = p.locator(`nav a[href="${href}"]`).first();
    await link.hover();
    await p.waitForTimeout(250); // a pointer rests on a link about this long before the click
    const t0 = Date.now();
    await link.click();
    await p.waitForFunction((h) => location.pathname === h, href);
    // Painted = the shape of the page is gone and real content is there.
    await p.waitForFunction(() => document.querySelectorAll("main .animate-pulse, .animate-pulse").length === 0 && document.body.innerText.length > 200, null, { timeout: 15000 });
    (out[label] ??= []).push(Date.now() - t0);
    await p.waitForTimeout(1200);
  }
}
console.log(JSON.stringify(out));
await b.close();
