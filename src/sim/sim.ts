import { Rng } from './rng';
import { findPath } from './pathfinding';
import { generateWorld, idx, W, H, T, type World } from './world';
import { PROFESSIONS, buildRoster, type Personality, type ProfId } from './professions';
import { chooseIntent, isEvening, isSleepTime, isWorkTime, scheduleFor, scoreIntents } from './ai';
import { emptyInv, type Agent, type Step, type Task, type Anim } from './agent';
import {
  decidePet, tickCreatures, type Dragon, type Ghost, type MagicEvent, type Treasure, type Unicorn,
  decideVisitor, newEventState, newWeather, startEvent, tickEvents, untilMet, villagerOverride,
  type EventKind,
} from './events';

export const DAY_SECONDS = 300;
export const GM_PER_SEC = 1440 / DAY_SECONDS;
export const FIXED_DT = 1 / 60;
export const MAX_POP = 100;
const BASE_SPEED = 2.1;

export interface SfxEvent {
  type: string;
  x: number;
  y: number;
}

export interface LogEntry {
  t: number;
  icon: string;
  /** i18n key (log.*) */
  key: string;
  params?: Record<string, string | number>;
}

const PRICE: Record<string, number> = { wood: 1, wheat: 1, fish: 2, meat: 3, herb: 3, bread: 2, tools: 5, ore: 4 };

const EMOJI_TALK = ['💬', '😄', '❓', '👍', '🎵', '❤️', '😒', '🍞', '⚒️', '🌧️', '😮', '🤝'];

export class Simulation {
  seed: number;
  rng: Rng;
  world: World;
  agents: Agent[] = [];
  minutes = 6.5 * 60;
  speed = 1;
  paused = false;
  alpha = 0;
  log: LogEntry[] = [];
  sfx: SfxEvent[] = [];
  fireBoost = 0;
  stock = { wood: 14, wheat: 24, fish: 6, meat: 4, herb: 3, bread: 14, tools: 3, ore: 6 };
  /** name data of every villager ever created (ids are stable slots) */
  nameTable = new Map<number, { nameIdx: number; famIdx: number; gender: 'm' | 'f' }>();
  ev = newEventState();
  weather = newWeather();
  population = 0;
  dragon: Dragon | null = null;
  magic: MagicEvent | null = null;
  treasure: Treasure | null = null;
  unicorn: Unicorn | null = null;
  ghost: Ghost | null = null;
  private acc = 0;
  private nextId = 0;
  private head = new Int32Array(W * H);
  private next = new Int32Array(512);
  private slotAgent: (Agent | null)[] = [];
  private roster: ProfId[];

  constructor(seed = 1, population = 40, startMinutes = 6.5 * 60) {
    this.seed = seed;
    this.rng = new Rng(seed);
    this.world = generateWorld(seed);
    this.roster = buildRoster(MAX_POP);
    this.minutes = startMinutes;
    this.countResidents();
    this.setPopulation(population);
    this.addLog(this.hour < 9 ? '🌅' : '🏡', this.hour < 9 ? 'log.dawn' : 'log.calm');
  }

  get hour(): number {
    return (this.minutes / 60) % 24;
  }
  get day(): number {
    return Math.floor(this.minutes / 1440) + 1;
  }

  addLog(icon: string, key: string, params?: Record<string, string | number>) {
    this.log.push({ t: this.minutes, icon, key, params });
    if (this.log.length > 120) this.log.shift();
  }

  emit(type: string, x: number, y: number) {
    if (this.sfx.length < 80) this.sfx.push({ type, x, y });
  }

  trigger(kind: EventKind): boolean {
    return startEvent(this, kind);
  }

  // ------------------------------------------------------------ population
  private countResidents() {
    for (const h of this.world.houses) h.residents = 0;
    const n = Math.min(this.population, MAX_POP);
    void n;
  }

  private homeFor(slot: number): number {
    const houses = this.world.houses;
    return houses[(slot * 7) % houses.length].id;
  }

  private makeVillager(slot: number): Agent {
    const r = new Rng(this.seed * 1000 + slot * 97 + 13);
    const prof = this.roster[slot];
    const gender: 'm' | 'f' = r.chance(0.5) ? 'm' : 'f';
    const nameIdx = (slot * 3 + r.int(7)) % 50;
    const home = this.homeFor(slot);
    const hb = this.world.buildings[home];
    const personality: Personality = r.pick<Personality>(['social', 'social', 'hardworking', 'hardworking', 'lazy']);
    const sameProf = this.roster.slice(0, slot).filter((p) => p === prof).length;
    const sched = scheduleFor(prof, personality, prof === 'guard' ? sameProf % 2 : 0);
    const elder = prof === 'elder';
    const a: Agent = {
      id: slot, kind: 'villager', nameIdx, famIdx: hb.famIdx,
      prof, personality, gender, home, stationIdx: sameProf,
      look: {
        skin: r.int(4), hair: elder ? 5 : r.int(5), hairStyle: r.int(3), tunic: r.int(6), pants: r.int(4),
        beard: gender === 'm' && (elder || prof === 'smith' || r.chance(0.3)), accent: r.int(4),
      },
      x: hb.doorX + 0.5, y: hb.doorY + 0.5, px: 0, py: 0, dir: 0,
      needs: { hunger: r.range(55, 95), energy: r.range(60, 100), social: r.range(40, 90), mood: r.range(55, 90) },
      inv: emptyInv(), coins: Math.floor(r.range(3, 14)),
      task: null, path: null, pi: 0, inside: -1, anim: 'idle', animT: r.range(0, 5), walkT: 0, moving: false,
      runMul: prof === 'child' ? 1.18 : elder ? 0.75 : personality === 'lazy' ? 0.88 : 1,
      bubble: '', bubbleT: 0, emojiCd: r.range(1, 6), talk: null, talkCd: r.range(1, 5),
      friends: new Map(), stuck: 0, sched, shiftVariant: prof === 'guard' ? sameProf % 2 : 0,
      wasWorking: false, socialTick: r.range(0, 1), ox: (r.next() - 0.5) * 0.6, oy: (r.next() - 0.5) * 0.6,
      scared: false, failCd: 0,
    };
    a.px = a.x;
    a.py = a.y;
    this.nameTable.set(slot, { nameIdx, famIdx: hb.famIdx, gender });
    // start the day in a sensible place
    const h = this.hour;
    if (isSleepTime(h, sched)) {
      a.inside = home;
      hb.occupants++;
      a.task = this.mk('sleep', 'task.sleep', '💤', [{ k: 'do', dur: 900, anim: 'sleep', emoji: '💤', until: 'wake' }, { k: 'exit' }]);
      a.anim = 'sleep';
    } else {
      this.placeNearWork(a);
    }
    return a;
  }

