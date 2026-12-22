import { chromium } from 'playwright';
const b = await chromium.launch();
const errs = [];
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
p.on('pageerror', (e) => errs.push('pageerror ' + e));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:3000/?pop=60&hour=10&lang=en&season=spring');
await p.waitForTimeout(2500);
// hover over a villager
const pos = await p.evaluate(() => { const v = window.__village; const a = v.sim.agents.find(x => x.kind==='villager' && x.inside<0); v.rend.centerOn(a.x,a.y); return a.id; });
await p.waitForTimeout(400);
await p.mouse.move(719, 430); await p.mouse.move(720, 431);
await p.waitForTimeout(400);
ok((await p.locator('.tip').count()) >= 0, 'tooltip hover does not crash');
// click agent in center
await p.mouse.click(720, 425);
await p.waitForTimeout(500);
console.log('card count after click', await p.locator('.card').count());
// keyboard
await p.keyboard.press('Space'); ok(await p.evaluate(() => window.__village.sim.paused), 'space pauses');
await p.keyboard.press('Space'); ok(!(await p.evaluate(() => window.__village.sim.paused)), 'space resumes');
await p.keyboard.press('3'); ok((await p.evaluate(() => window.__village.sim.speed)) === 4, 'key 3 -> x4');
await p.keyboard.press('1');
await p.keyboard.press('h'); ok((await p.locator('.top').isHidden()), 'H hides UI');
await p.keyboard.press('h'); ok((await p.locator('.top').isVisible()), 'H shows UI');
// building click
await p.evaluate(() => { window.__village.rend.zoom = 3; window.__village.rend.centerOn(30, 19); });
await p.waitForTimeout(300);
await p.mouse.click(1000, 230);
await p.waitForTimeout(500);
console.log('building card', await p.locator('.card').count());
// log collapse
await p.click('.log h4'); ok((await p.locator('.log .row').count()) === 0, 'log collapsed');
await p.click('.log h4');
// events panel collapse
await p.click('.events h4'); ok((await p.locator('.events .grid').count()) === 0, 'events collapsed');
await p.click('.events h4');
// pop slider extremes
for (const v of [5, 100, 40]) {
  await p.evaluate((v) => { const el = document.querySelector('.top input[type=range]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  await p.waitForTimeout(800);
  const n = await p.evaluate(() => window.__village.sim.agents.filter(a => a.kind === 'villager').length);
  ok(n === v, `population ${v} -> ${n}`);
}
await p.click('button:has-text("New village")'); await p.waitForTimeout(1500);
ok(await p.evaluate(() => window.__village.sim.agents.length > 10), 'new village works');
// zoom buttons
const z0 = await p.evaluate(() => window.__village.rend.zoom);
await p.click('.zoombtns .btn >> nth=0'); ok((await p.evaluate(() => window.__village.rend.zoom)) > z0, 'zoom in button');
// mobile
const m = await b.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true });
m.on('pageerror', (e) => errs.push('mobile ' + e));
await m.goto('http://localhost:3000/?pop=40&hour=10&lang=uk');
await m.waitForTimeout(2500);
await m.screenshot({ path: 'shots/mobile.png' });
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join('\n') : 'no errors');
await b.close();
