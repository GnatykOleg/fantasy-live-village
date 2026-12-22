# Living Village

A fantasy village on canvas 2D: up to 100 villagers walk the paths, work, eat, chat and sleep. Fairs, storms, fires, visiting traders, festivals, a night wolf, a ghost and even a dragon turn up now and then. The UI is available in Ukrainian and English (switch with the UK/EN buttons).

## Run

```bash
npm install && npm run dev      # http://localhost:3000
npm test                        # vitest: A*, daily routine, determinism
```

URL params: `?seed=123&pop=60&hour=19.5&lang=en` (seed, population, start hour, language).
Controls: drag or WASD — camera, wheel — zoom, `Space` — pause, `1/2/3` — speed, `M` — sound, `Esc` — deselect.
Seasons (spring, summer, autumn, winter) change the colours and add falling petals, leaves or snow; `?season=winter` selects one. The 👥 button opens a searchable villager list, hovering a villager shows a tooltip, `H` hides all panels, and on phones the top bar collapses behind ⚙.
Interaction: click a villager for a card (call, feed, cheer up, give coins, rest), right-click the map to send the selected villager; click a building to see who is inside and who lives there; click the campfire to stoke it; the left panel triggers events, weather and time of day; click an event banner to jump to it; the log panel can be collapsed.

Cast: farmers, smiths, bakers, innkeepers, lumberjacks, fishers, merchants, guards, priests, bards, hunters, herbalists, plus a knight (sword practice), a wizard (magic circle), a dwarf miner, an elf archer, an alchemist (bubbling cauldron, occasional explosions), a druid (fairy ring) and a halfling (picnics), pets and children. Rare visitors and events: a dragon (circles, lands, rests), a ghost near the chapel, a unicorn, a meteor shower, a rainbow, a fairy swarm, an eclipse and a hidden treasure chest that villagers race to find.

Sound and music are synthesized with WebAudio (`src/audio/engine.ts`, no asset files). Audio starts after the first click.

## Structure

```
src/sim/      simulation (pure TS, no React or DOM)
  rng.ts          seeded RNG (mulberry32) — determinism
  world.ts        64x40 map generation, buildings, props, work stations
  pathfinding.ts  A* (8 directions, no corner cutting)
  professions.ts  professions, shifts, population roster
  ai.ts           utility AI and schedule (pure functions, unit-tested)
  agent.ts        agent, task and step types
  sim.ts          Simulation: needs, tasks, movement, talk, economy
  events.ts       events, weather, dragon, ghost, pets
src/i18n/     names.ts (names per language), dict.ts (uk/en strings)
src/audio/    engine.ts — music and sound effects (WebAudio)
src/render/   canvas renderer (pixel art drawn in code)
src/ui/       React interface (panels, cards, log)
```

The simulation is language-agnostic: log entries and task labels are i18n keys plus params; names are stored as indices and resolved by the UI. The simulation runs at a fixed 1/60 s step; one day = 300 s of real time at x1.

## Add a profession

1. `src/sim/professions.ts`: add the id to `ProfId`, an entry in `PROFESSIONS` and `PROF_ORDER`.
2. `src/sim/world.ts`: add work stations `st.<id> = [...]`.
3. `src/sim/sim.ts`, `buildWork`: add a `case '<id>'` branch.
4. `src/render/characters.ts`: clothes colours and hat; tool in `tiles.ts`.
5. `src/i18n/dict.ts`: `prof.<id>`, `work.<id>`, `place.<id>` in both languages.

## Add a building

1. `world.ts`: `addB('<kind>', x, y, w, h, dx, '<kind>')` and the kind in `BuildingKind`.
2. `src/render/buildings.ts`: drawing function and a branch in `makeBuildingSprite`.
3. `dict.ts`: `b.<kind>` and `k.<kind>`.

## Add an event

`events.ts`: type in `EventKind`, a branch in `startEvent`, villager reactions in `villagerOverride`; the `EVENTS` array in `src/ui/VillageApp.tsx`; `ev.<kind>` and `log.*` strings in `dict.ts`.
