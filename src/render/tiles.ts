import { Rng, hash2 } from '../sim/rng';
import { H, T, W, idx, type World } from '../sim/world';
import { PAL, dot, mkCanvas, outline, rect, type Ctx } from './pixel';

export const TS = 16;

function grassTile(ctx: Ctx, ox: number, oy: number, v: number) {
  const r = new Rng(v * 7919 + 13);
  rect(ctx, PAL.grass[0], ox, oy, TS, TS);
  for (let i = 0; i < 26; i++) dot(ctx, PAL.grass[r.int(5) === 0 ? 2 : 1], ox + r.int(TS), oy + r.int(TS));
  for (let i = 0; i < 4; i++) {
    const x = ox + 1 + r.int(13);
    const y = oy + 2 + r.int(12);
    dot(ctx, PAL.grass[3], x, y);
    dot(ctx, PAL.grass[3], x, y - 1);
    dot(ctx, PAL.grass[4], x + 1, y - 2);
  }
}

function dirtTile(ctx: Ctx, ox: number, oy: number, v: number) {
  const r = new Rng(v * 104729 + 5);
  rect(ctx, PAL.dirt[0], ox, oy, TS, TS);
  for (let i = 0; i < 30; i++) dot(ctx, r.chance(0.5) ? PAL.dirt[1] : PAL.dirt[2], ox + r.int(TS), oy + r.int(TS));
  for (let i = 0; i < 3; i++) {
    const x = ox + r.int(14);
    const y = oy + r.int(14);
    rect(ctx, PAL.dirt[3], x, y, 2, 1);
    dot(ctx, PAL.dirt[1], x, y - 1);
  }
}

function cobbleTile(ctx: Ctx, ox: number, oy: number, v: number) {
  const r = new Rng(v * 31337 + 1);
  rect(ctx, PAL.cobble[3], ox, oy, TS, TS);
  const rows = [0, 5, 10];
  rows.forEach((ry, ri) => {
    let x = ri % 2 ? -3 : 0;
    while (x < TS) {
      const w = 5 + r.int(3);
      const x0 = Math.max(0, x);
      const x1 = Math.min(TS, x + w);
      if (x1 - x0 > 1) {
        rect(ctx, r.chance(0.5) ? PAL.cobble[0] : PAL.cobble[1], ox + x0, oy + ry, x1 - x0 - 1, 4);
        dot(ctx, PAL.cobble[1], ox + x0, oy + ry);
        rect(ctx, PAL.cobble[2], ox + x0, oy + ry + 3, x1 - x0 - 1, 1);
      }
      x += w;
    }
  });
  rect(ctx, PAL.cobble[3], ox, oy + 15, TS, 1);
}

function fieldTile(ctx: Ctx, ox: number, oy: number, v: number) {
  const r = new Rng(v * 999 + 3);
  rect(ctx, PAL.soil[0], ox, oy, TS, TS);
  for (let row = 0; row < 4; row++) {
    const y = oy + row * 4;
    rect(ctx, PAL.soil[1], ox, y + 3, TS, 1);
    rect(ctx, PAL.soil[2], ox, y, TS, 1);
    // crops
    const ripe = v % 3 === 0;
    for (let x = 1; x < TS; x += 3 + r.int(2)) {
      const hgt = 2 + r.int(2);
      dot(ctx, '#3f7a33', ox + x, y + 2);
      dot(ctx, '#4f8f3c', ox + x, y + 1);
      dot(ctx, ripe ? '#e0bf4a' : '#79b84f', ox + x, y + 2 - hgt);
      if (ripe) dot(ctx, '#f0d66a', ox + x + 1, y + 1 - (hgt >> 1));
      else dot(ctx, '#8ccf5c', ox + x - 1, y + 1);
    }
  }
}

function gardenTile(ctx: Ctx, ox: number, oy: number, v: number) {
  const r = new Rng(v * 777 + 9);
  rect(ctx, '#5a3b23', ox, oy, TS, TS);
  for (let i = 0; i < 12; i++) dot(ctx, '#6b4a2e', ox + r.int(TS), oy + r.int(TS));
  const cols = ['#b36be0', '#e8d85a', '#e86a9a', '#6ac4e8'];
  for (let i = 0; i < 6; i++) {
    const x = ox + 1 + r.int(14);
    const y = oy + 3 + r.int(11);
    dot(ctx, '#3f8a3a', x, y);
    dot(ctx, '#58b04c', x, y + 1);
    dot(ctx, '#58b04c', x - 1, y);
    dot(ctx, cols[r.int(4)], x, y - 1);
  }
}

function sandTile(ctx: Ctx, ox: number, oy: number, v: number) {
  const r = new Rng(v * 55 + 2);
  rect(ctx, PAL.sand[0], ox, oy, TS, TS);
  for (let i = 0; i < 18; i++) dot(ctx, r.chance(0.5) ? PAL.sand[1] : PAL.sand[2], ox + r.int(TS), oy + r.int(TS));
}

