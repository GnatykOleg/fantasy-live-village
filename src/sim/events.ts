import type { Simulation } from './sim';
import type { Agent, Task } from './agent';
import { inRange } from './ai';
import { setPropBlocked, idx } from './world';

export type EventKind = 'fair' | 'storm' | 'fire' | 'trader' | 'festival' | 'wolf' | 'rain' | 'fog' | 'clear' | 'dragon'
  | 'meteor' | 'rainbow' | 'fairies' | 'eclipse' | 'treasure' | 'unicorn';

export interface MagicEvent {
  kind: 'meteor' | 'rainbow' | 'fairies' | 'eclipse';
  until: number;
  /** smooth 0..1 intensity for the renderer */
  amount: number;
}

export interface Treasure { x: number; y: number; t: number }

export interface Unicorn {
  x: number; y: number; tx: number; ty: number;
  state: 'arrive' | 'rest' | 'leave';
  t: number; flip: boolean; step: number;
}

export interface Weather {
  kind: 'clear' | 'rain' | 'storm' | 'fog';
  /** smooth 0..1 intensity used by the renderer */
  amount: number;
  target: number;
  until: number;
  flash: number;
  nextFlash: number;
  fogAmount: number;
}

export interface EventState {
  fair: { until: number } | null;
  festival: { until: number } | null;
  trader: { agentId: number; until: number } | null;
  fire: { building: number; hp: number } | null;
  wolf: { agentId: number; until: number } | null;
  queue: { kind: EventKind; at: number }[];
  lastPlanDay: number;
}

export const newEventState = (): EventState => ({
  fair: null, festival: null, trader: null, fire: null, wolf: null, queue: [], lastPlanDay: 0,
});

export const newWeather = (): Weather => ({ kind: 'clear', amount: 0, target: 0, until: 0, flash: 0, nextFlash: 0, fogAmount: 0 });

const hourOf = (m: number) => (m / 60) % 24;
const dayOf = (m: number) => Math.floor(m / 1440);

function task(kind: string, label: string, emoji: string, steps: Task['steps']): Task {
  return { kind, label, emoji, steps, i: 0, t: 0 };
}

export function planDay(sim: Simulation) {
  const ev = sim.ev;
  const day = dayOf(sim.minutes);
  if (ev.lastPlanDay === day) return;
  ev.lastPlanDay = day;
  const base = day * 1440;
  const r = sim.rng;
  const add = (kind: EventKind, hour: number, p: number) => {
    if (r.chance(p)) ev.queue.push({ kind, at: base + hour * 60 });
  };
  add('trader', r.range(9, 13), day === 0 ? 0.9 : 0.28);
  add('fair', r.range(8, 10), day === 0 ? 0 : 0.2);
  add('festival', r.range(17.5, 19), day === 0 ? 0.35 : 0.2);
  add('storm', r.range(10, 17), 0.17);
  add('rain', r.range(6, 16), 0.3);
  add('fog', r.range(4, 6), 0.22);
  add('fire', r.range(12, 22), 0.08);
  add('wolf', r.range(22, 27), 0.22);
  add('dragon', r.range(10, 17), day === 0 ? 0.0 : 0.09);
  add('meteor', r.range(21, 23), day === 0 ? 0.0 : 0.14);
  add('rainbow', r.range(9, 15), day === 0 ? 0.0 : 0.12);
  add('fairies', r.range(19, 21), day === 0 ? 0.0 : 0.1);
  add('eclipse', r.range(22, 24), day === 0 ? 0.0 : 0.06);
  add('treasure', r.range(9, 16), day === 0 ? 0.0 : 0.16);
  add('unicorn', r.range(9, 15), day === 0 ? 0.0 : 0.1);
}

