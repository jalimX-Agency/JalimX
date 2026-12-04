import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
await p.goto("http://localhost:8899/inbox-v4-mock.html?s=slash", { waitUntil: "networkidle" });
console.log(await p.evaluate(() => {
  const rail = document.querySelector('#s-slash .col-rail');
  const shell = document.querySelector('#s-slash .shell');
  const rr = rail.getBoundingClientRect();
  return JSON.stringify({railX: rr.x, railW: rr.width, docW: document.documentElement.scrollWidth, shellW: shell.scrollWidth, innerW: innerWidth});
}));
await b.close();
