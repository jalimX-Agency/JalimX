// Shots of the real Inbox page (dev server on :3200, mock API on :8000).
import { chromium } from "playwright";

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function login(p) {
  await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "jalimxagency@gmail.com");
  await p.fill('input[type="password"]', "demo-password");
  await p.click('button[type="submit"]');
  await p.waitForURL("**/admin**", { timeout: 15000 });
  await p.waitForTimeout(800);
}

// Desktop: list + thread + rail.
{
  const p = await b.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  await login(p);
  await p.goto("http://localhost:3200/admin/inbox?c=1", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "/downloads/app-inbox-v4-thread-desktop.png" });
  console.log("thread-desktop");

  // Slash popover.
  await p.fill("textarea", "/");
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/downloads/app-inbox-v4-slash-desktop.png" });
  console.log("slash-desktop");
  await p.fill("textarea", "");

  // Note mode.
  await p.getByRole("tab", { name: "Note" }).click();
  await p.fill("textarea", "She prefers WhatsApp over calls.");
  await p.waitForTimeout(300);
  await p.screenshot({ path: "/downloads/app-inbox-v4-note-desktop.png" });
  console.log("note-desktop");
  await p.close();
}

// Mobile: list, then thread.
{
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await login(p);
  await p.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "/downloads/app-inbox-v4-list-mobile.png" });
  console.log("list-mobile");
  await p.goto("http://localhost:3200/admin/inbox?c=1", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "/downloads/app-inbox-v4-thread-mobile.png" });
  console.log("thread-mobile");
  await p.close();
}

await b.close();
console.log("done");