export function waterFrames(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < 4; f++) {
    const [c, ctx] = mkCanvas(TS, TS);
    rect(ctx, PAL.water[0], 0, 0, TS, TS);
    const r = new Rng(404);
    for (let i = 0; i < 14; i++) dot(ctx, PAL.water[1], r.int(TS), r.int(TS));
    const lines = [
      [2, 3], [9, 7], [4, 11], [11, 13], [13, 2],
    ];
    lines.forEach(([x, y], i) => {
      const xx = (x + f * 2 + i * 3) % TS;
      rect(ctx, PAL.water[2], xx, y, 3, 1);
      if ((f + i) % 2 === 0) rect(ctx, PAL.water[3], (xx + 1) % TS, y, 1, 1);
    });
    frames.push(c);
  }
  return frames;
}

function bridgeTile(ctx: Ctx, ox: number, oy: number, top: boolean, v: number) {
  rect(ctx, PAL.wood[0], ox, oy, TS, TS);
  for (let y = 0; y < TS; y += 4) {
    rect(ctx, PAL.wood[2], ox, oy + y, TS, 1);
    rect(ctx, PAL.wood[1], ox, oy + y + 3, TS, 1);
  }
  const r = new Rng(v);
  for (let i = 0; i < 5; i++) dot(ctx, PAL.wood[3], ox + r.int(TS), oy + r.int(TS));
  for (let y = 0; y < TS; y += 4) {
    dot(ctx, '#3a2a1c', ox + 1, oy + y + 1);
    dot(ctx, '#3a2a1c', ox + 14, oy + y + 1);
  }
  // rails
  if (top) {
    rect(ctx, PAL.wood[1], ox, oy, TS, 3);
    rect(ctx, PAL.wood[3], ox, oy, TS, 1);
    rect(ctx, PAL.wood[2], ox, oy + 1, TS, 1);
    for (const x of [0, 7, 14]) rect(ctx, PAL.wood[1], ox + x, oy, 2, 4);
  } else {
    rect(ctx, PAL.wood[1], ox, oy + 13, TS, 3);
    rect(ctx, PAL.wood[3], ox, oy + 13, TS, 1);
    for (const x of [0, 7, 14]) rect(ctx, PAL.wood[1], ox + x, oy + 11, 2, 5);
  }
}

