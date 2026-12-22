import type { Agent, Look } from '../sim/agent';
import type { ProfId } from '../sim/professions';
import { flipX, mkCanvas, outline, rect, dot, type Ctx } from './pixel';

const SKIN = ['#f2c9a0', '#e3a878', '#c98a5a', '#8a5a3a'];
const SKIN_SHADE = ['#d9a97c', '#c98a5a', '#a86e42', '#6e4228'];
const HAIR = ['#3b2a1a', '#6b4423', '#c9a24a', '#a8331f', '#262626', '#dcdcdc'];
const PANTS = ['#5a4632', '#3f4a66', '#4a5a3a', '#6b3a3a'];
const CHILD_TUNIC = ['#e3b23c', '#d9534f', '#5bc0de', '#8e5bd9', '#6bbf59', '#e87bb3'];

const TUNICS: Record<ProfId, string[]> = {
  farmer: ['#c9a05a', '#7a9a4a', '#b5693a', '#8a7a4a'],
  smith: ['#5d5a5a', '#6a5a4a', '#4a4a56', '#5a4a4a'],
  baker: ['#efe7d6', '#f4e4c0', '#e8dcc4', '#f0d9b0'],
  innkeeper: ['#a8432f', '#8a4a2a', '#6a3a4a', '#a8632f'],
  lumberjack: ['#b02f2f', '#8f3a2a', '#2f6a4f', '#a85a2a'],
  fisher: ['#3f6fa8', '#4a8a9a', '#5a7a5a', '#6a6fa8'],
  merchant: ['#7a4aa0', '#a04a6a', '#4a6aa0', '#a0804a'],
  guard: ['#2f5aa8', '#2f5aa8', '#2f5aa8', '#a83a2f'],
  priest: ['#f0ede6', '#f0ede6', '#e8e4d8', '#f6f2ea'],
  child: CHILD_TUNIC,
  elder: ['#7a5a3a', '#6a4a3a', '#5a5a6a', '#7a6a4a'],
  bard: ['#2f9a8a', '#9a4a8a', '#c9892f', '#4a7ac8'],
  hunter: ['#4c7a3c', '#5a6a3a', '#4a6a4a', '#6a5a3a'],
  herbalist: ['#6a3f8f', '#3f6a8f', '#8f3f6a', '#3f8f6a'],
  knight: ['#9ca1ad', '#a83a3a', '#3a5aa8', '#c0c4cf'],
  wizard: ['#2f4aa8', '#5a2fa8', '#2f7aa8', '#8a2fa8'],
  dwarf: ['#a8633a', '#6a7a3a', '#8a3a3a', '#5a5a7a'],
  elf: ['#3f9a5a', '#4a8a7a', '#7aa84a', '#3a7a9a'],
  alchemist: ['#8a5ac8', '#3f9a7a', '#c8893a', '#5a8ac8'],
  druid: ['#5a8a3a', '#7a6a3a', '#3a7a5a', '#8a7a4a'],
  halfling: ['#c8a23a', '#8aa83a', '#c8643a', '#7a9ac8'],
};

const LONG_ROBE: ProfId[] = ['priest', 'elder', 'herbalist', 'wizard', 'druid'];

