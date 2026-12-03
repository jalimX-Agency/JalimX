import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const shots = [
  ["list", 1440, 950, "/downloads/mock-inbox-list-desktop.png"],
  ["thread", 1440, 950, "/downloads/mock-inbox-thread-desktop.png"],
  ["search", 1440, 950, "/downloads/mock-inbox-search-desktop.png"],
  ["mobile", 390, 844, "/downloads/mock-inbox-thread-mobile.png"],
];
for (const [s, w, h, path] of shots) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(`http://localhost:8899/inbox-mock.html?s=${s}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  await p.screenshot({ path });
  await p.close();
}
console.log("done");
await b.close();
