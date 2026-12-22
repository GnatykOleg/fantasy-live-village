import { Rng } from '../sim/rng';
import type { Building } from '../sim/world';
import { PAL, dot, mkCanvas, outline, rect, type Ctx } from './pixel';

export interface Rc {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface BuildingSprite {
  c: HTMLCanvasElement;
  /** sprite height above the footprint bottom */
  sh: number;
  windows: Rc[];
  chimneys: { x: number; y: number }[];
  hub?: { x: number; y: number };
  forge?: Rc;
  roofRect: Rc;
  lit: string;
}

const ROOFS = [
  ['#b5473a', '#933427', '#d46a55', '#6e2519'],
  ['#b58a46', '#8f6a30', '#d6b068', '#6b4d22'],
  ['#4f6f9e', '#3a5580', '#7192c2', '#2a3f63'],
  ['#5f8a4e', '#476a3b', '#82ab6c', '#35502c'],
  ['#5d5d70', '#45455a', '#7a7a90', '#33334a'],
  ['#d9803a', '#b3622a', '#eba05a', '#8a4a1f'],
];
const SHUTTERS = ['#3f7a8a', '#a8432f', '#4a8a4a', '#7a4a9a', '#c9892f'];

function roof(ctx: Ctx, x0: number, x1: number, top: number, bottom: number, inset: number, pal: string[], seed: number) {
  const r = new Rng(seed);
  for (let y = top; y < bottom; y++) {
    const t = (y - top) / Math.max(1, bottom - top - 1);
    const l = Math.round(x0 + inset * (1 - t));
    const rr = Math.round(x1 - inset * (1 - t));
    const row = Math.floor((y - top) / 3);
    const sub = (y - top) % 3;
    for (let x = l; x < rr; x++) {
      const off = row % 2 ? 2 : 0;
      const bx = (x + off) % 5;
      let c = pal[0];
      if (sub === 2) c = pal[1];
      else if (sub === 0 && bx !== 4) c = pal[2];
      if (bx === 4) c = pal[1];
      if (sub === 1 && r.chance(0.04)) c = pal[2];
      dot(ctx, c, x, y);
    }
    dot(ctx, pal[3], l, y);
    dot(ctx, pal[3], rr - 1, y);
  }
  // ridge cap
  rect(ctx, pal[2], x0 + inset, top, x1 - x0 - inset * 2, 1);
  rect(ctx, pal[3], x0 + inset, top - 1, x1 - x0 - inset * 2, 1);
  // eave shadow
  rect(ctx, pal[3], x0, bottom - 1, x1 - x0, 1);
}

function win(ctx: Ctx, x: number, y: number, w: number, h: number, shutter: string | null, box: boolean, arch = false): Rc {
  rect(ctx, '#5a3b22', x - 1, y - 1, w + 2, h + 2);
  rect(ctx, '#2c3d58', x, y, w, h);
  rect(ctx, '#3e5578', x, y, w, 2);
  rect(ctx, '#5a3b22', x + (w >> 1), y, 1, h);
  rect(ctx, '#5a3b22', x, y + (h >> 1), w, 1);
  rect(ctx, '#d8c9a8', x - 2, y + h + 1, w + 4, 1);
  if (shutter) {
    rect(ctx, shutter, x - 3, y - 1, 2, h + 2);
    rect(ctx, shutter, x + w + 1, y - 1, 2, h + 2);
  }
  if (box) {
    rect(ctx, PAL.wood[0], x - 1, y + h + 2, w + 2, 2);
    for (let i = 0; i < w; i += 2) dot(ctx, ['#e8607a', '#f4d35e', '#ffffff'][(i >> 1) % 3], x + i, y + h + 1);
  }
  void arch;
  return { x, y, w, h };
}

function door(ctx: Ctx, x: number, y: number, w: number, h: number, col = PAL.wood[0], arch = false) {
  rect(ctx, '#3a2a1c', x - 1, y - 1, w + 2, h + 1);
  rect(ctx, col, x, y, w, h);
  rect(ctx, PAL.wood[2], x, y, 1, h);
  for (let i = 3; i < w - 1; i += 3) rect(ctx, PAL.wood[1], x + i, y, 1, h);
  dot(ctx, '#e0bf4a', x + w - 3, y + (h >> 1));
  if (arch) {
    rect(ctx, '#3a2a1c', x - 1, y - 2, w + 2, 2);
    dot(ctx, 'rgba(0,0,0,0)', x - 1, y - 2);
  }
  rect(ctx, '#7a7a72', x - 2, y + h, w + 4, 1);
}

function wallPlaster(ctx: Ctx, x0: number, y0: number, w: number, h: number, seed: number) {
  const r = new Rng(seed);
  rect(ctx, PAL.plaster[0], x0, y0, w, h);
  for (let i = 0; i < w * h * 0.04; i++) dot(ctx, PAL.plaster[1], x0 + r.int(w), y0 + r.int(h));
  // timber frame
  rect(ctx, '#6b4a2b', x0, y0, w, 2);
  rect(ctx, '#7f5a36', x0, y0, w, 1);
  rect(ctx, '#6b4a2b', x0, y0, 2, h);
  rect(ctx, '#6b4a2b', x0 + w - 2, y0, 2, h);
  for (let x = x0 + 14; x < x0 + w - 6; x += 22) rect(ctx, '#6b4a2b', x, y0, 2, h);
  rect(ctx, PAL.stone[1], x0, y0 + h - 3, w, 3);
  for (let x = x0; x < x0 + w; x += 4) rect(ctx, PAL.stone[0], x, y0 + h - 3, 3, 2);
}

function wallStone(ctx: Ctx, x0: number, y0: number, w: number, h: number, seed: number) {
  const r = new Rng(seed);
  rect(ctx, PAL.stone[0], x0, y0, w, h);
  for (let y = y0; y < y0 + h; y += 4) {
    let x = x0 + (((y - y0) / 4) % 2 ? 3 : 0);
    while (x < x0 + w) {
      const bw = 6 + r.int(4);
      rect(ctx, PAL.stone[3], x, y + 3, Math.min(bw, x0 + w - x), 1);
      rect(ctx, PAL.stone[3], x + bw - 1, y, 1, 4);
      if (r.chance(0.4)) rect(ctx, PAL.stone[2], x + 1, y, Math.max(1, bw - 3), 1);
      x += bw;
    }
  }
  rect(ctx, PAL.stone[3], x0, y0, w, 1);
}

function wallLog(ctx: Ctx, x0: number, y0: number, w: number, h: number) {
  for (let y = y0; y < y0 + h; y += 4) {
    rect(ctx, PAL.wood[2], x0, y, w, 4);
    rect(ctx, PAL.wood[3], x0, y, w, 1);
    rect(ctx, PAL.wood[1], x0, y + 3, w, 1);
    for (let x = x0 + 5; x < x0 + w; x += 11) dot(ctx, PAL.wood[0], x, y + 1);
    rect(ctx, PAL.wood[1], x0, y, 2, 4);
    rect(ctx, PAL.wood[1], x0 + w - 2, y, 2, 4);
  }
}

function chimney(ctx: Ctx, x: number, y: number, h: number): { x: number; y: number } {
  rect(ctx, PAL.stone[1], x, y, 7, h);
  rect(ctx, PAL.stone[0], x, y, 3, h);
  for (let yy = y + 2; yy < y + h; yy += 3) rect(ctx, PAL.stone[3], x, yy, 7, 1);
  rect(ctx, PAL.stone[3], x - 1, y, 9, 2);
  rect(ctx, PAL.stone[2], x - 1, y, 9, 1);
  return { x: x + 3, y };
}

function house(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 16;
  const [c, ctx] = mkCanvas(SW, SH);
  const r = new Rng(b.id * 77 + 1);
  const pal = ROOFS[b.variant % 4 === 3 ? 3 : b.variant % 3 === 1 ? 1 : b.variant % 6 === 5 ? 5 : b.variant % 2 ? 2 : 0];
  const WH = 18;
  const wallTop = SH - WH;
  wallPlaster(ctx, 1, wallTop, SW - 2, WH, b.id);
  roof(ctx, 0, SW, 6, wallTop + 3, 12, pal, b.id + 3);
  const ch = chimney(ctx, SW - 22, 0, 14);
  const dx = (b.doorX - b.x) * 16;
  door(ctx, dx + 3, SH - 14, 10, 14, PAL.wood[0]);
  const sh = SHUTTERS[b.id % SHUTTERS.length];
  const windows: Rc[] = [];
  windows.push(win(ctx, 8, wallTop + 4, 8, 8, sh, true));
  if (SW >= 64) windows.push(win(ctx, SW - 32, wallTop + 4, 8, 8, sh, r.chance(0.6)));
  if (dx > 24) windows.push(win(ctx, 8 + 18, wallTop + 4, 8, 8, sh, true));
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 16, windows, chimneys: [ch], roofRect: { x: 0, y: 5, w: SW, h: wallTop - 2 }, lit: '#ffd27a' };
}