export function startEvent(sim: Simulation, kind: EventKind): boolean {
  const ev = sim.ev;
  const w = sim.weather;
  const m = sim.minutes;
  switch (kind) {
    case 'fair': {
      if (ev.fair) return false;
      ev.fair = { until: Math.max(m + 360, dayOf(m) * 1440 + 18 * 60) };
      for (const p of sim.world.fairStalls) {
        p.active = true;
        setPropBlocked(sim.world, p, true);
      }
      sim.unstick();
      sim.addLog('🎪', 'log.fair');
      sim.emit('fanfare', 29, 20);
      return true;
    }
    case 'festival': {
      if (ev.festival) return false;
      ev.festival = { until: Math.max(m + 300, dayOf(m) * 1440 + 23.5 * 60) };
      sim.addLog('💃', 'log.festival');
      return true;
    }
    case 'trader': {
      if (ev.trader) return false;
      const a = sim.spawnVisitor('trader');
      ev.trader = { agentId: a.id, until: m + 420 };
      sim.world.props.find((p) => p.kind === 'cart')!.active = true;
      sim.addLog('🛒', 'log.trader');
      sim.emit('horn', a.x, a.y);
      return true;
    }
    case 'fire': {
      if (ev.fire) return false;
      const houses = sim.world.houses.filter((h) => h.residents > 0);
      const b = houses.length ? sim.rng.pick(houses) : sim.rng.pick(sim.world.houses);
      ev.fire = { building: b.id, hp: 60 };
      b.burning = 1;
      sim.addLog('🔥', 'log.fire', { fam: b.famIdx });
      sim.emit('bell', b.x, b.y);
      for (const a of sim.agents) {
        if (a.kind !== 'villager') continue;
        a.task = null;
        a.path = null;
        a.talk = null;
        a.bubble = '🔥';
        a.bubbleT = 3;
      }
      return true;
    }
    case 'wolf': {
      if (ev.wolf) return false;
      const a = sim.spawnVisitor('wolf');
      ev.wolf = { agentId: a.id, until: m + 300 };
      sim.addLog('🐺', 'log.wolf');
      sim.emit('howl', a.x, a.y);
      for (const g of sim.agents) {
        if (g.kind !== 'villager' || g.inside >= 0) continue;
        g.task = null;
        g.path = null;
        g.talk = null;
        g.bubble = '😱';
        g.bubbleT = 3;
      }
      return true;
    }
    case 'storm': {
      if (w.kind === 'storm') return false;
      w.kind = 'storm';
      w.target = 1;
      w.until = m + sim.rng.range(240, 360);
      w.nextFlash = 2;
      sim.addLog('⛈️', 'log.storm');
      return true;
    }
    case 'rain': {
      if (w.kind === 'rain' || w.kind === 'storm') return false;
      w.kind = 'rain';
      w.target = sim.rng.range(0.5, 0.9);
      w.until = m + sim.rng.range(300, 600);
      sim.addLog('🌧️', 'log.rain');
      return true;
    }
    case 'dragon': {
      if (sim.dragon) return false;
      sim.dragon = { x: -6, y: 6, z: 5, vx: 0, vy: 0, state: 'arrive', t: 0, breath: 0, flip: false, loops: 0, angle: 0, wing: 0 };
      sim.addLog('🐉', 'log.dragon');
      sim.emit('roar', 10, 10);
      return true;
    }
    case 'meteor':
    case 'rainbow':
    case 'fairies':
    case 'eclipse': {
      if (sim.magic) return false;
      const len = { meteor: 100, rainbow: 120, fairies: 170, eclipse: 140 }[kind];
      sim.magic = { kind, until: m + len, amount: 0 };
      const icon = { meteor: '☄️', rainbow: '🌈', fairies: '🧚', eclipse: '🌑' }[kind];
      sim.addLog(icon, `log.${kind}`);
      sim.emit(kind === 'eclipse' ? 'ghost' : 'spell', 30, 20);
      return true;
    }
    case 'treasure': {
      if (sim.treasure) return false;
      const w0 = sim.world;
      const cands = [[36, 12], [8, 31], [50, 15], [22, 33], [12, 12], [57, 28], [4, 22], [44, 10]].filter(([x, y]) => !w0.blocked[idx(x, y)] && w0.propAt[idx(x, y)] < 0);
      const [x, y] = cands.length ? sim.rng.pick(cands) : [30, 14];
      sim.treasure = { x, y, t: 0 };
      sim.addLog('💎', 'log.treasure');
      sim.emit('fanfare', x, y);
      return true;
    }
    case 'unicorn': {
      if (sim.unicorn) return false;
      sim.unicorn = { x: -3, y: 21, tx: 30, ty: 24, state: 'arrive', t: 0, flip: true, step: 0 };
      sim.addLog('🦄', 'log.unicorn');
      sim.emit('spell', 8, 21);
      return true;
    }
    case 'clear': {
      if (w.kind === 'clear') return false;
      w.kind = 'clear';
      w.target = 0;
      sim.addLog('☀️', 'log.clear');
      return true;
    }
    case 'fog': {
      if (w.kind === 'fog') return false;
      if (w.kind === 'storm' || w.kind === 'rain') return false;
      w.kind = 'fog';
      w.target = 0;
      w.until = m + sim.rng.range(240, 420);
      sim.addLog('🌫️', 'log.fog');
      return true;
    }
  }
}