function darker(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

interface LookInfo {
  prof: ProfId;
  skin: string;
  skinShade: string;
  hair: string;
  hairStyle: number;
  tunic: string;
  tunicShade: string;
  pants: string;
  beard: boolean;
  female: boolean;
  kid: boolean;
  accent: number;
}

function lookInfo(a: { prof: ProfId; look: Look; gender: 'm' | 'f'; kind?: string }): LookInfo {
  const l = a.look;
  const pal = TUNICS[a.prof];
  const tunic = pal[l.tunic % pal.length];
  const elder = a.prof === 'elder';
  return {
    prof: a.prof,
    skin: SKIN[l.skin],
    skinShade: SKIN_SHADE[l.skin],
    hair: elder || a.prof === 'wizard' ? HAIR[5] : a.prof === 'elf' ? ['#e8d9a0', '#c9d3e0', '#a8d96b'][l.accent % 3] : a.prof === 'dwarf' ? ['#a8531f', '#6b3a1a', '#d08a2a'][l.accent % 3] : HAIR[l.hair % 5],
    hairStyle: a.gender === 'f' || a.prof === 'elf' ? Math.max(1, l.hairStyle) : l.hairStyle,
    tunic,
    tunicShade: darker(tunic, 0.78),
    pants: PANTS[l.pants],
    beard: (l.beard || a.prof === 'dwarf' || a.prof === 'wizard' || a.prof === 'druid') && a.prof !== 'halfling',
    female: a.gender === 'f',
    kid: a.prof === 'child' || a.prof === 'dwarf' || a.prof === 'halfling',
    accent: l.accent,
  };
}

function drawHat(ctx: Ctx, L: LookInfo, dir: number, hy: number) {
  const y = (v: number) => hy + v;
  switch (L.prof) {
    case 'farmer':
      rect(ctx, '#d9bd62', 3, y(0), 10, 1);
      rect(ctx, '#f0dc8c', 5, y(-2), 6, 2);
      rect(ctx, '#b5473a', 5, y(-1), 6, 1);
      break;
    case 'smith':
      rect(ctx, '#b5473a', 5, y(0), 6, 1);
      if (dir !== 0) rect(ctx, '#b5473a', 5, y(0), 6, 2);
      break;
    case 'baker':
      rect(ctx, '#ffffff', 5, y(-2), 6, 2);
      rect(ctx, '#f2eee2', 4, y(-3), 8, 2);
      rect(ctx, '#d9d4c4', 5, y(0), 6, 1);
      break;
    case 'lumberjack':
      rect(ctx, '#3f7a4a', 5, y(-1), 6, 2);
      rect(ctx, '#2f5f3a', 5, y(1), 6, 1);
      dot(ctx, '#e8e4d8', 7, y(-2));
      dot(ctx, '#e8e4d8', 8, y(-2));
      break;
    case 'fisher':
      rect(ctx, '#e0b72a', 3, y(0), 10, 1);
      rect(ctx, '#f0cc3a', 5, y(-2), 6, 2);
      if (dir === 3) rect(ctx, '#e0b72a', 5, y(1), 6, 2);
      break;
    case 'merchant':
      rect(ctx, '#5a3a80', 4, y(0), 8, 1);
      rect(ctx, '#7a4aa0', 5, y(-2), 6, 2);
      rect(ctx, '#e8b84a', 10, y(-3), 1, 3);
      dot(ctx, '#e8b84a', 11, y(-3));
      break;
    case 'guard':
      rect(ctx, '#9ca1ad', 5, y(-1), 6, 3);
      rect(ctx, '#d0d4de', 5, y(-1), 6, 1);
      rect(ctx, '#d9473a', 7, y(-3), 2, 2);
      if (dir === 0) rect(ctx, '#9ca1ad', 7, y(2), 2, 2);
      break;
    case 'priest':
      rect(ctx, '#f0ede6', 5, y(-1), 6, 2);
      rect(ctx, '#e0bf4a', 5, y(1), 6, 1);
      break;
    case 'bard':
      rect(ctx, '#2f9a8a', 4, y(-1), 7, 2);
      rect(ctx, '#d9473a', 11, y(-3), 1, 3);
      dot(ctx, '#d9473a', 12, y(-3));
      break;
    case 'hunter':
      rect(ctx, '#3f6a38', 4, y(-1), 8, 3);
      rect(ctx, '#2f5a2a', 4, y(2), 1, 3);
      rect(ctx, '#2f5a2a', 11, y(2), 1, 3);
      break;
    case 'knight':
      rect(ctx, '#b9bec9', 4, y(-1), 8, 5);
      rect(ctx, '#e1e5ee', 4, y(-1), 8, 1);
      rect(ctx, '#7f8493', 4, y(3), 8, 1);
      rect(ctx, '#1d2230', 6, y(2), 4, 1);
      rect(ctx, '#c0392b', 7, y(-3), 2, 3);
      break;
    case 'wizard':
      rect(ctx, '#27408f', 3, y(0), 10, 1);
      rect(ctx, '#2f4aa8', 5, y(-2), 6, 2);
      rect(ctx, '#2f4aa8', 6, y(-4), 4, 2);
      rect(ctx, '#27408f', 7, y(-6), 2, 2);
      dot(ctx, '#ffe27a', 7, y(-3));
      dot(ctx, '#ffe27a', 9, y(-1));
      break;
    case 'dwarf':
      rect(ctx, '#7f8493', 4, y(-1), 8, 3);
      rect(ctx, '#b9bec9', 4, y(-1), 8, 1);
      rect(ctx, '#f2eee2', 3, y(-2), 2, 2);
      rect(ctx, '#f2eee2', 11, y(-2), 2, 2);
      break;
    case 'alchemist':
      rect(ctx, '#3a2a1a', 4, y(0), 8, 1);
      rect(ctx, '#7fd0ff', 4, y(1), 3, 2);
      rect(ctx, '#7fd0ff', 9, y(1), 3, 2);
      rect(ctx, '#1d2230', 7, y(1), 2, 1);
      rect(ctx, '#8a5ac8', 5, y(-1), 6, 1);
      break;
    case 'druid':
      rect(ctx, '#4a8a3a', 4, y(-1), 8, 2);
      rect(ctx, '#6bbf59', 5, y(-2), 6, 1);
      dot(ctx, '#e8e4d8', 6, y(-2));
      dot(ctx, '#d9473a', 9, y(-2));
      dot(ctx, '#f4d35e', 11, y(-1));
      break;
    case 'halfling':
      rect(ctx, '#7a5230', 5, y(-1), 6, 2);
      rect(ctx, '#d9bd62', 4, y(0), 8, 1);
      dot(ctx, '#4c7a3c', 8, y(-2));
      break;
    case 'elf':
      rect(ctx, '#e0bf4a', 5, y(0), 6, 1);
      dot(ctx, '#5be0b0', 8, y(0));
      break;
    case 'herbalist':
      rect(ctx, '#4a2a6a', 3, y(0), 10, 1);
      rect(ctx, '#6a3f8f', 5, y(-2), 6, 2);
      rect(ctx, '#6a3f8f', 6, y(-3), 4, 1);
      rect(ctx, '#5a3a7a', 7, y(-4), 2, 1);
      dot(ctx, '#f4d35e', 8, y(-1));
      break;
    default:
      break;
  }
}

function drawCell(ctx: Ctx, dir: number, frame: number, L: LookInfo) {
  const kid = L.kid;
  const hy = kid ? 6 : 3; // head top
  const by = kid ? 12 : 9; // body top
  const bh = kid ? 2 : 4;
  const ly = by + bh; // legs top
  const robe = LONG_ROBE.includes(L.prof);
  const side = dir === 1;
  const bx = side ? 5 : 4;
  const bw = side ? 6 : 8;

  // legs
  if (!robe) {
    const lift = (leg: number) => (frame === 1 && leg === 0) || (frame === 2 && leg === 1) ? 1 : 0;
    const legs = side ? [[6, 2], [8, 2]] : [[5, 2], [9, 2]];
    legs.forEach(([lx, lw], i) => {
      const l = lift(i);
      rect(ctx, L.pants, lx, ly, lw, 16 - ly - 1 - l);
      rect(ctx, '#3a2a1c', lx, 15 - l, lw, 1);
    });
    if (side && frame !== 0) {
      // swing legs forward/back
      rect(ctx, L.pants, frame === 1 ? 5 : 9, ly, 1, 1);
    }
  } else {
    rect(ctx, L.tunic, bx, ly, bw, 16 - ly);
    rect(ctx, L.tunicShade, bx, 15, bw, 1);
    rect(ctx, L.tunicShade, bx, ly, 1, 16 - ly);
    if (L.prof === 'priest') rect(ctx, '#e0bf4a', bx, 15, bw, 1);
    if (frame === 1) rect(ctx, '#3a2a1c', bx + 1, 15, 2, 1);
    if (frame === 2) rect(ctx, '#3a2a1c', bx + bw - 3, 15, 2, 1);
  }

  // body
  rect(ctx, L.tunic, bx, by, bw, bh);
  rect(ctx, L.tunicShade, bx, by + bh - 1, bw, 1);
  rect(ctx, L.tunicShade, bx + bw - 1, by, 1, bh);
  // arms
  if (!side) {
    rect(ctx, L.tunic, bx - 1, by, 1, bh);
    rect(ctx, L.tunic, bx + bw, by, 1, bh);
    rect(ctx, L.skin, bx - 1, by + bh - 1, 1, 1);
    rect(ctx, L.skin, bx + bw, by + bh - 1, 1, 1);
  } else {
    rect(ctx, L.tunicShade, 7, by + 1, 2, bh - 1);
    rect(ctx, L.skin, 7, by + bh - 1, 2, 1);
  }
  // profession details
  switch (L.prof) {
    case 'smith':
      rect(ctx, '#6b4325', bx + 1, by + 1, bw - 2, bh + (kid ? 0 : 1) - 0);
      rect(ctx, '#8a5a32', bx + 1, by + 1, bw - 2, 1);
      break;
    case 'innkeeper':
      rect(ctx, '#f2eee2', bx + 1, by + 1, bw - 2, bh);
      break;
    case 'lumberjack':
      for (let x = bx; x < bx + bw; x += 2) rect(ctx, '#6e1f1f', x, by, 1, bh);
      for (let y = by + 1; y < by + bh; y += 2) rect(ctx, '#6e1f1f', bx, y, bw, 1);
      break;
    case 'merchant':
      rect(ctx, '#e0bf4a', bx, by + bh - 1, bw, 1);
      if (dir === 0) dot(ctx, '#e0bf4a', 7, by);
      break;
    case 'guard':
      rect(ctx, '#9ca1ad', bx, by, bw, 1);
      rect(ctx, '#2f5aa8', bx + 1, by + 1, bw - 2, bh + 1);
      if (dir === 0) { dot(ctx, '#f2eee2', 7, by + 2); dot(ctx, '#f2eee2', 8, by + 2); }
      break;
    case 'priest':
      rect(ctx, '#7a4aa0', 7, by, 2, 16 - by);
      rect(ctx, '#e0bf4a', 7, by, 2, 1);
      break;
    case 'hunter':
      rect(ctx, '#6b4a2b', bx, by, bw, 1);
      rect(ctx, '#6b4a2b', bx + bw - 2, by, 1, bh);
      break;
    case 'herbalist':
      dot(ctx, '#f4d35e', bx + 2, by + 2);
      dot(ctx, '#f4d35e', bx + bw - 3, by + bh);
      dot(ctx, '#f4d35e', bx + 3, 13);
      break;
    case 'elder':
      rect(ctx, '#c9a05a', bx, by + 3, bw, 1);
      break;
    case 'baker':
      dot(ctx, '#ffffff', bx + 2, by + 1);
      dot(ctx, '#ffffff', bx + 5, by + 2);
      break;
    default:
      rect(ctx, '#5a3b22', bx, by + bh - 1, bw, 1);
  }

  // head
  const hx = 5;
  const hw = side ? 5 : 6;
  rect(ctx, L.skin, hx, hy, hw, 6);
  rect(ctx, L.skinShade, hx, hy + 5, hw, 1);
  // hair
  const hair = L.hair;
  if (dir === 3) {
    rect(ctx, hair, hx, hy - 1, 6, 6);
    if (L.hairStyle === 1) rect(ctx, hair, hx - (L.female ? 0 : 0), hy + 5, 6, L.female ? 3 : 1);
  } else if (side) {
    rect(ctx, hair, hx, hy - 1, 5, 2);
    rect(ctx, hair, hx + 2, hy, 3, 4);
    if (L.hairStyle === 1) rect(ctx, hair, hx + 2, hy + 4, 3, L.female ? 4 : 2);
  } else {
    rect(ctx, hair, hx, hy - 1, 6, 2);
    rect(ctx, hair, hx, hy + 1, 1, L.hairStyle === 2 ? 1 : 2);
    rect(ctx, hair, hx + 5, hy + 1, 1, L.hairStyle === 2 ? 1 : 2);
    if (L.hairStyle === 1) {
      rect(ctx, hair, hx - 1, hy + 1, 1, L.female ? 6 : 3);
      rect(ctx, hair, hx + 6, hy + 1, 1, L.female ? 6 : 3);
    }
  }
  // face
  if (dir === 0) {
    dot(ctx, '#2a1d1a', 6, hy + 3);
    dot(ctx, '#2a1d1a', 9, hy + 3);
    if (L.female) {
      dot(ctx, '#e8607a', 7, hy + 4);
    }
    dot(ctx, '#e8908a', 6, hy + 4);
    dot(ctx, '#e8908a', 9, hy + 4);
  } else if (side) {
    dot(ctx, '#2a1d1a', 6, hy + 3);
    dot(ctx, L.skinShade, 4, hy + 3);
  }
  if (L.prof === 'elf') {
    dot(ctx, L.skin, 4, hy + 2);
    dot(ctx, L.skin, 11, hy + 1);
    dot(ctx, L.skin, 3, hy + 1);
    dot(ctx, L.skin, 12, hy + 2);
  }
  if (L.beard && (!kid || L.prof === 'dwarf')) {
    if (dir === 0) rect(ctx, L.hair, 6, hy + 4, 4, 2);
    else if (side) rect(ctx, L.hair, 5, hy + 4, 3, 2);
  }
  drawHat(ctx, L, dir, hy);
}

const sheetCache = new Map<string, HTMLCanvasElement>();

/** 3 columns (frames) x 4 rows (down, left, right, up) of 16x16 */
export function getSheet(a: { prof: ProfId; look: Look; gender: 'm' | 'f' }): HTMLCanvasElement {
  const key = [a.prof, a.look.skin, a.look.hair, a.look.hairStyle, a.look.tunic, a.look.pants, a.look.beard ? 1 : 0, a.gender, a.look.accent].join('|');
  const hit = sheetCache.get(key);
  if (hit) return hit;
  const L = lookInfo(a);
  const [sheet, sctx] = mkCanvas(48, 64);
  for (let dir = 0; dir < 4; dir++) {
    for (let f = 0; f < 3; f++) {
      const srcDir = dir === 2 ? 1 : dir;
      const [cell, cctx] = mkCanvas(16, 16);
      drawCell(cctx, srcDir, f, L);
      outline(cell);
      const final = dir === 2 ? flipX(cell) : cell;
      sctx.drawImage(final, f * 16, dir * 16);
    }
  }
  sheetCache.set(key, sheet);
  return sheet;
}

let wolfFrames: HTMLCanvasElement[] | null = null;
export function getWolf(): HTMLCanvasElement[] {
  if (wolfFrames) return wolfFrames;
  wolfFrames = [];
  for (let f = 0; f < 2; f++) {
    const [c, ctx] = mkCanvas(22, 14);
    const body = '#6b6d75';
    const light = '#9a9ca6';
    rect(ctx, body, 5, 4, 12, 6);
    rect(ctx, light, 6, 4, 9, 2);
    rect(ctx, '#4a4c54', 5, 8, 12, 2);
    // head (facing left)
    rect(ctx, body, 1, 3, 6, 5);
    rect(ctx, light, 1, 3, 3, 2);
    rect(ctx, '#2a2a30', 0, 5, 2, 2);
    rect(ctx, body, 2, 1, 2, 3);
    rect(ctx, body, 5, 1, 2, 3);
    dot(ctx, '#ffd23f', 3, 4);
    // tail
    rect(ctx, body, 17, 3 + (f ? 1 : 0), 4, 2);
    rect(ctx, light, 19, 2 + (f ? 1 : 0), 2, 2);
    // legs
    const o = f ? 1 : 0;
    rect(ctx, '#4a4c54', 5 + o, 10, 2, 3);
    rect(ctx, '#4a4c54', 8 - o, 10, 2, 3);
    rect(ctx, '#4a4c54', 13 + o, 10, 2, 3);
    rect(ctx, '#4a4c54', 16 - o, 10, 2, 3);
    outline(c);
    wolfFrames.push(c);
  }
  return wolfFrames;
}

const emojiCache = new Map<string, HTMLCanvasElement>();
export function emojiBitmap(e: string): HTMLCanvasElement {
  let c = emojiCache.get(e);
  if (c) return c;
  const [cv, ctx] = mkCanvas(24, 24);
  ctx.imageSmoothingEnabled = true;
  ctx.font = '17px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const long = [...e].length > 1 && !e.includes('\uFE0F') && e.length > 3;
  if (long) ctx.font = '12px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
  ctx.fillText(e, 12, 13);
  c = cv;
  emojiCache.set(e, c);
  return c;
}

// ---------------------------------------------------------------- pets, ghost, dragon
const petCache = new Map<string, HTMLCanvasElement>();
export function getPet(species: string, variant: number, frame: number, sitting: boolean): HTMLCanvasElement {
  const key = `${species}${variant}${frame}${sitting ? 's' : ''}`;
  const hit = petCache.get(key);
  if (hit) return hit;
  const [c, ctx] = mkCanvas(16, 12);
  const furs = species === 'cat' ? ['#c9843a', '#4a4a52', '#e8e4da', '#8a6a4a'] : species === 'dog' ? ['#a8743f', '#5a4632', '#d9c9a0', '#2f2f36'] : ['#f2eee2', '#c9843a', '#e8e4da', '#8a6a4a'];
  const fur = furs[variant % 4];
  const dark = '#2a1d1a';
  if (species === 'chicken') {
    rect(ctx, fur, 4, 4, 7, 5);
    rect(ctx, '#d9d4c4', 5, 5, 4, 3);
    rect(ctx, fur, 2, 2, 3, 3);
    rect(ctx, '#d9473a', 3, 1, 2, 1);
    rect(ctx, '#e8a02a', 0, 3, 2, 1);
    dot(ctx, dark, 3, 3);
    rect(ctx, fur, 10, 3, 2, 3);
    rect(ctx, '#e8a02a', 5 + (frame ? 1 : 0), 9, 1, 2);
    rect(ctx, '#e8a02a', 8 - (frame ? 1 : 0), 9, 1, 2);
  } else if (species === 'cat') {
    rect(ctx, fur, sitting ? 4 : 3, sitting ? 3 : 4, sitting ? 6 : 9, sitting ? 7 : 4);
    rect(ctx, fur, sitting ? 3 : 1, sitting ? 1 : 2, 4, 4);
    rect(ctx, fur, sitting ? 3 : 1, sitting ? 0 : 1, 1, 1);
    rect(ctx, fur, sitting ? 6 : 4, sitting ? 0 : 1, 1, 1);
    dot(ctx, '#7fe05a', sitting ? 4 : 2, sitting ? 3 : 3);
    rect(ctx, fur, sitting ? 10 : 12, sitting ? 6 : 3 + (frame ? 1 : 0), 2, sitting ? 4 : 2);
    if (!sitting) {
      rect(ctx, dark, 3 + (frame ? 1 : 0), 8, 1, 2);
      rect(ctx, dark, 9 - (frame ? 1 : 0), 8, 1, 2);
    }
  } else {
    rect(ctx, fur, sitting ? 5 : 3, sitting ? 4 : 3, sitting ? 5 : 9, sitting ? 6 : 5);
    rect(ctx, fur, sitting ? 3 : 0, sitting ? 1 : 2, 5, 4);
    rect(ctx, dark, sitting ? 3 : 0, sitting ? 3 : 4, 2, 2);
    rect(ctx, '#5a3b22', sitting ? 3 : 1, sitting ? 1 : 2, 1, 2);
    dot(ctx, dark, sitting ? 5 : 3, sitting ? 2 : 3);
    rect(ctx, fur, 11, sitting ? 7 : 2 + (frame ? 1 : 0), 2, 2);
    if (!sitting) {
      rect(ctx, dark, 2 + (frame ? 1 : 0), 8, 1, 3);
      rect(ctx, dark, 4 - (frame ? 1 : 0), 8, 1, 3);
      rect(ctx, dark, 9 + (frame ? 1 : 0), 8, 1, 3);
      rect(ctx, dark, 11 - (frame ? 1 : 0), 8, 1, 3);
    }
  }
  outline(c);
  petCache.set(key, c);
  return c;
}

let ghostSprite: HTMLCanvasElement | null = null;
export function getGhost(): HTMLCanvasElement {
  if (ghostSprite) return ghostSprite;
  const [c, ctx] = mkCanvas(16, 20);
  rect(ctx, '#e8f4ff', 3, 3, 10, 12);
  rect(ctx, '#e8f4ff', 4, 1, 8, 2);
  rect(ctx, '#cfe6f8', 3, 12, 10, 3);
  for (let x = 3; x < 13; x += 3) rect(ctx, '#e8f4ff', x, 15, 2, 3);
  rect(ctx, '#1d2a44', 5, 6, 2, 3);
  rect(ctx, '#1d2a44', 9, 6, 2, 3);
  rect(ctx, '#1d2a44', 7, 10, 2, 2);
  rect(ctx, '#b9d6ee', 1, 8, 2, 4);
  rect(ctx, '#b9d6ee', 13, 8, 2, 4);
  ghostSprite = c;
  return c;
}

export interface DragonSprites {
  fly: HTMLCanvasElement[];
  rest: HTMLCanvasElement;
}
let dragonSprites: DragonSprites | null = null;
export function getDragon(): DragonSprites {
  if (dragonSprites) return dragonSprites;
  const body = '#3f8f4a';
  const dark = '#2a6a36';
  const light = '#6bbf6a';
  const belly = '#e0c878';
  const wingCol = '#a83a3a';
  const wingDark = '#7a2a2a';
  const make = (wing: number, rest: boolean) => {
    const [c, ctx] = mkCanvas(72, 52);
    // tail
    rect(ctx, body, 46, 28, 14, 5);
    rect(ctx, body, 58, 26, 8, 4);
    rect(ctx, dark, 46, 31, 14, 2);
    rect(ctx, '#d9473a', 66, 22, 4, 6);
    rect(ctx, '#ff8a3a', 67, 20, 2, 3);
    // wings
    if (!rest) {
      const up = wing === 0 ? -14 : wing === 1 ? -4 : 8;
      const pts: [number, number][] = [[26, 24], [18, 24 + up], [6, 20 + up * 0.8], [14, 28 + up * 0.5], [22, 30]];
      ctx.fillStyle = wingCol;
      ctx.beginPath(); ctx.moveTo(pts[0][0] + 6, pts[0][1] + 4);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(34, 28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = wingDark; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(30, 26); ctx.lineTo(6, 20 + up * 0.8); ctx.moveTo(30, 26); ctx.lineTo(14, 28 + up * 0.5); ctx.stroke();
    } else {
      rect(ctx, wingCol, 24, 20, 16, 10);
      rect(ctx, wingDark, 24, 20, 16, 2);
      rect(ctx, wingDark, 24, 20, 2, 10);
    }
    // body
    rect(ctx, body, 22, 24, 28, 12);
    rect(ctx, light, 24, 24, 24, 3);
    rect(ctx, belly, 24, 33, 24, 3);
    rect(ctx, dark, 22, 35, 28, 1);
    // legs
    rect(ctx, dark, 28, 36, 4, rest ? 6 : 4);
    rect(ctx, dark, 42, 36, 4, rest ? 6 : 4);
    rect(ctx, '#e8e0cc', 28, rest ? 41 : 39, 4, 1);
    rect(ctx, '#e8e0cc', 42, rest ? 41 : 39, 4, 1);
    // neck + head (facing left)
    rect(ctx, body, 14, 18, 10, 12);
    rect(ctx, body, 6, rest ? 22 : 14, 14, 9);
    rect(ctx, light, 8, rest ? 22 : 14, 10, 2);
    rect(ctx, belly, 6, rest ? 29 : 21, 12, 2);
    rect(ctx, body, 2, rest ? 26 : 18, 6, 5);
    rect(ctx, dark, 4, rest ? 29 : 21, 4, 1);
    rect(ctx, '#ffd23f', 9, rest ? 24 : 16, 3, 2);
    dot(ctx, '#1a1a1a', 10, rest ? 24 : 16);
    dot(ctx, '#1a1a1a', 3, rest ? 27 : 19);
    // horns
    rect(ctx, '#e8e0cc', 14, rest ? 18 : 10, 2, 5);
    rect(ctx, '#e8e0cc', 18, rest ? 19 : 11, 2, 4);
    // spikes
    for (let x = 24; x < 48; x += 5) rect(ctx, '#e8e0cc', x, 22, 2, 2);
    outline(c, [20, 40, 24, 235]);
    return c;
  };
  dragonSprites = { fly: [make(0, false), make(1, false), make(2, false), make(1, false)], rest: make(0, true) };
  return dragonSprites;
}

let chestSprite: HTMLCanvasElement | null = null;
export function getChest(): HTMLCanvasElement {
  if (chestSprite) return chestSprite;
  const [c, ctx] = mkCanvas(18, 16);
  rect(ctx, '#7a4a22', 2, 6, 14, 8);
  rect(ctx, '#9a6330', 2, 3, 14, 4);
  rect(ctx, '#e0b72a', 2, 7, 14, 1);
  rect(ctx, '#e0b72a', 8, 5, 2, 5);
  rect(ctx, '#ffe27a', 8, 8, 2, 2);
  rect(ctx, '#e0b72a', 2, 3, 1, 11);
  rect(ctx, '#e0b72a', 15, 3, 1, 11);
  rect(ctx, '#ffe27a', 5, 1, 2, 2);
  rect(ctx, '#7fd0ff', 10, 0, 2, 2);
  chestSprite = c;
  return c;
}

let unicornSprites: HTMLCanvasElement[] | null = null;
/** Two-frame white unicorn facing left (frame 0/1 differ by leg positions). */
export function getUnicorn(): HTMLCanvasElement[] {
  if (unicornSprites) return unicornSprites;
  unicornSprites = [0, 1].map((f) => {
    const [c, ctx] = mkCanvas(30, 26);
    rect(ctx, '#f4f0ff', 8, 9, 15, 7);
    rect(ctx, '#e0daf0', 8, 14, 15, 2);
    rect(ctx, '#f4f0ff', 4, 4, 6, 8);
    rect(ctx, '#f4f0ff', 2, 8, 6, 5);
    rect(ctx, '#f9a8d4', 7, 3, 3, 8);
    rect(ctx, '#a78bfa', 9, 5, 3, 7);
    rect(ctx, '#7fd0ff', 12, 8, 2, 5);
    rect(ctx, '#ffe27a', 4, 0, 1, 4);
    rect(ctx, '#fff4b0', 4, 0, 1, 1);
    rect(ctx, '#2a2a44', 4, 7, 1, 1);
    rect(ctx, '#f9a8d4', 22, 9, 3, 3);
    rect(ctx, '#a78bfa', 24, 11, 3, 6);
    rect(ctx, '#7fd0ff', 26, 15, 2, 4);
    const lx = f === 0 ? [9, 12, 19, 21] : [10, 14, 17, 22];
    const ly = f === 0 ? [0, 2, 0, 2] : [2, 0, 2, 0];
    lx.forEach((x, i) => {
      rect(ctx, i % 2 ? '#d9d2ea' : '#f4f0ff', x, 16, 2, 6 - ly[i] + 1);
      rect(ctx, '#8a7ab0', x, 22 - ly[i] + 1, 2, 1);
    });
    outline(c);
    return c;
  });
  return unicornSprites;
}