function tavern(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 18;
  const [c, ctx] = mkCanvas(SW, SH);
  const WH = 22;
  const wallTop = SH - WH;
  wallPlaster(ctx, 1, wallTop, SW - 2, WH, 5);
  const pal = ROOFS[0];
  roof(ctx, 0, SW, 8, wallTop + 3, 18, pal, 11);
  const chs = [chimney(ctx, 14, 0, 18), chimney(ctx, SW - 26, 0, 18)];
  // dormers
  for (const x of [26, SW - 44]) {
    rect(ctx, PAL.plaster[0], x, 22, 16, 12);
    rect(ctx, PAL.plaster[1], x, 22, 16, 1);
    for (let i = 0; i < 9; i++) rect(ctx, pal[0], x - 1 + i, 22 - i * 0 - (i < 8 ? 8 - Math.abs(i - 4) * 2 : 0) + 0, 1, 1);
    rect(ctx, pal[1], x - 1, 17, 18, 5);
    rect(ctx, pal[2], x, 17, 16, 1);
    rect(ctx, '#2c3d58', x + 4, 25, 8, 7);
    rect(ctx, '#5a3b22', x + 8, 25, 1, 7);
  }
  const dx = (b.doorX - b.x) * 16;
  door(ctx, dx + 2, SH - 17, 12, 17, '#5a3b22', true);
  rect(ctx, PAL.wood[1], dx - 6, SH - 17, 2, 17);
  const windows: Rc[] = [];
  const sh = '#a8432f';
  windows.push(win(ctx, 12, wallTop + 6, 10, 9, sh, true));
  windows.push(win(ctx, 32, wallTop + 6, 10, 9, sh, false));
  windows.push(win(ctx, SW - 44, wallTop + 6, 10, 9, sh, false));
  windows.push(win(ctx, SW - 24, wallTop + 6, 10, 9, sh, true));
  // hanging sign
  rect(ctx, '#3a2a1c', dx + 20, wallTop + 2, 12, 1);
  rect(ctx, '#3a2a1c', dx + 20, wallTop + 2, 1, 4);
  rect(ctx, PAL.wood[2], dx + 22, wallTop + 6, 11, 9);
  rect(ctx, PAL.wood[1], dx + 22, wallTop + 6, 11, 1);
  rect(ctx, '#e0a23a', dx + 25, wallTop + 8, 4, 5);
  rect(ctx, '#f8f4e0', dx + 25, wallTop + 8, 4, 2);
  rect(ctx, '#e0a23a', dx + 29, wallTop + 9, 2, 3);
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 18, windows, chimneys: chs, roofRect: { x: 0, y: 6, w: SW, h: wallTop - 4 }, lit: '#ffc766' };
}

