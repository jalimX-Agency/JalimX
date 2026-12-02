import { chromium } from "playwright";
const file = process.argv[2];
const prefix = process.argv[3];
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const [name, w, h] of [["desktop", 1100, 900], ["mobile", 390, 844]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(`file://${file}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${prefix}-${name}.png`, fullPage: true });
  await page.close();
  console.log(`${prefix}-${name}.png`);
}
await browser.close();
