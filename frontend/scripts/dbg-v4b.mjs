import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
await p.goto("http://localhost:8899/inbox-v4-mock.html?s=slash", { waitUntil: "networkidle" });
console.log(await p.evaluate(() => {
  const rows = [...document.querySelectorAll('#s-slash .col-rail .rrow')].map(r => {
    const v = r.querySelector('.v'); const rc = r.getBoundingClientRect(); const vc = v.getBoundingClientRect();
    return {k: r.querySelector('.k').textContent, rowX: Math.round(rc.x), rowW: Math.round(rc.width), vX: Math.round(vc.x), vW: Math.round(vc.width)};
  });
  const sec = document.querySelector('#s-slash .col-rail .rsec').getBoundingClientRect();
  return JSON.stringify({secX: Math.round(sec.x), secW: Math.round(sec.width), rows});
}));
await b.close();
