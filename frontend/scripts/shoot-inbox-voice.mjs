// Shots of the voice player in the thread, desktop + mobile.
import { chromium } from "playwright";

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function login(p) {
  await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com");
  await p.fill('input[type="password"]', "demo-password");
  await p.click('button[type="submit"]');
  await p.waitForURL("**/admin**", { timeout: 15000 });
  await p.waitForTimeout(3500);
}

{
  const p = await b.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  await login(p);
  await p.goto("http://localhost:3200/admin/inbox?c=1", { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: "/downloads/app-inbox-v4-voice-desktop.png" });
  console.log("voice-desktop");
  // Play a moment to show progress in the wave.
  await p.getByRole("button", { name: "Play" }).first().click();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: "/downloads/app-inbox-v4-voice-playing-desktop.png" });
  console.log("voice-playing-desktop");
  await p.close();
}
{
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await login(p);
  await p.goto("http://localhost:3200/admin/inbox?c=1", { waitUntil: "networkidle" });
  await p.waitForTimeout(7000);
  await p.screenshot({ path: "/downloads/app-inbox-v4-voice-mobile.png" });
  console.log("voice-mobile");
  await p.close();
}
await b.close();
console.log("done");
