import { Rng, hash2 } from './rng';
import type { Grid } from './pathfinding';

export const W = 64;
export const H = 40;

export const T = { GRASS: 0, PATH: 1, COBBLE: 2, WATER: 3, BRIDGE: 4, FIELD: 5, SAND: 6, GARDEN: 7 } as const;

export type BuildingKind = 'house' | 'tavern' | 'smithy' | 'bakery' | 'market' | 'chapel' | 'barn' | 'mill' | 'lumber';

export interface Building {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  variant: number;
  /** i18n key suffix: b.<kind> */
  name: string;
  famIdx: number;
  /** number of people currently inside (updated by sim) */
  occupants: number;
  /** number of residents (houses) */
  residents: number;
  burning: number;
  scorched: number;
}

export type PropKind =
  | 'dummy' | 'target' | 'ore' | 'circle' | 'cauldron' | 'ring' | 'picnic'
  | 'tree' | 'bush' | 'rock' | 'stump' | 'fence' | 'well' | 'campfire' | 'bench' | 'barrel' | 'crate'
  | 'torch' | 'anvil' | 'woodpile' | 'haystack' | 'scarecrow' | 'boat' | 'sign' | 'stall' | 'cart' | 'dock';

export interface Prop {
  kind: PropKind;
  x: number;
  y: number;
  v: number;
  blocks: boolean;
  /** facing for benches: 0 down 1 left 2 right 3 up */
  dir?: number;
  /** disabled props are skipped by render and ignored by pathing (temporary stalls) */
  active?: boolean;
}

export interface Station {
  x: number;
  y: number;
  dir: number;
}

export interface World {
  seed: number;
  tiles: Uint8Array;
  blocked: Uint8Array;
  grid: Grid;
  buildings: Building[];
  houses: Building[];
  props: Prop[];
  propAt: Int32Array;
  stations: Record<string, Station[]>;
  patrol: { x: number; y: number }[];
  wellFront: { x: number; y: number };
  well: { x: number; y: number };
  campfire: { x: number; y: number };
  benchSpots: Station[];
  danceSpots: { x: number; y: number }[];
  fairStalls: Prop[];
  marketFront: { x: number; y: number };
  traderSpot: { x: number; y: number };
  wolfSpawn: { x: number; y: number };
  wolfTarget: { x: number; y: number };
  entryEast: { x: number; y: number };
  entryWest: { x: number; y: number };
  riverCenter: (y: number) => number;
  noTree: Uint8Array;
}

export const idx = (x: number, y: number) => y * W + x;
export const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;

const TERRAIN_COST: Record<number, number> = {
  [T.GRASS]: 1.5,
  [T.PATH]: 1,
  [T.COBBLE]: 1,
  [T.WATER]: 0,
  [T.BRIDGE]: 1,
  [T.FIELD]: 1.35,
  [T.SAND]: 1.3,
  [T.GARDEN]: 1.35,
};

export function refreshGrid(world: World) {
  for (let i = 0; i < W * H; i++) {
    world.grid.cost[i] = world.blocked[i] ? 0 : TERRAIN_COST[world.tiles[i]];
  }
}

export function setPropBlocked(world: World, p: Prop, b: boolean) {
  p.blocks = b;
  world.blocked[idx(p.x, p.y)] = b ? 1 : 0;
  world.grid.cost[idx(p.x, p.y)] = b ? 0 : TERRAIN_COST[world.tiles[idx(p.x, p.y)]];
}