export function tickEvents(sim: Simulation, dtGm: number, dt: number) {
  const ev = sim.ev;
  const w = sim.weather;
  const m = sim.minutes;
  planDay(sim);
  // start queued events
  for (let i = ev.queue.length - 1; i >= 0; i--) {
    if (m >= ev.queue[i].at) {
      const q = ev.queue.splice(i, 1)[0];
      if (m - q.at < 240) startEvent(sim, q.kind);
    }
  }
  // weather
  if (w.kind !== 'clear' && m >= w.until) {
    if (w.kind === 'storm') sim.addLog('🌤️', 'log.stormEnd');
    else if (w.kind === 'rain') sim.addLog('🌤️', 'log.rainEnd');
    else sim.addLog('☀️', 'log.fogEnd');
    w.kind = 'clear';
    w.target = 0;
  }
  w.amount += (w.target - w.amount) * Math.min(1, dt * 1.4);
  w.fogAmount += ((w.kind === 'fog' ? 1 : 0) - w.fogAmount) * Math.min(1, dt * 1.0);
  if (w.flash > 0) w.flash = Math.max(0, w.flash - dt * 2.4);
  if (w.kind === 'storm') {
    w.nextFlash -= dt;
    if (w.nextFlash <= 0) {
      w.flash = 1;
      sim.emit('thunder', 32, 20);
      w.nextFlash = sim.rng.range(3, 9);
      if (!ev.fire && sim.rng.chance(0.12)) {
        const b = sim.rng.pick(sim.world.houses);
        ev.fire = { building: b.id, hp: 60 };
        b.burning = 1;
        sim.addLog('⚡', 'log.lightning', { fam: b.famIdx });
        sim.emit('bell', b.x, b.y);
        for (const a of sim.agents) if (a.kind === 'villager') { a.task = null; a.path = null; a.talk = null; }
      }
    }
  }
  // fair / festival end
  if (ev.fair && m >= ev.fair.until) {
    ev.fair = null;
    for (const p of sim.world.fairStalls) {
      p.active = false;
      setPropBlocked(sim.world, p, false);
    }
    sim.addLog('🎪', 'log.fairEnd');
  }
  if (ev.festival && m >= ev.festival.until) {
    ev.festival = null;
    sim.addLog('🌙', 'log.festEnd');
  }
  // fire
  if (ev.fire) {
    const b = sim.world.buildings[ev.fire.building];
    ev.fire.hp -= 0.22 * dtGm;
    if (ev.fire.hp <= 0) {
      b.burning = 0;
      b.scorched = 1;
      sim.addLog('🚒', 'log.fireOut', { fam: b.famIdx });
      for (const a of sim.agents) if (a.kind === 'villager') a.needs.mood = Math.min(100, a.needs.mood + 10);
      ev.fire = null;
    }
  }
  // trader leaves
  if (ev.trader) {
    const a = sim.agents.find((x) => x.id === ev.trader!.agentId);
    if (!a) {
      ev.trader = null;
      sim.world.props.find((p) => p.kind === 'cart')!.active = false;
    } else if (m >= ev.trader.until && a.task?.kind !== 'leave') {
      a.task = task('leave', 'task.leave', '👋', [{ k: 'go', x: sim.world.entryEast.x, y: sim.world.entryEast.y }]);
      a.path = null;
      sim.world.props.find((p) => p.kind === 'cart')!.active = false;
      sim.addLog('👋', 'log.traderLeft');
    }
  }
  if (ev.wolf) {
    const a = sim.agents.find((x) => x.id === ev.wolf!.agentId);
    if (!a) ev.wolf = null;
    else if (m >= ev.wolf.until && !a.scared) a.scared = true;
  }
  if (w.kind === 'clear' && w.amount < 0.02) w.amount = 0;
}

