export type Ctx = CanvasRenderingContext2D;

export function mkCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

export const rect = (ctx: Ctx, c: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
};

export const dot = (ctx: Ctx, c: string, x: number, y: number) => {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, 1, 1);
};

/** Add a 1px dark outline around opaque pixels (in place). */
export function outline(canvas: HTMLCanvasElement, color: [number, number, number, number] = [38, 26, 24, 235]) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const src = ctx.getImageData(0, 0, w, h);
  const out = ctx.createImageData(w, h);
  out.data.set(src.data);
  const a = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src.data[(y * w + x) * 4 + 3]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (a(x, y) > 40) continue;
      if (a(x - 1, y) > 200 || a(x + 1, y) > 200 || a(x, y - 1) > 200 || a(x, y + 1) > 200) {
        const i = (y * w + x) * 4;
        out.data[i] = color[0];
        out.data[i + 1] = color[1];
        out.data[i + 2] = color[2];
        out.data[i + 3] = color[3];
      }
    }
  }
  ctx.putImageData(out, 0, 0);
}

export function flipX(src: HTMLCanvasElement): HTMLCanvasElement {
  const [c, ctx] = mkCanvas(src.width, src.height);
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function hex2rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const PAL = {
  grass: ['#5e9e46', '#4f8f3c', '#70ad4f', '#3f7a33', '#86c25c'],
  dirt: ['#c19a62', '#d0ae78', '#a98250', '#8f6b3f'],
  cobble: ['#9c978f', '#b5b0a6', '#7a756d', '#615c55'],
  water: ['#3a80c2', '#2e69a6', '#6cb2e6', '#a8dcf6'],
  sand: ['#e2cf98', '#cfba7e', '#efe0b0'],
  wood: ['#8a5a32', '#6b4325', '#a8743f', '#c79356'],
  stone: ['#9f9a92', '#847f77', '#bfbab0', '#6b675f'],
  plaster: ['#efe3c5', '#dccfae', '#c9bb97'],
  soil: ['#6b4526', '#563820', '#7f5530'],
  outline: '#2a1d1a',
};

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Recolor green pixels of a canvas for a season (returns the same canvas). */
export function seasonize(canvas: HTMLCanvasElement, season: Season, ground = false): HTMLCanvasElement {
  if (season === 'summer') return canvas;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const w = canvas.width;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (d[i + 3] === 0 || !(g > r + 6 && g > b + 14)) continue;
    const px = (i / 4) % w;
    const py = Math.floor(i / 4 / w);
    const n = ((px * 73856093) ^ (py * 19349663)) >>> 0;
    const rnd = (n % 1000) / 1000;
    if (season === 'autumn') {
      const t = rnd < 0.33 ? 0 : rnd < 0.66 ? 1 : 2;
      const base: [number, number, number][] = ground ? [[176, 146, 64], [158, 112, 52], [190, 166, 78]] : [[214, 120, 36], [186, 64, 36], [226, 170, 52]];
      const k = g / 150;
      d[i] = Math.min(255, base[t][0] * k);
      d[i + 1] = Math.min(255, base[t][1] * k);
      d[i + 2] = Math.min(255, base[t][2] * k);
    } else if (season === 'winter') {
      const k = Math.min(1, g / 170);
      const snow = ground || rnd < 0.55;
      if (snow) {
        d[i] = 215 + 30 * k;
        d[i + 1] = 226 + 24 * k;
        d[i + 2] = 240 + 14 * k;
      } else {
        d[i] = r * 0.55 + 60;
        d[i + 1] = g * 0.8 + 20;
        d[i + 2] = b * 0.75 + 50;
      }
    } else if (season === 'spring') {
      if (rnd < (ground ? 0.04 : 0.22)) {
        d[i] = 255; d[i + 1] = 176 + rnd * 200; d[i + 2] = 205;
      } else {
        d[i] = Math.min(255, r + 12); d[i + 1] = Math.min(255, g + 14); d[i + 2] = Math.min(255, b + 8);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