  private placeNearWork(a: Agent) {
    const h = this.hour;
    if (isWorkTime(h, a.sched)) {
      const s = this.station(a);
      if (s) {
        a.x = s.x + 0.5;
        a.y = s.y + 0.5;
        a.px = a.x;
        a.py = a.y;
        a.dir = s.dir;
      }
    }
  }

  setPopulation(n: number) {
    n = Math.max(1, Math.min(MAX_POP, Math.round(n)));
    const villagers = this.agents.filter((a) => a.kind === 'villager');
    for (const a of villagers) if (a.id >= n) this.removeAgent(a);
    for (let slot = 0; slot < n; slot++) {
      if (!this.agents.some((a) => a.kind === 'villager' && a.id === slot)) {
        const a = this.makeVillager(slot);
        this.agents.push(a);
        if (a.inside >= 0) this.world.buildings[a.inside].occupants = this.world.buildings[a.inside].occupants;
      }
    }
    this.nextId = Math.max(this.nextId, 1000);
    this.population = n;
    for (const h of this.world.houses) h.residents = 0;
    for (const a of this.agents) if (a.kind === 'villager') this.world.buildings[a.home].residents++;
    this.recountInside();
    this.slotAgent.length = 0;
    this.syncPets(n);
  }

  /** Cats, dogs and chickens: roughly one pet per seven villagers. */
  private syncPets(n: number) {
    const want = Math.max(1, Math.round(n / 7));
    for (const a of this.agents.filter((x) => x.kind === 'pet' && x.id - 2000 >= want)) this.removeAgent(a);
    const species: ('cat' | 'dog' | 'chicken')[] = ['dog', 'cat', 'chicken', 'cat', 'dog', 'chicken', 'chicken', 'cat'];
    for (let i = 0; i < want; i++) {
      if (this.agents.some((x) => x.kind === 'pet' && x.id === 2000 + i)) continue;
      const sp = species[i % species.length];
      const owner = this.agents.find((x) => x.kind === 'villager' && x.id === (i * 5 + 2) % n) ?? this.agents.find((x) => x.kind === 'villager');
      const home = owner ? this.world.buildings[owner.home] : this.world.buildings[0];
      const at = sp === 'chicken' ? { x: 29 + (i % 5), y: 33 } : { x: home.doorX, y: home.doorY };
      this.agents.push({
        id: 2000 + i, kind: 'pet', species: sp, owner: owner?.id, nameIdx: 0, famIdx: 0, prof: 'child', personality: 'lazy', gender: 'm',
        home: home.id, stationIdx: 0, look: { skin: 0, hair: 0, hairStyle: 0, tunic: i % 6, pants: 0, beard: false, accent: i % 4 },
        x: at.x + 0.5, y: at.y + 0.5, px: at.x + 0.5, py: at.y + 0.5, dir: 0,
        needs: { hunger: 80, energy: 80, social: 80, mood: 80 }, inv: emptyInv(), coins: 0,
        task: null, path: null, pi: 0, inside: -1, anim: 'idle', animT: i, walkT: 0, moving: false,
        runMul: sp === 'dog' ? 0.85 : sp === 'cat' ? 0.7 : 0.4, bubble: '', bubbleT: 0, emojiCd: 99, talk: null, talkCd: 99,
        friends: new Map(), stuck: 0, sched: { work: [], sleep: [0, 0] }, shiftVariant: 0, wasWorking: false,
        socialTick: 0, ox: 0, oy: 0, scared: false, failCd: 0,
      });
    }
  }

  private recountInside() {
    for (const b of this.world.buildings) b.occupants = 0;
    for (const a of this.agents) if (a.inside >= 0) this.world.buildings[a.inside].occupants++;
  }

  removeAgent(a: Agent) {
    if (a.inside >= 0) this.world.buildings[a.inside].occupants--;
    const i = this.agents.indexOf(a);
    if (i >= 0) this.agents.splice(i, 1);
  }

  spawnVisitor(kind: 'trader' | 'wolf'): Agent {
    const w = this.world;
    const r = this.rng;
    const sp = kind === 'trader' ? w.entryEast : w.wolfSpawn;
    const a: Agent = {
      id: this.nextId++ + 1000, kind, nameIdx: 0, famIdx: 0, prof: 'merchant', personality: 'social', gender: 'm', home: 0,
      stationIdx: 0, look: { skin: 1, hair: 1, hairStyle: 0, tunic: 4, pants: 1, beard: true, accent: 2 },
      x: sp.x + 0.5, y: sp.y + 0.5, px: sp.x + 0.5, py: sp.y + 0.5, dir: kind === 'trader' ? 1 : 2,
      needs: { hunger: 80, energy: 80, social: 80, mood: 80 }, inv: emptyInv(), coins: 50,
      task: null, path: null, pi: 0, inside: -1, anim: 'idle', animT: 0, walkT: 0, moving: false,
      runMul: kind === 'wolf' ? 1.25 : 1, bubble: '', bubbleT: 0, emojiCd: 3, talk: null, talkCd: 99,
      friends: new Map(), stuck: 0, sched: { work: [], sleep: [0, 0] }, shiftVariant: 0, wasWorking: false,
      socialTick: 0, ox: 0, oy: 0, scared: false, failCd: 0,
    };
    void r;
    this.agents.push(a);
    return a;
  }

  // ------------------------------------------------------------ main loop
  update(realDt: number) {
    if (this.paused) {
      this.alpha = 1;
      return;
    }
    this.acc += Math.min(realDt, 0.1) * this.speed;
    let n = 0;
    while (this.acc >= FIXED_DT && n < 40) {
      this.step(FIXED_DT);
      this.acc -= FIXED_DT;
      n++;
    }
    if (n >= 40) this.acc = 0;
    this.alpha = this.speed > 1 ? 1 : this.acc / FIXED_DT;
  }

  step(dt: number) {
    const dtGm = dt * GM_PER_SEC;
    this.minutes += dtGm;
    tickEvents(this, dtGm, dt);
    tickCreatures(this, dt);
    if (this.fireBoost > 0) this.fireBoost = Math.max(0, this.fireBoost - dt);
    this.buildHash();
    const list = this.agents.slice();
    for (const a of list) this.updateAgent(a, dt, dtGm);
  }