/** Called when a visitor reached the end of its task and must decide what to do. */
export function decideVisitor(sim: Simulation, a: Agent) {
  const world = sim.world;
  if (a.kind === 'trader') {
    if (sim.ev.trader && a.task?.kind !== 'leave') {
      a.task = task('trade', 'task.setup', '🛒', [
        { k: 'go', x: world.traderSpot.x, y: world.traderSpot.y },
        { k: 'do', dur: 400, anim: 'idle', emoji: '🛒' },
      ]);
    } else {
      sim.removeAgent(a);
      if (sim.ev.trader) sim.ev.trader = null;
    }
  } else if (a.kind === 'wolf') {
    if (a.scared) {
      if (a.task?.kind === 'flee') {
        sim.removeAgent(a);
        sim.ev.wolf = null;
        sim.addLog('🐺', 'log.wolfFled');
        return;
      }
      a.task = task('flee', 'task.flee', '💨', [{ k: 'go', x: world.wolfSpawn.x, y: world.wolfSpawn.y, run: true }]);
    } else {
      a.task = task('prowl', 'task.prowl', '🐺', [
        { k: 'go', x: 4, y: 33 },
        { k: 'do', dur: 25, anim: 'idle', emoji: '🐺' },
        { k: 'go', x: 4, y: 28 },
        { k: 'do', dur: 20, anim: 'idle', emoji: '🐺' },
        { k: 'go', x: 4, y: 23 },
        { k: 'do', dur: 25, anim: 'idle', emoji: '🐺' },
        { k: 'go', x: 15, y: 22 },
        { k: 'do', dur: 25, anim: 'idle', emoji: '🐺' },
        { k: 'go', x: 5, y: 19 },
        { k: 'go', x: 4, y: 16 },
        { k: 'do', dur: 120, anim: 'idle', emoji: '🐺' },
      ]);
    }
  }
}

