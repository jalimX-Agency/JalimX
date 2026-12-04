// Sends a voice note through the real composer against the mock API and times when it shows in the thread.
import { chromium } from "playwright";
const fail = process.argv.includes("--fail");
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await p.goto("http://localhost:3200/admin/login", { waitUntil: "networkidle" });
await p.fill('input[type="email"]', "jalimxagency@gmail.com");
await p.fill('input[type="password"]', "password");
await p.click('button[type="submit"]');
await p.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 20000 });
await p.goto("http://localhost:3200/admin/inbox", { waitUntil: "networkidle" });
await p.click("text=Riad Dar Zellige");
await p.waitForSelector('textarea[aria-label="Reply"]');
await p.waitForTimeout(1500);
if (fail) await p.route("**/inbox/*/reply", (r) => r.abort());
await p.setInputFiles('input[type="file"]', process.env.NOTE ?? "/tmp/note.wav");
await p.waitForTimeout(300);
const t0 = Date.now();
await p.getByRole("button", { name: "Send", exact: true }).click();
await p.getByText(fail ? "Retry" : "Sending in the background").first().waitFor({ timeout: 15000 }).catch(async (e) => { await p.screenshot({ path: "/downloads/voice-debug.png" }); throw e; });
console.log(JSON.stringify({ shownMs: Date.now() - t0, composerFree: await p.locator('textarea[aria-label="Reply"]').isEnabled() }));
await p.screenshot({ path: fail ? "/downloads/voice-failed.png" : "/downloads/voice-sending.png" });
if (!fail) {
  await p.waitForSelector("text=Sending in the background", { state: "detached", timeout: 15000 });
  console.log(JSON.stringify({ settledMs: Date.now() - t0 }));
}
await b.close();