/** Bakes the whole static ground (terrain, decals, shadows of tall objects) to one canvas. */
export function bakeGround(world: World): HTMLCanvasElement {
  const [canvas, ctx] = mkCanvas(W * TS, H * TS);
  const seed = world.seed;
  const t = world.tiles;
  const isLand = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && t[idx(x, y)] !== T.WATER && t[idx(x, y)] !== T.BRIDGE;
  const isPathy = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    const k = t[idx(x, y)];
    return k === T.PATH || k === T.COBBLE || k === T.BRIDGE;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = t[idx(x, y)];
      const ox = x * TS;
      const oy = y * TS;
      const v = Math.floor(hash2(x, y, seed) * 8);
      switch (k) {
        case T.WATER:
          rect(ctx, PAL.water[0], ox, oy, TS, TS);
          break;
        case T.PATH:
          grassTile(ctx, ox, oy, v);
          dirtTile(ctx, ox, oy, v);
          break;
        case T.COBBLE:
          cobbleTile(ctx, ox, oy, v);
          break;
        case T.FIELD:
          fieldTile(ctx, ox, oy, x * 3 + y);
          break;
        case T.GARDEN:
          gardenTile(ctx, ox, oy, v);
          break;
        case T.SAND:
          sandTile(ctx, ox, oy, v);
          break;
        case T.BRIDGE: {
          rect(ctx, PAL.water[0], ox, oy, TS, TS);
          bridgeTile(ctx, ox, oy, y === 21, v);
          break;
        }
        default:
          grassTile(ctx, ox, oy, v);
      }
    }
  }
  // ragged path edges
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (t[idx(x, y)] !== T.PATH) continue;
      const ox = x * TS;
      const oy = y * TS;
      const r = new Rng(x * 131 + y * 17 + seed);
      const sides: [number, number, number][] = [[0, -1, 0], [0, 1, 1], [-1, 0, 2], [1, 0, 3]];
      for (const [dx, dy, s] of sides) {
        if (isPathy(x + dx, y + dy)) continue;
        const nk = t[idx(x + dx, y + dy)];
        if (nk === T.WATER) continue;
        for (let i = 0; i < TS; i++) {
          const len = r.int(3) + (r.chance(0.3) ? 1 : 0);
          for (let j = 0; j < len; j++) {
            const col = j === len - 1 && r.chance(0.5) ? PAL.grass[1] : PAL.grass[0];
            if (s === 0) dot(ctx, col, ox + i, oy + j);
            else if (s === 1) dot(ctx, col, ox + i, oy + 15 - j);
            else if (s === 2) dot(ctx, col, ox + j, oy + i);
            else dot(ctx, col, ox + 15 - j, oy + i);
          }
        }
        // soft dark edge
        if (s === 0) rect(ctx, 'rgba(90,60,30,0.25)', ox, oy + 3, TS, 1);
        if (s === 1) rect(ctx, 'rgba(90,60,30,0.25)', ox, oy + 12, TS, 1);
        if (s === 2) rect(ctx, 'rgba(90,60,30,0.25)', ox + 3, oy, 1, TS);
        if (s === 3) rect(ctx, 'rgba(90,60,30,0.25)', ox + 12, oy, 1, TS);
      }
    }
  }
  // shoreline on land beside water
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = t[idx(x, y)];
      if (k === T.WATER || k === T.BRIDGE) continue;
      const ox = x * TS;
      const oy = y * TS;
      const sides: [number, number, number][] = [[0, -1, 0], [0, 1, 1], [-1, 0, 2], [1, 0, 3]];
      for (const [dx, dy, s] of sides) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || t[idx(nx, ny)] !== T.WATER) continue;
        const wet = 'rgba(40,70,100,0.35)';
        const foam = 'rgba(230,245,255,0.55)';
        if (s === 2) { rect(ctx, wet, ox + 12, oy, 4, TS); rect(ctx, foam, ox + 15, oy, 1, TS); }
        if (s === 3) { rect(ctx, wet, ox, oy, 4, TS); rect(ctx, foam, ox, oy, 1, TS); }
        if (s === 0) { rect(ctx, wet, ox, oy + 12, TS, 4); }
        if (s === 1) { rect(ctx, wet, ox, oy, TS, 4); }
      }
    }
  }
  // ground decals: flowers, pebbles, mushrooms
  const r = new Rng(seed + 55);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (t[idx(x, y)] !== T.GRASS || world.blocked[idx(x, y)]) continue;
      const hh = hash2(x, y, seed + 99);
      const ox = x * TS;
      const oy = y * TS;
      if (hh < 0.14) {
        const cols = ['#f4d35e', '#ee6c8b', '#f2f2f2', '#9b72e0', '#ff9a4d'];
        const c = cols[r.int(cols.length)];
        const n = 1 + r.int(3);
        for (let i = 0; i < n; i++) {
          const fx = ox + 2 + r.int(12);
          const fy = oy + 3 + r.int(11);
          dot(ctx, '#3f7a33', fx, fy + 1);
          dot(ctx, c, fx, fy);
          if (r.chance(0.4)) dot(ctx, '#ffffff', fx, fy - 1);
        }
      } else if (hh < 0.18) {
        const fx = ox + 3 + r.int(10);
        const fy = oy + 6 + r.int(8);
        rect(ctx, '#8d8a84', fx, fy, 3, 2);
        dot(ctx, '#b9b6ae', fx, fy);
      } else if (hh < 0.2) {
        const fx = ox + 3 + r.int(10);
        const fy = oy + 6 + r.int(8);
        rect(ctx, '#e8e0d0', fx, fy + 1, 1, 2);
        rect(ctx, '#d9473a', fx - 1, fy, 3, 1);
        dot(ctx, '#ffffff', fx, fy);
      }
    }
  }
  // soft contact shadows under trees and buildings
  ctx.fillStyle = 'rgba(15,35,25,0.28)';
  for (const p of world.props) {
    if (p.kind === 'tree') {
      ctx.beginPath();
      ctx.ellipse(p.x * TS + 9, p.y * TS + 14, p.v === 1 ? 6 : 8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const b of world.buildings) {
    ctx.fillStyle = 'rgba(15,30,25,0.30)';
    ctx.fillRect(b.x * TS - 1, (b.y + b.h) * TS - 2, b.w * TS + 6, 6);
    ctx.fillRect(b.x * TS + b.w * TS, b.y * TS + 8, 4, b.h * TS - 6);
  }
  return canvas;
}

// ---------------------------------------------------------------- prop sprites
export interface Sprite {
  c: HTMLCanvasElement;
  /** anchor in sprite px (bottom-centre) */
  ax: number;
  ay: number;
}

function blob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, cols: [string, string, string, string], r: Rng) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (d > 1) continue;
      const light = -(x / rx) * 0.5 - (y / ry) * 0.7 + (r.next() - 0.5) * 0.5;
      let c = cols[1];
      if (light > 0.55) c = cols[3];
      else if (light > 0.15) c = cols[0];
      else if (light < -0.5) c = cols[2];
      dot(ctx, c, cx + x, cy + y);
    }
  }
}

