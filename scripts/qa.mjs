import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:3000/';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror ' + e));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
const ok = (c, msg) => console.log((c ? 'PASS ' : 'FAIL ') + msg);
await p.goto(base + '?pop=100&hour=7&lang=en');
await p.waitForTimeout(2500);
ok(await p.evaluate(() => !!window.__village), 'village loaded');
// buttons
for (const s of ['spring', 'autumn', 'winter', 'summer']) {
  await p.click(`button[title="${s[0].toUpperCase() + s.slice(1)}"]`);
  await p.waitForTimeout(300);
}
ok(true, 'season buttons clickable');
await p.click('text=👥');
await p.waitForTimeout(600);
const rows = await p.locator('.prow').count();
ok(rows >= 100, `people list rows=${rows}`);
await p.fill('.search', 'dragon');
await p.fill('.search', 'wizard');
ok((await p.locator('.prow').count()) > 0, 'search filters (wizard)');
await p.locator('.prow').first().click();
await p.waitForTimeout(500);
ok((await p.locator('.card').count()) === 1, 'click person opens card');
await p.click('.close');
await p.click('button:has-text("UK")');
ok((await p.title()) === 'Живе село', 'UK title');
ok(!/[ыэёъ]/.test(await p.evaluate(() => document.body.innerText)), 'no Russian-only letters in UI');
await p.click('button:has-text("EN")');
// events
const kinds = ['fair', 'storm', 'rain', 'fog', 'clear', 'fire', 'trader', 'festival', 'wolf', 'dragon', 'meteor', 'rainbow', 'fairies', 'eclipse', 'treasure', 'unicorn'];
const res = await p.evaluate((ks) => ks.map((k) => k + ':' + window.__village.sim.trigger(k)).join(' '), kinds);
console.log(res);
// run 2 days at x4 and sample
const stats = await p.evaluate(async () => {
  const v = window.__village; v.sim.speed = 4;
  const out = { frames: 0, minFps: 999 };
  return out;
});
await p.waitForTimeout(25000);
const st = await p.evaluate(() => { const s = window.__village.sim; return { day: s.day, hour: +s.hour.toFixed(1), n: s.agents.length, stuck: s.agents.filter(a=>a.kind==='villager' && a.inside<0 && a.path===null && !a.task).length, nan: s.agents.some(a=>!isFinite(a.x)||!isFinite(a.y)) }; });
console.log(JSON.stringify(st));
ok(!st.nan, 'no NaN positions');
// fps
const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 3000) r(n / 3); else requestAnimationFrame(f); }; f(); }));
console.log('fps', fps.toFixed(1));
await p.screenshot({ path: 'shots/qa.png' });
console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].slice(0, 10).join('\n') : 'no console errors');
await b.close();
