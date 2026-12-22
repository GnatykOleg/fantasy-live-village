/** A* on a tile grid. cost <= 0 means blocked. 8-directional, no corner cutting. */
export interface Grid {
  w: number;
  h: number;
  cost: Float32Array;
}

class MinHeap {
  ids: Int32Array;
  keys: Float32Array;
  n = 0;
  constructor(cap: number) {
    this.ids = new Int32Array(cap);
    this.keys = new Float32Array(cap);
  }
  push(id: number, key: number) {
    if (this.n >= this.ids.length) return;
    let i = this.n++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      this.ids[i] = this.ids[p];
      this.keys[i] = this.keys[p];
      i = p;
    }
    this.ids[i] = id;
    this.keys[i] = key;
  }
  pop(): number {
    const top = this.ids[0];
    this.n--;
    if (this.n > 0) {
      const id = this.ids[this.n];
      const key = this.keys[this.n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= this.n) break;
        if (c + 1 < this.n && this.keys[c + 1] < this.keys[c]) c++;
        if (this.keys[c] >= key) break;
        this.ids[i] = this.ids[c];
        this.keys[i] = this.keys[c];
        i = c;
      }
      this.ids[i] = id;
      this.keys[i] = key;
    }
    return top;
  }
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];

let scratch: { size: number; g: Float32Array; from: Int32Array; closed: Uint8Array; heap: MinHeap } | null = null;

/** Nearest passable tile to (x,y), spiralling outwards. */
export function nearestPassable(grid: Grid, x: number, y: number, maxR = 8): number {
  x = Math.max(0, Math.min(grid.w - 1, Math.round(x)));
  y = Math.max(0, Math.min(grid.h - 1, Math.round(y)));
  if (grid.cost[y * grid.w + x] > 0) return y * grid.w + x;
  for (let r = 1; r <= maxR; r++) {
    let best = -1;
    let bd = 1e9;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
        if (grid.cost[ny * grid.w + nx] <= 0) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          best = ny * grid.w + nx;
        }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/**
 * Returns tile indices from the tile after start up to and including the goal,
 * or null if unreachable. If the goal is blocked, the nearest passable tile is used.
 */
export function findPath(grid: Grid, sx: number, sy: number, tx: number, ty: number): number[] | null {
  const { w, h, cost } = grid;
  const size = w * h;
  if (!scratch || scratch.size !== size) {
    scratch = { size, g: new Float32Array(size), from: new Int32Array(size), closed: new Uint8Array(size), heap: new MinHeap(size * 4) };
  }
  const s = scratch;
  const start = nearestPassable(grid, sx, sy, 4);
  const goal = nearestPassable(grid, tx, ty, 8);
  if (start < 0 || goal < 0) return null;
  if (start === goal) return [];
  s.g.fill(1e9);
  s.closed.fill(0);
  s.heap.n = 0;
  const gx = goal % w;
  const gy = (goal / w) | 0;
  s.g[start] = 0;
  s.from[start] = -1;
  s.heap.push(start, 0);
  while (s.heap.n > 0) {
    const cur = s.heap.pop();
    if (s.closed[cur]) continue;
    s.closed[cur] = 1;
    if (cur === goal) {
      const out: number[] = [];
      for (let c = cur; c !== start; c = s.from[c]) out.push(c);
      return out.reverse();
    }
    const cx = cur % w;
    const cy = (cur / w) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      const c = cost[ni];
      if (c <= 0 || s.closed[ni]) continue;
      let step = c;
      if (d >= 4) {
        if (cost[cy * w + nx] <= 0 || cost[ny * w + cx] <= 0) continue;
        step = c * 1.4142;
      }
      const ng = s.g[cur] + step;
      if (ng < s.g[ni]) {
        s.g[ni] = ng;
        s.from[ni] = cur;
        const ddx = Math.abs(nx - gx);
        const ddy = Math.abs(ny - gy);
        const hh = Math.max(ddx, ddy) + 0.4142 * Math.min(ddx, ddy);
        s.heap.push(ni, ng + hh);
      }
    }
  }
  return null;
}