/** Event-driven overrides for villagers; returns a task or null if daily routine applies. */
export function villagerOverride(sim: Simulation, a: Agent): Task | null {
  const world = sim.world;
  const r = sim.rng;
  const ev = sim.ev;
  const adult = a.prof !== 'child';
  if (ev.fire) {
    const b = world.buildings[ev.fire.building];
    if (!adult) {
      const s = r.pick(world.benchSpots);
      return task('flee', 'task.fireWatch', '😨', [
        { k: 'go', x: s.x, y: s.y, spread: true },
        { k: 'do', dur: 600, anim: 'idle', emoji: '😨', until: 'fireOut' },
      ]);
    }
    const tx = b.doorX + r.int(5) - 2;
    return task('fire', 'task.fire', '🪣', [
      { k: 'go', x: world.wellFront.x + r.int(3) - 1, y: world.wellFront.y, run: true, spread: true },
      { k: 'do', dur: 3, anim: 'work', emoji: '🪣', fx: 'fetch' },
      { k: 'go', x: tx, y: b.doorY + 1, run: true, spread: true },
      { k: 'do', dur: 4, anim: 'work', emoji: '💦', fx: 'extinguish' },
    ]);
  }
  if (ev.wolf) {
    const wolf = sim.agents.find((x) => x.id === ev.wolf!.agentId);
    if ((a.prof === 'guard' || a.prof === 'knight' || a.prof === 'elf' || a.prof === 'hunter') && wolf) {
      return task('defend', 'task.defend', '⚔️', [
        { k: 'go', x: Math.floor(wolf.x) + 2, y: Math.floor(wolf.y), run: true, spread: true },
        { k: 'do', dur: 6, anim: 'guard', emoji: '⚔️', fx: 'scare' },
      ]);
    }
    if (a.prof !== 'guard' && a.prof !== 'knight' && a.prof !== 'elf' && a.prof !== 'hunter') {
      if (a.inside === a.home && a.task?.kind === 'hide') return null;
      return task('hide', 'task.hide', '😨', [
        { k: 'go', x: world.buildings[a.home].doorX, y: world.buildings[a.home].doorY, enter: a.home, run: true },
        { k: 'do', dur: 900, anim: 'idle', emoji: '😨', until: 'wolfGone' },
        { k: 'exit' },
      ]);
    }
  }
  if (sim.treasure && a.inside < 0 && a.task?.kind !== 'treasure' && a.task?.kind !== 'shelter' && r.chance(0.35)) {
    const t = sim.treasure;
    return task('treasure', 'task.treasure', '💎', [
      { k: 'go', x: t.x, y: t.y, run: true },
      { k: 'do', dur: 3, anim: 'idle', emoji: '💎', fx: 'loot' },
    ]);
  }
  if (sim.unicorn && a.inside < 0 && a.task?.kind !== 'gawk' && r.chance(0.4)) {
    const u = sim.unicorn;
    return task('gawk', 'task.unicornLook', '🦄', [
      { k: 'go', x: Math.max(1, Math.min(62, Math.round(u.x + (a.id % 5) - 2))), y: Math.max(1, Math.min(38, Math.round(u.y + 2 + (a.id % 3)))), spread: true },
      { k: 'do', dur: 60, anim: 'idle', emoji: r.pick(['🦄', '😍', '✨']), until: 'unicornGone' },
    ]);
  }
  const mg = sim.magic;
  if (mg && a.inside < 0 && a.task?.kind !== 'gawk' && a.task?.kind !== 'shelter' && r.chance(0.4)) {
    const pts = mg.kind === 'meteor' ? [{ x: 26, y: 19 }, { x: 34, y: 20 }, { x: 30, y: 27 }, { x: 22, y: 22 }]
      : mg.kind === 'rainbow' ? [{ x: 28, y: 22 }, { x: 32, y: 21 }, { x: 24, y: 20 }, { x: 36, y: 22 }]
      : mg.kind === 'fairies' ? [{ x: 29, y: 22 }, { x: 32, y: 22 }, { x: 30, y: 24 }, { x: 28, y: 20 }]
      : [{ x: 11, y: 18 }, { x: 12, y: 18 }, { x: 13, y: 18 }, { x: 10, y: 18 }];
    const p = r.pick(pts);
    const key = { meteor: 'task.meteor', rainbow: 'task.rainbow', fairies: 'task.fairies', eclipse: 'task.eclipse' }[mg.kind];
    const emo = { meteor: '🌠', rainbow: '🌈', fairies: '🧚', eclipse: '🙏' }[mg.kind];
    return task('gawk', key, emo, [
      { k: 'go', x: p.x, y: p.y, spread: true },
      { k: 'do', dur: 50, anim: mg.kind === 'fairies' ? 'dance' : mg.kind === 'eclipse' ? 'pray' : 'sit', emoji: emo, until: 'magicGone' },
    ]);
  }
  if (sim.dragon && a.task?.kind !== 'gawk' && a.inside < 0 && r.chance(0.5)) {
    const d = sim.dragon;
    const landed = d.state === 'rest';
    const tx = Math.max(1, Math.min(62, Math.round(landed ? 36 + (a.id % 5) - 2 : d.x)));
    const ty = Math.max(1, Math.min(38, Math.round(landed ? 29 : d.y + 4)));
    return task('gawk', landed ? 'task.dragonVisit' : 'task.dragonLook', landed ? '😍' : '😮', [
      { k: 'go', x: tx, y: ty, run: !adult, spread: true },
      { k: 'do', dur: 60, anim: 'idle', emoji: landed ? '😍' : '😮', until: 'dragonGone' },
    ]);
  }
  if (sim.weather.kind === 'storm' && sim.weather.amount > 0.25) {
    const home = world.buildings[a.home];
    const night = !inRange(sim.hour, 7, 20);
    if (a.inside >= 0 && a.task?.kind === 'shelter') return null;
    return task('shelter', 'task.shelter', '⛈️', [
      { k: 'go', x: home.doorX, y: home.doorY, enter: home.id, run: true },
      { k: 'do', dur: 900, anim: night ? 'sleep' : 'idle', emoji: '⛈️', until: 'clear' },
      { k: 'exit' },
    ]);
  }
  return null;
}

