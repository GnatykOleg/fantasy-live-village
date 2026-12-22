import { describe, expect, it } from 'vitest';
import { findPath, type Grid } from './pathfinding';
import { generateWorld, idx, W, H } from './world';

function grid(rows: string[]): Grid {
  const h = rows.length;
  const w = rows[0].length;
  const cost = new Float32Array(w * h);
  rows.forEach((r, y) => [...r].forEach((c, x) => (cost[y * w + x] = c === '#' ? 0 : c === ',' ? 3 : 1)));
  return { w, h, cost };
}

describe('A*', () => {
  it('finds a straight path', () => {
    const g = grid(['.....']);
    const p = findPath(g, 0, 0, 4, 0)!;
    expect(p).toHaveLength(4);
    expect(p[p.length - 1]).toBe(4);
  });
  it('routes around walls', () => {
    const g = grid(['..#..', '..#..', '.....']);
    const p = findPath(g, 0, 0, 4, 0)!;
    expect(p).not.toBeNull();
    for (const i of p) expect(g.cost[i]).toBeGreaterThan(0);
    expect(p[p.length - 1]).toBe(4);
  });
  it('returns null when fully blocked', () => {
    const g = grid(['..#..', '..#..', '..#..']);
    expect(findPath(g, 0, 0, 4, 0)).toBeNull();
  });
  it('does not cut corners diagonally', () => {
    const g = grid(['.#', '#.']);
    expect(findPath(g, 0, 0, 1, 1)).toBeNull();
  });
  it('prefers cheap tiles (roads) over expensive ones', () => {
    const g = grid(['.,,,.', '.....']);
    const p = findPath(g, 0, 0, 4, 0)!;
    const cost = p.reduce((s, i) => s + g.cost[i], 0);
    expect(cost).toBeLessThan(6);
  });
  it('snaps a blocked goal to the nearest free tile', () => {
    const g = grid(['...#']);
    const p = findPath(g, 0, 0, 3, 0)!;
    expect(p[p.length - 1]).toBe(2);
  });
});

describe('village map', () => {
  const world = generateWorld(1234);
  it('has every building door reachable from the plaza', () => {
    for (const b of world.buildings) {
      const p = findPath(world.grid, 29, 21, b.doorX, b.doorY);
      expect(p, `door of ${b.name}`).not.toBeNull();
    }
  });
  it('connects both river banks over the bridge', () => {
    const p = findPath(world.grid, 40, 21, 56, 21);
    expect(p).not.toBeNull();
  });
  it('water is impassable and the bridge is passable', () => {
    const c = world.riverCenter(10);
    expect(world.grid.cost[idx(c, 10)]).toBe(0);
    const cb = world.riverCenter(21);
    expect(world.grid.cost[idx(cb, 21)]).toBeGreaterThan(0);
  });
  it('is deterministic for a seed', () => {
    const a = generateWorld(77);
    const b = generateWorld(77);
    expect(Buffer.from(a.tiles).equals(Buffer.from(b.tiles))).toBe(true);
    expect(a.props.length).toBe(b.props.length);
    expect(W * H).toBe(2560);
  });
});