export function makeTree(kind: number, variant: number): Sprite {
  const r = new Rng(kind * 100 + variant * 13 + 5);
  if (kind === 1) {
    // pine
    const [c, ctx] = mkCanvas(20, 32);
    rect(ctx, '#5a3a22', 8, 26, 4, 5);
    rect(ctx, '#7a5230', 8, 26, 1, 5);
    const layers = [[4, 10, 16], [3, 7, 12], [2, 5, 9], [1, 3, 6]];
    const greens = ['#2f6b3f', '#255a34', '#3d8450', '#4f9a60'];
    let y = 25;
    for (const [rowW] of layers.map((l) => [l[0]])) void rowW;
    const widths = [18, 14, 10, 6];
    widths.forEach((w, i) => {
      const top = y - 8;
      for (let yy = 0; yy < 9; yy++) {
        const half = Math.round((w / 2) * ((yy + 1) / 9));
        for (let xx = -half; xx <= half; xx++) {
          const light = -xx / (w / 2) * 0.6 + (r.next() - 0.5) * 0.5 - yy / 14;
          dot(ctx, light > 0.35 ? greens[3] : light > 0 ? greens[2] : light < -0.4 ? greens[1] : greens[0], 10 + xx, top + yy);
        }
      }
      y -= 6;
      void i;
    });
    outline(c);
    return { c, ax: 10, ay: 31 };
  }
  if (kind === 2) {
    // birch
    const [c, ctx] = mkCanvas(22, 30);
    rect(ctx, '#e8e4da', 9, 16, 3, 13);
    for (let i = 0; i < 4; i++) rect(ctx, '#3a3530', 9 + (i % 2), 18 + i * 3, 2, 1);
    blob(ctx, 11, 10, 9, 9, ['#8fd06a', '#79bb55', '#5fa045', '#b4e68c'], r);
    blob(ctx, 6, 13, 5, 5, ['#8fd06a', '#79bb55', '#5fa045', '#b4e68c'], r);
    blob(ctx, 16, 13, 5, 5, ['#8fd06a', '#79bb55', '#5fa045', '#b4e68c'], r);
    outline(c);
    return { c, ax: 11, ay: 29 };
  }
  // oak
  const [c, ctx] = mkCanvas(26, 32);
  rect(ctx, '#5e3d22', 11, 20, 5, 11);
  rect(ctx, '#7d5530', 11, 20, 2, 11);
  rect(ctx, '#4a2f1a', 9, 29, 9, 2);
  const cols: [string, string, string, string] = ['#4f9a47', '#3f8a3c', '#2f6e32', '#6bb85a'];
  blob(ctx, 13, 11, 11, 10, cols, r);
  blob(ctx, 7, 15, 6, 6, cols, r);
  blob(ctx, 19, 15, 6, 6, cols, r);
  for (let i = 0; i < 10; i++) dot(ctx, '#7fd068', 5 + r.int(16), 4 + r.int(10));
  outline(c);
  return { c, ax: 13, ay: 31 };
}

export function makeBush(variant: number): Sprite {
  const r = new Rng(variant * 31 + 7);
  const [c, ctx] = mkCanvas(16, 12);
  blob(ctx, 8, 6, 7, 5, ['#4f9a47', '#3f8a3c', '#2f6e32', '#6bb85a'], r);
  if (variant % 2) for (let i = 0; i < 4; i++) dot(ctx, '#d9473a', 3 + r.int(10), 3 + r.int(6));
  else for (let i = 0; i < 3; i++) dot(ctx, '#f6e27a', 3 + r.int(10), 3 + r.int(6));
  outline(c);
  return { c, ax: 8, ay: 11 };
}

export function makeRock(): Sprite {
  const [c, ctx] = mkCanvas(14, 10);
  rect(ctx, '#8b877f', 2, 3, 10, 6);
  rect(ctx, '#a7a399', 3, 2, 7, 3);
  rect(ctx, '#6c6860', 2, 7, 10, 2);
  dot(ctx, '#c9c5ba', 4, 3);
  outline(c);
  return { c, ax: 7, ay: 9 };
}

export function makeWell(): Sprite {
  const [c, ctx] = mkCanvas(20, 30);
  // base
  rect(ctx, PAL.stone[1], 3, 16, 14, 11);
  rect(ctx, PAL.stone[0], 3, 16, 14, 8);
  for (let y = 16; y < 27; y += 3) for (let x = 3 + ((y / 3) % 2) * 2; x < 17; x += 4) rect(ctx, PAL.stone[2], x, y, 3, 1);
  rect(ctx, PAL.stone[3], 3, 25, 14, 2);
  rect(ctx, '#1d3a5a', 5, 17, 10, 4);
  rect(ctx, '#3a80c2', 6, 18, 8, 2);
  // posts + roof
  rect(ctx, PAL.wood[1], 4, 5, 2, 14);
  rect(ctx, PAL.wood[1], 14, 5, 2, 14);
  rect(ctx, PAL.wood[2], 4, 5, 1, 14);
  rect(ctx, '#b5473a', 1, 3, 18, 3);
  rect(ctx, '#d36a54', 3, 1, 14, 3);
  rect(ctx, '#8f3328', 1, 6, 18, 1);
  rect(ctx, '#d36a54', 6, 0, 8, 2);
  // rope + bucket
  rect(ctx, '#c9b27a', 10, 7, 1, 9);
  rect(ctx, PAL.wood[0], 8, 14, 5, 4);
  rect(ctx, PAL.wood[3], 8, 14, 5, 1);
  outline(c);
  return { c, ax: 10, ay: 29 };
}

export function makeBench(dir: number): Sprite {
  const [c, ctx] = mkCanvas(18, 12);
  if (dir === 0 || dir === 3) {
    rect(ctx, PAL.wood[1], 1, 6, 16, 4);
    rect(ctx, PAL.wood[2], 1, 6, 16, 2);
    rect(ctx, PAL.wood[3], 1, 6, 16, 1);
    rect(ctx, PAL.wood[1], 2, 9, 2, 2);
    rect(ctx, PAL.wood[1], 14, 9, 2, 2);
    if (dir === 3) rect(ctx, PAL.wood[0], 1, 3, 16, 3);
  } else {
    // seen from the end: seat, legs and a tall backrest on the far side
    const bx = dir === 1 ? 11 : 3;
    rect(ctx, PAL.wood[1], 4, 9, 2, 3);
    rect(ctx, PAL.wood[1], 12, 9, 2, 3);
    rect(ctx, PAL.wood[2], 3, 6, 12, 3);
    rect(ctx, PAL.wood[3], 3, 6, 12, 1);
    rect(ctx, PAL.wood[1], 3, 8, 12, 1);
    rect(ctx, PAL.wood[0], bx, 0, 4, 7);
    rect(ctx, PAL.wood[2], bx, 0, 1, 7);
    rect(ctx, PAL.wood[3], bx, 0, 4, 1);
  }
  outline(c);
  return { c, ax: 9, ay: 11 };
}

