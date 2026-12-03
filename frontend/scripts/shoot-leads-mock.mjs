import { chromium } from "playwright";
const shots = [
  ["?s=list", 1440, 950, "/downloads/mock-leads-list-desktop.png"],
  ["?s=message", 1440, 950, "/downloads/mock-leads-modal-message-desktop.png"],
  ["?s=reply", 1440, 950, "/downloads/mock-leads-modal-reply-desktop.png"],
  ["?s=note", 1440, 950, "/downloads/mock-leads-modal-note-desktop.png"],
  ["?s=message", 390, 844, "/downloads/mock-leads-modal-message-mobile.png"],
  ["?s=note", 390, 844, "/downloads/mock-leads-modal-note-mobile.png"],
];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const [q, w, h, out] of shots) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto("http://localhost:8899/leads-mock.html" + q, { waitUntil: "networkidle" });
  await p.screenshot({ path: out });
  console.log(out);
  await p.close();
}
await b.close();