export function untilMet(sim: Simulation, a: Agent, cond: string): boolean {
  switch (cond) {
    case 'fireOut':
      return !sim.ev.fire;
    case 'wolfGone':
      return !sim.ev.wolf;
    case 'magicGone':
      return !sim.magic;
    case 'unicornGone':
      return !sim.unicorn || sim.unicorn.state === 'leave';
    case 'dragonGone':
      return !sim.dragon || sim.dragon.state === 'leave';
    case 'clear':
      return sim.weather.kind !== 'storm';
    case 'wake': {
      const h = sim.hour;
      const sleepWin = inRange(h, a.sched.sleep[0], a.sched.sleep[1]);
      return a.needs.energy >= 98 || (!sleepWin && a.needs.energy >= 55);
    }
    default:
      return true;
  }
}

export { idx };

// ------------------------------------------------------------------ creatures
export interface Dragon {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  state: 'arrive' | 'circle' | 'land' | 'rest' | 'leave';
  t: number;
  breath: number;
  flip: boolean;
  loops: number;
  angle: number;
  wing: number;
}

export interface Ghost {
  x: number;
  y: number;
  tx: number;
  ty: number;
  alpha: number;
  life: number;
  fleeing: boolean;
}

function fly(d: Dragon, tx: number, ty: number, speed: number, dt: number): number {
  const dx = tx - d.x;
  const dy = ty - d.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.01) {
    const st = Math.min(dist, speed * dt);
    d.x += (dx / dist) * st;
    d.y += (dy / dist) * st;
    if (Math.abs(dx) > 0.2) d.flip = dx > 0;
  }
  return dist;
}