function smithy(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 16;
  const [c, ctx] = mkCanvas(SW, SH);
  const WH = 18;
  const wallTop = SH - WH;
  wallStone(ctx, 1, wallTop, SW - 2, WH, 8);
  roof(ctx, 0, SW, 6, wallTop + 3, 10, ROOFS[4], 21);
  const ch = chimney(ctx, SW - 24, 0, 20);
  const dx = (b.doorX - b.x) * 16;
  door(ctx, dx + 3, SH - 14, 10, 14, '#4a3a2a');
  // forge opening
  rect(ctx, '#2a2420', 44, SH - 17, 22, 16);
  rect(ctx, PAL.stone[3], 43, SH - 18, 24, 2);
  rect(ctx, '#ff7a1f', 47, SH - 12, 16, 9);
  rect(ctx, '#ffb347', 50, SH - 9, 10, 6);
  rect(ctx, '#fff1a8', 54, SH - 6, 3, 3);
  rect(ctx, '#3a3a40', 46, SH - 4, 18, 3);
  const forge: Rc = { x: 47, y: SH - 12, w: 16, h: 9 };
  const windows: Rc[] = [win(ctx, 8, wallTop + 4, 7, 7, null, false)];
  // horseshoe sign
  rect(ctx, '#9ca1ad', dx + 18, wallTop + 3, 1, 5);
  rect(ctx, '#9ca1ad', dx + 22, wallTop + 3, 1, 5);
  rect(ctx, '#9ca1ad', dx + 18, wallTop + 8, 5, 1);
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 16, windows, chimneys: [ch], forge, roofRect: { x: 0, y: 5, w: SW, h: wallTop - 2 }, lit: '#ffb060' };
}

