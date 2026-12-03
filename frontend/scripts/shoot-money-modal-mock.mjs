// Shots of the money-modal mock: list, invoice modal, payment view, quote modal, mobile.
import { chromium } from "playwright";

const URL = "http://localhost:8899/money-modal-mock.html";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

// Desktop
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "/downloads/mock-money2-list-desktop.png" });
  console.log("mock-money2-list-desktop.png");
  await page.locator(".rows .row", { hasText: "FAC-2026-036" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/downloads/mock-money2-invoice-desktop.png" });
  console.log("mock-money2-invoice-desktop.png");
  await page.getByRole("button", { name: "Record a payment" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/downloads/mock-money2-pay-desktop.png" });
  console.log("mock-money2-pay-desktop.png");
  await page.keyboard.press("Escape");
  await page.evaluate(() => closeV("invoice"));
  await page.locator(".rows .row", { hasText: "DEV-2026-018" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/downloads/mock-money2-quote-desktop.png" });
  console.log("mock-money2-quote-desktop.png");
  await page.close();
}
// Mobile: invoice modal.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.locator(".rows .row", { hasText: "FAC-2026-036" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/downloads/mock-money2-invoice-mobile.png", fullPage: true });
  console.log("mock-money2-invoice-mobile.png");
  await page.close();
}
await browser.close();