export function makeBarrel(): Sprite {
  const [c, ctx] = mkCanvas(12, 14);
  rect(ctx, PAL.wood[0], 2, 2, 8, 10);
  rect(ctx, PAL.wood[2], 3, 2, 3, 10);
  rect(ctx, '#4a4a52', 2, 4, 8, 1);
  rect(ctx, '#4a4a52', 2, 9, 8, 1);
  rect(ctx, PAL.wood[3], 3, 1, 6, 1);
  outline(c);
  return { c, ax: 6, ay: 13 };
}

export function makeCrate(): Sprite {
  const [c, ctx] = mkCanvas(14, 13);
  rect(ctx, PAL.wood[2], 2, 3, 10, 9);
  rect(ctx, PAL.wood[1], 2, 3, 10, 1);
  rect(ctx, PAL.wood[1], 2, 11, 10, 1);
  rect(ctx, PAL.wood[1], 2, 3, 1, 9);
  rect(ctx, PAL.wood[1], 11, 3, 1, 9);
  rect(ctx, PAL.wood[0], 3, 7, 8, 1);
  dot(ctx, '#d9473a', 5, 2);
  dot(ctx, '#e87b3a', 7, 2);
  dot(ctx, '#d9473a', 9, 2);
  outline(c);
  return { c, ax: 7, ay: 12 };
}

export function makeTorch(): Sprite {
  const [c, ctx] = mkCanvas(10, 24);
  rect(ctx, PAL.wood[1], 4, 8, 2, 15);
  rect(ctx, PAL.wood[2], 4, 8, 1, 15);
  rect(ctx, '#4a4a52', 3, 7, 4, 3);
  rect(ctx, '#2f2f36', 3, 7, 4, 1);
  rect(ctx, '#4a4a52', 3, 22, 4, 2);
  outline(c);
  return { c, ax: 5, ay: 23 };
}

export function makeAnvil(): Sprite {
  const [c, ctx] = mkCanvas(16, 14);
  rect(ctx, PAL.wood[1], 4, 8, 8, 5);
  rect(ctx, PAL.wood[2], 4, 8, 3, 5);
  rect(ctx, '#4a4d57', 2, 4, 12, 4);
  rect(ctx, '#6b6f7c', 2, 4, 12, 1);
  rect(ctx, '#33353d', 5, 7, 6, 2);
  rect(ctx, '#4a4d57', 0, 5, 3, 2);
  outline(c);
  return { c, ax: 8, ay: 13 };
}

export function makeWoodpile(): Sprite {
  const [c, ctx] = mkCanvas(18, 14);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) {
      const x = 1 + i * 4 + (row === 2 ? 2 : 0);
      const y = 9 - row * 3;
      rect(ctx, PAL.wood[0], x, y, 4, 3);
      rect(ctx, '#d7b27a', x + 1, y + 1, 2, 1);
      rect(ctx, PAL.wood[1], x, y + 2, 4, 1);
    }
  }
  outline(c);
  return { c, ax: 9, ay: 13 };
}

export function makeHaystack(): Sprite {
  const [c, ctx] = mkCanvas(18, 18);
  for (let y = 0; y < 14; y++) {
    const half = 3 + Math.round(y * 0.55);
    for (let x = -half; x <= half; x++) {
      const l = -x / half + (y % 3 === 0 ? 0.2 : 0);
      dot(ctx, l > 0.4 ? '#f1d56e' : l > -0.2 ? '#e0bf4a' : '#c4a238', 9 + x, 3 + y);
    }
  }
  rect(ctx, '#a98a2c', 4, 16, 10, 1);
  outline(c);
  return { c, ax: 9, ay: 17 };
}

export function makeScarecrow(): Sprite {
  const [c, ctx] = mkCanvas(20, 26);
  rect(ctx, PAL.wood[1], 9, 8, 2, 16);
  rect(ctx, PAL.wood[1], 3, 11, 14, 2);
  rect(ctx, '#a8432f', 7, 10, 6, 6);
  rect(ctx, '#7a2f22', 7, 14, 6, 2);
  rect(ctx, '#e0bf4a', 2, 11, 2, 3);
  rect(ctx, '#e0bf4a', 16, 11, 2, 3);
  rect(ctx, '#e8d9a0', 8, 5, 4, 4);
  dot(ctx, '#222', 9, 6);
  dot(ctx, '#222', 11, 6);
  rect(ctx, '#6b4a2b', 6, 4, 8, 1);
  rect(ctx, '#6b4a2b', 8, 1, 4, 3);
  outline(c);
  return { c, ax: 10, ay: 24 };
}