function bakery(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 16;
  const [c, ctx] = mkCanvas(SW, SH);
  const WH = 18;
  const wallTop = SH - WH;
  wallPlaster(ctx, 1, wallTop, SW - 2, WH, 13);
  roof(ctx, 0, SW, 6, wallTop + 3, 11, ROOFS[5], 31);
  const ch = chimney(ctx, 14, 0, 14);
  const dx = (b.doorX - b.x) * 16;
  door(ctx, dx + 3, SH - 14, 10, 14, '#7a4a2a');
  const windows: Rc[] = [];
  for (const x of [7, SW - 26]) {
    windows.push(win(ctx, x, wallTop + 4, 10, 8, null, false));
    // striped awning
    for (let i = 0; i < 7; i++) rect(ctx, i % 2 ? '#f8f4e0' : '#d9473a', x - 3 + i * 2, wallTop, 2, 3);
    for (let i = 0; i < 7; i++) rect(ctx, i % 2 ? '#f8f4e0' : '#d9473a', x - 3 + i * 2, wallTop + 3, 2, 1);
  }
  // bread sign
  rect(ctx, PAL.wood[1], dx + 20, wallTop + 3, 8, 7);
  rect(ctx, '#e0a85a', dx + 21, wallTop + 4, 6, 4);
  rect(ctx, '#f4d9a0', dx + 22, wallTop + 4, 3, 1);
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 16, windows, chimneys: [ch], roofRect: { x: 0, y: 5, w: SW, h: wallTop - 2 }, lit: '#ffd27a' };
}

function chapel(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 26;
  const [c, ctx] = mkCanvas(SW, SH);
  const WH = 20;
  const wallTop = SH - WH;
  wallStone(ctx, 1, wallTop, SW - 2, WH, 3);
  roof(ctx, 0, SW, 30, wallTop + 3, 10, ROOFS[2], 41);
  // tower
  const tx = SW / 2 - 12;
  wallStone(ctx, tx, 18, 24, SH - 18, 9);
  rect(ctx, PAL.stone[3], tx, 18, 24, 1);
  rect(ctx, PAL.stone[3], tx + 23, 18, 1, SH - 18);
  // spire
  for (let y = 0; y < 20; y++) {
    const half = Math.round(13 * (y / 19));
    rect(ctx, y % 4 === 3 ? ROOFS[2][1] : ROOFS[2][0], SW / 2 - half, 1 + y, half * 2, 1);
    dot(ctx, ROOFS[2][2], SW / 2 - half, 1 + y);
  }
  rect(ctx, '#e0bf4a', SW / 2 - 1, -1, 2, 5);
  rect(ctx, '#e0bf4a', SW / 2 - 3, 1, 6, 1);
  // bell opening
  rect(ctx, '#1d2230', SW / 2 - 4, 24, 8, 10);
  rect(ctx, '#e0bf4a', SW / 2 - 2, 27, 4, 4);
  rect(ctx, '#e0bf4a', SW / 2 - 1, 26, 2, 1);
  // door arch
  const dx = (b.doorX - b.x) * 16;
  door(ctx, dx + 2, SH - 15, 12, 15, '#6b4325', true);
  // round stained window
  const windows: Rc[] = [];
  const wx = SW / 2 - 4;
  rect(ctx, '#3a3a40', wx - 1, 40, 10, 10);
  rect(ctx, '#d9473a', wx, 41, 4, 4);
  rect(ctx, '#3a80c2', wx + 4, 41, 4, 4);
  rect(ctx, '#e0bf4a', wx, 45, 4, 4);
  rect(ctx, '#4a9a4a', wx + 4, 45, 4, 4);
  windows.push({ x: wx, y: 41, w: 8, h: 8 });
  for (const x of [10, SW - 20]) windows.push(win(ctx, x, wallTop + 4, 6, 10, null, false));
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 26, windows, chimneys: [], roofRect: { x: 0, y: 30, w: SW, h: wallTop - 28 }, lit: '#ffe29a' };
}

