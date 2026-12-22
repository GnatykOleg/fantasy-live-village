export type ProfId =
  | 'farmer' | 'smith' | 'baker' | 'innkeeper' | 'lumberjack' | 'fisher' | 'merchant'
  | 'guard' | 'priest' | 'child' | 'elder' | 'bard' | 'hunter' | 'herbalist'
  | 'knight' | 'wizard' | 'dwarf' | 'elf' | 'alchemist' | 'druid' | 'halfling';

export type ToolId =
  | 'hoe' | 'hammer' | 'tray' | 'mug' | 'axe' | 'rod' | 'bag' | 'spear' | 'cross'
  | 'none' | 'cane' | 'lute' | 'bow' | 'staff' | 'sword' | 'pick' | 'wand';

export interface ProfDef {
  id: ProfId;
  emoji: string;
  tool: ToolId;
  /** work windows in hours (may wrap midnight) */
  shifts: [number, number][];
  sleep: [number, number];
  /** share of population */
  weight: number;
}

/** Display texts live in src/i18n (keys: prof.<id>, work.<id>, place.<id>). */
export const PROFESSIONS: Record<ProfId, ProfDef> = {
  farmer:     { id: 'farmer', emoji: '🌾', tool: 'hoe', shifts: [[7, 12], [13.5, 17.5]], sleep: [21.5, 5.5], weight: 14 },
  smith:      { id: 'smith', emoji: '⚒️', tool: 'hammer', shifts: [[8, 12], [13.5, 17.5]], sleep: [22, 6], weight: 5 },
  baker:      { id: 'baker', emoji: '🍞', tool: 'tray', shifts: [[4.5, 11]], sleep: [19.5, 4], weight: 4 },
  innkeeper:  { id: 'innkeeper', emoji: '🍺', tool: 'mug', shifts: [[10, 23.5]], sleep: [0.5, 8.5], weight: 3 },
  lumberjack: { id: 'lumberjack', emoji: '🪓', tool: 'axe', shifts: [[7, 12], [13, 17]], sleep: [21.5, 5.5], weight: 8 },
  fisher:     { id: 'fisher', emoji: '🎣', tool: 'rod', shifts: [[5, 10], [16, 19.5]], sleep: [21, 4.5], weight: 7 },
  merchant:   { id: 'merchant', emoji: '💰', tool: 'bag', shifts: [[9, 12.5], [14, 18]], sleep: [22.5, 7], weight: 5 },
  guard:      { id: 'guard', emoji: '🛡️', tool: 'spear', shifts: [[6, 18]], sleep: [21.5, 5], weight: 6 },
  priest:     { id: 'priest', emoji: '🙏', tool: 'cross', shifts: [[6, 12], [15, 18]], sleep: [21.5, 5], weight: 2 },
  child:      { id: 'child', emoji: '⚽', tool: 'none', shifts: [[9, 12], [14, 18]], sleep: [20.5, 6.5], weight: 14 },
  elder:      { id: 'elder', emoji: '🧓', tool: 'cane', shifts: [[9.5, 12], [14, 17]], sleep: [21, 6.5], weight: 3 },
  bard:       { id: 'bard', emoji: '🎵', tool: 'lute', shifts: [[16.5, 23]], sleep: [1.5, 10], weight: 3 },
  hunter:     { id: 'hunter', emoji: '🏹', tool: 'bow', shifts: [[5, 11]], sleep: [20.5, 4.5], weight: 5 },
  herbalist:  { id: 'herbalist', emoji: '🌿', tool: 'staff', shifts: [[7.5, 12.5], [15, 18]], sleep: [22.5, 6.5], weight: 4 },
  knight:     { id: 'knight', emoji: '⚔️', tool: 'sword', shifts: [[7, 12], [14, 18]], sleep: [22, 6], weight: 3 },
  wizard:     { id: 'wizard', emoji: '🔮', tool: 'wand', shifts: [[9.5, 13], [18, 25.5]], sleep: [2, 9], weight: 3 },
  dwarf:      { id: 'dwarf', emoji: '⛏️', tool: 'pick', shifts: [[6.5, 12], [13, 17]], sleep: [22, 5.5], weight: 3 },
  elf:        { id: 'elf', emoji: '🧝', tool: 'bow', shifts: [[6, 11], [16, 21]], sleep: [23, 6], weight: 3 },
  alchemist:  { id: 'alchemist', emoji: '🧪', tool: 'none', shifts: [[9, 13], [15, 22]], sleep: [0.5, 8], weight: 3 },
  druid:      { id: 'druid', emoji: '🌳', tool: 'staff', shifts: [[5.5, 11], [15, 19]], sleep: [21.5, 5], weight: 3 },
  halfling:   { id: 'halfling', emoji: '🥧', tool: 'none', shifts: [[8, 10], [11, 13], [15, 17], [19, 21]], sleep: [22, 7], weight: 3 },
};

export const PROF_ORDER: ProfId[] = [
  'farmer', 'smith', 'baker', 'innkeeper', 'lumberjack', 'fisher', 'merchant', 'guard',
  'priest', 'elder', 'bard', 'hunter', 'herbalist', 'knight', 'wizard', 'dwarf', 'elf', 'alchemist', 'druid', 'halfling', 'child',
];

/** Deterministic roster of 100 professions; any prefix keeps the mix balanced. */
export function buildRoster(total = 100): ProfId[] {
  const sumW = PROF_ORDER.reduce((s, p) => s + PROFESSIONS[p].weight, 0);
  const quota: Record<string, number> = {};
  let assigned = 0;
  for (const p of PROF_ORDER) {
    quota[p] = Math.max(1, Math.floor((PROFESSIONS[p].weight / sumW) * total));
    assigned += quota[p];
  }
  let k = 0;
  while (assigned < total) {
    quota[PROF_ORDER[k % PROF_ORDER.length]]++;
    assigned++;
    k++;
  }
  const out: ProfId[] = [];
  const used: Record<string, number> = {};
  // order of "importance" for the first people: key trades first
  const first: ProfId[] = ['farmer', 'smith', 'baker', 'innkeeper', 'guard', 'wizard', 'lumberjack', 'dwarf', 'priest', 'merchant', 'knight', 'fisher', 'elf', 'child', 'elder', 'bard', 'hunter', 'herbalist', 'alchemist', 'druid', 'halfling'];
  for (const p of first) {
    out.push(p);
    used[p] = 1;
  }
  // then weighted round-robin by remaining fraction
  while (out.length < total) {
    let best: ProfId | null = null;
    let bestScore = -1;
    for (const p of PROF_ORDER) {
      const u = used[p] ?? 0;
      if (u >= quota[p]) continue;
      const score = quota[p] / (u + 0.5);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best) break;
    out.push(best);
    used[best] = (used[best] ?? 0) + 1;
  }
  return out;
}

export type Personality = 'social' | 'hardworking' | 'lazy';
