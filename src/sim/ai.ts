import { PROFESSIONS, type Personality, type ProfId } from './professions';

export type Intent = 'sleep' | 'eat' | 'work' | 'social' | 'relax';

export interface Needs {
  hunger: number; // 100 = full
  energy: number; // 100 = rested
  social: number; // 100 = content
  mood: number; // 100 = happy
}

export interface Schedule {
  work: [number, number][];
  sleep: [number, number];
}

export function inRange(h: number, a: number, b: number): boolean {
  const hh = ((h % 24) + 24) % 24;
  const aa = ((a % 24) + 24) % 24;
  const bb = ((b % 24) + 24) % 24;
  return aa <= bb ? hh >= aa && hh < bb : hh >= aa || hh < bb;
}

/** Daily routine of a villager: depends on profession, personality and shift variant (guards). */
export function scheduleFor(prof: ProfId, personality: Personality, variant = 0): Schedule {
  const p = PROFESSIONS[prof];
  let work = p.shifts.map((s) => [...s] as [number, number]);
  let sleep: [number, number] = [...p.sleep];
  if (prof === 'guard' && variant === 1) {
    work = [[19, 6.5]];
    sleep = [8.5, 17];
  }
  if (personality === 'lazy') {
    sleep[1] += 0.9;
    work = work.map(([a, b]) => [a + 0.6, b - 0.4]);
  } else if (personality === 'hardworking') {
    sleep[1] -= 0.3;
    work = work.map(([a, b]) => [a - 0.3, b + 0.5]);
  }
  return { work, sleep };
}

export const isWorkTime = (h: number, s: Schedule) => s.work.some(([a, b]) => inRange(h, a, b));
export const isSleepTime = (h: number, s: Schedule) => inRange(h, s.sleep[0], s.sleep[1]);
export const isMealTime = (h: number) => inRange(h, 6.5, 8) || inRange(h, 12, 13.5) || inRange(h, 18.5, 20);
export const isEvening = (h: number) => inRange(h, 18, 22.5);

export type Scores = Record<Intent, number>;

export function scoreIntents(i: { hour: number; needs: Needs; personality: Personality; sched: Schedule; prof: ProfId }): Scores {
  const { hour, needs, personality, sched } = i;
  const sleepWin = isSleepTime(hour, sched);
  const working = isWorkTime(hour, sched);
  const lazy = personality === 'lazy';
  const hard = personality === 'hardworking';
  const soc = personality === 'social';

  let sleep = sleepWin ? 1.35 + (100 - needs.energy) / 250 : 0;
  if (needs.energy < 15) sleep = Math.max(sleep, 1.1 + (15 - needs.energy) / 30);

  const hungerNeed = (100 - needs.hunger) / 100;
  let eat = needs.hunger >= 88 ? 0 : hungerNeed * 1.5 + (needs.hunger < 80 && isMealTime(hour) ? 0.35 : 0);
  if (sleepWin && needs.hunger > 25) eat *= 0.3;

  let work = working ? (hard ? 1.25 : lazy ? 0.85 : 1.05) * (0.6 + needs.energy / 250) : 0;
  if (sleepWin && !working) work = 0;

  let social = ((100 - needs.social) / 100) * (soc ? 1.3 : lazy ? 0.9 : 0.8);
  if (isEvening(hour) && !working) social += 0.5;
  if (working) social *= 0.5;
  if (sleepWin) social *= 0.2;

  let relax = ((100 - needs.mood) / 100) * 0.8 + (lazy ? 0.25 : 0.05);
  if (!working && !sleepWin) relax += 0.25;
  if (sleepWin) relax *= 0.1;

  return { sleep, eat, work, social, relax };
}

const ORDER: Intent[] = ['sleep', 'eat', 'work', 'social', 'relax'];
export function chooseIntent(s: Scores, jitter: (() => number) | null = null): Intent {
  let best: Intent = 'relax';
  let bv = -1;
  for (const k of ORDER) {
    const v = s[k] + (jitter ? (jitter() - 0.5) * 0.12 : 0);
    if (v > bv) {
      bv = v;
      best = k;
    }
  }
  return best;
}
