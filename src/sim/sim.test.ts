import { describe, expect, it } from 'vitest';
import { Simulation, DAY_SECONDS } from './sim';

function advanceToHour(s: Simulation, h: number) {
  let guard = 0;
  while (Math.abs(s.hour - h) > 0.05 && guard++ < 200000) s.step(1 / 20);
}

describe('simulation', () => {
  it('is deterministic for the same seed', () => {
    const a = new Simulation(42, 30);
    const b = new Simulation(42, 30);
    a.advance(40);
    b.advance(40);
    expect(a.agents.map((x) => [x.x.toFixed(3), x.y.toFixed(3), x.task?.kind])).toEqual(b.agents.map((x) => [x.x.toFixed(3), x.y.toFixed(3), x.task?.kind]));
    expect(a.log.length).toBe(b.log.length);
  });

  it('different seeds give different villages', () => {
    const a = new Simulation(1, 20);
    const b = new Simulation(2, 20);
    expect(a.agents.map((x) => `${x.nameIdx}${x.look.hair}`).join()).not.toBe(b.agents.map((x) => `${x.nameIdx}${x.look.hair}`).join());
  });

  it('most villagers are asleep indoors at 3am and at work in the morning', () => {
    const s = new Simulation(7, 40, 20 * 60);
    advanceToHour(s, 3);
    const v = s.agents.filter((a) => a.kind === 'villager' && a.prof !== 'guard' && a.prof !== 'baker' && a.prof !== 'innkeeper' && a.prof !== 'bard');
    const asleep = v.filter((a) => a.inside === a.home && a.anim === 'sleep').length;
    expect(asleep / v.length).toBeGreaterThan(0.7);
    advanceToHour(s, 10.5);
    const farmers = s.agents.filter((a) => a.prof === 'farmer');
    const smiths = s.agents.filter((a) => a.prof === 'smith');
    const busy = [...farmers, ...smiths].filter((a) => a.task && ['work', 'eat', 'wage', 'deliver'].includes(a.task.kind)).length;
    expect(busy / (farmers.length + smiths.length)).toBeGreaterThan(0.6);
  });

  it('handles 100 villagers through a full day and events without errors', () => {
    const s = new Simulation(5, 100);
    s.trigger('trader');
    s.trigger('fair');
    s.advance(60);
    s.trigger('fire');
    s.advance(60);
    s.trigger('storm');
    s.advance(30);
    s.trigger('wolf');
    s.trigger('dragon');
    s.advance(DAY_SECONDS);
    expect(s.agents.filter((a) => a.kind === 'villager').length).toBe(100);
    expect(s.agents.some((a) => a.kind === 'pet')).toBe(true);
    for (const a of s.agents) {
      expect(Number.isFinite(a.x) && Number.isFinite(a.y)).toBe(true);
    }
  });

  it('changing population keeps survivors', () => {
    const s = new Simulation(3, 40);
    s.setPopulation(10);
    expect(s.agents.filter((a) => a.kind === 'villager').length).toBe(10);
    s.setPopulation(60);
    expect(s.agents.filter((a) => a.kind === 'villager').length).toBe(60);
  });
});

describe('new fantasy cast', () => {
  it('alchemist, druid and halfling have reachable work stations', async () => {
    const { Simulation } = await import('./sim');
    const sim = new Simulation(7, 100);
    for (const prof of ['alchemist', 'druid', 'halfling'] as const) {
      expect(sim.agents.some((a) => a.prof === prof)).toBe(true);
      expect(sim.world.stations[prof].length).toBeGreaterThan(0);
    }
  });
});

describe('fantasy events', () => {
  it('every new event starts, runs and ends without errors', () => {
    const sim = new Simulation(11, 60, 12 * 60);
    for (const k of ['meteor', 'rainbow', 'fairies', 'eclipse', 'treasure', 'unicorn'] as const) {
      // a naturally scheduled event of the same family may already be running
      for (let i = 0; i < 60 * 200 && !sim.trigger(k); i++) sim.update(1 / 60);
      const active = k === 'treasure' ? sim.treasure : k === 'unicorn' ? sim.unicorn : sim.magic;
      expect(active).not.toBeNull();
      for (let i = 0; i < 60 * 140; i++) sim.update(1 / 60);
    }
    expect(sim.magic).toBeNull();
    expect(sim.unicorn).toBeNull();
  });
  it('someone can claim the treasure', () => {
    const sim = new Simulation(5, 60, 12 * 60);
    sim.trigger('treasure');
    for (let i = 0; i < 60 * 150 && sim.treasure; i++) sim.update(1 / 60);
    expect(sim.treasure).toBeNull();
    expect(sim.log.some((l) => l.key === 'log.treasureFound' || l.key === 'log.treasureLost')).toBe(true);
  });
});

describe('wolf reaction', () => {
  it('villagers hide and defenders go after the wolf', () => {
    const sim = new Simulation(3, 60, 12 * 60);
    sim.trigger('wolf');
    for (let i = 0; i < 60 * 12; i++) sim.update(1 / 60);
    const v = sim.agents.filter((a) => a.kind === 'villager');
    const hiding = v.filter((a) => a.task?.kind === 'hide').length;
    const defending = v.filter((a) => a.task?.kind === 'defend').length;
    expect(hiding).toBeGreaterThan(v.length * 0.5);
    expect(defending).toBeGreaterThan(0);
  });
});

describe('stress', () => {
  it('survives several seeds with every event and keeps agents sane', () => {
    const kinds = ['fair', 'storm', 'fire', 'trader', 'festival', 'wolf', 'dragon', 'meteor', 'eclipse', 'treasure', 'unicorn', 'fog'] as const;
    for (const seed of [1, 2, 3, 99, 4242]) {
      const sim = new Simulation(seed, 100);
      let t = 0;
      for (let i = 0; i < 60 * 300 * 2; i++) {
        if (i % (60 * 40) === 0) sim.trigger(kinds[(t++ + seed) % kinds.length]);
        sim.update(1 / 60);
      }
      for (const a of sim.agents) {
        expect(Number.isFinite(a.x) && Number.isFinite(a.y)).toBe(true);
        expect(a.x).toBeGreaterThan(-8);
        expect(a.x).toBeLessThan(72);
        expect(a.needs.hunger).toBeGreaterThanOrEqual(0);
        expect(a.needs.mood).toBeLessThanOrEqual(100);
      }
      const walkers = sim.agents.filter((a) => a.kind === 'villager' && a.inside < 0);
      const frozen = walkers.filter((a) => !a.task && !a.path && !a.talk);
      expect(frozen.length).toBeLessThan(walkers.length * 0.2 + 1);
    }
  }, 60000);
});
