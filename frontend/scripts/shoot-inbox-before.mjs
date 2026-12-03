import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function login(p) {
  await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com");
  await p.fill('input[type="password"]', "password");
  await p.click('button[type="submit"]');
  await p.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
}
const d = await b.newPage({ viewport: { width: 1440, height: 950 } });
await login(d);
await d.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await d.waitForTimeout(900);
await d.screenshot({ path: "/downloads/before-inbox-list-desktop.png" });
await d.click('text=Riad Dar Zellige');
await d.waitForTimeout(1200);
await d.screenshot({ path: "/downloads/before-inbox-thread-desktop.png" });
const m = await b.newPage({ viewport: { width: 390, height: 844 } });
await login(m);
await m.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await m.waitForTimeout(900);
await m.click('text=Riad Dar Zellige');
await m.waitForTimeout(1200);
await m.screenshot({ path: "/downloads/before-inbox-thread-mobile.png" });
console.log("done");
await b.close();
