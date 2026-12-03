import { chromium } from "playwright";
const APP = "http://localhost:3200";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const calls = [];
page.on("request", (r) => { if (["POST","PUT","DELETE"].includes(r.method()) && r.url().includes("/api/")) calls.push(r.method() + " " + new URL(r.url()).pathname); });
page.on("dialog", (d) => d.accept());
await page.goto(`${APP}/admin/login`, { waitUntil: "networkidle" });
await page.fill('input[type="email"]', "jalimxagency@gmail.com");
await page.fill('input[type="password"]', "password");
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 15000 });
await page.goto(`${APP}/admin/clients/1`, { waitUntil: "networkidle" });
await page.getByRole("tab", { name: /logins/i }).click();
await page.waitForTimeout(700);
// add
await page.getByRole("button", { name: "+ Add login" }).click();
await page.waitForSelector("dialog[open]");
await page.locator("dialog[open] input").first().fill("Hosting (demo)");
await page.locator("dialog[open]").getByRole("button", { name: "Save" }).click();
await page.waitForTimeout(1200);
const added = await page.locator("li", { hasText: "Hosting (demo)" }).count();
// edit
await page.locator("li", { hasText: "Hosting (demo)" }).first().click();
await page.waitForSelector("dialog[open]");
await page.locator("dialog[open]").getByRole("button", { name: "Edit" }).click();
await page.locator("dialog[open] input").first().fill("Hosting cPanel (demo)");
await page.locator("dialog[open]").getByRole("button", { name: "Save" }).click();
await page.waitForTimeout(1200);
const renamed = await page.locator("li", { hasText: "Hosting cPanel (demo)" }).count();
// delete
await page.locator("dialog[open]").getByText("Delete this login").click();
await page.waitForTimeout(700);
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.waitForTimeout(1200);
const gone = await page.locator("li", { hasText: "Hosting cPanel (demo)" }).count();
console.log("added:", added, "renamed:", renamed, "gone:", gone);
console.log("writes:", JSON.stringify(calls));
await browser.close();
