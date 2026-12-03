// Shots of the money-tab mock: list+open invoice, payment modal, mobile.
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

// Desktop: list with the opened invoice.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  await page.goto("http://localhost:8899/money-mock.html", { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "/downloads/mock-money-open-desktop.png", fullPage: true });
  console.log("mock-money-open-desktop.png");
  // Payment modal.
  await page.getByRole("button", { name: "Record a payment" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/downloads/mock-money-modal-desktop.png" });
  console.log("mock-money-modal-desktop.png");
  await page.close();
}
// Mobile: list with the opened invoice.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto("http://localhost:8899/money-mock.html", { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "/downloads/mock-money-open-mobile.png", fullPage: true });
  console.log("mock-money-open-mobile.png");
  await page.close();
}
await browser.close();