/** Dragon flight, ghost drifting and pet wandering (called every sim step). */
export function tickCreatures(sim: Simulation, dt: number) {
  tickMagic(sim, dt);
  if (sim.ev.wolf && Math.random() < dt * 2) {
    const wolf = sim.agents.find((x) => x.id === sim.ev.wolf!.agentId);
    if (wolf) {
      for (const a of sim.agents) {
        if (a.kind === 'villager' && a.inside < 0 && !a.bubble && Math.hypot(a.x - wolf.x, a.y - wolf.y) < 10) {
          a.bubble = '😨';
          a.bubbleT = 2;
          break;
        }
      }
    }
  }
  const d = sim.dragon;
  if (d) {
    d.t += dt;
    d.wing += dt * (d.state === 'rest' ? 0.6 : 7);
    if (d.breath > 0) d.breath -= dt;
    const cx = 30;
    const cy = 20;
    switch (d.state) {
      case 'arrive': {
        d.z += (6 - d.z) * dt;
        if (fly(d, cx - 9, cy - 5, 5.2, dt) < 0.5) { d.state = 'circle'; d.angle = Math.atan2(d.y - cy, d.x - cx); d.t = 0; }
        break;
      }
      case 'circle': {
        d.angle += dt * 0.5;
        const r = 10;
        const tx = cx + Math.cos(d.angle) * r;
        const ty = cy + Math.sin(d.angle) * r * 0.6;
        fly(d, tx, ty, 6, dt);
        d.z = 5.5 + Math.sin(d.t * 1.5) * 0.8;
        d.loops = d.t * 0.5 / (Math.PI * 2);
        if (d.breath <= 0 && Math.random() < dt * 0.35) {
          d.breath = 2;
          sim.emit('roar', d.x, d.y);
        }
        if (d.loops >= 2) d.state = 'land';
        break;
      }
      case 'land': {
        d.z += (0 - d.z) * Math.min(1, dt * 1.1);
        if (fly(d, 36, 33.5, 4, dt) < 0.4 && d.z < 0.25) { d.state = 'rest'; d.t = 0; d.z = 0; sim.addLog('🐉', 'log.dragonLand'); }
        break;
      }
      case 'rest': {
        if (d.t > 70) { d.state = 'leave'; d.t = 0; sim.emit('roar', d.x, d.y); sim.addLog('🐉', 'log.dragonLeft'); d.flip = true; }
        break;
      }
      case 'leave': {
        d.z += dt * 1.6;
        fly(d, 76, 4, 6.5, dt);
        if (d.t > 3 && d.breath <= 0 && Math.random() < dt) d.breath = 1.5;
        if (d.x > 70) sim.dragon = null;
        break;
      }
    }
  }
  // ghost at night around the chapel and plaza
  const h = sim.hour;
  const night = h >= 22 || h < 4;
  const g = sim.ghost;
  if (!g && night && !sim.paused && Math.random() < dt * 0.012) {
    sim.ghost = { x: 11, y: 14, tx: 14, ty: 18, alpha: 0, life: 0, fleeing: false };
    sim.addLog('👻', 'log.ghost');
    sim.emit('ghost', 11, 14);
  } else if (g) {
    g.life += dt;
    const priest = sim.agents.find((a) => a.prof === 'priest' && a.inside < 0 && Math.hypot(a.x - g.x, a.y - g.y) < 4.5);
    if (priest && !g.fleeing) {
      g.fleeing = true;
      sim.addLog('🙏', 'log.exorcise', { who: priest.id, g: priest.gender });
    }
    const spd = g.fleeing ? 4 : 1.1;
    const dx = g.tx - g.x;
    const dy = g.ty - g.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.4) {
      g.tx = 8 + Math.random() * 30;
      g.ty = 12 + Math.random() * 14;
      if (g.fleeing) { g.tx = 11; g.ty = -4; }
    } else {
      g.x += (dx / dist) * spd * dt;
      g.y += (dy / dist) * spd * dt;
    }
    g.alpha += ((g.fleeing ? 0 : 0.7) - g.alpha) * Math.min(1, dt * 1.5);
    if (!night && !g.fleeing) g.fleeing = true;
    if (g.y < -2 || (g.fleeing && g.alpha < 0.02) || g.life > 150) sim.ghost = null;
    // scare nearby villagers
    if (Math.random() < dt * 0.6) {
      for (const a of sim.agents) {
        if (a.kind === 'villager' && a.inside < 0 && !a.bubble && Math.hypot(a.x - g.x, a.y - g.y) < 5) {
          a.bubble = '😱';
          a.bubbleT = 2;
          break;
        }
      }
    }
  }
}

