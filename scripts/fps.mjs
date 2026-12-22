import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
await p.goto('http://localhost:3000/?hour=12&pop=100');
await p.waitForTimeout(2500);
const r = await p.evaluate(() => new Promise((res) => {
  const v = window.__village; v.sim.speed = 1; v.rend.zoom = 1.6; v.rend.centerOn(32, 20);
  let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 > 4000) res(n / 4); else requestAnimationFrame(f); };
  requestAnimationFrame(f);
}));
console.log('fps', r);
await b.close();
