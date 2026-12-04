import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
// mobile open conversation: header icons + composer
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await m.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
await m.fill('input[type="email"]', "jalimxagency@gmail.com");
await m.fill('input[type="password"]', "demo-password");
await m.click('button[type="submit"]');
await m.waitForURL("**/admin**", { timeout: 15000 });
await m.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await m.waitForTimeout(2500);
await m.getByText("Atlas Trek Co.").first().click();
await m.waitForTimeout(2000);
await m.screenshot({ path: "/downloads/app-inbox-v4-thread-mobile.png" });
const r = await m.evaluate(() => ({ scroll: document.scrollingElement.scrollWidth, inner: window.innerWidth }));
console.log("mobile thread overflow:", JSON.stringify(r));
// desktop open conversation
const d = await b.newPage({ viewport: { width: 1440, height: 950 } });
await d.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await d.waitForTimeout(2500);
await d.getByText("Atlas Trek Co.").first().click();
await d.waitForTimeout(2000);
await d.screenshot({ path: "/downloads/app-inbox-v4-thread-desktop.png" });
console.log("desktop thread shot ok");
await b.close();