/** Idle behaviour of cats, dogs and chickens. */
export function decidePet(sim: Simulation, a: Agent) {
  const r = sim.rng;
  const w = sim.world;
  const t = (kind: string, steps: Task['steps']) => ({ kind, label: 'task.pet', emoji: '', steps, i: 0, t: 0 }) as Task;
  if (a.species === 'dog') {
    const o = a.owner !== undefined ? sim.getAgent(a.owner) : undefined;
    if (o && o.inside < 0) {
      a.task = t('pet', [{ k: 'go', x: Math.floor(o.x), y: Math.floor(o.y), spread: true }, { k: 'do', dur: 4, anim: 'idle' }]);
    } else {
      const b = w.buildings[a.home];
      a.task = t('pet', [{ k: 'go', x: b.doorX, y: b.doorY + 1, spread: true }, { k: 'do', dur: 30, anim: 'sit' }]);
    }
  } else if (a.species === 'cat') {
    const roll = r.next();
    if (roll < 0.4) {
      const bnc = r.pick(w.benchSpots);
      a.task = t('pet', [{ k: 'go', x: bnc.x, y: bnc.y }, { k: 'do', dur: 60 + r.int(60), anim: 'sit' }]);
    } else if (roll < 0.7) {
      const b = w.houses[r.int(w.houses.length)];
      a.task = t('pet', [{ k: 'go', x: b.doorX, y: b.doorY + 1 }, { k: 'do', dur: 50 + r.int(50), anim: 'sit' }]);
    } else {
      a.task = t('pet', [{ k: 'go', x: 8 + r.int(44), y: r.pick([10, 17, 22, 28]), spread: true }, { k: 'do', dur: 10, anim: 'idle' }]);
    }
  } else {
    a.task = t('pet', [{ k: 'go', x: 28 + r.int(12), y: 29 + r.int(7), spread: true }, { k: 'do', dur: 8 + r.int(12), anim: 'idle' }]);
  }
}

/** Sky spectacles, the treasure chest and the unicorn. */
function tickMagic(sim: Simulation, dt: number) {
  const mg = sim.magic;
  if (mg) {
    const ending = sim.minutes >= mg.until;
    mg.amount += ((ending ? 0 : 1) - mg.amount) * Math.min(1, dt * 0.8);
    if (ending && mg.amount < 0.02) {
      sim.addLog('✨', `log.${mg.kind}End`);
      sim.magic = null;
    } else {
      const k = mg.kind === 'eclipse' ? -0.2 : mg.kind === 'fairies' ? 0.6 : 0.35;
      for (const a of sim.agents) {
        if (a.kind !== 'villager' || a.inside >= 0) continue;
        const pray = mg.kind === 'eclipse' && a.anim === 'pray';
        a.needs.mood = Math.max(0, Math.min(100, a.needs.mood + dt * (pray ? 0.4 : k)));
      }
      if (mg.kind === 'meteor' && Math.random() < dt * 0.15) sim.emit('spell', 20 + Math.random() * 20, 8);
      if (mg.kind === 'eclipse' && !sim.ghost && Math.random() < dt * 0.05) {
        sim.ghost = { x: 11, y: 14, tx: 14, ty: 18, alpha: 0, life: 0, fleeing: false };
        sim.addLog('👻', 'log.ghost');
        sim.emit('ghost', 11, 14);
      }
    }
  }
  const t = sim.treasure;
  if (t) {
    t.t += dt;
    if (t.t > 240) {
      sim.treasure = null;
      sim.addLog('💨', 'log.treasureLost');
    }
  }
  const u = sim.unicorn;
  if (u) {
    u.t += dt;
    const dx = u.tx - u.x;
    const dy = u.ty - u.y;
    const dist = Math.hypot(dx, dy);
    const spd = u.state === 'rest' ? 0.9 : 3.2;
    if (Math.abs(dx) > 0.1) u.flip = dx < 0;
    if (dist > 0.3) {
      u.x += (dx / dist) * spd * dt;
      u.y += (dy / dist) * spd * dt;
      u.step += dt * (u.state === 'rest' ? 4 : 9);
    } else if (u.state === 'rest') {
      u.tx = 24 + Math.random() * 12;
      u.ty = 21 + Math.random() * 5;
    }
    if (u.state === 'arrive' && dist < 0.6) { u.state = 'rest'; u.t = 0; sim.addLog('🦄', 'log.unicornRest'); }
    if (u.state === 'rest') {
      for (const a of sim.agents) {
        if (a.kind === 'villager' && a.inside < 0 && Math.hypot(a.x - u.x, a.y - u.y) < 5) a.needs.mood = Math.min(100, a.needs.mood + dt * 1.2);
      }
      if (u.t > 80) { u.state = 'leave'; u.tx = 70; u.ty = 20; u.t = 0; sim.addLog('🦄', 'log.unicornLeft'); }
    }
    if (u.state === 'leave' && u.x > 66) sim.unicorn = null;
  }
}