export function makeBoat(): Sprite {
  const [c, ctx] = mkCanvas(26, 14);
  rect(ctx, PAL.wood[0], 3, 6, 20, 5);
  rect(ctx, PAL.wood[2], 3, 6, 20, 1);
  rect(ctx, PAL.wood[1], 5, 10, 16, 2);
  rect(ctx, PAL.wood[0], 1, 4, 3, 3);
  rect(ctx, PAL.wood[0], 22, 4, 3, 3);
  rect(ctx, PAL.wood[3], 8, 7, 10, 1);
  rect(ctx, '#c9b27a', 12, 2, 1, 6);
  outline(c);
  return { c, ax: 13, ay: 12 };
}

export function makeDock(): Sprite {
  const [c, ctx] = mkCanvas(16, 16);
  rect(ctx, PAL.wood[0], 0, 4, 16, 8);
  for (let x = 0; x < 16; x += 4) {
    rect(ctx, PAL.wood[2], x, 4, 1, 8);
    rect(ctx, PAL.wood[1], x + 3, 4, 1, 8);
  }
  rect(ctx, PAL.wood[1], 0, 11, 16, 1);
  rect(ctx, PAL.wood[1], 2, 12, 2, 4);
  rect(ctx, PAL.wood[1], 12, 12, 2, 4);
  return { c, ax: 8, ay: 12 };
}

export function makeSign(): Sprite {
  const [c, ctx] = mkCanvas(16, 20);
  rect(ctx, PAL.wood[1], 7, 6, 2, 13);
  rect(ctx, PAL.wood[2], 2, 3, 12, 6);
  rect(ctx, PAL.wood[3], 2, 3, 12, 1);
  rect(ctx, PAL.wood[1], 2, 8, 12, 1);
  rect(ctx, '#3a2a1c', 4, 5, 8, 1);
  rect(ctx, '#3a2a1c', 4, 7, 5, 1);
  outline(c);
  return { c, ax: 8, ay: 19 };
}

const STALL_COLS = ['#d9473a', '#3a7ac8', '#4a9a4a', '#e0a23a', '#9a4ac8', '#d9d9d9'];
export function makeStall(v: number): Sprite {
  const [c, ctx] = mkCanvas(20, 30);
  const col = STALL_COLS[v % STALL_COLS.length];
  rect(ctx, PAL.wood[1], 2, 8, 2, 20);
  rect(ctx, PAL.wood[1], 16, 8, 2, 20);
  // table
  rect(ctx, PAL.wood[2], 1, 18, 18, 6);
  rect(ctx, PAL.wood[3], 1, 18, 18, 1);
  rect(ctx, PAL.wood[1], 1, 23, 18, 2);
  // goods
  const goods = [['#d9473a', '#e87b3a', '#f4d35e'], ['#c9a05a', '#e8c88a', '#a8743f'], ['#9ad0e8', '#d9d9d9', '#6cb2e6']][v % 3];
  goods.forEach((g, i) => rect(ctx, g, 3 + i * 5, 15, 4, 3));
  // awning
  for (let i = 0; i < 6; i++) {
    rect(ctx, i % 2 ? '#f2eee2' : col, 0 + i * 3 + 1, 3, 3, 6);
  }
  rect(ctx, 'rgba(0,0,0,0.25)', 1, 8, 18, 1);
  for (let i = 0; i < 6; i++) rect(ctx, i % 2 ? '#f2eee2' : col, 1 + i * 3, 9, 3, 2);
  outline(c);
  return { c, ax: 10, ay: 28 };
}

export function makeCart(): Sprite {
  const [c, ctx] = mkCanvas(34, 28);
  rect(ctx, PAL.wood[0], 3, 14, 26, 6);
  rect(ctx, PAL.wood[2], 3, 14, 26, 1);
  rect(ctx, PAL.wood[1], 3, 19, 26, 1);
  // canopy
  for (let i = 0; i < 8; i++) rect(ctx, i % 2 ? '#f2eee2' : '#c0392b', 3 + i * 3, 4, 3, 10);
  rect(ctx, '#8f2a20', 3, 13, 24, 1);
  rect(ctx, PAL.wood[1], 3, 3, 24, 1);
  // goods
  rect(ctx, '#d9a23a', 28, 12, 4, 4);
  rect(ctx, '#9a4ac8', 30, 15, 3, 3);
  // wheels
  for (const wx of [8, 22]) {
    rect(ctx, '#3a2a1c', wx - 1, 17, 8, 8);
    rect(ctx, PAL.wood[2], wx, 18, 6, 6);
    rect(ctx, '#3a2a1c', wx + 2, 18, 2, 6);
    rect(ctx, '#3a2a1c', wx, 20, 6, 2);
  }
  // shaft
  rect(ctx, PAL.wood[1], 29, 20, 5, 1);
  outline(c);
  return { c, ax: 17, ay: 26 };
}

