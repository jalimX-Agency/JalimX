import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const shots = [
  ["thread", 1440, 950, "/downloads/mock-inbox-v4-thread-desktop.png"],
  ["slash", 1440, 950, "/downloads/mock-inbox-v4-slash-desktop.png"],
  ["skeleton", 1440, 950, "/downloads/mock-inbox-v4-skeleton-desktop.png"],
  ["list", 390, 844, "/downloads/mock-inbox-v4-list-mobile.png"],
  ["thread", 390, 844, "/downloads/mock-inbox-v4-thread-mobile.png"],
];
for (const [s, w, h, path] of shots) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.goto(`http://localhost:8899/inbox-v4-mock.html?s=${s}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  await p.screenshot({ path });
  await p.close();
  console.log(path);
}
await b.close();
