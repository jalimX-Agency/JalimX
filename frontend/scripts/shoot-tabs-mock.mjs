import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function shot(scene, name, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`http://localhost:8899/tabs-mock.html?s=${scene}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `/downloads/${name}.png`, fullPage: true });
  console.log(name);
  await page.close();
}
await shot("work-list", "mock-work-list-desktop", 1440, 950);
await shot("work-modal", "mock-work-modal-desktop", 1440, 950);
await shot("work-modal", "mock-work-modal-mobile", 390, 844);
await shot("work-details", "mock-work-details-desktop", 1440, 950);
await shot("logins", "mock-logins-list-desktop", 1440, 950);
await shot("logins", "mock-logins-list-mobile", 390, 844);
await shot("login-modal", "mock-login-modal-desktop", 1440, 950);
await shot("logins-send", "mock-logins-send-desktop", 1440, 950);
await shot("details", "mock-details-desktop", 1440, 950);
await browser.close();
