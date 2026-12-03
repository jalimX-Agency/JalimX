import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function login(page) {
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
  await page.goto(`${APP}/admin/clients/1`, { waitUntil: "networkidle" });
  await page.waitForSelector("main h1", { timeout: 15000 });
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: /Website redesign/ }).click();
  await page.waitForTimeout(800);
}
async function withPage(width, height, fn) {
  const page = await browser.newPage({ viewport: { width, height } });
  await login(page);
  await fn(page);
  await page.close();
}
async function shot(p, name) {
  await p.screenshot({ path: `/downloads/${name}.png` });
  console.log(name);
}
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /^Files/ }).click();
  await p.waitForTimeout(500);
  await shot(p, "after-preview-files-desktop");
});
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /^Files/ }).click();
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: "contract-redesign.pdf" }).click();
  await p.waitForTimeout(2500);
  await shot(p, "after-preview-pdf-desktop");
});
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /^Files/ }).click();
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: "hero-mockup-v2.png" }).click();
  await p.waitForTimeout(1500);
  await shot(p, "after-preview-image-desktop");
});
await withPage(390, 844, async (p) => {
  await p.getByRole("button", { name: /Sections/ }).click();
  await p.waitForTimeout(400);
  await p.getByRole("button", { name: /^Files/ }).click();
  await p.waitForTimeout(500);
  await shot(p, "after-preview-files-mobile");
});
await withPage(390, 844, async (p) => {
  await p.getByRole("button", { name: /Sections/ }).click();
  await p.waitForTimeout(400);
  await p.getByRole("button", { name: /^Files/ }).click();
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: "contract-redesign.pdf" }).click();
  await p.waitForTimeout(2500);
  await shot(p, "after-preview-pdf-mobile");
});
await browser.close();
