import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const shots = [
  ["thread", 1440, 950, "/downloads/mock-inbox-v3-thread-desktop.png"],
  ["list", 1440, 950, "/downloads/mock-inbox-v3-list-desktop.png"],
  ["voice", 1440, 950, "/downloads/mock-inbox-v3-voice-desktop.png"],
  ["search", 1440, 950, "/downloads/mock-inbox-v3-search-desktop.png"],
  ["list", 390, 844, "/downloads/mock-inbox-v3-list-mobile.png"],
  ["thread", 390, 844, "/downloads/mock-inbox-v3-thread-mobile.png"],
];
for (const [s, w, h, path] of shots) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(`http://localhost:8899/inbox-v3-mock.html?s=${s}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  await p.screenshot({ path });
  await p.close();
  console.log(path);
}
await b.close();