function market(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 14;
  const [c, ctx] = mkCanvas(SW, SH);
  const cols = ['#d9473a', '#3a7ac8', '#4a9a4a'];
  const n = 3;
  const sw = SW / n;
  for (let i = 0; i < n; i++) {
    const x0 = Math.round(i * sw) + 1;
    const w = Math.round(sw) - 3;
    rect(ctx, PAL.wood[1], x0 + 1, 12, 2, SH - 14);
    rect(ctx, PAL.wood[1], x0 + w - 3, 12, 2, SH - 14);
    // counter
    rect(ctx, PAL.wood[2], x0, SH - 20, w, 9);
    rect(ctx, PAL.wood[3], x0, SH - 20, w, 1);
    rect(ctx, PAL.wood[1], x0, SH - 12, w, 2);
    // goods
    const goods = [
      ['#d9473a', '#e87b3a', '#f4d35e', '#d9473a'],
      ['#e0a85a', '#f4d9a0', '#c9a05a', '#e0a85a'],
      ['#9ad0e8', '#d0e8f0', '#6cb2e6', '#d9d9d9'],
    ][i];
    goods.forEach((g, k) => {
      rect(ctx, g, x0 + 3 + k * 5, SH - 24, 4, 4);
      dot(ctx, '#ffffff', x0 + 4 + k * 5, SH - 24);
    });
    // awning
    for (let k = 0; k < w; k += 3) rect(ctx, (k / 3) % 2 ? '#f8f4e0' : cols[i], x0 + k, 5, 3, 9);
    for (let k = 0; k < w; k += 3) rect(ctx, (k / 3) % 2 ? '#f8f4e0' : cols[i], x0 + k, 14, 3, 2);
    rect(ctx, 'rgba(0,0,0,0.25)', x0, 16, w, 1);
    rect(ctx, PAL.wood[1], x0, 4, w, 1);
  }
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 14, windows: [], chimneys: [], roofRect: { x: 0, y: 4, w: SW, h: 12 }, lit: '#ffd27a' };
}

function barn(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 16;
  const [c, ctx] = mkCanvas(SW, SH);
  const WH = 26;
  const wallTop = SH - WH;
  rect(ctx, '#a8402f', 1, wallTop, SW - 2, WH);
  for (let x = 1; x < SW - 1; x += 4) rect(ctx, '#8a3225', x, wallTop, 1, WH);
  rect(ctx, '#5a2018', 1, wallTop + WH - 3, SW - 2, 3);
  roof(ctx, 0, SW, 4, wallTop + 3, 14, ['#6e5238', '#52402e', '#8a6a4a', '#3a2c20'], 71);
  const dx = (b.doorX - b.x) * 16;
  const bx = dx - 6;
  rect(ctx, '#f2eee2', bx - 1, SH - 21, 28, 21);
  rect(ctx, '#8a3225', bx + 1, SH - 19, 24, 19);
  rect(ctx, '#a8402f', bx + 1, SH - 19, 11, 19);
  rect(ctx, '#a8402f', bx + 13, SH - 19, 12, 19);
  for (let i = 0; i < 18; i++) {
    dot(ctx, '#f2eee2', bx + 2 + i * 0.6 + 0, SH - 19 + i);
    dot(ctx, '#f2eee2', bx + 11 - i * 0.6, SH - 19 + i);
  }
  // loft
  rect(ctx, '#f2eee2', SW / 2 - 8, 14, 16, 12);
  rect(ctx, '#3a2a1c', SW / 2 - 6, 16, 12, 8);
  rect(ctx, '#e0bf4a', SW / 2 - 5, 20, 10, 4);
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 16, windows: [{ x: SW / 2 - 6, y: 16, w: 12, h: 8 }], chimneys: [], roofRect: { x: 0, y: 3, w: SW, h: wallTop }, lit: '#ffd27a' };
}

