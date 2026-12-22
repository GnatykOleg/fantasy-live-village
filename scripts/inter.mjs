import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:3000/?hour=23&pop=40');
await p.waitForTimeout(1500);
await p.mouse.click(700, 400); // starts audio
await p.evaluate(() => { const v = window.__village; v.rend.zoom = 2.2; v.rend.centerOn(30, 20); v.sim.trigger('wolf'); v.sim.speed = 4; });
await p.waitForTimeout(9000);
const st = await p.evaluate(() => { const v = window.__village; return { audio: true, wolf: !!v.sim.agents.find(a => a.kind === 'wolf'), sfx: v.sim.sfx.length }; });
console.log(JSON.stringify(st));
await p.screenshot({ path: 'shots/wolf.png' });
// click on a building (tavern) after clearing wolf
await p.evaluate(() => { const v = window.__village; v.sim.speed = 1; v.rend.zoom = 2.4; v.rend.centerOn(38, 13); });
await p.waitForTimeout(500);
await p.mouse.click(720, 300);
await p.waitForTimeout(700);
await p.screenshot({ path: 'shots/bld.png' });
if (errs.length) console.log('ERRORS', errs.slice(0, 6));
await b.close();