  private buildHash() {
    this.head.fill(-1);
    if (this.next.length < this.agents.length) this.next = new Int32Array(this.agents.length * 2);
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.inside >= 0) continue;
      const c = Math.max(0, Math.min(H - 1, Math.floor(a.y))) * W + Math.max(0, Math.min(W - 1, Math.floor(a.x)));
      this.next[i] = this.head[c];
      this.head[c] = i;
    }
  }

  /** visits agents within radius r of (x,y) in the spatial hash */
  private nearby(x: number, y: number, r: number, fn: (o: Agent) => void) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const k = Math.ceil(r);
    for (let yy = Math.max(0, cy - k); yy <= Math.min(H - 1, cy + k); yy++) {
      for (let xx = Math.max(0, cx - k); xx <= Math.min(W - 1, cx + k); xx++) {
        for (let i = this.head[yy * W + xx]; i >= 0; i = this.next[i]) {
          const o = this.agents[i];
          const dx = o.x - x;
          const dy = o.y - y;
          if (dx * dx + dy * dy <= r * r) fn(o);
        }
      }
    }
  }

  // ------------------------------------------------------------ helpers
  private mk(kind: string, label: string, emoji: string, steps: Step[], lp?: Record<string, string | number>): Task {
    return { kind, label, emoji, steps, i: 0, t: 0, lp };
  }

  station(a: Agent) {
    const list = (this.world.stations[a.prof] ?? []).filter((s) => this.world.grid.cost[idx(s.x, s.y)] > 0);
    if (!list.length) return null;
    const k = a.prof === 'farmer' ? (a.stationIdx * 5) % list.length : a.stationIdx % list.length;
    return list[k];
  }

  private homeStep(a: Agent): Step {
    const h = this.world.buildings[a.home];
    return { k: 'go', x: h.doorX, y: h.doorY, enter: h.id };
  }

  private setTask(a: Agent, t: Task) {
    if (a.inside >= 0 && t.steps[0]?.k === 'go') t.steps.unshift({ k: 'exit' });
    a.task = t;
    a.path = null;
    a.pi = 0;
  }

  /** push agents off tiles that became blocked */
  unstick() {
    for (const a of this.agents) {
      if (a.inside >= 0) continue;
      if (this.world.grid.cost[idx(Math.floor(a.x), Math.floor(a.y))] <= 0) {
        for (let r = 1; r < 5; r++) {
          let done = false;
          for (let dy = -r; dy <= r && !done; dy++) {
            for (let dx = -r; dx <= r && !done; dx++) {
              const nx = Math.floor(a.x) + dx;
              const ny = Math.floor(a.y) + dy;
              if (nx >= 0 && ny >= 0 && nx < W && ny < H && this.world.grid.cost[idx(nx, ny)] > 0) {
                a.x = nx + 0.5;
                a.y = ny + 0.5;
                done = true;
              }
            }
          }
          if (done) break;
        }
        a.path = null;
      }
    }
  }

  // ------------------------------------------------------------ agent update
  private updateAgent(a: Agent, dt: number, dtGm: number) {
    a.px = a.x;
    a.py = a.y;
    a.animT += dt;
    if (a.bubbleT > 0) {
      a.bubbleT -= dt;
      if (a.bubbleT <= 0) a.bubble = '';
    }
    if (a.kind === 'villager') this.updateNeeds(a, dt, dtGm);
    a.moving = false;

    if (a.talk) {
      this.updateTalk(a, dt);
      return;
    }
    if (a.talkCd > 0) a.talkCd -= dt;
    if (a.failCd > 0) a.failCd -= dt;

    if (!a.task || a.task.i >= a.task.steps.length) {
      if (a.task && a.kind === 'villager') this.onTaskDone(a);
      a.task = null;
      if (a.failCd > 0) return;
      if (a.kind === 'villager') this.decide(a);
      else if (a.kind === 'pet') decidePet(this, a);
      else decideVisitor(this, a);
      if (!a.task) {
        a.failCd = 1;
        return;
      }
    }
    const step = a.task.steps[a.task.i];
    switch (step.k) {
      case 'go':
        this.stepGo(a, step, dt);
        break;
      case 'do':
        this.stepDo(a, step, dt, dtGm);
        break;
      case 'exit': {
        if (a.inside >= 0) {
          const b = this.world.buildings[a.inside];
          b.occupants = Math.max(0, b.occupants - 1);
          a.x = b.doorX + 0.5;
          a.y = b.doorY + 0.5;
          a.px = a.x;
          a.py = a.y;
          a.inside = -1;
          a.dir = 0;
          this.emit('door', a.x, a.y);
        }
        a.task.i++;
        break;
      }
    }
    if (a.kind === 'villager' && a.inside < 0 && a.talkCd <= 0) this.tryChat(a, dt);
    // ambient emoji
    if (a.bubbleT <= 0 && a.task && a.task.emoji && a.inside < 0) {
      a.emojiCd -= dt;
      if (a.emojiCd <= 0) {
        a.bubble = a.task.emoji;
        a.bubbleT = 2.4;
        a.emojiCd = this.rng.range(5, 12);
      }
    }
  }

  private updateNeeds(a: Agent, dt: number, dtGm: number) {
    const n = a.needs;
    const sleeping = a.anim === 'sleep' && a.inside >= 0;
    n.hunger -= (sleeping ? 0.05 : 0.11) * dtGm;
    if (sleeping) n.energy += 0.28 * dtGm;
    else n.energy -= (a.anim === 'work' ? 0.1 : 0.075) * dtGm;
    n.social -= 0.07 * dtGm;
    a.socialTick -= dt;
    if (a.socialTick <= 0 && a.inside < 0) {
      a.socialTick = 1;
      let c = 0;
      this.nearby(a.x, a.y, 2.4, (o) => {
        if (o !== a && o.kind === 'villager') c++;
      });
      n.social += Math.min(3, c) * 0.9 * (GM_PER_SEC / 4.8) * 0.5;
    }
    let target = 62;
    if (n.hunger < 25) target -= 25;
    if (n.energy < 20) target -= 20;
    if (n.social < 25) target -= 15;
    if (sleeping) target += 15;
    if (a.anim === 'dance' || a.anim === 'music') target += 25;
    n.mood += (target - n.mood) * 0.004 * dtGm;
    n.hunger = Math.max(0, Math.min(100, n.hunger));
    n.energy = Math.max(0, Math.min(100, n.energy));
    n.social = Math.max(0, Math.min(100, n.social));
    n.mood = Math.max(0, Math.min(100, n.mood));
  }

  private onTaskDone(a: Agent) {
    const t = a.task!;
    if (t.kind === 'work') a.wasWorking = true;
  }

  // ---- movement
  private stepGo(a: Agent, s: Extract<Step, { k: 'go' }>, dt: number) {
    const world = this.world;
    if (!a.path) {
      const p = findPath(world.grid, Math.floor(a.x), Math.floor(a.y), s.x, s.y);
      if (!p) {
        a.task = null;
        a.failCd = 1.5;
        return;
      }
      a.path = p;
      a.pi = 0;
    }
    const finishing = a.pi >= a.path.length;
    let wx: number;
    let wy: number;
    if (finishing) {
      const ox = s.spread ? a.ox : 0;
      const oy = s.spread ? a.oy : 0;
      wx = s.x + 0.5 + ox;
      wy = s.y + 0.5 + oy;
      const ti = idx(Math.max(0, Math.min(W - 1, Math.floor(wx))), Math.max(0, Math.min(H - 1, Math.floor(wy))));
      if (world.grid.cost[ti] <= 0) {
        wx = s.x + 0.5;
        wy = s.y + 0.5;
      }
      // goal may have been snapped by pathfinding; if far away just finish
      if (Math.hypot(wx - a.x, wy - a.y) > 2.5) {
        wx = a.x;
        wy = a.y;
      }
    } else {
      const wi = a.path[a.pi];
      wx = (wi % W) + 0.5;
      wy = Math.floor(wi / W) + 0.5;
    }
    let dx = wx - a.x;
    let dy = wy - a.y;
    const dist = Math.hypot(dx, dy);
    const tileCost = world.grid.cost[idx(Math.max(0, Math.min(W - 1, Math.floor(a.x))), Math.max(0, Math.min(H - 1, Math.floor(a.y))))] || 1;
    let speed = BASE_SPEED * a.runMul * (s.run ? 1.55 : 1) / (0.5 + 0.5 * tileCost);
    if (this.weather.kind !== 'clear' && this.weather.amount > 0.3) speed *= 0.92;
    if (a.kind === 'wolf') speed *= 1.1;
    const stepLen = Math.min(dist, speed * dt);
    let vx = 0;
    let vy = 0;
    if (dist > 1e-4) {
      vx = (dx / dist) * stepLen;
      vy = (dy / dist) * stepLen;
    }
    // separation from neighbours
    if (a.kind !== 'wolf' && a.kind !== 'pet') {
      let sx = 0;
      let sy = 0;
      this.nearby(a.x, a.y, 0.62, (o) => {
        if (o === a || o.kind === 'wolf' || o.kind === 'pet') return;
        const ddx = a.x - o.x;
        const ddy = a.y - o.y;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < 0.0004) {
          sx += (a.id % 2 ? 1 : -1) * 0.02;
          sy += 0.01;
        } else {
          const d = Math.sqrt(d2);
          const f = (0.62 - d) / 0.62;
          sx += (ddx / d) * f;
          sy += (ddy / d) * f;
        }
      });
      vx += sx * speed * dt * 0.9;
      vy += sy * speed * dt * 0.9;
    }
    const nx = a.x + vx;
    const ny = a.y + vy;
    const walk = (px: number, py: number) => world.grid.cost[idx(Math.max(0, Math.min(W - 1, Math.floor(px))), Math.max(0, Math.min(H - 1, Math.floor(py))))] > 0;
    let moved = false;
    if (walk(nx, ny)) {
      a.x = nx;
      a.y = ny;
      moved = true;
    } else if (walk(nx, a.y)) {
      a.x = nx;
      moved = true;
    } else if (walk(a.x, ny)) {
      a.y = ny;
      moved = true;
    }
    const mv = Math.hypot(vx, vy);
    if (moved && mv > 0.0005) {
      a.moving = true;
      a.walkT += mv;
      if (Math.abs(vx) > Math.abs(vy) * 0.8) a.dir = vx > 0 ? 2 : 1;
      else a.dir = vy > 0 ? 0 : 3;
      a.stuck = Math.max(0, a.stuck - dt);
    } else {
      a.stuck += dt;
    }
    if (a.stuck > 1.2) {
      a.stuck = 0;
      a.path = null;
      if (!walk(a.x, a.y)) this.unstick();
    }
    a.anim = 'idle';
    if (dist < 0.1 || (finishing && dist < 0.2)) {
      if (finishing) {
        a.path = null;
        if (s.enter !== undefined) {
          a.inside = s.enter;
          this.emit('door', a.x, a.y);
          const b = world.buildings[s.enter];
          b.occupants++;
          a.x = b.doorX + 0.5;
          a.y = b.doorY + 0.5;
        }
        a.task!.i++;
      } else {
        a.pi++;
      }
    }
  }

  private stepDo(a: Agent, s: Extract<Step, { k: 'do' }>, dt: number, dtGm: number) {
    a.anim = s.anim;
    if (s.emoji && a.task && a.bubbleT <= 0 && a.inside < 0) {
      a.emojiCd -= dt;
    }
    if (s.anim === 'work' && a.inside < 0 && this.speed <= 2 && Math.floor(a.animT * 1.9) !== Math.floor((a.animT - dt) * 1.9)) {
      const snd = a.prof === 'smith' ? 'clang' : a.prof === 'lumberjack' ? 'chop' : a.prof === 'farmer' ? 'hoe' : '';
      if (snd) this.emit(snd, a.x, a.y);
    }
    a.task!.t += dtGm;
    let done = false;
    if (s.until) done = a.task!.t > 4 && untilMet(this, a, s.until);
    else done = a.task!.t >= s.dur;
    if (s.anim === 'dance' || s.anim === 'music') a.needs.social = Math.min(100, a.needs.social + 0.05 * dtGm);
    if (done) {
      if (s.fx) this.applyFx(a, s.fx);
      a.task!.i++;
      a.task!.t = 0;
    }
  }

  // ---- chat
  private tryChat(a: Agent, dt: number) {
    if (a.talk || !a.task) return;
    const k = a.task.kind;
    if (k === 'sleep' || k === 'fire' || k === 'flee' || k === 'defend' || k === 'hide' || k === 'shelter') return;
    if (this.rng.next() > dt * 2.5) return;
    let best: Agent | null = null;
    let bd = 1.25 * 1.25;
    this.nearby(a.x, a.y, 1.25, (o) => {
      if (o === a || o.kind !== 'villager' || o.talk || o.talkCd > 0 || o.inside >= 0) return;
      const ok = o.task && !['sleep', 'fire', 'flee', 'defend', 'hide', 'shelter'].includes(o.task.kind);
      if (!ok) return;
      const d = (o.x - a.x) ** 2 + (o.y - a.y) ** 2;
      if (d < bd) {
        bd = d;
        best = o;
      }
    });
    const o = best as Agent | null;
    if (!o) return;
    const p = a.personality === 'social' || o.personality === 'social' ? 0.7 : a.task.kind === 'work' ? 0.25 : 0.45;
    if (this.rng.next() < p) this.startTalk(a, o);
    else a.talkCd = 4;
  }

  startTalk(a: Agent, o: Agent) {
    const dur = this.rng.range(3.2, 5.5);
    a.talk = { with: o.id, t: dur, sw: 0.01, my: true };
    o.talk = { with: a.id, t: dur, sw: 0.01, my: false };
    const dx = o.x - a.x;
    const dy = o.y - a.y;
    a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : dy > 0 ? 0 : 3;
    o.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 2) : dy > 0 ? 3 : 0;
    this.emit('chat', a.x, a.y);
    const f = (a.friends.get(o.id) ?? 0) + 5;
    a.friends.set(o.id, Math.min(100, f));
    o.friends.set(a.id, Math.min(100, (o.friends.get(a.id) ?? 0) + 5));
  }

  private updateTalk(a: Agent, dt: number) {
    const t = a.talk!;
    t.t -= dt;
    t.sw -= dt;
    if (t.sw <= 0) {
      t.my = !t.my;
      t.sw = 1.25;
      if (t.my) {
        a.bubble = this.rng.pick(EMOJI_TALK);
        a.bubbleT = 1.4;
      } else a.bubble = '';
    }
    a.anim = 'idle';
    const other = this.agents.find((x) => x.id === t.with);
    if (t.t <= 0 || !other) {
      a.talk = null;
      a.talkCd = this.rng.range(7, 16);
      a.needs.social = Math.min(100, a.needs.social + 14);
      a.needs.mood = Math.min(100, a.needs.mood + 3);
      a.bubble = '';
    }
  }

  // ---- effects
  private applyFx(a: Agent, fx: string) {
    const r = this.rng;
    const inv = a.inv;
    const st = this.stock;
    switch (fx) {
      case 'produce':
        if (a.prof === 'farmer') inv.wheat++;
        else if (a.prof === 'lumberjack') inv.wood++;
        else if (a.prof === 'dwarf') inv.ore++;
        else if (a.prof === 'fisher') inv.fish += r.chance(0.35) ? 2 : 1;
        else if (a.prof === 'hunter') {
          if (r.chance(0.6)) inv.meat++;
        } else if (a.prof === 'herbalist') inv.herb++;
        break;
      case 'smith':
        if (st.wood > 0 || st.ore > 0) {
          if (st.ore > 0) st.ore--;
          else st.wood--;
          st.tools++;
          if (r.chance(0.2)) this.addLog('⚒️', 'log.tool', { who: a.id, g: a.gender });
        } else {
          a.bubble = '🪵❓';
          a.bubbleT = 2;
        }
        break;
      case 'bake':
        if (st.wheat >= 2) {
          st.wheat -= 2;
          st.bread += 3;
          if (r.chance(0.25)) this.addLog('🍞', 'log.bread', { who: a.id, g: a.gender });
        } else {
          a.bubble = '🌾❓';
          a.bubbleT = 2;
        }
        break;
      case 'trade':
        if (r.chance(0.5)) a.coins++;
        break;
      case 'wage':
        a.coins++;
        break;
      case 'cast':
        this.emit('spell', a.x, a.y);
        this.nearby(a.x, a.y, 7, (o) => {
          if (o.kind === 'villager') o.needs.mood = Math.min(100, o.needs.mood + 1.5);
        });
        if (r.chance(0.18)) this.addLog('✨', 'log.magic', { who: a.id, g: a.gender });
        break;
      case 'brew':
        this.emit('splash', a.x, a.y);
        if (st.herb >= 1) {
          st.herb -= 1;
          a.coins += 2;
          if (r.chance(0.12)) {
            a.bubble = '💥';
            a.bubbleT = 2.5;
            this.emit('clash', a.x, a.y);
            this.nearby(a.x, a.y, 6, (o) => { if (o.kind === 'villager') { o.bubble = '😲'; o.bubbleT = 2; } });
            this.addLog('💥', 'log.potionBoom', { who: a.id, g: a.gender });
          } else if (r.chance(0.1)) {
            this.addLog('🧪', 'log.potion', { who: a.id, g: a.gender });
          }
        } else {
          a.bubble = '🌿❓';
          a.bubbleT = 2;
        }
        break;
      case 'grow':
        this.nearby(a.x, a.y, 8, (o) => {
          if (o.kind === 'villager') o.needs.mood = Math.min(100, o.needs.mood + 1.3);
        });
        if (r.chance(0.1)) this.addLog('🌳', 'log.druid', { who: a.id, g: a.gender });
        break;
      case 'picnic':
        a.needs.hunger = Math.min(100, a.needs.hunger + 6);
        a.needs.mood = Math.min(100, a.needs.mood + 2);
        this.nearby(a.x, a.y, 5, (o) => {
          if (o.kind === 'villager') o.needs.mood = Math.min(100, o.needs.mood + 1);
        });
        if (r.chance(0.08)) this.addLog('🥧', 'log.picnic', { who: a.id, g: a.gender });
        break;
      case 'loot': {
        const tr = this.treasure;
        if (tr && Math.hypot(a.x - tr.x, a.y - tr.y) < 2.2) {
          this.treasure = null;
          a.coins += 25;
          a.bubble = '🤑';
          a.bubbleT = 4;
          this.emit('coin', a.x, a.y);
          this.emit('fanfare', a.x, a.y);
          this.addLog('💎', 'log.treasureFound', { who: a.id, g: a.gender });
        } else {
          a.bubble = '😞';
          a.bubbleT = 2;
        }
        break;
      }
      case 'wish':
        if (a.coins > 0) a.coins -= 1;
        this.emit('splash', a.x, a.y);
        a.needs.mood = Math.min(100, a.needs.mood + 6);
        break;
      case 'stars':
        a.needs.mood = Math.min(100, a.needs.mood + 3);
        break;
      case 'potion':
        if (a.coins >= 3) {
          a.coins -= 3;
          a.needs.energy = Math.min(100, a.needs.energy + 25);
          a.needs.mood = Math.min(100, a.needs.mood + 10);
          a.bubble = r.pick(['🤩', '🥴', '💪']);
          a.bubbleT = 3;
          this.emit('coin', a.x, a.y);
          const al = this.agents.find((o) => o.prof === 'alchemist' && o.kind === 'villager');
          if (al) al.coins += 3;
        }
        break;
      case 'perform':
        a.coins += r.chance(0.5) ? 1 : 0;
        this.nearby(a.x, a.y, 6, (o) => {
          if (o.kind === 'villager') o.needs.mood = Math.min(100, o.needs.mood + 1.2);
        });
        break;
      case 'sell': {
        let total = 0;
        for (const k of ['wood', 'wheat', 'fish', 'meat', 'herb', 'bread', 'tools', 'ore'] as const) {
          const q = inv[k];
          if (q > 0) {
            total += q * PRICE[k];
            st[k] += q;
            inv[k] = 0;
          }
        }
        a.coins += total;
        if (total > 0) this.emit('coin', a.x, a.y);
        if (total > 0 && r.chance(0.35)) this.addLog('💰', 'log.sold', { who: a.id, g: a.gender, n: total });
        break;
      }
      case 'eatHome':
        this.eat(a, false);
        break;
      case 'eatTavern':
        this.eat(a, true);
        break;
      case 'fetch':
        a.bubble = '🪣';
        a.bubbleT = 2;
        break;
      case 'extinguish':
        if (this.ev.fire) this.ev.fire.hp -= 3.2;
        this.emit('splash', a.x, a.y);
        a.bubble = '💦';
        a.bubbleT = 1.5;
        break;
      case 'scare': {
        const wolf = this.ev.wolf ? this.agents.find((x) => x.id === this.ev.wolf!.agentId) : null;
        if (wolf && Math.hypot(wolf.x - a.x, wolf.y - a.y) < 6) {
          if (!wolf.scared) this.addLog('🛡️', 'log.scared', { who: a.id, g: a.gender });
          wolf.scared = true;
          this.emit('clash', a.x, a.y);
          wolf.task = null;
          wolf.path = null;
        }
        break;
      }
      case 'shop':
        if (a.coins >= 2) {
          a.coins -= 2;
          this.emit('coin', a.x, a.y);
          a.needs.mood = Math.min(100, a.needs.mood + 12);
          a.bubble = '🛍️';
          a.bubbleT = 2;
        }
        break;
      case 'party':
        a.needs.mood = Math.min(100, a.needs.mood + 6);
        a.needs.social = Math.min(100, a.needs.social + 8);
        break;
      case 'pray':
        a.needs.mood = Math.min(100, a.needs.mood + 3);
        break;
      case 'chatNearest': {
        let best: Agent | null = null;
        let bd = 3 * 3;
        this.nearby(a.x, a.y, 3, (o) => {
          if (o === a || o.kind !== 'villager' || o.talk || o.inside >= 0) return;
          const d = (o.x - a.x) ** 2 + (o.y - a.y) ** 2;
          if (d < bd) {
            bd = d;
            best = o;
          }
        });
        if (best) this.startTalk(a, best);
        break;
      }
    }
  }

  private eat(a: Agent, tavern: boolean) {
    const st = this.stock;
    let food = 0;
    if (st.bread > 0) {
      st.bread--;
      food = 60;
    } else if (st.fish > 0) {
      st.fish--;
      food = 55;
    } else if (st.meat > 0) {
      st.meat--;
      food = 65;
    } else if (a.inv.bread + a.inv.fish + a.inv.meat > 0) {
      food = 45;
    } else {
      food = 18;
      if (this.rng.chance(0.3)) this.addLog('🥣', 'log.porridge', { who: a.id, g: a.gender });
    }
    if (tavern) {
      if (a.coins >= 3) {
        a.coins -= 3;
        const inn = this.agents.find((x) => x.prof === 'innkeeper' && x.kind === 'villager');
        if (inn) inn.coins += 3;
        food += 12;
        a.needs.mood = Math.min(100, a.needs.mood + 8);
        a.needs.social = Math.min(100, a.needs.social + 10);
      }
    } else {
      a.needs.social = Math.min(100, a.needs.social + 5);
    }
    a.needs.hunger = Math.min(100, a.needs.hunger + food);
  }

  // ------------------------------------------------------------ decision making
  private decide(a: Agent) {
    const r = this.rng;
    const world = this.world;
    const ov = villagerOverride(this, a);
    if (ov) {
      this.setTask(a, ov);
      return;
    }
    const hour = this.hour;
    const scores = scoreIntents({ hour, needs: a.needs, personality: a.personality, sched: a.sched, prof: a.prof });
    const working = isWorkTime(hour, a.sched);
    const ev = this.ev;
    if (ev.fair && hour >= 10 && hour < 18 && !isSleepTime(hour, a.sched)) {
      scores.relax += 0.75;
      scores.social += 0.35;
    }
    if (ev.festival) {
      scores.social += 1.15;
      scores.relax += 1.2;
      if (a.needs.energy > 25) scores.sleep *= 0.4;
    }
    if (ev.trader && !working && a.coins >= 2) scores.relax += 0.6;

    // too many goods → go sell
    const goods = a.inv.wood + a.inv.wheat + a.inv.fish + a.inv.meat + a.inv.herb + a.inv.ore;
    if (goods >= 3 && working && scores.sleep < 1) {
      this.setTask(a, this.mk('deliver', 'task.deliver', '📦', [
        { k: 'go', x: world.marketFront.x, y: world.marketFront.y, spread: true },
        { k: 'do', dur: 8, anim: 'idle', emoji: '💰', fx: 'sell' },
      ]));
      return;
    }

    const intent = chooseIntent(scores, () => r.next());
    // shift end bookkeeping
    if (a.wasWorking && !working) {
      a.wasWorking = false;
      if (a.prof !== 'child' && r.chance(0.4)) {
        this.addLog(PROFESSIONS[a.prof].emoji, 'log.shiftEnd', { who: a.id, g: a.gender, place: `place.${a.prof}` });
        this.setTask(a, this.mk('wage', 'task.wage', '💰', [{ k: 'do', dur: 2, anim: 'idle', fx: 'wage' }]));
        return;
      }
    }
    switch (intent) {
      case 'sleep':
        this.setTask(a, this.buildSleep(a));
        break;
      case 'eat':
        this.setTask(a, this.buildEat(a));
        break;
      case 'work':
        this.setTask(a, this.buildWork(a));
        break;
      case 'social':
        this.setTask(a, this.buildSocial(a));
        break;
      default:
        this.setTask(a, this.buildRelax(a));
    }
  }

  private buildSleep(a: Agent): Task {
    const steps: Step[] = [];
    if (a.inside !== a.home) steps.push(this.homeStep(a));
    steps.push({ k: 'do', dur: 900, anim: 'sleep', emoji: '💤', until: 'wake' }, { k: 'exit' });
    return this.mk('sleep', 'task.sleep', '💤', steps);
  }

  private buildEat(a: Agent): Task {
    const r = this.rng;
    const hour = this.hour;
    const tavern = this.world.buildings[0];
    const wantTavern = a.coins >= 3 && (hour >= 11 && hour < 14.5 || hour >= 18) && r.chance(a.personality === 'social' ? 0.75 : 0.45) && !isSleepTime(hour, a.sched);
    if (wantTavern) {
      return this.mk('eat', 'task.eatTavern', '🍺', [
        { k: 'go', x: tavern.doorX, y: tavern.doorY, enter: tavern.id },
        { k: 'do', dur: 26, anim: 'sit', emoji: '🍺', fx: 'eatTavern' },
        { k: 'exit' },
      ]);
    }
    const steps: Step[] = [];
    if (a.inside !== a.home) steps.push(this.homeStep(a));
    steps.push({ k: 'do', dur: 20, anim: 'sit', emoji: '🍞', fx: 'eatHome' }, { k: 'exit' });
    return this.mk('eat', 'task.eatHome', '🍞', steps);
  }

  private buildWork(a: Agent): Task {
    const r = this.rng;
    const world = this.world;
    const P = PROFESSIONS[a.prof];
    const st = this.station(a);
    const job = (steps: Step[], emoji = P.emoji, label = `work.${a.prof}`) => this.mk('work', label, emoji, steps);
    const goSt = (s: { x: number; y: number }): Step => ({ k: 'go', x: s.x, y: s.y });
    switch (a.prof) {
      case 'guard': {
        const night = a.shiftVariant === 1;
        const pt = world.patrol[(a.stationIdx * 3 + r.int(world.patrol.length)) % world.patrol.length];
        return job([goSt(pt), { k: 'do', dur: 24, anim: 'guard', emoji: night ? '🔦' : '🛡️', fx: 'wage' }], night ? '🔦' : '🛡️', night ? 'task.patrolNight' : 'task.guard');
      }
      case 'child': {
        const pts = [{ x: 29, y: 22 }, { x: 27, y: 19 }, { x: 33, y: 19 }, { x: 25, y: 22 }, { x: 18, y: 17 }, { x: 30, y: 27 }];
        const p = r.pick(pts);
        return job([{ k: 'go', x: p.x, y: p.y, spread: true }, { k: 'do', dur: 18, anim: 'play', emoji: r.pick(['⚽', '😄', '🎈']) }]);
      }
      case 'elder': {
        const s = r.pick(world.benchSpots);
        return job([goSt(s), { k: 'do', dur: 35, anim: 'sit', emoji: '💭', fx: 'wage' }]);
      }
      case 'bard': {
        const evening = this.hour > 19.5 || this.ev.festival;
        const s = this.ev.festival ? { x: 31, y: 22 } : evening ? world.stations.bard[r.int(2)] : world.stations.bard[2];
        return job([goSt(s), { k: 'do', dur: 30, anim: 'music', emoji: '🎵', fx: 'perform' }]);
      }
      case 'priest': {
        const s = st ?? { x: 11, y: 17 };
        return job([goSt(s), { k: 'do', dur: 38, anim: 'pray', emoji: r.pick(['🙏', '🔔', '📖']), fx: 'pray' }]);
      }
      case 'merchant': {
        const s = st ?? world.marketFront;
        return job([goSt(s), { k: 'do', dur: 40, anim: 'idle', emoji: '💰', fx: 'trade' }]);
      }
      case 'knight':
        return job([goSt(st ?? world.stations.knight[0]), { k: 'do', dur: 34, anim: 'work', emoji: '⚔️', fx: 'wage' }]);
      case 'elf':
        return job([goSt(st ?? world.stations.elf[0]), { k: 'do', dur: 34, anim: 'work', emoji: '🏹', fx: 'wage' }]);
      case 'wizard':
        return job([goSt(st ?? world.stations.wizard[0]), { k: 'do', dur: 40, anim: 'work', emoji: '✨', fx: 'cast' }]);
      case 'alchemist':
        return job([goSt(st ?? world.stations.alchemist[0]), { k: 'do', dur: 40, anim: 'work', emoji: '🧪', fx: 'brew' }]);
      case 'druid':
        return job([goSt(st ?? world.stations.druid[0]), { k: 'do', dur: 42, anim: 'pray', emoji: '🌳', fx: 'grow' }]);
      case 'halfling':
        return job([goSt(st ?? world.stations.halfling[0]), { k: 'do', dur: 34, anim: 'sit', emoji: '🥧', fx: 'picnic' }]);
      case 'dwarf':
        return job([goSt(st ?? world.stations.dwarf[0]), { k: 'do', dur: 42, anim: 'work', emoji: '⛏️', fx: 'produce' }]);
      case 'smith':
        return job([goSt(st!), { k: 'do', dur: 38, anim: 'work', emoji: '⚒️', fx: 'smith' }]);
      case 'baker':
        return job([goSt(st!), { k: 'do', dur: 45, anim: 'work', emoji: '🍞', fx: 'bake' }]);
      case 'innkeeper':
        return job([goSt(st!), { k: 'do', dur: 40, anim: 'work', emoji: '🍺' }]);
      default: {
        const s = st ?? world.stations.farmer[0];
        return job([goSt(s), { k: 'do', dur: 45, anim: 'work', emoji: P.emoji, fx: 'produce' }]);
      }
    }
  }

  private buildSocial(a: Agent): Task {
    const r = this.rng;
    const world = this.world;
    const hour = this.hour;
    // seek a friend or any nearby soul
    if (r.chance(0.5)) {
      const cands = this.agents.filter((o) => o !== a && o.kind === 'villager' && o.inside < 0 && !o.talk && Math.hypot(o.x - a.x, o.y - a.y) < 22);
      if (cands.length) {
        cands.sort((p, q) => (a.friends.get(q.id) ?? 0) - (a.friends.get(p.id) ?? 0) + (r.next() - 0.5) * 20);
        const o = cands[0];
        return this.mk('chat', 'task.chatWith', '💬', [
          { k: 'go', x: Math.floor(o.x), y: Math.floor(o.y), spread: true },
          { k: 'do', dur: 2, anim: 'idle', emoji: '💬', fx: 'chatNearest' },
          { k: 'do', dur: 8, anim: 'idle', emoji: '💬' },
        ], { other: o.id });
      }
    }
    if (isEvening(hour) && hour > 18.3) {
      const d = r.pick(world.danceSpots);
      const evenFire = this.ev.festival;
      return this.mk('chat', evenFire ? 'task.fireside' : 'task.fireSit', evenFire ? '💃' : '🔥', [
        { k: 'go', x: Math.round(d.x), y: Math.round(d.y), spread: true },
        { k: 'do', dur: 30, anim: evenFire ? 'dance' : 'sit', emoji: evenFire ? '💃' : '🔥', fx: evenFire ? 'party' : undefined },
      ]);
    }
    const tavern = world.buildings[0];
    if (hour >= 12 && r.chance(a.prof === 'dwarf' ? 0.85 : 0.3) && a.coins >= 3) {
      return this.mk('chat', 'task.tavernRest', '🍻', [
        { k: 'go', x: tavern.doorX, y: tavern.doorY, enter: tavern.id },
        { k: 'do', dur: 30, anim: 'sit', emoji: '🍻', fx: 'party' },
        { k: 'exit' },
      ]);
    }
    const spots = [{ x: 28, y: 21 }, { x: 31, y: 19 }, { x: 26, y: 20 }, { x: 33, y: 21 }, { x: 39, y: 22 }];
    const p = r.pick(spots);
    return this.mk('chat', 'task.squareChat', '💬', [
      { k: 'go', x: p.x, y: p.y, spread: true },
      { k: 'do', dur: 25, anim: 'idle', emoji: '💬' },
    ]);
  }

  private buildRelax(a: Agent): Task {
    const r = this.rng;
    const world = this.world;
    const ev = this.ev;
    if (ev.trader && a.coins >= 2 && r.chance(0.7)) {
      return this.mk('relax', 'task.browse', '🛍️', [
        { k: 'go', x: world.traderSpot.x + 1, y: world.traderSpot.y, spread: true },
        { k: 'do', dur: 10, anim: 'idle', emoji: '🛍️', fx: 'shop' },
      ]);
    }
    if (ev.fair && this.hour >= 10 && this.hour < 18 && r.chance(0.8)) {
      const s = r.pick(world.fairStalls);
      return this.mk('relax', 'task.fairWalk', '🎪', [
        { k: 'go', x: s.x, y: s.y + (s.y < 20 ? 1 : -1), spread: true },
        { k: 'do', dur: 14, anim: 'idle', emoji: r.pick(['🛍️', '🎪', '🍬']), fx: r.chance(0.5) ? 'shop' : 'party' },
      ]);
    }
    if (ev.festival && this.hour >= 18) {
      const d = r.pick(world.danceSpots);
      return this.mk('relax', 'task.dance', '💃', [
        { k: 'go', x: Math.round(d.x), y: Math.round(d.y), spread: true },
        { k: 'do', dur: 25, anim: 'dance', emoji: r.pick(['💃', '🎶', '🕺']), fx: 'party' },
      ]);
    }
    const opts: Task[] = [];
    const b = r.pick(world.benchSpots);
    opts.push(this.mk('relax', 'task.bench', '😌', [{ k: 'go', x: b.x, y: b.y }, { k: 'do', dur: 25, anim: 'sit', emoji: '😌' }]));
    const dock = world.stations.fisher[0];
    opts.push(this.mk('relax', 'task.river', '🌊', [{ k: 'go', x: dock.x, y: dock.y, spread: true }, { k: 'do', dur: 20, anim: 'idle', emoji: '🌊' }]));
    opts.push(this.mk('relax', 'task.stroll', '🚶', [
      { k: 'go', x: 8 + r.int(44), y: r.pick([9, 16, 21, 28]), spread: true },
      { k: 'do', dur: 10, anim: 'idle', emoji: '🚶' },
    ]));
    opts.push(this.mk('relax', 'task.prayChapel', '🙏', [{ k: 'go', x: 11 + r.int(2), y: 17, spread: true }, { k: 'do', dur: 18, anim: 'pray', emoji: '🙏', fx: 'pray' }]));
    const wf = world.wellFront;
    if (a.coins >= 1) opts.push(this.mk('relax', 'task.wish', '🪙', [{ k: 'go', x: wf.x, y: wf.y, spread: true }, { k: 'do', dur: 10, anim: 'idle', emoji: '🪙', fx: 'wish' }]));
    if (this.hour >= 20 || this.hour < 4) opts.push(this.mk('relax', 'task.stargaze', '🌠', [{ k: 'go', x: 20 + r.int(24), y: 18 + r.int(4), spread: true }, { k: 'do', dur: 30, anim: 'sit', emoji: r.pick(['🌠', '✨', '🌙']), fx: 'stars' }]));
    if (a.coins >= 3) opts.push(this.mk('relax', 'task.potionShop', '🧪', [{ k: 'go', x: 43, y: 31, spread: true }, { k: 'do', dur: 12, anim: 'idle', emoji: '🧪', fx: 'potion' }]));
    opts.push(this.mk('relax', 'task.warm', '🔥', [{ k: 'go', x: 31 + r.int(3), y: 21 + r.int(3), spread: true }, { k: 'do', dur: 25, anim: 'sit', emoji: '🔥' }]));
    if (a.prof === 'child') opts.push(this.mk('relax', 'task.tag', '😄', [{ k: 'go', x: 20 + r.int(20), y: 18 + r.int(6), spread: true, run: true }, { k: 'do', dur: 10, anim: 'play', emoji: '😄' }]));
    return r.pick(opts);
  }

  // ------------------------------------------------------------ player interaction
  commandMove(a: Agent, tx: number, ty: number) {
    a.talk = null;
    this.setTask(a, this.mk('summon', 'task.summon', '👋', [
      { k: 'go', x: tx, y: ty, spread: true },
      { k: 'do', dur: 12, anim: 'idle', emoji: '👋' },
    ]));
    a.bubble = '👋';
    a.bubbleT = 2;
  }

  boost(a: Agent, what: 'food' | 'joy' | 'gold' | 'rest') {
    const n = a.needs;
    if (what === 'food') { n.hunger = Math.min(100, n.hunger + 45); a.bubble = '😋'; this.emit('coin', a.x, a.y); }
    if (what === 'joy') { n.mood = Math.min(100, n.mood + 35); n.social = Math.min(100, n.social + 20); a.bubble = '🥳'; }
    if (what === 'gold') { a.coins += 5; a.bubble = '🪙'; this.emit('coin', a.x, a.y); }
    if (what === 'rest') { n.energy = Math.min(100, n.energy + 40); a.bubble = '😌'; }
    a.bubbleT = 2.5;
  }

  /** Stoke the village campfire: bigger flames and a mood lift for those nearby. */
  stokeFire() {
    const f = this.world.campfire;
    this.fireBoost = 6;
    this.emit('fire', f.x, f.y);
    for (const a of this.agents) {
      if (a.kind === 'villager' && a.inside < 0 && Math.hypot(a.x - f.x, a.y - f.y) < 7) {
        a.needs.mood = Math.min(100, a.needs.mood + 6);
        a.bubble = '🔥';
        a.bubbleT = 2;
      }
    }
  }

  /** Jump forward to the next occurrence of an hour of the day. */
  setHour(h: number) {
    const day = Math.floor(this.minutes / 1440);
    let m = day * 1440 + h * 60;
    if (m <= this.minutes) m += 1440;
    this.minutes = m;
  }

  // ------------------------------------------------------------ queries for UI
  getAgent(id: number): Agent | undefined {
    return this.agents.find((a) => a.id === id && a.kind === 'villager');
  }

  /** i18n key + params describing what the agent is doing */
  taskLabel(a: Agent): { key: string; params?: Record<string, string | number> } {
    if (a.talk) return { key: 'task.talking', params: { other: a.talk.with } };
    if (a.kind === 'wolf') return { key: a.scared ? 'task.wolfFlee' : 'task.wolfProwl' };
    if (a.task) {
      if (a.task.steps[a.task.i]?.k === 'go' && a.task.kind === 'work') return { key: 'task.heading', params: { task: a.task.label } };
      return { key: a.task.label, params: a.task.lp };
    }
    return { key: 'task.thinking' };
  }

  topFriends(a: Agent, n = 3): { agent: Agent; value: number }[] {
    return [...a.friends.entries()]
      .map(([id, v]) => ({ agent: this.getAgent(id)!, value: v }))
      .filter((e) => e.agent)
      .sort((p, q) => q.value - p.value)
      .slice(0, n);
  }

  /** Fast-forward helper for tests */
  advance(seconds: number) {
    const n = Math.round(seconds / FIXED_DT);
    for (let i = 0; i < n; i++) this.step(FIXED_DT);
  }
}

export { T };
export type { EventKind };
export type { Anim };
export { isEvening };