/** fence piece with connection mask: 1=left 2=right 4=up 8=down */
export function makeFence(mask: number): Sprite {
  const [c, ctx] = mkCanvas(16, 18);
  const post = (x: number, y: number) => {
    rect(ctx, PAL.wood[1], x, y, 3, 9);
    rect(ctx, PAL.wood[2], x, y, 1, 9);
    rect(ctx, PAL.wood[3], x, y, 3, 1);
  };
  const cx = 6;
  if (mask & 1) {
    rect(ctx, PAL.wood[2], 0, 8, 7, 2);
    rect(ctx, PAL.wood[2], 0, 12, 7, 2);
    rect(ctx, PAL.wood[1], 0, 10, 7, 1);
    rect(ctx, PAL.wood[1], 0, 14, 7, 1);
  }
  if (mask & 2) {
    rect(ctx, PAL.wood[2], 9, 8, 7, 2);
    rect(ctx, PAL.wood[2], 9, 12, 7, 2);
    rect(ctx, PAL.wood[1], 9, 10, 7, 1);
    rect(ctx, PAL.wood[1], 9, 14, 7, 1);
  }
  if (mask & 8) {
    rect(ctx, PAL.wood[2], cx + 1, 12, 1, 6);
    rect(ctx, PAL.wood[1], cx + 2, 12, 1, 6);
  }
  if (mask & 4) {
    rect(ctx, PAL.wood[2], cx + 1, 3, 1, 8);
    rect(ctx, PAL.wood[1], cx + 2, 3, 1, 8);
  }
  post(cx, 6);
  outline(c);
  return { c, ax: 8, ay: 16 };
}

export function makeTool(id: string): HTMLCanvasElement | null {
  const [c, ctx] = mkCanvas(16, 16);
  const st = PAL.wood[1];
  switch (id) {
    case 'hoe':
      rect(ctx, st, 7, 2, 1, 12);
      rect(ctx, '#8a8f99', 4, 2, 5, 2);
      break;
    case 'hammer':
      rect(ctx, st, 7, 5, 1, 9);
      rect(ctx, '#6b6f7c', 4, 2, 7, 4);
      rect(ctx, '#9ca1ad', 4, 2, 7, 1);
      break;
    case 'axe':
      rect(ctx, st, 7, 3, 1, 11);
      rect(ctx, '#9ca1ad', 8, 2, 4, 5);
      rect(ctx, '#d0d4de', 11, 2, 1, 5);
      rect(ctx, '#6b6f7c', 8, 6, 3, 1);
      break;
    case 'rod':
      rect(ctx, st, 7, 0, 1, 13);
      rect(ctx, '#e8e8e8', 8, 0, 4, 1);
      rect(ctx, '#e8e8e8', 12, 0, 1, 7);
      dot(ctx, '#d9473a', 12, 7);
      break;
    case 'spear':
      rect(ctx, st, 7, 3, 1, 12);
      rect(ctx, '#d0d4de', 6, 0, 3, 4);
      rect(ctx, '#ffffff', 7, 0, 1, 2);
      break;
    case 'sword':
      rect(ctx, '#d9dde8', 7, 0, 2, 10);
      rect(ctx, '#ffffff', 7, 0, 1, 9);
      rect(ctx, '#e0bf4a', 4, 10, 8, 2);
      rect(ctx, PAL.wood[1], 7, 12, 2, 3);
      break;
    case 'pick':
      rect(ctx, st, 7, 3, 1, 11);
      rect(ctx, '#8a8f99', 2, 2, 12, 2);
      rect(ctx, '#c9ced8', 2, 2, 12, 1);
      rect(ctx, '#6b6f7c', 2, 3, 2, 2);
      rect(ctx, '#6b6f7c', 12, 3, 2, 2);
      break;
    case 'wand':
      rect(ctx, '#5a6aa0', 7, 4, 1, 10);
      rect(ctx, '#7fd0ff', 6, 1, 3, 3);
      rect(ctx, '#ffffff', 7, 1, 1, 1);
      dot(ctx, '#bfe9ff', 5, 2);
      dot(ctx, '#bfe9ff', 9, 3);
      break;
    case 'cross':
      rect(ctx, '#e0bf4a', 7, 1, 2, 13);
      rect(ctx, '#e0bf4a', 4, 4, 8, 2);
      rect(ctx, '#fff4b0', 7, 1, 1, 13);
      break;
    case 'cane':
      rect(ctx, st, 7, 5, 1, 9);
      rect(ctx, st, 5, 4, 3, 1);
      break;
    case 'staff':
      rect(ctx, '#6a4a8a', 7, 2, 1, 12);
      rect(ctx, '#b36be0', 6, 0, 3, 3);
      dot(ctx, '#ffffff', 7, 0);
      break;
    case 'bow':
      rect(ctx, '#7a5230', 5, 1, 1, 2);
      rect(ctx, '#7a5230', 4, 3, 1, 8);
      rect(ctx, '#7a5230', 5, 11, 1, 2);
      rect(ctx, '#e8e8e8', 6, 2, 1, 10);
      break;
    case 'lute':
      rect(ctx, '#a8743f', 4, 7, 6, 6);
      rect(ctx, '#6b4325', 6, 9, 2, 2);
      rect(ctx, PAL.wood[1], 9, 3, 1, 5);
      rect(ctx, PAL.wood[1], 8, 2, 3, 2);
      rect(ctx, '#c79356', 4, 7, 6, 1);
      break;
    case 'mug':
      rect(ctx, '#d9a23a', 5, 6, 5, 6);
      rect(ctx, '#f8f4e0', 5, 6, 5, 2);
      rect(ctx, '#d9a23a', 10, 7, 2, 3);
      rect(ctx, '#a8741f', 5, 11, 5, 1);
      break;
    case 'tray':
      rect(ctx, '#a8743f', 3, 9, 10, 2);
      rect(ctx, '#e0a85a', 4, 6, 3, 3);
      rect(ctx, '#e8b86a', 8, 7, 4, 2);
      rect(ctx, '#f4d9a0', 5, 6, 1, 1);
      break;
    case 'bag':
      rect(ctx, '#8a6a3a', 4, 6, 8, 7);
      rect(ctx, '#6b4a22', 5, 4, 6, 2);
      rect(ctx, '#e0bf4a', 7, 8, 2, 2);
      break;
    default:
      return null;
  }
  outline(c);
  return c;
}

