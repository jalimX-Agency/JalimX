import { chromium } from "playwright";
const shots = [
  ["?s=desktop", 1440, 950, "/downloads/preview-mock-desktop.png"],
  ["?s=word", 1440, 950, "/downloads/preview-mock-word-desktop.png"],
  ["?s=mobile", 390, 844, "/downloads/preview-mock-mobile.png"],
  ["?s=files", 1440, 950, "/downloads/preview-mock-fileslist-desktop.png"],
];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const [q, w, h, out] of shots) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto("http://localhost:8899/work-preview-mock.html" + q, { waitUntil: "networkidle" });
  await p.screenshot({ path: out });
  await p.close();
}
await b.close();
