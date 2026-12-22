import { describe, expect, it } from 'vitest';
import { chooseIntent, scheduleFor, scoreIntents, isSleepTime, isWorkTime, inRange } from './ai';
import { buildRoster, PROFESSIONS, type ProfId } from './professions';

const fresh = { hunger: 80, energy: 90, social: 70, mood: 70 };
const pick = (prof: ProfId, hour: number, needs = fresh, p: 'social' | 'hardworking' | 'lazy' = 'hardworking') =>
  chooseIntent(scoreIntents({ hour, needs, personality: p, sched: scheduleFor(prof, p), prof }));

describe('inRange', () => {
  it('handles ranges wrapping over midnight', () => {
    expect(inRange(23, 21, 5)).toBe(true);
    expect(inRange(3, 21, 5)).toBe(true);
    expect(inRange(12, 21, 5)).toBe(false);
  });
});

describe('daily routine', () => {
  it('blacksmith works in the morning and sleeps at night', () => {
    expect(pick('smith', 10)).toBe('work');
    expect(pick('smith', 3, { ...fresh, energy: 40 })).toBe('sleep');
  });
  it('eats when hungry at lunch time', () => {
    expect(pick('farmer', 12.7, { ...fresh, hunger: 35 })).toBe('eat');
  });
  it('baker starts before dawn while a farmer still sleeps', () => {
    const baker = scheduleFor('baker', 'social');
    const farmer = scheduleFor('farmer', 'social');
    expect(isWorkTime(5, baker)).toBe(true);
    expect(isSleepTime(5, farmer)).toBe(true);
  });
  it('innkeeper works in the evening', () => {
    expect(pick('innkeeper', 20)).toBe('work');
  });
  it('night guards sleep during the day and work at night', () => {
    const night = scheduleFor('guard', 'social', 1);
    expect(isWorkTime(23, night)).toBe(true);
    expect(isSleepTime(12, night)).toBe(true);
  });
  it('lazy villagers wake later than hardworking ones', () => {
    const lazy = scheduleFor('farmer', 'lazy');
    const hard = scheduleFor('farmer', 'hardworking');
    expect(lazy.sleep[1]).toBeGreaterThan(hard.sleep[1]);
  });
  it('socialises by the fire in the evening when off duty', () => {
    expect(pick('farmer', 20, { hunger: 90, energy: 80, social: 25, mood: 70 }, 'social')).toBe('social');
  });
  it('very tired villagers sleep even in the daytime', () => {
    expect(pick('farmer', 14, { ...fresh, energy: 5 })).toBe('sleep');
  });
});

describe('roster', () => {
  it('contains all professions for a small village and exactly N entries', () => {
    const r = buildRoster(100);
    expect(r).toHaveLength(100);
    expect(new Set(r.slice(0, 18)).size).toBe(18);
    for (const p of Object.keys(PROFESSIONS)) expect(r).toContain(p);
  });
});
