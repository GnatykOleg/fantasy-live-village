import { chromium } from 'playwright';
const [,, out = 'shots/a.png', query = '', wait = '3000', js = ''] = process.argv;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:3000/' + query);
await p.waitForTimeout(Number(wait));
if (js) { await p.evaluate(js); await p.waitForTimeout(1500); }
await p.screenshot({ path: out });
if (errs.length) console.log('ERRORS', errs.slice(0, 5));
await b.close();
