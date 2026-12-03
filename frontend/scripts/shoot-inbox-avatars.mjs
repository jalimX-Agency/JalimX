// Avatar shots: list rows, thread header, rail Photo row; desktop + mobile.
import { chromium } from "playwright";

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
await p.fill('input[type="email"]', "a@b.c");
await p.fill('input[type="password"]', "x");
await p.click('button[type="submit"]');
await p.waitForURL("**/admin**", { timeout: 15000 });
await p.goto("http://localhost:3200/admin/inbox?c=1", { waitUntil: "networkidle" });
await p.waitForTimeout(2000);
await p.screenshot({ path: "/downloads/app-inbox-v4-avatars-desktop.png" });
console.log("avatars-desktop");

const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await m.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
await m.fill('input[type="email"]', "a@b.c");
await m.fill('input[type="password"]', "x");
await m.click('button[type="submit"]');
await m.waitForURL("**/admin**", { timeout: 15000 });
await m.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await m.waitForTimeout(1500);
await m.screenshot({ path: "/downloads/app-inbox-v4-avatars-list-mobile.png" });
console.log("avatars-list-mobile");
await b.close();
console.log("done");
