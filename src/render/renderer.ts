import type { Simulation } from '../sim/sim';
import type { Agent } from '../sim/agent';
import { H, T, W, idx, type Building, type Prop } from '../sim/world';
import { hash2 } from '../sim/rng';
import { PROFESSIONS } from '../sim/professions';
import { PAL, mkCanvas, seasonize, type Season } from './pixel';
import {
  TS, bakeGround, makeAnvil, makeBarrel, makeBench, makeBoat, makeBush, makeCart, makeCrate, makeDock, makeFence,
  makeHaystack, makeRock, makeDummy, makeTarget, makeOre, makeCauldron, makeRing, makePicnic, makeScarecrow, makeSign, makeStall, makeTool, makeTorch, makeTree, makeWell, makeWoodpile,
  waterFrames, type Sprite,
} from './tiles';
import { makeBuildingSprite, type BuildingSprite } from './buildings';
import { emojiBitmap, getChest, getDragon, getGhost, getUnicorn, getPet, getSheet, getWolf } from './characters';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  col?: string;
}

type DrawItem = { sortY: number; kind: 0 | 1 | 2; ref: Prop | Building | Agent };

const HAND: Record<number, [number, number]> = { 0: [12, 11], 1: [5, 11], 2: [10, 11], 3: [4, 10] };

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sim: Simulation;
  camX = 30 * TS;
  camY = 19 * TS;
  zoom = 3;
  selected: number | null = null;
  labels = { wolf: 'Wolf', fire: 'Fire', dragon: 'Dragon', treasure: 'Treasure', unicorn: 'Unicorn' };
  private meteors: { x: number; y: number; vx: number; vy: number; life: number; max: number }[] = [];
  private wisps = Array.from({ length: 46 }, (_, i) => ({ a: i * 2.4, r: 3 + (i % 9) * 1.1, s: 0.25 + (i % 5) * 0.09, col: ['#ff9ad0', '#9affd5', '#fff29a', '#9ad0ff', '#d0a8ff'][i % 5] }));
  private shots: { x0: number; y0: number; x1: number; y1: number; t: number }[] = [];
  private nextShot = new Map<number, number>();
  private nextSpark = new Map<number, number>();
  private fairies: { ax: number; ay: number; ph: number; r: number; col: string }[] = [];
  follow = false;
  showBubbles = true;
  private ground: HTMLCanvasElement;
  private water: HTMLCanvasElement[];
  private sprites = new Map<string, Sprite>();
  private bsprites = new Map<number, BuildingSprite>();
  private tools = new Map<string, HTMLCanvasElement | null>();
  private statics: DrawItem[] = [];
  private light: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private smoke: Particle[] = [];
  private sparks: Particle[] = [];
  private flies: { x: number; y: number; ph: number; sp: number }[] = [];
  private rain: { x: number; y: number; v: number }[] = [];
  private t = 0;
  private fogBlobs: { x: number; y: number; r: number; s: number }[] = [];
  private mini: HTMLCanvasElement;
  private vw = 1;
  private vh = 1;
  private lastBuildingLit = new Map<number, boolean>();

  constructor(canvas: HTMLCanvasElement, sim: Simulation) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.sim = sim;
    this.baseGround = bakeGround(sim.world);
    this.ground = this.baseGround;
    this.water = waterFrames();
    [this.light, this.lctx] = mkCanvas(2, 2);
    this.mini = this.bakeMini();
    this.buildStatics();
    for (let i = 0; i < 46; i++) this.flies.push({ x: Math.random() * W * TS, y: Math.random() * H * TS, ph: Math.random() * 6, sp: 0.4 + Math.random() * 0.6 });
    const anchors: [number, number][] = [[6, 19], [14, 22], [21, 22], [5, 12], [45, 8], [58, 14], [38, 27], [10, 30]];
    for (let i = 0; i < 16; i++) {
      const [ax, ay] = anchors[i % anchors.length];
      this.fairies.push({ ax: ax * TS + 8, ay: ay * TS, ph: Math.random() * 10, r: 14 + Math.random() * 20, col: ['#ff9ad0', '#9affd5', '#fff29a', '#9ad0ff'][i % 4] });
    }
    for (let i = 0; i < 14; i++) this.fogBlobs.push({ x: Math.random() * W * TS, y: Math.random() * H * TS, r: 120 + Math.random() * 160, s: 4 + Math.random() * 8 });
  }

  season: Season = 'summer';
  private baseGround!: HTMLCanvasElement;
  private seasonBits: { x: number; y: number; vx: number; vy: number; ph: number; s: number }[] = [];

  setSeason(s: Season) {
    if (s === this.season) return;
    this.season = s;
    this.sprites.clear();
    this.applySeasonGround();
    this.mini = this.bakeMini();
  }

  private applySeasonGround() {
    if (this.season === 'summer') { this.ground = this.baseGround; return; }
    const [c, cx] = mkCanvas(this.baseGround.width, this.baseGround.height);
    cx.drawImage(this.baseGround, 0, 0);
    this.ground = seasonize(c, this.season, true);
  }

  setSim(sim: Simulation) {
    this.sim = sim;
    this.baseGround = bakeGround(sim.world);
    this.applySeasonGround();
    this.mini = this.bakeMini();
    this.bsprites.clear();
    this.buildStatics();
  }

  // ---------------------------------------------------------------- setup
  private spriteFor(p: Prop): Sprite | null {
    let key: string = p.kind;
    if (p.kind === 'tree') key = `tree${p.v}${(p.x * 7 + p.y * 3) % 3}`;
    else if (p.kind === 'bench') key = `bench${p.dir ?? 0}`;
    else if (p.kind === 'stall') key = `stall${p.v}`;
    else if (p.kind === 'bush') key = `bush${(p.x + p.y) % 2}`;
    else if (p.kind === 'fence') key = `fence${this.fenceMask(p)}`;
    let s = this.sprites.get(key);
    if (s) return s;
    switch (p.kind) {
      case 'tree': s = makeTree(p.v, (p.x * 7 + p.y * 3) % 3); break;
      case 'bush': s = makeBush((p.x + p.y) % 2); break;
      case 'rock': s = makeRock(); break;
      case 'well': s = makeWell(); break;
      case 'bench': s = makeBench(p.dir ?? 0); break;
      case 'barrel': s = makeBarrel(); break;
      case 'crate': s = makeCrate(); break;
      case 'torch': s = makeTorch(); break;
      case 'anvil': s = makeAnvil(); break;
      case 'woodpile': s = makeWoodpile(); break;
      case 'haystack': s = makeHaystack(); break;
      case 'scarecrow': s = makeScarecrow(); break;
      case 'boat': s = makeBoat(); break;
      case 'dock': s = makeDock(); break;
      case 'sign': s = makeSign(); break;
      case 'stall': s = makeStall(p.v); break;
      case 'cart': s = makeCart(); break;
      case 'fence': s = makeFence(this.fenceMask(p)); break;
      case 'stump': s = makeRock(); break;
      case 'dummy': s = makeDummy(); break;
      case 'target': s = makeTarget(); break;
      case 'ore': s = makeOre(); break;
      case 'cauldron': s = makeCauldron(); break;
      case 'ring': s = makeRing(); break;
      case 'picnic': s = makePicnic(); break;
      default: return null;
    }
    if (this.season !== 'summer' && (p.kind === 'tree' || p.kind === 'bush')) {
      const [c2, x2] = mkCanvas(s.c.width, s.c.height);
      x2.drawImage(s.c, 0, 0);
      s = { ...s, c: seasonize(c2, this.season) };
    }
    this.sprites.set(key, s);
    return s;
  }

  private fenceMask(p: Prop): number {
    const w = this.sim.world;
    const f = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && w.propAt[idx(x, y)] >= 0 && w.props[w.propAt[idx(x, y)]].kind === 'fence';
    return (f(p.x - 1, p.y) ? 1 : 0) | (f(p.x + 1, p.y) ? 2 : 0) | (f(p.x, p.y - 1) ? 4 : 0) | (f(p.x, p.y + 1) ? 8 : 0);
  }

  private buildStatics() {
    const list: DrawItem[] = [];
    for (const p of this.sim.world.props) {
      if (p.kind === 'campfire' || p.kind === 'dock' || p.kind === 'boat' || p.kind === 'circle') continue;
      list.push({ sortY: p.kind === 'ring' || p.kind === 'picnic' ? p.y * TS - 6 : p.kind === 'bench' && p.dir === 3 ? (p.y + 0.4) * TS : (p.y + 1) * TS, kind: 0, ref: p });
    }
    for (const b of this.sim.world.buildings) list.push({ sortY: (b.y + b.h) * TS - 2, kind: 1, ref: b });
    list.sort((a, b) => a.sortY - b.sortY);
    this.statics = list;
  }

  private bspr(b: Building): BuildingSprite {
    let s = this.bsprites.get(b.id);
    if (!s) {
      s = makeBuildingSprite(b);
      this.bsprites.set(b.id, s);
    }
    return s;
  }

  private bakeMini(): HTMLCanvasElement {
    const [c, ctx] = mkCanvas(W, H);
    const w = this.sim.world;
    const col: Record<number, string> = {
      [T.GRASS]: '#4f8f3c', [T.PATH]: '#c19a62', [T.COBBLE]: '#9c978f', [T.WATER]: '#3a80c2', [T.BRIDGE]: '#8a5a32',
      [T.FIELD]: '#a08a3a', [T.SAND]: '#e2cf98', [T.GARDEN]: '#6b4a2e',
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        ctx.fillStyle = col[w.tiles[idx(x, y)]];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    for (const p of w.props) {
      if (p.kind === 'tree') {
        ctx.fillStyle = '#2f6b3f';
        ctx.fillRect(p.x, p.y, 1, 1);
      }
    }
    for (const b of w.buildings) {
      ctx.fillStyle = b.kind === 'house' ? '#b5473a' : '#e0bf4a';
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }
    return c;
  }

  // ---------------------------------------------------------------- camera
  resize(w: number, h: number, dpr: number) {
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.vw = w;
    this.vh = h;
    this.dpr = dpr;
    const lw = Math.max(2, Math.ceil(w / 3));
    const lh = Math.max(2, Math.ceil(h / 3));
    this.light.width = lw;
    this.light.height = lh;
    this.clampCamera();
  }
  dpr = 1;

  get viewW() {
    return this.vw / this.zoom;
  }
  get viewH() {
    return this.vh / this.zoom;
  }

  clampCamera() {
    const maxX = W * TS - this.viewW;
    const maxY = H * TS - this.viewH;
    const pad = 40;
    this.camX = maxX < 0 ? maxX / 2 : Math.max(-pad, Math.min(maxX + pad, this.camX));
    this.camY = maxY < 0 ? maxY / 2 : Math.max(-pad, Math.min(maxY + pad, this.camY));
  }

  pan(dxScreen: number, dyScreen: number) {
    this.camX -= dxScreen / this.zoom;
    this.camY -= dyScreen / this.zoom;
    this.follow = false;
    this.clampCamera();
  }

  zoomAt(sx: number, sy: number, factor: number) {
    const wx = this.camX + sx / this.zoom;
    const wy = this.camY + sy / this.zoom;
    const minZ = Math.max(this.vw / (W * TS + 80), this.vh / (H * TS + 80), 0.9);
    this.zoom = Math.max(minZ, Math.min(9, this.zoom * factor));
    this.camX = wx - sx / this.zoom;
    this.camY = wy - sy / this.zoom;
    this.clampCamera();
  }

  centerOn(tx: number, ty: number) {
    this.camX = tx * TS - this.viewW / 2;
    this.camY = ty * TS - this.viewH / 2;
    this.clampCamera();
  }

  screenToWorld(sx: number, sy: number): [number, number] {
    return [(this.camX + sx / this.zoom) / TS, (this.camY + sy / this.zoom) / TS];
  }

  pick(sx: number, sy: number): Agent | null {
    const [wx, wy] = this.screenToWorld(sx, sy);
    let best: Agent | null = null;
    let bd = 1.1;
    for (const a of this.sim.agents) {
      if (a.inside >= 0 || a.kind !== 'villager') continue;
      const dx = a.x - wx;
      const dy = a.y - 0.45 - wy;
      const d = Math.hypot(dx, dy);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- lighting helpers
  private ambient(): [number, number, number] {
    const h = this.sim.hour;
    const keys: [number, [number, number, number]][] = [
      [0, [44, 56, 112]], [4.5, [48, 60, 118]], [5.8, [235, 160, 150]], [7.2, [255, 232, 214]], [9, [255, 255, 255]],
      [16.5, [255, 250, 240]], [18.4, [255, 190, 140]], [19.8, [150, 110, 150]], [21.2, [60, 70, 130]], [24, [44, 56, 112]],
    ];
    let c: [number, number, number] = keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [h0, c0] = keys[i];
      const [h1, c1] = keys[i + 1];
      if (h >= h0 && h <= h1) {
        const t = (h - h0) / (h1 - h0);
        c = [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
        break;
      }
    }
    const w = this.sim.weather;
    const a = w.amount;
    const dark = w.kind === 'storm' ? 0.42 : w.kind === 'rain' ? 0.62 : w.kind === 'fog' ? 0.9 : 1;
    const k = 1 - (1 - dark) * (w.kind === 'fog' ? w.fogAmount : Math.min(1, a * 1.3));
    const tint = w.kind === 'storm' || w.kind === 'rain' ? [0.92, 0.97, 1.05] : [1, 1, 1];
    const fog = w.fogAmount * 0.12;
    const mg = this.sim.magic;
    const ec = mg && mg.kind === 'eclipse' ? mg.amount : 0;
    return [
      Math.min(255, (c[0] * k * (1 + (tint[0] - 1) * a) + fog * 60) * (1 - 0.5 * ec) + 18 * ec),
      Math.min(255, (c[1] * k * (1 + (tint[1] - 1) * a) + fog * 60) * (1 - 0.78 * ec)),
      Math.min(255, (c[2] * k * (1 + (tint[2] - 1) * a) + fog * 60) * (1 - 0.7 * ec)),
    ];
  }

  private darkness(): number {
    const a = this.ambient();
    return 1 - (a[0] + a[1] + a[2]) / 765;
  }

  private buildingLit(b: Building): boolean {
    const h = this.sim.hour;
    const night = this.darkness() > 0.12;
    if (!night && !(b.burning > 0)) return false;
    const r = hash2(b.id, 3, 99);
    switch (b.kind) {
      case 'tavern': return h >= 16.5 || h < 1.5;
      case 'chapel': return h >= 18 && h < 22.5 || b.occupants > 0;
      case 'smithy': return b.occupants > 0 || (h >= 17 && h < 20);
      case 'bakery': return h < 8 || (h > 19 && h < 21);
      case 'house': {
        const on = 17.2 + r * 1.5;
        const off = 21.3 + r * 3;
        if (b.residents === 0) return false;
        if (h >= on && h < off) return true;
        if (h >= 4.5 && h < 6.5 && r < 0.55) return true;
        return b.occupants > 0 && r > 0.8 && (h > 22 || h < 5);
      }
      case 'lumber': case 'mill': case 'barn': return h >= 18 && h < 22 && r < 0.6;
      default: return false;
    }
  }

  // ---------------------------------------------------------------- frame
  frame(dt: number) {
    this.t += dt;
    const sim = this.sim;
    const sel = this.selected !== null ? sim.getAgent(this.selected) : undefined;
    if (this.follow && sel) {
      const a = sim.alpha;
      const fx = sel.px + (sel.x - sel.px) * a;
      const fy = sel.py + (sel.y - sel.py) * a;
      this.camX += (fx * TS - this.viewW / 2 - this.camX) * Math.min(1, dt * 6);
      this.camY += (fy * TS - this.viewH / 2 - this.camY) * Math.min(1, dt * 6);
      this.clampCamera();
    }
    const ctx = this.ctx;
    const z = this.zoom * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#16231a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = false;
    const ox = -Math.round(this.camX * z);
    const oy = -Math.round(this.camY * z);
    ctx.setTransform(z, 0, 0, z, ox, oy);
    // snap so tiles stay crisp
    ctx.setTransform(z, 0, 0, z, ox, oy);

    ctx.drawImage(this.ground, 0, 0);

    const x0 = Math.max(0, Math.floor(this.camX / TS) - 1);
    const y0 = Math.max(0, Math.floor(this.camY / TS) - 1);
    const x1 = Math.min(W - 1, Math.ceil((this.camX + this.viewW) / TS) + 1);
    const y1 = Math.min(H - 1, Math.ceil((this.camY + this.viewH) / TS) + 1);

    // water animation
    const wf = Math.floor(this.t * 2.2);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (sim.world.tiles[idx(x, y)] === T.WATER) ctx.drawImage(this.water[(wf + x + y * 2) & 3], x * TS, y * TS);
      }
    }
    this.drawSmallStatic(x0, y0, x1, y1);

    // collect agents
    const agents: Agent[] = [];
    for (const a of sim.agents) {
      if (a.inside >= 0) continue;
      const ax = a.px + (a.x - a.px) * sim.alpha;
      const ay = a.py + (a.y - a.py) * sim.alpha;
      if (ax < x0 - 2 || ax > x1 + 2 || ay < y0 - 2 || ay > y1 + 3) continue;
      agents.push(a);
    }
    agents.sort((p, q) => p.y - q.y);

    // merge static objects and agents by depth
    let ai = 0;
    const margin = 4 * TS;
    const left = this.camX - margin;
    const right = this.camX + this.viewW + margin;
    const top = this.camY - 6 * TS;
    const bottom = this.camY + this.viewH + margin;
    for (const it of this.statics) {
      while (ai < agents.length && agents[ai].y * TS < it.sortY) this.drawAgent(agents[ai++]);
      if (it.kind === 0) {
        const p = it.ref as Prop;
        if (p.active === false) continue;
        const px = p.x * TS;
        const py = p.y * TS;
        if (px < left || px > right || py < top || py > bottom) continue;
        this.drawProp(p);
      } else {
        const b = it.ref as Building;
        const px = b.x * TS;
        const py = b.y * TS;
        if (px + b.w * TS < left || px > right || py + b.h * TS < top - 40 || py > bottom) continue;
        this.drawBuilding(b);
      }
    }
    while (ai < agents.length) this.drawAgent(agents[ai++]);
    this.drawCreatures(dt, agents);

    this.drawFx(dt);
    this.drawFairBunting();

    // lighting
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawLighting(ox, oy, z);
    this.drawWeather(dt);
    this.drawSeason(dt);
    this.drawSky(dt);
    this.drawBubbles(agents);
    this.drawMarkers();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawSmallStatic(x0: number, y0: number, x1: number, y1: number) {
    const ctx = this.ctx;
    const w = this.sim.world;
    for (const p of w.props) {
      if (p.x < x0 - 1 || p.x > x1 + 1 || p.y < y0 - 1 || p.y > y1 + 1) continue;
      if (p.kind === 'dock') {
        const s = this.spriteFor(p)!;
        ctx.drawImage(s.c, p.x * TS, p.y * TS);
      } else if (p.kind === 'boat') {
        const s = this.spriteFor(p)!;
        const bob = Math.sin(this.t * 1.6) * 0.8;
        ctx.drawImage(s.c, Math.round(p.x * TS + 8 - s.ax), Math.round(p.y * TS + 16 - s.ay + bob));
      } else if (p.kind === 'campfire') {
        this.drawCampfire(p);
      } else if (p.kind === 'circle') {
        this.drawCircle(p);
      }
    }
  }

  private casting(): boolean {
    return this.sim.agents.some((a) => a.prof === 'wizard' && a.anim === 'work' && a.inside < 0 && a.kind === 'villager');
  }

  private drawCircle(p: Prop) {
    const ctx = this.ctx;
    const cx = p.x * TS + 8;
    const cy = p.y * TS + 9;
    const on = this.casting();
    const pulse = on ? 0.6 + 0.4 * Math.sin(this.t * 4) : 0.25;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.55);
    ctx.strokeStyle = `rgba(150,190,255,${pulse})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(this.t * (on ? 0.8 : 0.1));
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 / 5) * Math.PI * 2;
      const x = Math.cos(a) * 13;
      const y = Math.sin(a) * 13;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    if (on) {
      ctx.fillStyle = 'rgba(120,170,255,0.12)';
      ctx.beginPath(); ctx.ellipse(cx, cy, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  private drawCampfire(p: Prop) {
    const ctx = this.ctx;
    const cx = p.x * TS + 8;
    const cy = p.y * TS + 12;
    // stones ring
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = i % 2 ? '#8b877f' : '#6c6860';
      ctx.fillRect(Math.round(cx + Math.cos(a) * 6) - 1, Math.round(cy + Math.sin(a) * 3) - 1, 3, 2);
    }
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(cx - 5, cy - 2, 10, 2);
    ctx.fillStyle = '#6b4325';
    ctx.fillRect(cx - 4, cy - 3, 8, 2);
    ctx.fillStyle = '#2a1d1a';
    ctx.fillRect(cx - 3, cy - 1, 6, 1);
    const big = (this.sim.ev.festival ? 1.5 : 1) + Math.min(1, this.sim.fireBoost / 2) * 0.8;
    const f = Math.floor(this.t * 9);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const ph = f + i * 2;
      const hgt = (6 + ((ph * 7) % 4)) * big;
      const x = cx - 3 + i * 3 + (ph % 2) - 1;
      ctx.fillStyle = '#d9471f';
      ctx.fillRect(x, cy - 3 - hgt, 3, hgt);
      ctx.fillStyle = '#ff9a2a';
      ctx.fillRect(x, cy - 3 - hgt + 2, 2, hgt - 2);
      ctx.fillStyle = '#ffe27a';
      ctx.fillRect(x, cy - 3 - hgt * 0.5, 1, hgt * 0.5 - 1);
    }
  }

  private drawProp(p: Prop) {
    const ctx = this.ctx;
    if (p.kind === 'torch') {
      const s = this.spriteFor(p)!;
      const x = p.x * TS + 8 - s.ax;
      const y = p.y * TS + 16 - s.ay;
      ctx.drawImage(s.c, Math.round(x), Math.round(y));
      this.drawFlame(p.x * TS + 8, p.y * TS - 3, 0.7, p.x * 3 + p.y);
      return;
    }
    const s = this.spriteFor(p);
    if (!s) return;
    let x = p.x * TS + 8 - s.ax;
    let y = p.y * TS + 16 - s.ay + 1;
    if (p.kind === 'stump') y += 2;
    if (p.kind === 'stall' || p.kind === 'cart') y += 0;
    ctx.drawImage(s.c, Math.round(x), Math.round(y));
    if (p.kind === 'tree') return;
    void x;
  }

  private drawFlame(cx: number, cy: number, scale: number, seed: number) {
    const ctx = this.ctx;
    const f = Math.floor(this.t * 10 + seed);
    const h = Math.round((5 + (f % 3)) * scale);
    ctx.fillStyle = '#d9471f';
    ctx.fillRect(cx - 2 * scale, cy - h, 4 * scale, h + 1);
    ctx.fillStyle = '#ff9a2a';
    ctx.fillRect(cx - 1 * scale, cy - h + 1, 2 * scale + (f % 2), h - 1);
    ctx.fillStyle = '#ffe27a';
    ctx.fillRect(cx - 0.5, cy - h * 0.6, 1, h * 0.5);
  }

  private drawBuilding(b: Building) {
    const ctx = this.ctx;
    const s = this.bspr(b);
    const x = b.x * TS;
    const y = (b.y + b.h) * TS - s.c.height;
    ctx.drawImage(s.c, x, y);
    const lit = this.buildingLit(b);
    if (b.scorched > 0) {
      ctx.fillStyle = 'rgba(20,12,8,0.35)';
      ctx.fillRect(x + 2, y + s.roofRect.y, b.w * TS - 4, s.roofRect.h);
    }
    if (lit || b.burning > 0) {
      const flick = b.burning > 0 ? 0.7 + 0.3 * Math.sin(this.t * 14 + b.id) : 1;
      for (const w of s.windows) {
        ctx.fillStyle = b.burning > 0 ? `rgba(255,${120 + (Math.sin(this.t * 10 + w.x) * 40) | 0},40,1)` : s.lit;
        ctx.globalAlpha = flick;
        ctx.fillRect(x + w.x, y + w.y, w.w, w.h);
        ctx.fillStyle = '#fff6d0';
        ctx.fillRect(x + w.x + 1, y + w.y + 1, 2, 2);
        ctx.fillStyle = '#5a3b22';
        ctx.fillRect(x + w.x + (w.w >> 1), y + w.y, 1, w.h);
        ctx.fillRect(x + w.x, y + w.y + (w.h >> 1), w.w, 1);
        ctx.globalAlpha = 1;
      }
    }
    if (b.kind === 'smithy' && s.forge) {
      const work = b.occupants > 0 || this.sim.agents.some((a) => a.prof === 'smith' && a.anim === 'work');
      const f = work ? 0.7 + 0.3 * Math.sin(this.t * 17) : 0.4;
      ctx.fillStyle = `rgba(255,200,80,${0.45 * f})`;
      ctx.fillRect(x + s.forge.x, y + s.forge.y, s.forge.w, s.forge.h);
    }
    if (b.kind === 'mill' && s.hub) {
      const hx = x + s.hub.x;
      const hy = y + s.hub.y;
      const ang = this.t * 0.55;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(ang);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#6b4325';
        ctx.fillRect(-1, -24, 2, 24);
        ctx.fillStyle = '#e8e0cc';
        ctx.fillRect(1, -23, 6, 12);
        ctx.fillStyle = '#c9bfa8';
        ctx.fillRect(1, -23, 6, 1);
        ctx.fillRect(1, -17, 6, 1);
      }
      ctx.restore();
      ctx.fillStyle = '#3a2a1c';
      ctx.fillRect(hx - 2, hy - 2, 4, 4);
    }
    if (b.burning > 0) this.fireOn(b, x, y, s);
    if (b.occupants > 0 && (b.kind === 'tavern' || b.kind === 'chapel')) {
      // tiny visitor count above the door
      ctx.font = 'bold 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const bx = b.doorX * TS + 8;
      const by = (b.y + b.h) * TS - s.c.height + s.sh + b.h * TS - 22;
      void by;
      const lab = `${b.kind === 'tavern' ? '🍺' : '🙏'}${b.occupants}`;
      const w = ctx.measureText(lab).width + 5;
      ctx.fillRect(bx - w / 2, (b.y + b.h) * TS - 30, w, 9);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(lab, bx, (b.y + b.h) * TS - 22.5);
    }
    // chimney smoke
    if (s.chimneys.length && this.smoke.length < 160) {
      const hour = this.sim.hour;
      const cold = this.sim.weather.kind === 'storm';
      let on = b.kind === 'smithy' ? b.occupants > 0 || this.sim.agents.some((a) => a.prof === 'smith' && a.anim === 'work')
        : b.kind === 'bakery' ? hour > 4 && hour < 11
        : b.kind === 'tavern' ? hour > 11 || hour < 1
        : (hour > 5.5 && hour < 9) || (hour > 17 && hour < 22.5);
      if (b.kind === 'house' && b.residents === 0) on = false;
      if (cold) on = false;
      if (on && Math.random() < 0.05) {
        const c = s.chimneys[(Math.random() * s.chimneys.length) | 0];
        this.smoke.push({ x: x + c.x, y: y + c.y, vx: 3 + Math.random() * 3, vy: -7 - Math.random() * 4, life: 0, max: 2.4 + Math.random(), size: 2 });
      }
    }
  }

  private tongue(cx: number, baseY: number, w: number, h: number, ph: number) {
    const ctx = this.ctx;
    const sway = Math.sin(this.t * 9 + ph) * w * 0.25;
    const hh = h * (0.8 + 0.2 * Math.sin(this.t * 13 + ph * 2));
    const layers: [string, number, number][] = [['#c4281a', 1, 1], ['#ff6a1a', 0.78, 0.8], ['#ffb62e', 0.5, 0.6], ['#fff0a0', 0.25, 0.38]];
    for (const [col, ws, hs] of layers) {
      const ww = w * ws;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx - ww / 2, baseY);
      ctx.quadraticCurveTo(cx - ww / 2, baseY - hh * hs * 0.5, cx + sway * hs, baseY - hh * hs);
      ctx.quadraticCurveTo(cx + ww / 2, baseY - hh * hs * 0.5, cx + ww / 2, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }

  private fireOn(b: Building, x: number, y: number, s: BuildingSprite) {
    const r = s.roofRect;
    const bw = b.w * TS;
    const bottom = y + s.c.height;
    // dark smouldering tint on the roof
    this.ctx.fillStyle = 'rgba(40,10,0,0.22)';
    this.ctx.fillRect(x + 2, y + r.y, bw - 4, r.h);
    // flames licking from windows and the door
    for (const w of s.windows) this.tongue(x + w.x + w.w / 2, y + w.y + w.h, 9, 16 + (w.x % 5), w.x);
    this.tongue(x + (b.doorX - b.x) * TS + 8, bottom - 2, 10, 14, 3);
    // big flames across the roof ridge and slope
    const n = Math.max(5, Math.round(bw / 7));
    for (let i = 0; i < n; i++) {
      const fx = x + 5 + ((i + 0.5) / n) * (bw - 10);
      const row = i % 3;
      const fy = y + r.y + r.h * (0.45 + row * 0.22);
      this.tongue(fx, fy, 11 + (i % 3) * 3, 20 + ((i * 7) % 12) + (row === 0 ? 8 : 0), i * 1.7 + b.id);
    }
    if (this.sparks.length < 160) {
      for (let k = 0; k < 2; k++) {
        this.sparks.push({ x: x + 6 + Math.random() * (bw - 12), y: y + r.y + 6, vx: (Math.random() - 0.5) * 12, vy: -18 - Math.random() * 16, life: 0, max: 1 + Math.random() * 1, size: 1 });
      }
    }
    if (this.smoke.length < 220 && Math.random() < 0.7) {
      this.smoke.push({ x: x + 8 + Math.random() * (bw - 16), y: y + r.y, vx: 6 + Math.random() * 6, vy: -12 - Math.random() * 8, life: 0, max: 3.2 + Math.random(), size: 3.5 });
    }
  }

  private drawAgent(a: Agent) {
    const ctx = this.ctx;
    const sim = this.sim;
    const al = sim.alpha;
    const ax = a.px + (a.x - a.px) * al;
    const ay = a.py + (a.y - a.py) * al;
    const fx = ax * TS;
    const fy = ay * TS;
    // shadow
    ctx.fillStyle = 'rgba(10,20,15,0.32)';
    ctx.beginPath();
    ctx.ellipse(Math.round(fx), Math.round(fy + 1), a.kind === 'wolf' ? 8 : a.kind === 'pet' ? 4 : 5, a.kind === 'wolf' ? 2.6 : 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (this.selected === a.id) {
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(Math.round(fx), Math.round(fy + 1), 8, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (a.kind === 'pet') {
      const spr = getPet(a.species ?? 'cat', a.look.accent, a.moving ? Math.floor(a.walkT * 2.4) & 1 : 0, a.anim === 'sit');
      ctx.save();
      ctx.translate(Math.round(fx), Math.round(fy));
      if (a.dir === 2) ctx.scale(-1, 1);
      const hop = a.species === 'chicken' && a.moving ? -Math.abs(Math.sin(a.walkT * 6)) : 0;
      ctx.drawImage(spr, -8, -11 + hop);
      ctx.restore();
      return;
    }
    if (a.kind === 'wolf') {
      const fr = getWolf()[a.moving ? Math.floor(a.walkT * 3) & 1 : 0];
      ctx.save();
      ctx.translate(Math.round(fx), Math.round(fy));
      if (a.dir === 2) ctx.scale(-1, 1);
      ctx.scale(1.3, 1.3);
      ctx.drawImage(fr, -11, -13);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,60,40,0.9)';
      ctx.fillRect(Math.round(fx) + (a.dir === 2 ? 6 : -8), Math.round(fy) - 12, 2, 2);
      ctx.save();
      ctx.restore();
      return;
    }
    const sheet = getSheet(a);
    const walkFrame = a.moving ? [1, 0, 2, 0][Math.floor(a.walkT * 1.8) & 3] : 0;
    let bob = 0;
    let dx = 0;
    let sy = 16;
    let hide = 0;
    switch (a.anim) {
      case 'sit': hide = 3; break;
      case 'dance': bob = -Math.abs(Math.sin(a.animT * 7)) * 2.5; dx = Math.sin(a.animT * 3.5) * 1.2; break;
      case 'play': bob = -Math.abs(Math.sin(a.animT * 9)) * 2; break;
      case 'music': dx = Math.sin(a.animT * 4) * 0.8; bob = -Math.abs(Math.sin(a.animT * 4)) * 0.8; break;
      case 'pray': hide = 1; break;
      default: if (a.moving) bob = walkFrame === 0 ? 0 : -1;
    }
    sy -= hide;
    const dir = a.dir;
    const px = Math.round(fx - 8 + dx);
    const py = Math.round(fy - 15 + bob + hide);
    // tool behind body for up dir
    if (dir === 3) this.drawTool(a, px, py, true);
    ctx.drawImage(sheet, walkFrame * 16, dir * 16, 16, sy, px, py, 16, sy);
    if (dir !== 3) this.drawTool(a, px, py, false);
  }

  private drawTool(a: Agent, px: number, py: number, behind: boolean) {
    const P = PROFESSIONS[a.prof];
    if (a.kind !== 'villager' && a.kind !== 'trader') return;
    const toolId = a.kind === 'trader' ? 'bag' : P.tool;
    if (toolId === 'none') return;
    let spr = this.tools.get(toolId);
    if (spr === undefined) {
      spr = makeTool(toolId);
      this.tools.set(toolId, spr);
    }
    if (!spr) return;
    const ctx = this.ctx;
    const dir = a.dir;
    const [hx, hy] = HAND[dir];
    let ang = 0;
    const work = a.anim === 'work' || a.anim === 'guard' || a.anim === 'music' || a.anim === 'pray';
    const swing = ['hoe', 'hammer', 'axe', 'sword', 'pick'].includes(toolId);
    if (a.anim === 'work' && swing) ang = -0.5 + Math.abs(Math.sin(a.animT * 6)) * 1.5;
    else if (a.anim === 'work' && toolId === 'wand') ang = -0.8 + Math.sin(a.animT * 3) * 0.5;
    else if (a.anim === 'work' && toolId === 'rod') ang = -0.4 + Math.sin(a.animT * 1.3) * 0.15;
    else if (a.anim === 'work') ang = Math.sin(a.animT * 7) * 0.25;
    else if (a.anim === 'music' && toolId === 'lute') ang = -0.9 + Math.sin(a.animT * 5) * 0.12;
    else if (a.moving) ang = Math.sin(a.walkT * 1.8 * Math.PI) * 0.12;
    if (toolId === 'lute' && a.anim !== 'music') ang = 0.7;
    if (a.anim === 'sit' && toolId !== 'mug') return;
    ctx.save();
    const sideFlip = dir === 1 ? -1 : 1;
    ctx.translate(px + hx, py + hy);
    if (dir === 1) ctx.scale(-1, 1);
    ctx.rotate(ang * (dir === 1 ? 1 : 1));
    ctx.drawImage(spr, -8, -10);
    ctx.restore();
    void behind;
    void work;
    void sideFlip;
  }

  // ---------------------------------------------------------------- fx
  private drawCreatures(dt: number, agents: Agent[]) {
    const ctx = this.ctx;
    const sim = this.sim;
    const sp = Math.min(dt, 0.05) * (sim.paused ? 0 : Math.max(0.3, Math.min(sim.speed, 3)));
    // magic, mining sparks and arrows
    for (const a of agents) {
      if (a.kind !== 'villager' || a.anim !== 'work') continue;
      if (a.prof === 'alchemist' && this.sparks.length < 220 && Math.random() < 0.3) {
        this.sparks.push({ x: 43 * TS + 8 + (Math.random() - 0.5) * 8, y: 29 * TS - 2, vx: (Math.random() - 0.5) * 4, vy: -10 - Math.random() * 8, life: 0, max: 1.2, size: 2, col: ['#7bffb0', '#d6ffe6', '#b6ff7b'][(Math.random() * 3) | 0] });
      }
      if (a.prof === 'druid' && this.sparks.length < 220 && Math.random() < 0.25) {
        this.sparks.push({ x: a.x * TS + (Math.random() - 0.5) * 22, y: a.y * TS - 2, vx: (Math.random() - 0.5) * 3, vy: -6 - Math.random() * 6, life: 0, max: 1.6, size: 1, col: ['#a8ff9a', '#ffe27a', '#ff9ad0'][(Math.random() * 3) | 0] });
      }
      if (a.prof === 'wizard' && this.sparks.length < 220 && Math.random() < 0.5) {
        this.sparks.push({ x: a.x * TS + (Math.random() - 0.5) * 16, y: a.y * TS - 4 - Math.random() * 8, vx: (Math.random() - 0.5) * 6, vy: -8 - Math.random() * 10, life: 0, max: 1.1, size: 2, col: ['#7fd0ff', '#c59aff', '#ffffff', '#ffe27a'][(Math.random() * 4) | 0] });
      }
      const t0 = this.nextSpark.get(a.id) ?? 0;
      if ((a.prof === 'dwarf' || a.prof === 'knight') && this.t >= t0 && !sim.paused) {
        this.nextSpark.set(a.id, this.t + 0.55);
        for (let i = 0; i < 5; i++) {
          const tx = a.prof === 'dwarf' ? a.x * TS + (a.dir === 2 ? 8 : a.dir === 1 ? -8 : 0) : a.x * TS;
          this.sparks.push({ x: tx, y: a.y * TS - 8, vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 14, life: 0, max: 0.5, size: 1, col: a.prof === 'dwarf' ? '#ffe9a0' : '#ffffff' });
        }
        if (a.prof === 'dwarf') sim.emit('pick', a.x, a.y);
      }
      if (a.prof === 'elf' && this.t >= (this.nextShot.get(a.id) ?? 0) && !sim.paused) {
        this.nextShot.set(a.id, this.t + 1.3 + Math.random() * 0.6);
        const tx = a.x < 12.5 ? 11.5 : 13.5;
        this.shots.push({ x0: a.x * TS, y0: a.y * TS - 8, x1: tx * TS + 1, y1: 23 * TS + 2, t: 0 });
        sim.emit('arrow', a.x, a.y);
      }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const q = this.shots[i];
      q.t += sp / 0.32;
      if (q.t >= 1) { this.shots.splice(i, 1); continue; }
      const x = q.x0 + (q.x1 - q.x0) * q.t;
      const y = q.y0 + (q.y1 - q.y0) * q.t - Math.sin(q.t * Math.PI) * 5;
      ctx.fillStyle = '#e8dcc0';
      ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1);
      ctx.fillStyle = '#9ca1ad';
      ctx.fillRect(Math.round(x) + 2, Math.round(y), 1, 1);
    }
    // fairies
    const night = this.darkness();
    for (const f of this.fairies) {
      f.ph += dt * 0.9;
      const x = f.ax + Math.cos(f.ph * 1.3) * f.r;
      const y = f.ay + Math.sin(f.ph * 1.9) * f.r * 0.5 - 8 + Math.sin(f.ph * 5) * 1.5;
      const tx = Math.floor(x / TS);
      const ty = Math.floor(y / TS);
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
      const a = 0.55 + 0.45 * Math.sin(f.ph * 6);
      ctx.fillStyle = f.col;
      ctx.globalAlpha = 0.25 + night * 0.5;
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      ctx.globalAlpha = a;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = a * 0.7;
      ctx.fillRect(Math.round(x) - 1 + (Math.sin(f.ph * 14) > 0 ? 0 : 2), Math.round(y) - 1, 1, 1);
      ctx.globalAlpha = 1;
    }
    // fairy swarm
    const mgc = sim.magic;
    if (mgc && mgc.kind === 'fairies' && mgc.amount > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const w of this.wisps) {
        w.a += w.s * Math.min(dt, 0.05) * (sim.paused ? 0 : 1);
        const x = (30 + Math.cos(w.a) * w.r * 1.6) * TS;
        const y = (21 + Math.sin(w.a * 1.3) * w.r * 0.8 - 1.5 - Math.sin(this.t * 2 + w.r) * 0.4) * TS;
        const gr = ctx.createRadialGradient(x, y, 0, x, y, 13);
        gr.addColorStop(0, w.col);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.95 * mgc.amount;
        ctx.fillStyle = gr;
        ctx.fillRect(x - 13, y - 13, 26, 26);
        ctx.globalAlpha = mgc.amount;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
      }
      ctx.restore();
    }
    // treasure chest
    const tre = sim.treasure;
    if (tre) {
      const bob = Math.sin(this.t * 3) * 1.2;
      ctx.drawImage(getChest(), Math.round(tre.x * TS - 1), Math.round(tre.y * TS - 2 + bob));
      if (this.sparks.length < 300 && Math.random() < 0.3) {
        this.sparks.push({ x: tre.x * TS + 8 + (Math.random() - 0.5) * 14, y: tre.y * TS + 2, vx: (Math.random() - 0.5) * 6, vy: -10 - Math.random() * 10, life: 0, max: 0.9, size: 1, col: ['#ffe27a', '#ffffff', '#7fd0ff'][(Math.random() * 3) | 0] });
      }
    }
    // unicorn
    const uni = sim.unicorn;
    if (uni) {
      const spr = getUnicorn()[Math.floor(uni.step) & 1];
      const px = uni.x * TS;
      const py = uni.y * TS;
      ctx.fillStyle = 'rgba(10,20,15,0.3)';
      ctx.beginPath();
      ctx.ellipse(px, py + 6, 11, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(Math.round(px), Math.round(py));
      if (uni.flip) ctx.scale(-1, 1);
      ctx.drawImage(spr, -15, -22);
      ctx.restore();
      if (this.sparks.length < 300 && Math.random() < 0.7) {
        this.sparks.push({ x: px + (Math.random() - 0.5) * 18 + (uni.flip ? 10 : -10), y: py - 4 + Math.random() * 6, vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 8, life: 0, max: 0.9, size: 1 + ((Math.random() * 2) | 0), col: ['#ff9ad0', '#9affd5', '#fff29a', '#9ad0ff', '#d0a8ff'][(Math.random() * 5) | 0] });
      }
    }
    // ghost
    const g = sim.ghost;
    if (g && g.alpha > 0.02) {
      const bob = Math.sin(this.t * 2.2) * 2;
      ctx.globalAlpha = g.alpha * (0.75 + 0.25 * Math.sin(this.t * 7));
      ctx.drawImage(getGhost(), Math.round(g.x * TS - 8), Math.round(g.y * TS - 22 + bob));
      ctx.globalAlpha = 1;
    }
    // dragon
    const d = sim.dragon;
    if (d) {
      const sprites = getDragon();
      const spr = d.state === 'rest' ? sprites.rest : sprites.fly[Math.floor(d.wing) & 3];
      const px = d.x * TS;
      const py = d.y * TS;
      // ground shadow
      ctx.fillStyle = `rgba(10,20,15,${0.35 / (1 + d.z * 0.35)})`;
      ctx.beginPath();
      ctx.ellipse(px, py + 6, 26 / (1 + d.z * 0.15), 7 / (1 + d.z * 0.15), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(Math.round(px), Math.round(py - d.z * TS * 0.9 - (d.state === 'rest' ? 0 : 6)));
      if (d.flip) ctx.scale(-1, 1);
      const sc = 1 + d.z * 0.03;
      ctx.scale(sc, sc);
      ctx.drawImage(spr, -36, -44);
      ctx.restore();
      // fire breath
      if (d.breath > 0 && this.sparks.length < 320) {
        const dirx = d.flip ? 1 : -1;
        const mx = px + dirx * 32 * sc;
        const my = py - d.z * TS * 0.9 - 24;
        for (let i = 0; i < 6; i++) {
          this.sparks.push({ x: mx, y: my + (Math.random() - 0.5) * 3, vx: dirx * (30 + Math.random() * 30), vy: 8 + Math.random() * 22, life: 0, max: 0.55 + Math.random() * 0.3, size: 2 + ((Math.random() * 3) | 0), col: ['#ff6a1a', '#ffb62e', '#ffe27a', '#d9471f'][(Math.random() * 4) | 0] });
        }
      }
    }
  }

  private drawFx(dt: number) {
    const ctx = this.ctx;
    const sim = this.sim;
    const sp = Math.min(dt, 0.05) * Math.max(0.3, Math.min(sim.speed, 3)) * (sim.paused ? 0 : 1);
    // campfire sparks
    if (this.sparks.length < 100 && !sim.paused) {
      const f = sim.world.campfire;
      const rate = (sim.ev.festival ? 0.45 : 0.22) + (sim.fireBoost > 0 ? 0.9 : 0);
      if (Math.random() < rate) this.sparks.push({ x: f.x * TS + 8 + (Math.random() - 0.5) * 6, y: f.y * TS + 4, vx: (Math.random() - 0.5) * 6, vy: -12 - Math.random() * 10, life: 0, max: 0.8 + Math.random() * 0.8, size: 1 });
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life += sp;
      p.x += p.vx * sp;
      p.y += p.vy * sp;
      if (p.life > p.max) {
        this.sparks.splice(i, 1);
        continue;
      }
      const k = 1 - p.life / p.max;
      if (p.col) {
        ctx.globalAlpha = k;
        ctx.fillStyle = p.col;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = `rgba(255,${(150 + 90 * k) | 0},60,${k})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const p = this.smoke[i];
      p.life += sp;
      p.x += p.vx * sp;
      p.y += p.vy * sp;
      p.size += sp * 2.2;
      if (p.life > p.max) {
        this.smoke.splice(i, 1);
        continue;
      }
      const k = 1 - p.life / p.max;
      ctx.fillStyle = `rgba(${this.darkness() > 0.3 ? 120 : 215},${this.darkness() > 0.3 ? 125 : 215},${this.darkness() > 0.3 ? 140 : 220},${0.45 * k})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // fireflies at night
    const night = this.darkness();
    if (night > 0.35 && sim.weather.kind !== 'storm' && sim.weather.kind !== 'rain') {
      for (const f of this.flies) {
        f.ph += dt * f.sp;
        const fx = f.x + Math.sin(f.ph * 1.3) * 10;
        const fy = f.y + Math.cos(f.ph) * 8;
        const tx = Math.floor(fx / TS);
        const ty = Math.floor(fy / TS);
        if (tx < 0 || ty < 0 || tx >= W || ty >= H || sim.world.tiles[idx(tx, ty)] !== T.GRASS) continue;
        const a = (0.5 + 0.5 * Math.sin(f.ph * 3)) * Math.min(1, (night - 0.35) * 3);
        ctx.fillStyle = `rgba(220,255,120,${a * 0.9})`;
        ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
        ctx.fillStyle = `rgba(220,255,120,${a * 0.25})`;
        ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 3, 3);
      }
    }
    // butterflies by day (spring and summer)
    if (night < 0.2 && (this.season === 'spring' || this.season === 'summer') && sim.weather.kind === 'clear') {
      const cols = ['#ffd24a', '#ff9ad0', '#9ad0ff', '#ffffff'];
      for (let i = 0; i < this.flies.length; i += 3) {
        const f = this.flies[i];
        const t2 = this.t * (1.1 + f.sp) + f.ph;
        const fx = f.x + Math.sin(t2 * 0.7) * 26 + Math.sin(t2 * 2.1) * 3;
        const fy = f.y + Math.cos(t2 * 0.5) * 18 - 4 + Math.sin(t2 * 3) * 2;
        const tx = Math.floor(fx / TS);
        const ty = Math.floor(fy / TS);
        if (tx < 0 || ty < 0 || tx >= W || ty >= H || sim.world.tiles[idx(tx, ty)] !== T.GRASS) continue;
        const flap = Math.sin(t2 * 16) > 0 ? 2 : 1;
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect(Math.round(fx) - flap, Math.round(fy), flap, 1);
        ctx.fillRect(Math.round(fx) + 1, Math.round(fy), flap, 1);
        ctx.fillStyle = '#2a1d1a';
        ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
      }
    }
    // clouds shadow
    const day = 1 - night;
    if (day > 0.4 && sim.weather.kind === 'clear') {
      ctx.fillStyle = 'rgba(10,30,30,0.07)';
      for (let i = 0; i < 4; i++) {
        const cx = ((this.t * (5 + i * 2) + i * 400) % (W * TS + 300)) - 150;
        const cy = 120 + i * 150 + Math.sin(this.t * 0.1 + i) * 20;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 70 + i * 12, 28 + i * 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawFairBunting() {
    const sim = this.sim;
    if (!sim.ev.fair && !sim.ev.festival) return;
    const ctx = this.ctx;
    const cols = ['#d9473a', '#f4d35e', '#3a7ac8', '#4a9a4a', '#e8607a'];
    const line = (x0: number, y0: number, x1: number, y1: number, n: number) => {
      ctx.strokeStyle = '#3a2a1c';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 5, x1, y1);
      ctx.stroke();
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 5 + Math.sin(this.t * 3 + i) * 0.4;
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath();
        ctx.moveTo(x - 2, y);
        ctx.lineTo(x + 2, y);
        ctx.lineTo(x, y + 4);
        ctx.fill();
      }
    };
    const T0 = TS;
    line(24 * T0 + 8, 16 * T0 + 4, 34 * T0 + 8, 16 * T0 + 4, 14);
    line(24 * T0 + 8, 25 * T0 - 2, 34 * T0 + 8, 25 * T0 - 2, 14);
    if (sim.ev.festival) {
      line(32 * T0, 19 * T0, 28 * T0, 22 * T0, 6);
      line(32 * T0, 19 * T0, 36 * T0, 22 * T0, 6);
    }
  }

  private drawLighting(ox: number, oy: number, z: number) {
    const main = this.ctx;
    const amb = this.ambient();
    const sim = this.sim;
    const dark = this.darkness();
    const lw = this.light.width;
    const lh = this.light.height;
    const L = this.lctx;
    const needs = dark > 0.015 || sim.world.buildings.some((b) => b.burning > 0) || (!!sim.dragon && sim.dragon.breath > 0);
    if (needs) {
      L.globalCompositeOperation = 'source-over';
      L.fillStyle = `rgb(${amb[0] | 0},${amb[1] | 0},${amb[2] | 0})`;
      L.fillRect(0, 0, lw, lh);
      L.globalCompositeOperation = 'lighter';
      const sx = lw / this.canvas.width;
      const glow = (wx: number, wy: number, r: number, color: [number, number, number], a: number) => {
        const cx = (wx * z + ox) * sx;
        const cy = (wy * z + oy) * sx;
        const rr = r * z * sx;
        if (cx + rr < 0 || cy + rr < 0 || cx - rr > lw || cy - rr > lh) return;
        const g = L.createRadialGradient(cx, cy, 0, cx, cy, rr);
        g.addColorStop(0, `rgba(${color[0]},${color[1]},${color[2]},${a})`);
        g.addColorStop(0.45, `rgba(${color[0]},${color[1]},${color[2]},${a * 0.42})`);
        g.addColorStop(1, `rgba(${color[0]},${color[1]},${color[2]},0)`);
        L.fillStyle = g;
        L.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      };
      const k = Math.min(1, dark * 2.4);
      const fl = (s: number) => 0.9 + 0.1 * Math.sin(this.t * 11 + s) + 0.05 * Math.sin(this.t * 23 + s * 2);
      const camp = sim.world.campfire;
      glow(camp.x * TS + 8, camp.y * TS + 6, sim.ev.festival ? 150 : 105, [255, 170, 80], 0.95 * k * fl(1));
      for (const p of sim.world.props) {
        if (p.kind !== 'torch') continue;
        glow(p.x * TS + 8, p.y * TS - 2, 62, [255, 175, 85], 0.8 * k * fl(p.x + p.y));
      }
      for (const b of sim.world.buildings) {
        const s = this.bspr(b);
        const x = b.x * TS;
        const y = (b.y + b.h) * TS - s.c.height;
        if (b.burning > 0) {
          glow(x + b.w * 8, y + s.c.height * 0.45, 110, [255, 110, 40], 1.0 * (0.8 + 0.2 * Math.sin(this.t * 13)) );
          continue;
        }
        if (this.buildingLit(b)) {
          for (const w of s.windows) glow(x + w.x + w.w / 2, y + w.y + w.h / 2, 30, [255, 190, 100], 0.8 * k);
          // spill onto the street in front of the door
          glow(b.doorX * TS + 8, b.doorY * TS + 4, 26, [255, 180, 90], 0.45 * k);
        }
        if (b.kind === 'smithy' && s.forge && b.occupants + sim.agents.filter((a) => a.prof === 'smith' && a.anim === 'work').length > 0) {
          glow(x + s.forge.x + 8, y + s.forge.y + 4, 54, [255, 140, 50], 0.8 * (0.8 + 0.2 * Math.sin(this.t * 17)));
        }
      }
      if (this.casting()) {
        const c = sim.world.props.find((q) => q.kind === 'circle');
        if (c) glow(c.x * TS + 8, c.y * TS + 6, 60, [120, 150, 255], 0.9 * Math.max(k, 0.5));
      }
      if (sim.agents.some((a) => a.prof === 'alchemist' && a.anim === 'work' && a.inside < 0)) {
        const c = sim.world.props.find((q) => q.kind === 'cauldron');
        if (c) glow(c.x * TS + 8, c.y * TS + 4, 40, [110, 255, 160], 0.75 * (0.8 + 0.2 * Math.sin(this.t * 6)));
      }
      if (sim.agents.some((a) => a.prof === 'druid' && a.anim === 'pray' && a.inside < 0)) {
        const c = sim.world.props.find((q) => q.kind === 'ring');
        if (c) glow(c.x * TS + 8, c.y * TS + 4, 44, [160, 255, 190], 0.6);
      }
      if (sim.treasure) glow(sim.treasure.x * TS + 8, sim.treasure.y * TS + 4, 34, [255, 220, 110], 0.8 * Math.max(k, 0.5));
      if (sim.unicorn) glow(sim.unicorn.x * TS, sim.unicorn.y * TS - 8, 40, [255, 190, 240], 0.55 * Math.max(k, 0.4));
      if (sim.magic && sim.magic.kind === 'fairies') glow(30 * TS, 21 * TS, 90, [190, 160, 255], 0.35 * sim.magic.amount * Math.max(k, 0.4));
      if (sim.dragon) {
        const d = sim.dragon;
        glow(d.x * TS, d.y * TS - d.z * TS * 0.9 - 20, 46, [255, 150, 70], d.breath > 0 ? 0.95 : 0.15);
      }
      if (sim.ghost) glow(sim.ghost.x * TS, sim.ghost.y * TS - 12, 36, [120, 190, 255], 0.55 * sim.ghost.alpha);
      // villagers with torches (night guards)
      if (k > 0.3) {
        for (const a of sim.agents) {
          if (a.inside >= 0 || a.kind !== 'villager') continue;
          if (a.prof === 'guard' && a.shiftVariant === 1 || (a.prof === 'guard' && sim.ev.wolf)) {
            glow(a.x * TS, a.y * TS - 6, 42, [255, 190, 110], 0.7 * k);
          }
        }
      }
      // fireflies glow
      main.setTransform(1, 0, 0, 1, 0, 0);
      main.globalCompositeOperation = 'multiply';
      main.imageSmoothingEnabled = true;
      main.drawImage(this.light, 0, 0, this.canvas.width, this.canvas.height);
      main.imageSmoothingEnabled = false;
      main.globalCompositeOperation = 'source-over';
      // additive bloom for fires
      if (dark > 0.1) {
        main.globalCompositeOperation = 'lighter';
        const bloom = (wx: number, wy: number, r: number, a: number) => {
          const cx = wx * z + ox;
          const cy = wy * z + oy;
          const rr = r * z;
          const g = main.createRadialGradient(cx, cy, 0, cx, cy, rr);
          g.addColorStop(0, `rgba(255,170,70,${a})`);
          g.addColorStop(1, 'rgba(255,120,40,0)');
          main.fillStyle = g;
          main.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        };
        bloom(camp.x * TS + 8, camp.y * TS + 4, 34, 0.28 * k * fl(2));
        for (const p of sim.world.props) if (p.kind === 'torch') bloom(p.x * TS + 8, p.y * TS - 4, 16, 0.2 * k * fl(p.x));
        main.globalCompositeOperation = 'source-over';
      }
    }
    // dawn/dusk warm glow already via ambient; lightning
    const w = sim.weather;
    if (w.flash > 0) {
      main.fillStyle = `rgba(230,240,255,${0.65 * w.flash * w.flash})`;
      main.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  private drawSeason(dt: number) {
    const sim = this.sim;
    const ss = this.season;
    if (ss === 'summer') { this.seasonBits.length = 0; return; }
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const d = this.dpr;
    const sp = Math.min(dt, 0.05) * (sim.paused ? 0 : Math.max(0.3, Math.min(sim.speed, 3)));
    const target = Math.floor((ss === 'winter' ? 170 : ss === 'autumn' ? 38 : 30) * (cw * ch) / (1400 * 800 * d * d));
    while (this.seasonBits.length < target) {
      this.seasonBits.push({ x: Math.random() * cw, y: Math.random() * ch, vx: 0, vy: 0, ph: Math.random() * 6, s: 0.6 + Math.random() * 0.8 });
    }
    if (this.seasonBits.length > target) this.seasonBits.length = target;
    const cols = ss === 'autumn' ? ['#d97a24', '#b8402a', '#e6b034'] : ss === 'spring' ? ['#ffb3d1', '#ffd6e6', '#ffffff'] : ['#ffffff'];
    ctx.save();
    for (let i = 0; i < this.seasonBits.length; i++) {
      const b = this.seasonBits[i];
      b.ph += sp * (ss === 'winter' ? 1.5 : 2.2);
      const fall = (ss === 'winter' ? 38 : 26) * b.s * d;
      b.y += fall * sp;
      b.x += (Math.sin(b.ph) * 22 * d + (ss === 'winter' ? 8 : 14) * d) * sp;
      if (b.y > ch + 6) { b.y = -6; b.x = Math.random() * cw; }
      if (b.x > cw + 6) b.x = -6;
      ctx.fillStyle = cols[i % cols.length];
      ctx.globalAlpha = ss === 'winter' ? 0.9 : 0.85;
      const sz = (ss === 'winter' ? 2 : 3) * d * (0.8 + b.s * 0.3);
      ctx.fillRect(Math.round(b.x), Math.round(b.y), Math.round(sz), Math.round(ss === 'autumn' ? sz * 0.7 : sz));
    }
    ctx.restore();
  }

  private drawSky(dt: number) {
    const sim = this.sim;
    const mg = sim.magic;
    if (!mg || mg.amount < 0.02) return;
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const z = this.zoom * this.dpr;
    const sp = Math.min(dt, 0.05) * (sim.paused ? 0 : 1);
    if (mg.kind === 'meteor') {
      if (Math.random() < sp * 9 * mg.amount && this.meteors.length < 20) {
        const x = Math.random() * cw * 1.2;
        this.meteors.push({ x, y: -20, vx: -(500 + Math.random() * 500) * this.dpr, vy: (380 + Math.random() * 300) * this.dpr, life: 0, max: 0.8 + Math.random() * 0.6 });
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.life += sp;
        m.x += m.vx * sp;
        m.y += m.vy * sp;
        if (m.life > m.max) { this.meteors.splice(i, 1); continue; }
        const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 0.3, m.y - m.vy * 0.3);
        g.addColorStop(0, 'rgba(255,250,220,0.95)');
        g.addColorStop(1, 'rgba(255,170,90,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 3.5 * this.dpr;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 0.3, m.y - m.vy * 0.3);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (mg.kind === 'rainbow') {
      const cx = (30 * TS - this.camX) * z;
      const cy = (38 * TS - this.camY) * z;
      const cols = ['#ff4a4a', '#ff9a3a', '#ffe23a', '#5ad45a', '#4ab0ff', '#5a5aff', '#b05aff'];
      const bw = 0.9 * TS * z;
      ctx.save();
      ctx.globalAlpha = 0.27 * mg.amount;
      ctx.lineWidth = bw + 1;
      cols.forEach((c, i) => {
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.arc(cx, cy, (24 * TS - i * 0.9 * TS) * z, Math.PI * 1.07, Math.PI * 1.93);
        ctx.stroke();
      });
      ctx.restore();
    }
  }

  private ripples: { x: number; y: number; life: number }[] = [];

  private drawWeather(dt: number) {
    const ctx = this.ctx;
    const w = this.sim.weather;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const d = this.dpr;
    const raining = w.amount > 0.03 && (w.kind === 'rain' || w.kind === 'storm');
    if (raining) {
      const storm = w.kind === 'storm';
      const target = Math.floor(w.amount * (storm ? 1500 : 950) * (cw * ch) / (1400 * 800 * d * d));
      while (this.rain.length < target) this.rain.push({ x: Math.random() * (cw + 400), y: Math.random() * ch, v: 0.75 + Math.random() * 0.6 });
      if (this.rain.length > target) this.rain.length = target;
      const slant = storm ? 0.42 : 0.2;
      const speed = (storm ? 1900 : 1300) * d;
      const sp = this.sim.paused ? 0 : dt;
      ctx.strokeStyle = storm ? 'rgba(205,225,255,0.62)' : 'rgba(205,225,255,0.5)';
      ctx.lineWidth = Math.max(1, 1.4 * d);
      ctx.beginPath();
      const len = (storm ? 30 : 22) * d;
      for (const r of this.rain) {
        r.y += speed * r.v * sp;
        r.x -= speed * r.v * sp * slant;
        if (r.y > ch || r.x < -40) {
          r.y = -30;
          r.x = Math.random() * (cw + 400);
        }
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + len * slant, r.y - len);
      }
      ctx.stroke();
      // ground ripples
      if (!this.sim.paused && this.ripples.length < 90) {
        for (let i = 0; i < Math.ceil(w.amount * 5); i++) this.ripples.push({ x: Math.random() * cw, y: Math.random() * ch, life: 0 });
      }
      ctx.lineWidth = d;
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.life += dt * 3;
        if (r.life >= 1) { this.ripples.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(210,230,255,${0.5 * (1 - r.life)})`;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, (2 + r.life * 7) * d, (1 + r.life * 3) * d, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(55,75,105,${(storm ? 0.3 : 0.2) * w.amount})`;
      ctx.fillRect(0, 0, cw, ch);
    } else {
      if (this.rain.length) this.rain.length = 0;
      if (this.ripples.length) this.ripples.length = 0;
    }
    if (w.fogAmount > 0.02) {
      const z = this.zoom * this.dpr;
      ctx.fillStyle = `rgba(214,224,232,${0.5 * w.fogAmount})`;
      ctx.fillRect(0, 0, cw, ch);
      for (const b of this.fogBlobs) {
        const wx = (b.x + this.t * b.s * 1.4) % (W * TS + 500) - 250;
        const sx = (wx - this.camX) * z;
        const sy = (b.y - this.camY) * z;
        const r = b.r * 1.7 * z;
        if (sx + r < 0 || sy + r < 0 || sx - r > cw || sy - r > ch) continue;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
        g.addColorStop(0, `rgba(236,242,246,${0.62 * w.fogAmount})`);
        g.addColorStop(1, 'rgba(236,242,246,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      }
    }
  }

  // ---------------------------------------------------------------- markers (wolf, fire)
  private marker(sx: number, sy: number, emoji: string, color: string, label: string) {
    const ctx = this.ctx;
    const d = this.dpr;
    const m = 44 * d;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const inside = sx > m && sx < cw - m && sy > m && sy < ch - m;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
    if (inside) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * d;
      ctx.globalAlpha = 0.5 + pulse * 0.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, (16 + pulse * 5) * d * (this.zoom / 3 + 0.5), (8 + pulse * 3) * d * (this.zoom / 3 + 0.5), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    const cx = Math.max(m, Math.min(cw - m, sx));
    const cy = Math.max(m + 60 * d, Math.min(ch - m, sy));
    const ang = Math.atan2(sy - ch / 2, sx - cw / 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.75 + pulse * 0.25;
    ctx.beginPath();
    ctx.arc(0, 0, 20 * d, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(30 * d, 0);
    ctx.lineTo(20 * d, -8 * d);
    ctx.lineTo(20 * d, 8 * d);
    ctx.fill();
    ctx.rotate(-ang);
    ctx.globalAlpha = 1;
    ctx.drawImage(emojiBitmap(emoji), -11 * d, -11 * d, 22 * d, 22 * d);
    ctx.font = `bold ${10 * d}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3 * d;
    ctx.strokeText(label, 0, 34 * d);
    ctx.fillText(label, 0, 34 * d);
    ctx.restore();
  }

  private drawMarkers() {
    const sim = this.sim;
    const z = this.zoom * this.dpr;
    const toScreen = (tx: number, ty: number): [number, number] => [(tx * TS - this.camX) * z, (ty * TS - this.camY) * z];
    for (const a of sim.agents) {
      if (a.kind !== 'wolf') continue;
      const [sx, sy] = toScreen(a.x, a.y - 0.3);
      this.marker(sx, sy, '🐺', '#e03a2a', this.labels.wolf);
    }
    if (sim.dragon) {
      const [sx, sy] = toScreen(sim.dragon.x, sim.dragon.y - sim.dragon.z * 0.9 - 1);
      this.marker(sx, sy, '🐉', '#3fbf6a', this.labels.dragon);
    }
    if (sim.treasure) {
      const [sx, sy] = toScreen(sim.treasure.x + 0.5, sim.treasure.y - 0.5);
      this.marker(sx, sy, '💎', '#4ab0ff', this.labels.treasure);
    }
    if (sim.unicorn) {
      const [sx, sy] = toScreen(sim.unicorn.x, sim.unicorn.y - 1.5);
      this.marker(sx, sy, '🦄', '#d98ae8', this.labels.unicorn);
    }
    if (sim.ev.fire) {
      const b = sim.world.buildings[sim.ev.fire.building];
      const [sx, sy] = toScreen(b.x + b.w / 2, b.y + b.h / 2);
      this.marker(sx, sy, '🔥', '#e8741a', this.labels.fire);
    }
  }

  // ---------------------------------------------------------------- picking
  pickBuilding(sx: number, sy: number): Building | null {
    const wx = this.camX + sx / this.zoom;
    const wy = this.camY + sy / this.zoom;
    let best: Building | null = null;
    for (const b of this.sim.world.buildings) {
      const s = this.bspr(b);
      const bottom = (b.y + b.h) * TS;
      if (wx >= b.x * TS && wx <= (b.x + b.w) * TS && wy >= bottom - s.c.height && wy <= bottom) best = b;
    }
    return best;
  }

  nearCampfire(sx: number, sy: number): boolean {
    const [tx, ty] = this.screenToWorld(sx, sy);
    const f = this.sim.world.campfire;
    return Math.hypot(tx - f.x - 0.5, ty - f.y - 0.5) < 1.4;
  }

  private drawBubbles(agents: Agent[]) {
    if (!this.showBubbles) return;
    const ctx = this.ctx;
    const z = this.zoom * this.dpr;
    const sim = this.sim;
    const scale = Math.max(0.8, Math.min(1.7, this.zoom / 3)) * this.dpr;
    let shown = 0;
    const limit = this.zoom < 1.6 ? 0 : 60;
    for (const a of agents) {
      if (shown >= limit) break;
      if (!a.bubble || a.bubbleT <= 0) continue;
      const ax = a.px + (a.x - a.px) * sim.alpha;
      const ay = a.py + (a.y - a.py) * sim.alpha;
      const sx = (ax * TS - this.camX) * this.zoom * this.dpr;
      const sy = (ay * TS - 21 - this.camY) * this.zoom * this.dpr;
      const fade = Math.min(1, a.bubbleT * 3);
      ctx.globalAlpha = fade;
      const w = (a.bubble.length > 3 ? 30 : 22) * scale;
      const h = 20 * scale;
      const x = Math.round(sx - w / 2);
      const y = Math.round(sy - h - 4 * scale);
      ctx.fillStyle = 'rgba(20,16,12,0.55)';
      this.roundRect(x - 1, y - 1, w + 2, h + 2, 6 * scale);
      ctx.fill();
      ctx.fillStyle = '#fbf6e8';
      this.roundRect(x, y, w, h, 5 * scale);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx - 3 * scale, y + h - 0.5);
      ctx.lineTo(sx + 3 * scale, y + h - 0.5);
      ctx.lineTo(sx, y + h + 4 * scale);
      ctx.fill();
      if (a.bubble.length > 3 && ![...a.bubble].some((c) => c.charCodeAt(0) > 0xd7ff && a.bubble.length <= 6)) {
        const parts = [...a.bubble];
        parts.forEach((p, i) => ctx.drawImage(emojiBitmap(p), x + (4 + i * 11) * scale, y + 4 * scale, 12 * scale, 12 * scale));
      } else {
        ctx.drawImage(emojiBitmap(a.bubble), x + (w - 20 * scale) / 2, y + (h - 20 * scale) / 2, 20 * scale, 20 * scale);
      }
      ctx.globalAlpha = 1;
      shown++;
      void z;
    }
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // ---------------------------------------------------------------- minimap
  drawMinimap(target: HTMLCanvasElement) {
    const ctx = target.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.mini, 0, 0, target.width, target.height);
    const sx = target.width / W;
    const sy = target.height / H;
    for (const a of this.sim.agents) {
      if (a.inside >= 0) continue;
      ctx.fillStyle = a.kind === 'wolf' ? '#ff4040' : a.id === this.selected ? '#ffffff' : '#ffe27a';
      ctx.fillRect(Math.floor(a.x * sx) - 1, Math.floor(a.y * sy) - 1, 2, 2);
    }
    const d = this.darkness();
    if (d > 0.1) {
      ctx.fillStyle = `rgba(10,15,50,${d * 0.55})`;
      ctx.fillRect(0, 0, target.width, target.height);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect((this.camX / TS) * sx, (this.camY / TS) * sy, (this.viewW / TS) * sx, (this.viewH / TS) * sy);
  }
}

void PAL;
