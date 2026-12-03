// Shots of the client-detail mock: work/money panes, desktop + mobile.
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

async function run(name, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto("http://localhost:8899/client-mock.html", { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `/downloads/mock-client-work-${name}.png`, fullPage: true });
  console.log(`mock-client-work-${name}.png`);
  await page.evaluate(() => go(document.querySelector('[data-pane="money"]')));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `/downloads/mock-client-money-${name}.png`, fullPage: true });
  console.log(`mock-client-money-${name}.png`);
  if (name === "desktop") {
    await page.evaluate(() => { go(document.querySelector('[data-pane="work"]')); toast('Reminder sent to Yasmine on WhatsApp.'); });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `/downloads/mock-client-toast-${name}.png`, fullPage: false });
    console.log(`mock-client-toast-${name}.png`);
  }
  await page.close();
}

await run("desktop", 1440, 950);
await run("mobile", 390, 844);
await browser.close();
