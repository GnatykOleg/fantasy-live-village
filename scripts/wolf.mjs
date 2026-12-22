import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
await p.goto('http://localhost:3000/?hour=23&pop=40');
await p.waitForTimeout(2000);
console.log(await p.evaluate(() => { const v = window.__village; v.sim.trigger('wolf'); const w = v.sim.agents.find(a=>a.kind==='wolf'); return JSON.stringify({x:w.x,y:w.y,spawn:v.sim.world.wolfSpawn,tgt:v.sim.world.wolfTarget}); }));
await p.waitForTimeout(6000);
console.log(await p.evaluate(() => { const v = window.__village; const w = v.sim.agents.find(a=>a.kind==='wolf'); return w ? JSON.stringify({x:w.x,y:w.y,task:w.task&&w.task.kind,scared:w.scared}) : 'gone'; }));
await b.close();
