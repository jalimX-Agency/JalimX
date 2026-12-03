import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function snap(scene, width, height, name) {
  const p = await browser.newPage({ viewport: { width, height } });
  await p.goto(`http://localhost:8899/work-modal-v4.html?s=${scene}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `/downloads/${name}.png` });
  console.log(name);
  await p.close();
}
await snap("desktop", 1440, 950, "mock4-work-desktop-tasks");
await snap("desktop-details", 1440, 950, "mock4-work-desktop-details");
await snap("desktop-files", 1440, 950, "mock4-work-desktop-files");
await snap("mobile-closed", 390, 844, "mock4-work-mobile-closed");
await snap("mobile-open", 390, 844, "mock4-work-mobile-open");
await browser.close();
