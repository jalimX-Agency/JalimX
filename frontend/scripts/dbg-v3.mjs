import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto("http://localhost:8899/inbox-v3-mock.html?s=list", { waitUntil: "networkidle" });
const info = await p.evaluate(() => {
  const t = document.querySelector('#s-list .lhead .tag');
  if (!t) return 'no tag in s-list';
  const r = t.getBoundingClientRect();
  return JSON.stringify({x:r.x,y:r.y,w:r.width,h:r.height, text:t.textContent});
});
console.log(info);
await b.close();