export function generateWorld(seed: number): World {
  const rng = new Rng(seed ^ 0x9e3779b9);
  const tiles = new Uint8Array(W * H);
  const blocked = new Uint8Array(W * H);
  const noTree = new Uint8Array(W * H);
  const propAt = new Int32Array(W * H).fill(-1);
  const buildings: Building[] = [];
  const props: Prop[] = [];

  const riverCenter = (y: number) => Math.round(47 + 1.8 * Math.sin(y * 0.22 + 0.8));
  const set = (x: number, y: number, t: number) => {
    if (inb(x, y)) tiles[idx(x, y)] = t;
  };
  const get = (x: number, y: number) => (inb(x, y) ? tiles[idx(x, y)] : T.WATER);
  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inb(x, y)) noTree[idx(x, y)] = 1;
  };

  // ---- river
  for (let y = 0; y < H; y++) {
    const c = riverCenter(y);
    for (let x = c - 1; x <= c + 1; x++) set(x, y, T.WATER);
    reserve(c - 3, y, c + 3, y);
  }
  for (let y = 0; y < H; y++) {
    const c = riverCenter(y);
    for (const x of [c - 2, c + 2]) {
      if (get(x, y) === T.GRASS && hash2(x, y, seed) < 0.75) set(x, y, T.SAND);
    }
  }

  // ---- buildings
  let bid = 0;
  const addB = (kind: BuildingKind, x: number, y: number, w: number, h: number, dx: number, name: string, variant = 0): Building => {
    const b: Building = {
      id: bid++, kind, x, y, w, h, doorX: x + dx, doorY: y + h, variant, name, famIdx: 0,
      occupants: 0, residents: 0, burning: 0, scorched: 0,
    };
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) blocked[idx(xx, yy)] = 1;
    reserve(x - 1, y - 2, x + w, y + h + 1);
    buildings.push(b);
    return b;
  };

  // special buildings first so ids are stable
  addB('tavern', 35, 11, 7, 5, 3, 'tavern');
  addB('smithy', 22, 12, 5, 4, 1, 'smithy');
  addB('bakery', 15, 12, 5, 4, 2, 'bakery');
  addB('chapel', 9, 11, 5, 5, 2, 'chapel');
  addB('market', 36, 18, 6, 3, 3, 'market');
  addB('barn', 27, 31, 5, 4, 2, 'barn');
  addB('mill', 22, 31, 3, 3, 1, 'mill');
  addB('lumber', 53, 16, 4, 3, 1, 'lumber');

  const houseSpots: [number, number, number][] = [];
  for (const x of [6, 12, 18, 24, 31, 37]) houseSpots.push([x, 6, 4]);
  for (const x of [6, 12, 18, 24, 31, 37]) houseSpots.push([x, 25, 4]);
  houseSpots.push([52, 6, 4], [52, 11, 4], [52, 24, 4], [52, 29, 4]);
  houseSpots.forEach(([x, y, w], i) => {
    const b = addB('house', x, y, w, 3, 1, 'house', i);
    b.famIdx = i % 18;
  });
  const houses = buildings.filter((b) => b.kind === 'house');

  // ---- plaza + roads
  for (let y = 17; y <= 24; y++) for (let x = 24; x <= 34; x++) set(x, y, T.COBBLE);
  reserve(23, 16, 35, 25);
  const road = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        if (!inb(x, y) || blocked[idx(x, y)]) continue;
        const t = get(x, y);
        if (t === T.GRASS || t === T.SAND) set(x, y, T.PATH);
        reserve(x - 1, y - 1, x + 1, y + 1);
      }
    }
  };
  // bridge
  for (let y = 21; y <= 22; y++) {
    const c = riverCenter(y);
    for (let x = c - 1; x <= c + 1; x++) set(x, y, T.BRIDGE);
  }
  road(0, 21, W - 1, 21); // main street (bridge tiles are skipped by type)
  road(5, 16, 42, 16); // promenade
  road(5, 9, 42, 9); // north lane
  road(5, 28, 42, 28); // south lane
  road(29, 9, 29, 16);
  road(29, 25, 29, 28);
  road(42, 9, 42, 28);
  road(51, 6, 51, 34);
  road(12, 29, 12, 30); // field gate
  road(6, 20, 6, 20); // garden gate
  for (let y = 21; y <= 22; y++) {
    const c = riverCenter(y);
    set(c - 2, y, T.PATH);
    set(c + 2, y, T.PATH);
  }

  // ---- field and herb garden
  for (let y = 31; y <= 35; y++) for (let x = 5; x <= 19; x++) set(x, y, T.FIELD);
  reserve(3, 29, 21, 37);
  for (let y = 18; y <= 19; y++) for (let x = 5; x <= 7; x++) set(x, y, T.GARDEN);
  reserve(3, 16, 9, 21);

  // door paths (BFS to nearest road)
  const isRoad = (t: number) => t === T.PATH || t === T.COBBLE || t === T.BRIDGE;
  for (const b of buildings) {
    const sx = b.doorX;
    const sy = b.doorY;
    if (isRoad(get(sx, sy))) continue;
    const prev = new Int32Array(W * H).fill(-2);
    const q: number[] = [idx(sx, sy)];
    prev[idx(sx, sy)] = -1;
    let found = -1;
    while (q.length && found < 0) {
      const c = q.shift()!;
      const cx = c % W;
      const cy = (c / W) | 0;
      if (isRoad(tiles[c]) && c !== idx(sx, sy)) {
        found = c;
        break;
      }
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inb(nx, ny)) continue;
        const ni = idx(nx, ny);
        if (prev[ni] !== -2 || blocked[ni]) continue;
        const t = tiles[ni];
        if (t === T.WATER || t === T.FIELD || t === T.GARDEN) continue;
        prev[ni] = c;
        q.push(ni);
      }
    }
    if (found >= 0) {
      for (let c = prev[found]; c >= 0; c = prev[c]) tiles[c] = T.PATH;
    }
    tiles[idx(sx, sy)] = T.PATH;
    reserve(sx - 1, sy - 1, sx + 1, sy + 1);
  }

  const addProp = (kind: PropKind, x: number, y: number, v = 0, blocks = true, dir?: number): Prop => {
    const p: Prop = { kind, x, y, v, blocks, dir, active: true };
    propAt[idx(x, y)] = props.length;
    if (blocks) blocked[idx(x, y)] = 1;
    props.push(p);
    return p;
  };

  // ---- fences
  const fenceRect = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue;
        const t = get(x, y);
        if (t !== T.GRASS && t !== T.SAND) continue; // paths leave gates
        if (blocked[idx(x, y)] || propAt[idx(x, y)] >= 0) continue;
        addProp('fence', x, y);
      }
    }
  };
  fenceRect(4, 30, 20, 36);
  fenceRect(4, 17, 8, 20);
  // pasture fence next to the barn
  for (let x = 33; x <= 40; x++) if (get(x, 31) === T.GRASS) addProp('fence', x, 31);
  for (let y = 32; y <= 35; y++) if (get(40, y) === T.GRASS) addProp('fence', 40, y);
  for (let x = 33; x <= 40; x++) if (get(x, 36) === T.GRASS) addProp('fence', x, 36);
  for (let x = 33; x <= 40; x += 3) for (const y of [33]) if (get(x, y) === T.GRASS && x === 36) addProp('haystack', x, y);

  // ---- landmarks
  const well = addProp('well', 29, 20);
  const campfire = addProp('campfire', 32, 22);
  const benchSpots: Station[] = [];
  for (const [bx, by, d] of [[30, 22, 2], [34, 22, 1], [32, 24, 3], [32, 20, 0], [27, 18, 0], [27, 23, 3]] as const) {
    addProp('bench', bx, by, 0, false, d);
    benchSpots.push({ x: bx, y: by, dir: d });
  }
  const torchSpots: [number, number][] = [
    [24, 17], [34, 17], [24, 24], [34, 24], [37, 17], [43, 20], [51, 20], [56, 19],
    [10, 16], [16, 16], [23, 16], [38, 20], [29, 10], [29, 27], [12, 28], [52, 22],
  ];
  for (const [tx, ty] of torchSpots) if (!blocked[idx(tx, ty)] && propAt[idx(tx, ty)] < 0) addProp('torch', tx, ty);
  addProp('anvil', 28, 14);
  addProp('anvil', 28, 15);
  addProp('barrel', 34, 14);
  addProp('barrel', 34, 15);
  addProp('barrel', 42, 14);
  addProp('crate', 36, 17);
  addProp('crate', 41, 17);
  addProp('woodpile', 52, 16);
  addProp('woodpile', 52, 17);
  addProp('stump', 57, 19);
  addProp('haystack', 21, 29);
  addProp('haystack', 26, 33);
  addProp('haystack', 25, 36);
  addProp('scarecrow', 12, 33);
  addProp('sign', 43, 22);
  addProp('sign', 11, 17);
  addProp('crate', 39, 22);
  // boat + dock
  const by = 25;
  const bc = riverCenter(by);
  addProp('boat', bc, by, 0, false);
  const dockY = by;
  addProp('dock', bc - 2, dockY, 0, false);

  // fantasy yards: knights' training, archery range, wizard's circle, dwarf ore
  reserve(9, 17, 22, 24);
  reserve(55, 21, 62, 24);
  addProp('dummy', 16, 19);
  addProp('dummy', 18, 19);
  addProp('target', 11, 23);
  addProp('target', 13, 23);
  addProp('circle', 21, 21, 0, false);
  addProp('ore', 57, 22);
  addProp('ore', 58, 22);
  // alchemist's cauldron, druid's fairy ring, halfling picnic
  reserve(38, 27, 47, 35);
  addProp('cauldron', 43, 29);
  addProp('ring', 42, 33, 0, false);
  addProp('picnic', 39, 29, 0, false);

  // fair stalls (inactive until a fair)
  const fairStalls: Prop[] = [];
  for (const [sx, sy] of [[25, 17], [27, 17], [31, 17], [33, 17], [25, 24], [27, 24]] as const) {
    const p: Prop = { kind: 'stall', x: sx, y: sy, v: fairStalls.length, blocks: false, active: false };
    propAt[idx(sx, sy)] = props.length;
    props.push(p);
    fairStalls.push(p);
  }
  const cart: Prop = { kind: 'cart', x: 26, y: 21, v: 0, blocks: false, active: false };
  props.push(cart);

  // ---- trees, bushes, rocks
  const noise = (x: number, y: number) => {
    const fx = x / 5;
    const fy = y / 5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const a = hash2(x0, y0, seed);
    const b = hash2(x0 + 1, y0, seed);
    const c = hash2(x0, y0 + 1, seed);
    const d = hash2(x0 + 1, y0 + 1, seed);
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      if (tiles[i] !== T.GRASS || blocked[i] || noTree[i] || propAt[i] >= 0) continue;
      const d = Math.min(x, y, W - 1 - x, H - 1 - y);
      const thick = 3 + noise(x, y) * 3.5 + (x > 54 ? 1.2 : 0);
      const r = hash2(x, y, seed + 7);
      if (d < thick) {
        if (r < 0.9) {
          const rv = hash2(x, y, seed + 11);
          addProp('tree', x, y, rv < 0.5 ? 1 : rv < 0.85 ? 0 : 2);
        } else if (r < 0.95) addProp('bush', x, y, 0, true);
      } else if (r < 0.022) {
        addProp('tree', x, y, hash2(x, y, seed + 3) < 0.7 ? 0 : 2);
      } else if (r < 0.04) addProp('bush', x, y, 0, true);
    }
  }

  const world: World = {
    seed, tiles, blocked,
    grid: { w: W, h: H, cost: new Float32Array(W * H) },
    buildings, houses, props, propAt,
    stations: {}, patrol: [],
    well: { x: well.x, y: well.y }, wellFront: { x: 29, y: 21 },
    campfire: { x: campfire.x, y: campfire.y },
    benchSpots, danceSpots: [], fairStalls,
    marketFront: { x: 39, y: 22 }, traderSpot: { x: 26, y: 22 },
    wolfSpawn: { x: 3, y: 33 }, wolfTarget: { x: 3, y: 33 },
    entryEast: { x: W - 1, y: 21 }, entryWest: { x: 0, y: 21 },
    riverCenter, noTree,
  };
  refreshGrid(world);
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    world.danceSpots.push({ x: 32 + Math.cos(ang) * 2.1, y: 22 + Math.sin(ang) * 2.1 });
  }
  void cart;

  // ---- stations
  const st = world.stations;
  const free = (x: number, y: number) => inb(x, y) && world.grid.cost[idx(x, y)] > 0;
  const treeNear = (x: number, y: number): number => {
    for (const [dx, dy, d] of [[0, -1, 3], [1, 0, 2], [-1, 0, 1], [0, 1, 0]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (inb(nx, ny)) {
        const p = propAt[idx(nx, ny)];
        if (p >= 0 && props[p].kind === 'tree') return d;
      }
    }
    return -1;
  };
  const edgeTiles = (x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, n: number): Station[] => {
    const c: { s: Station; d: number }[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!free(x, y) || tiles[idx(x, y)] !== T.GRASS) continue;
        const d = treeNear(x, y);
        if (d >= 0) c.push({ s: { x, y, dir: d }, d: Math.hypot(x - cx, y - cy) + hash2(x, y, seed) * 2 });
      }
    }
    c.sort((a, b) => a.d - b.d);
    return c.slice(0, n).map((e) => e.s);
  };
  st.farmer = [];
  for (let y = 31; y <= 35; y += 2) for (let x = 6; x <= 18; x += 2) st.farmer.push({ x, y, dir: 3 });
  st.smith = [{ x: 27, y: 14, dir: 2 }, { x: 27, y: 15, dir: 2 }];
  st.baker = [{ x: 18, y: 17, dir: 3 }, { x: 16, y: 17, dir: 3 }, { x: 20, y: 16, dir: 3 }];
  st.innkeeper = [{ x: 39, y: 17, dir: 3 }, { x: 40, y: 17, dir: 3 }, { x: 38, y: 17, dir: 3 }];
  st.lumberjack = edgeTiles(54, 6, 60, 34, 55, 20, 14);
  st.hunter = edgeTiles(3, 10, 9, 36, 5, 24, 8).concat(edgeTiles(10, 2, 40, 6, 20, 5, 6));
  // fisher: west bank next to water
  st.fisher = [];
  for (let y = 23; y <= 36; y++) {
    const c = riverCenter(y);
    for (const x of [c - 2, c + 2]) {
      if (free(x, y) && !propAt[idx(x, y)]) st.fisher.push({ x, y, dir: x < c ? 2 : 1 });
    }
  }
  st.fisher = st.fisher.filter((s) => !(s.x === bc - 2 && s.y === dockY));
  st.fisher.unshift({ x: bc - 2, y: dockY, dir: 2 });
  st.merchant = [{ x: 38, y: 22, dir: 3 }, { x: 40, y: 22, dir: 3 }, { x: 37, y: 22, dir: 3 }];
  st.priest = [{ x: 11, y: 17, dir: 3 }, { x: 12, y: 17, dir: 3 }];
  st.herbalist = [{ x: 5, y: 18, dir: 3 }, { x: 6, y: 18, dir: 3 }, { x: 7, y: 18, dir: 3 }, { x: 5, y: 19, dir: 3 }, { x: 6, y: 19, dir: 3 }, { x: 7, y: 19, dir: 3 }];
  st.bard = [{ x: 31, y: 22, dir: 2 }, { x: 33, y: 22, dir: 1 }, { x: 37, y: 17, dir: 3 }];
  st.elder = benchSpots.slice(0, 4);
  st.knight = [{ x: 16, y: 20, dir: 3 }, { x: 18, y: 20, dir: 3 }];
  st.elf = [{ x: 11, y: 19, dir: 0 }, { x: 13, y: 19, dir: 0 }, { x: 12, y: 19, dir: 0 }];
  st.wizard = [{ x: 21, y: 21, dir: 0 }, { x: 20, y: 21, dir: 0 }];
  st.dwarf = [{ x: 57, y: 23, dir: 3 }, { x: 58, y: 23, dir: 3 }, { x: 56, y: 22, dir: 2 }];
  st.alchemist = [{ x: 42, y: 30, dir: 3 }, { x: 44, y: 30, dir: 3 }, { x: 43, y: 30, dir: 3 }];
  st.druid = [{ x: 42, y: 33, dir: 3 }, { x: 41, y: 33, dir: 0 }, { x: 43, y: 33, dir: 0 }];
  st.halfling = [{ x: 39, y: 29, dir: 3 }, { x: 38, y: 29, dir: 3 }, { x: 40, y: 29, dir: 3 }];
  st.child = [];
  st.guard = [];
  world.patrol = [
    { x: 29, y: 22 }, { x: 43, y: 21 }, { x: 51, y: 21 }, { x: 30, y: 16 }, { x: 30, y: 28 },
    { x: 42, y: 15 }, { x: 12, y: 28 }, { x: 54, y: 20 }, { x: 18, y: 16 },
  ];
  // wolf: free tile at the west forest edge near the field
  const wt = edgeTiles(2, 28, 5, 37, 4, 33, 1)[0];
  if (wt) {
    world.wolfSpawn = { x: wt.x - 1 >= 0 ? wt.x : wt.x, y: wt.y };
    world.wolfTarget = { x: 3, y: 33 };
  }
  // everything must be passable
  for (const s of Object.values(st)) for (const q of s) if (!free(q.x, q.y)) { /* filtered in sim */ }
  return world;
}
