import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 1 });
await p.goto("http://localhost:8899/inbox-v4-mock.html?s=slash", { waitUntil: "networkidle" });
console.log(await p.evaluate(() => JSON.stringify({iw: innerWidth, dpr: devicePixelRatio})));
await p.screenshot({ path: "/tmp/test-shot.png" });
await b.close();
