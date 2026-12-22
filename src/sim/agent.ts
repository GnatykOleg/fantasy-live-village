import type { Needs, Schedule } from './ai';
import type { Personality, ProfId } from './professions';

export type Anim = 'idle' | 'work' | 'sit' | 'sleep' | 'dance' | 'play' | 'pray' | 'music' | 'guard';

export type Step =
  | { k: 'go'; x: number; y: number; enter?: number; run?: boolean; spread?: boolean }
  | { k: 'do'; dur: number; anim: Anim; emoji?: string; fx?: string; until?: string }
  | { k: 'exit' };

export interface Task {
  kind: string;
  /** i18n key (task.*, work.*) */
  label: string;
  lp?: Record<string, string | number>;
  emoji: string;
  steps: Step[];
  i: number;
  t: number;
}

export interface Inv {
  wood: number;
  wheat: number;
  fish: number;
  meat: number;
  herb: number;
  bread: number;
  tools: number;
  ore: number;
}

export interface Look {
  skin: number;
  hair: number;
  hairStyle: number;
  tunic: number;
  pants: number;
  beard: boolean;
  accent: number;
}

export type AgentKind = 'villager' | 'trader' | 'wolf' | 'pet';

export interface Agent {
  id: number;
  kind: AgentKind;
  nameIdx: number;
  famIdx: number;
  species?: 'cat' | 'dog' | 'chicken';
  owner?: number;
  prof: ProfId;
  personality: Personality;
  gender: 'm' | 'f';
  home: number;
  stationIdx: number;
  look: Look;
  x: number;
  y: number;
  px: number;
  py: number;
  dir: number;
  needs: Needs;
  inv: Inv;
  coins: number;
  task: Task | null;
  path: number[] | null;
  pi: number;
  inside: number;
  anim: Anim;
  animT: number;
  walkT: number;
  moving: boolean;
  runMul: number;
  bubble: string;
  bubbleT: number;
  emojiCd: number;
  talk: { with: number; t: number; sw: number; my: boolean } | null;
  talkCd: number;
  friends: Map<number, number>;
  stuck: number;
  sched: Schedule;
  shiftVariant: number;
  wasWorking: boolean;
  socialTick: number;
  ox: number;
  oy: number;
  scared: boolean;
  failCd: number;
}

export const emptyInv = (): Inv => ({ wood: 0, wheat: 0, fish: 0, meat: 0, herb: 0, bread: 0, tools: 0, ore: 0 });
