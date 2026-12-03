// Phone viewport + simulated iOS Safari (no ogg/opus): overflow checks,
// AAC path check, screenshots.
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

async function noOverflow(p, label) {
  const r = await p.evaluate(() => ({
    scroll: document.scrollingElement.scrollWidth,
    inner: window.innerWidth,
  }));
  console.log(label, JSON.stringify(r));
  if (r.scroll > r.inner + 1) failures.push(`${label}: horizontal overflow ${r.scroll} > ${r.inner}`);
}

{
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mediaRequests = [];
  p.on("request", (r) => { if (r.url().includes("/whatsapp/media/")) mediaRequests.push(r.url()); });
  // iOS Safari: no ogg/opus.
  await p.addInitScript(() => {
    const orig = Audio.prototype.canPlayType;
    Audio.prototype.canPlayType = function (t) {
      if (t && t.includes("ogg")) return "";
      return orig.call(this, t);
    };
  });
  await login(p);
  await p.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  await noOverflow(p, "mobile-list");
  await p.screenshot({ path: "/downloads/app-inbox-v4-mobile-list-fixed.png" });
  console.log("shot mobile-list");

  await p.goto("http://localhost:3200/admin/inbox?c=1", { waitUntil: "networkidle" });
  await p.waitForTimeout(4000);
  await noOverflow(p, "mobile-thread");
  const dur = await p.evaluate(() => {
    const m = [...document.querySelectorAll("span,div")].map((e) => e.textContent?.trim()).filter((t) => /^0:0[0-9]$/.test(t ?? ""));
    return m.slice(0, 3);
  });
  console.log("durations:", JSON.stringify(dur));
  console.log("media-requests:", JSON.stringify(mediaRequests));
  if (!mediaRequests.some((u) => u.includes("format=aac"))) failures.push("player did not request format=aac on the no-ogg path");
  if (!dur.includes("0:07")) failures.push("duration is not the real 0:07 on the aac path: " + JSON.stringify(dur));
  await p.screenshot({ path: "/downloads/app-inbox-v4-mobile-thread-fixed.png" });
  console.log("shot mobile-thread");
  await p.close();
}
{
  // Desktop regression: unchanged, no overflow.
  const p = await b.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  await login(p);
  await p.goto("http://localhost:3200/admin/inbox?c=1", { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  await noOverflow(p, "desktop-thread");
  await p.close();
}
await b.close();
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
console.log("done, all checks passed");