export function makeDummy(): Sprite {
  const [c, ctx] = mkCanvas(18, 26);
  rect(ctx, PAL.wood[1], 8, 8, 2, 17);
  rect(ctx, PAL.wood[1], 3, 10, 12, 2);
  rect(ctx, '#c9a05a', 6, 3, 6, 6);
  rect(ctx, '#a8803a', 6, 8, 6, 1);
  rect(ctx, '#a8432f', 6, 11, 6, 7);
  rect(ctx, '#e0bf4a', 2, 10, 2, 3);
  rect(ctx, '#e0bf4a', 14, 10, 2, 3);
  dot(ctx, '#333', 8, 5);
  dot(ctx, '#333', 10, 5);
  rect(ctx, '#7a2f22', 7, 14, 4, 1);
  rect(ctx, '#9ca1ad', 1, 14, 3, 1);
  outline(c);
  return { c, ax: 9, ay: 25 };
}

export function makeTarget(): Sprite {
  const [c, ctx] = mkCanvas(20, 26);
  rect(ctx, PAL.wood[1], 4, 14, 2, 11);
  rect(ctx, PAL.wood[1], 14, 14, 2, 11);
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath(); ctx.arc(10, 9, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9473a';
  ctx.beginPath(); ctx.arc(10, 9, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath(); ctx.arc(10, 9, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9473a';
  ctx.beginPath(); ctx.arc(10, 9, 2, 0, Math.PI * 2); ctx.fill();
  rect(ctx, '#7a5230', 9, 6, 1, 5);
  rect(ctx, '#e8e8e8', 8, 5, 3, 1);
  outline(c);
  return { c, ax: 10, ay: 25 };
}

export function makeCauldron(): Sprite {
  const [c, ctx] = mkCanvas(22, 22);
  rect(ctx, '#3a3a44', 4, 8, 14, 10);
  rect(ctx, '#55555f', 3, 6, 16, 3);
  rect(ctx, '#7be0a0', 5, 6, 12, 2);
  rect(ctx, '#2a2a32', 5, 16, 12, 2);
  rect(ctx, '#2a2a32', 4, 18, 3, 3);
  rect(ctx, '#2a2a32', 15, 18, 3, 3);
  dot(ctx, '#d6ffe6', 8, 5);
  dot(ctx, '#d6ffe6', 13, 4);
  rect(ctx, '#7a5230', 2, 19, 18, 2);
  outline(c);
  return { c, ax: 11, ay: 20 };
}

export function makeRing(): Sprite {
  const [c, ctx] = mkCanvas(34, 20);
  const caps: [number, number, string][] = [[4, 8, '#d9473a'], [10, 4, '#e8e4d8'], [18, 3, '#d9473a'], [25, 5, '#e8e4d8'], [29, 10, '#d9473a'], [23, 15, '#e8e4d8'], [14, 16, '#d9473a'], [7, 14, '#e8e4d8']];
  for (const [x, y, col] of caps) {
    rect(ctx, '#d8d2c0', x + 1, y + 2, 1, 2);
    rect(ctx, col, x, y, 3, 2);
    dot(ctx, '#ffffff', x + 1, y);
  }
  return { c, ax: 17, ay: 10 };
}

export function makePicnic(): Sprite {
  const [c, ctx] = mkCanvas(34, 22);
  rect(ctx, '#c0392b', 3, 5, 28, 14);
  for (let x = 3; x < 31; x += 4) for (let y = 5; y < 19; y += 4) {
    rect(ctx, '#f2eee2', x, y, 2, 2);
    rect(ctx, '#f2eee2', x + 2, y + 2, 2, 2);
  }
  rect(ctx, '#7a5230', 9, 8, 7, 4);
  rect(ctx, '#e0a23a', 10, 7, 5, 2);
  rect(ctx, '#f2eee2', 20, 10, 5, 3);
  rect(ctx, '#d9473a', 22, 9, 2, 2);
  outline(c);
  return { c, ax: 17, ay: 20 };
}

export function makeOre(): Sprite {
  const [c, ctx] = mkCanvas(20, 18);
  rect(ctx, '#6c6860', 2, 6, 16, 10);
  rect(ctx, '#8b877f', 4, 3, 11, 7);
  rect(ctx, '#a7a399', 6, 2, 6, 3);
  rect(ctx, '#55525a', 2, 13, 16, 3);
  for (const [x, y, col] of [[5, 7, '#7fd0ff'], [10, 5, '#ffd24a'], [13, 10, '#7fd0ff'], [7, 11, '#ffd24a']] as const) {
    rect(ctx, col, x, y, 2, 2);
    dot(ctx, '#ffffff', x, y);
  }
  outline(c);
  return { c, ax: 10, ay: 17 };
}