function mill(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 36;
  const [c, ctx] = mkCanvas(SW, SH);
  const top = 22;
  for (let y = top; y < SH - 1; y++) {
    const t = (y - top) / (SH - top);
    const l = Math.round(10 - 8 * t + 4 * (1 - t));
    const rr = Math.round(SW - 10 + 8 * t - 4 * (1 - t));
    for (let x = l; x < rr; x++) {
      const stripe = (Math.floor((y - top) / 4) + (x < SW / 2 ? 0 : 1)) % 2;
      dot(ctx, x < l + 4 ? PAL.stone[2] : x > rr - 5 ? PAL.stone[3] : stripe ? PAL.stone[0] : PAL.stone[1], x, y);
    }
  }
  for (let y = top; y < SH; y += 4) rect(ctx, PAL.stone[3], 8, y, SW - 16, 1);
  // cap roof
  for (let y = 0; y < 18; y++) {
    const half = Math.round(15 * (y / 17)) + 1;
    rect(ctx, y % 3 === 2 ? '#933427' : '#b5473a', SW / 2 - half, 6 + y, half * 2, 1);
    dot(ctx, '#d46a55', SW / 2 - half, 6 + y);
  }
  rect(ctx, '#6e2519', SW / 2 - 17, 23, 34, 1);
  rect(ctx, PAL.wood[1], SW / 2 - 1, 2, 2, 5);
  const dx = (b.doorX - b.x) * 16;
  door(ctx, dx + 3, SH - 14, 10, 14, PAL.wood[0], true);
  const windows = [win(ctx, SW / 2 - 4, 44, 7, 8, null, false)];
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 36, windows, chimneys: [], hub: { x: SW / 2, y: 30 }, roofRect: { x: 0, y: 6, w: SW, h: 18 }, lit: '#ffd27a' };
}

function lumber(b: Building): BuildingSprite {
  const SW = b.w * 16;
  const SH = b.h * 16 + 14;
  const [c, ctx] = mkCanvas(SW, SH);
  const WH = 22;
  const wallTop = SH - WH;
  wallLog(ctx, 1, wallTop, SW - 2, WH);
  roof(ctx, 0, SW, 6, wallTop + 3, 8, ROOFS[3], 61);
  for (let i = 0; i < 10; i++) dot(ctx, '#8ccf5c', 4 + ((i * 13) % (SW - 8)), 8 + ((i * 7) % 18));
  const ch = chimney(ctx, SW - 18, 0, 14);
  const dx = (b.doorX - b.x) * 16;
  door(ctx, dx + 3, SH - 14, 10, 14, PAL.wood[1]);
  const windows = [win(ctx, SW - 32, wallTop + 6, 8, 8, '#4a8a4a', false)];
  // axe on the wall
  rect(ctx, PAL.wood[1], 8, wallTop + 6, 1, 9);
  rect(ctx, '#9ca1ad', 9, wallTop + 6, 4, 4);
  outline(c, [42, 28, 24, 220]);
  return { c, sh: 14, windows, chimneys: [ch], roofRect: { x: 0, y: 5, w: SW, h: wallTop - 2 }, lit: '#ffc766' };
}

export function makeBuildingSprite(b: Building): BuildingSprite {
  switch (b.kind) {
    case 'tavern': return tavern(b);
    case 'smithy': return smithy(b);
    case 'bakery': return bakery(b);
    case 'chapel': return chapel(b);
    case 'market': return market(b);
    case 'barn': return barn(b);
    case 'mill': return mill(b);
    case 'lumber': return lumber(b);
    default: return house(b);
  }
}
