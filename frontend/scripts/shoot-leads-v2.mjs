import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function login(page) {
  await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "jalimxagency@gmail.com");
  await page.fill('input[type="password"]', "password");
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
  await page.goto(`${APP}/admin/leads`, { waitUntil: "networkidle" });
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
// list with quick actions visible (hover the first row)
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /Karim Berrada/ }).hover();
  await p.waitForTimeout(300);
  await shot(p, "after-leads-list-desktop");
});
// modal: message section
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /Karim Berrada/ }).first().click();
  await p.waitForTimeout(1000);
  await shot(p, "after-leads-modal-message-desktop");
});
// modal: reply section via row quick action
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /Karim Berrada/ }).first().hover();
  await p.getByRole("button", { name: "Reply", exact: true }).click();
  await p.waitForTimeout(1200);
  await shot(p, "after-leads-modal-reply-desktop");
});
// modal: note section with pinned save bar
await withPage(1440, 950, async (p) => {
  await p.getByRole("button", { name: /Karim Berrada/ }).first().click();
  await p.waitForTimeout(900);
  await p.getByRole("button", { name: "Note", exact: true }).click();
  await p.waitForTimeout(400);
  await shot(p, "after-leads-modal-note-desktop");
});
// mobile: modal message + drawer + note
await withPage(390, 844, async (p) => {
  await p.getByRole("button", { name: /Karim Berrada/ }).first().click();
  await p.waitForTimeout(1000);
  await shot(p, "after-leads-modal-message-mobile");
});
await withPage(390, 844, async (p) => {
  await p.getByRole("button", { name: /Karim Berrada/ }).first().click();
  await p.waitForTimeout(900);
  await p.getByRole("button", { name: /Sections/ }).click();
  await p.waitForTimeout(400);
  await shot(p, "after-leads-modal-drawer-mobile");
});
await withPage(390, 844, async (p) => {
  await p.getByRole("button", { name: /Karim Berrada/ }).first().click();
  await p.waitForTimeout(900);
  await p.getByRole("button", { name: /Sections/ }).click();
  await p.waitForTimeout(300);
  await p.getByRole("button", { name: "Note", exact: true }).click();
  await p.waitForTimeout(400);
  await shot(p, "after-leads-modal-note-mobile");
});
// the old URL still opens the modal
await withPage(1440, 950, async (p) => {
  await p.goto(`${APP}/admin/leads/92`, { waitUntil: "networkidle" });
  await p.waitForTimeout(1000);
  await shot(p, "after-leads-oldurl-desktop");
});
await browser.close();
