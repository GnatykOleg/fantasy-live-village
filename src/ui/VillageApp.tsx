'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Simulation, type LogEntry } from '../sim/sim';
import { PROFESSIONS } from '../sim/professions';
import { tr, firstName, surname, type Lang, type Params } from '../i18n/dict';
import { Renderer } from '../render/renderer';
import type { Season } from '../render/pixel';
import type { EventKind } from '../sim/events';
import type { Agent } from '../sim/agent';
import type { Building } from '../sim/world';
import { AudioEngine } from '../audio/engine';

const SAVE_KEY = 'live-village-v1';
const EVENTS: EventKind[] = ['fair', 'storm', 'rain', 'fog', 'clear', 'fire', 'trader', 'festival', 'wolf', 'dragon', 'meteor', 'rainbow', 'fairies', 'eclipse', 'treasure', 'unicorn'];
const TIMES: [string, number][] = [['morning', 6.5], ['day', 12], ['evening', 18.5], ['night', 23]];
const ITEM_EMOJI: Record<string, string> = { wood: '🪵', wheat: '🌾', fish: '🐟', meat: '🍖', herb: '🌿', bread: '🍞', tools: '🔧', ore: '⛏️' };

const fmtTime = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const partKey = (h: number) => (h < 5 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'day' : h < 21 ? 'evening' : 'night');
const partIcon: Record<string, string> = { night: '🌙', morning: '🌅', day: '☀️', evening: '🌇' };
const WEATHER_ICON: Record<string, string> = { clear: '☀️', rain: '🌧️', storm: '⛈️', fog: '🌫️' };

type Sx = { key: string; params?: Params };
interface BCard { id: number; name: Sx; kind: string; occupants: number; burning: boolean; residents: { id: number; nameIdx: number; famIdx: number; gender: 'm' | 'f'; emoji: string }[] }

function bcardOf(sim: Simulation, b: Building): BCard {
  const residents = sim.agents.filter((a) => a.kind === 'villager' && a.home === b.id).map((a) => {
    const n = sim.nameTable.get(a.id)!;
    return { id: a.id, ...n, emoji: PROFESSIONS[a.prof].emoji };
  });
  return { id: b.id, name: { key: `b.${b.name}`, params: { fam: b.famIdx } }, kind: b.kind, occupants: b.occupants, burning: b.burning > 0, residents };
}

interface Person { id: number; emoji: string; prof: string; action: Sx; mood: number }

interface Hud {
  people: Person[];
  hour: number; day: number; weather: string; pop: number; speed: number; paused: boolean;
  log: LogEntry[]; banners: string[]; summon: boolean; bcard: BCard | null;
  card: null | {
    id: number; prof: string; emoji: string; personality: string; action: Sx; actionEmoji: string; home: Sx; coins: number;
    needs: [string, number, string][]; inv: string; friends: [number, number][]; mood: string;
  };
}

function cardOf(sim: Simulation, a: Agent): NonNullable<Hud['card']> {
  const P = PROFESSIONS[a.prof];
  const inv = Object.entries(a.inv).filter(([, v]) => v > 0).map(([k, v]) => `${ITEM_EMOJI[k] ?? k}×${v}`).join('  ');
  const n = a.needs;
  const hb = sim.world.buildings[a.home];
  const mood = n.mood > 75 ? '😄' : n.mood > 50 ? '🙂' : n.mood > 30 ? '😐' : '😢';
  return {
    id: a.id, prof: a.prof, emoji: P.emoji, personality: a.personality,
    action: sim.taskLabel(a), actionEmoji: a.task?.emoji ?? '', home: { key: `b.${hb.name}`, params: { fam: hb.famIdx } }, coins: a.coins,
    needs: [['need.hunger', n.hunger, '#e0a23a'], ['need.energy', n.energy, '#5a8ae0'], ['need.social', n.social, '#6bbf59'], ['need.mood', n.mood, '#e87bb3']],
    inv, friends: sim.topFriends(a).map((f) => [f.agent.id, Math.round(f.value)] as [number, number]), mood,
  };
}

export default function VillageApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Simulation | null>(null);
  const rendRef = useRef<Renderer | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [pop, setPop] = useState(40);
  const [follow, setFollow] = useState(false);
  const [bubbles, setBubbles] = useState(true);
  const audioRef = useRef<AudioEngine | null>(null);
  const summonRef = useRef(false);
  const bselRef = useRef<number | null>(null);
  const [lang, setLang] = useState<Lang>('en');
  const langRef = useRef<Lang>('en');
  const [logOpen, setLogOpen] = useState(true);
  const [evOpen, setEvOpen] = useState(true);
  const [season, setSeason] = useState<Season>('summer');
  const [listOpen, setListOpen] = useState(false);
  const listRef = useRef(false);
  const [query, setQuery] = useState('');
  const [uiHidden, setUiHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tip, setTip] = useState<{ x: number; y: number; id: number } | null>(null);
  const [sound, setSound] = useState({ muted: false, music: 50, sfx: 70, started: false });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    try {
      const sl = localStorage.getItem(SAVE_KEY + '-lang');
      const l: Lang = params.get('lang') === 'en' || params.get('lang') === 'uk' ? (params.get('lang') as Lang) : sl === 'uk' || sl === 'en' ? sl : navigator.language.toLowerCase().startsWith('uk') ? 'uk' : 'en';
      langRef.current = l; setLang(l);
      setLogOpen(localStorage.getItem(SAVE_KEY + '-log') !== '0' && window.innerWidth > 900);
      if (window.innerWidth <= 900) setEvOpen(false);
    } catch { /* ignore */ }
    const qs = params.get('season') ?? (() => { try { return localStorage.getItem(SAVE_KEY + '-season'); } catch { return null; } })();
    const initSeason = (['spring', 'summer', 'autumn', 'winter'] as const).find((x) => x === qs);
    let saved: { seed?: number; pop?: number; minutes?: number } = {};
    try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { /* ignore */ }
    const seed = Number(params.get('seed') ?? saved.seed ?? 20240611);
    const population = Number(params.get('pop') ?? saved.pop ?? 40);
    const startH = params.get('hour') ? Number(params.get('hour')) * 60 : saved.minutes ?? 6.5 * 60;
    const sim = new Simulation(seed, population, startH);
    simRef.current = sim;
    setPop(population);
    const canvas = canvasRef.current!;
    const rend = new Renderer(canvas, sim);
    rendRef.current = rend;
    const audio = new AudioEngine();
    try {
      const sv = JSON.parse(localStorage.getItem(SAVE_KEY + '-audio') || '{}');
      if (typeof sv.music === 'number') audio.musicVol = sv.music;
      if (typeof sv.sfx === 'number') audio.sfxVol = sv.sfx;
      if (sv.muted) audio.muted = true;
      setSound({ muted: audio.muted, music: Math.round(audio.musicVol * 100), sfx: Math.round(audio.sfxVol * 100), started: false });
    } catch { /* ignore */ }
    audioRef.current = audio;
    const wake = () => {
      if (!audio.started) { audio.start(); audio.setVolumes(); setSound((s0) => ({ ...s0, started: true })); }
    };
    const keys = new Set<string>();
    const resize = () => {
      rend.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
    };
    resize();
    rend.zoom = Math.max(1.6, Math.min(2.6, window.innerWidth / 640));
    rend.centerOn(30, 19);
    if (initSeason) { rend.setSeason(initSeason); setSeason(initSeason); }
    window.addEventListener('resize', resize);
    (window as unknown as Record<string, unknown>).__village = { sim, rend };

    // input
    let drag: { x: number; y: number; moved: number } | null = null;
    const down = (e: PointerEvent) => {
      wake();
      if (e.button === 2) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      canvas.classList.add('drag');
    };
    let lastTip = 0;
    const move = (e: PointerEvent) => {
      if (!drag) {
        const nowT = performance.now();
        if (nowT - lastTip > 80 && e.pointerType === 'mouse') {
          lastTip = nowT;
          const hov = rend.pick(e.clientX, e.clientY);
          setTip((o) => (hov ? { x: e.clientX, y: e.clientY, id: hov.id } : o ? null : o));
        }
        return;
      }
      setTip(null);
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
      rend.pan(dx, dy);
    };
    const up = (e: PointerEvent) => {
      canvas.classList.remove('drag');
      if (drag && drag.moved < 5) {
        const sim0 = simRef.current!;
        const a = rend.pick(e.clientX, e.clientY);
        const sel0 = rend.selected !== null ? sim0.getAgent(rend.selected) : undefined;
        if (summonRef.current && sel0 && !a) {
          const [tx, ty] = rend.screenToWorld(e.clientX, e.clientY);
          sim0.commandMove(sel0, Math.floor(tx), Math.floor(ty));
          summonRef.current = false;
        } else if (a) {
          rend.selected = a.id;
          bselRef.current = null;
          summonRef.current = false;
        } else if (rend.nearCampfire(e.clientX, e.clientY)) {
          sim0.stokeFire();
        } else {
          const b = rend.pickBuilding(e.clientX, e.clientY);
          bselRef.current = b ? b.id : null;
          if (b) rend.selected = null;
          else rend.selected = null;
        }
      }
      drag = null;
    };
    const ctxmenu = (e: MouseEvent) => {
      e.preventDefault();
      const sim0 = simRef.current!;
      const sel0 = rend.selected !== null ? sim0.getAgent(rend.selected) : undefined;
      if (sel0) {
        const [tx, ty] = rend.screenToWorld(e.clientX, e.clientY);
        sim0.commandMove(sel0, Math.floor(tx), Math.floor(ty));
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      rend.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
    };
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      wake();
      keys.add(e.code);
      if (e.code === 'Space') { sim.paused = !sim.paused; e.preventDefault(); }
      if (e.key === 'h' || e.key === 'H') setUiHidden((v) => !v);
      if (e.key === '1') { sim.speed = 1; sim.paused = false; }
      if (e.key === '2') { sim.speed = 2; sim.paused = false; }
      if (e.key === '3') { sim.speed = 4; sim.paused = false; }
      if (e.key === 'Escape') { rend.selected = null; bselRef.current = null; summonRef.current = false; }
      if (e.key === 'm' || e.key === 'M') { audio.setMuted(!audio.muted); setSound((s0) => ({ ...s0, muted: audio.muted })); }
    };
    const keyup = (e: KeyboardEvent) => keys.delete(e.code);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', ctxmenu);
    window.addEventListener('keyup', keyup);
    window.addEventListener('keydown', key);

    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const pv = (keys.has('ShiftLeft') ? 900 : 450) * dt;
      if (keys.has('KeyW') || keys.has('ArrowUp')) rend.pan(0, pv);
      if (keys.has('KeyS') || keys.has('ArrowDown')) rend.pan(0, -pv);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) rend.pan(pv, 0);
      if (keys.has('KeyD') || keys.has('ArrowRight')) rend.pan(-pv, 0);
      sim.update(dt);
      rend.frame(dt);
      audio.update(simRef.current!, rend, dt);
      if (miniRef.current) rend.drawMinimap(miniRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const hudTimer = setInterval(() => {
      const s = simRef.current!;
      const sel = rend.selected !== null ? s.getAgent(rend.selected) : undefined;
      const ev = s.ev;
      const banners = [ev.fire ? 'fire' : '', ev.wolf ? 'wolf' : '', s.dragon ? 'dragon' : '', s.magic ? s.magic.kind : '', s.treasure ? 'treasure' : '', s.unicorn ? 'unicorn' : '', ev.fair ? 'fair' : '', ev.festival ? 'festival' : '', ev.trader ? 'trader' : ''].filter(Boolean);
      setHud({
        hour: s.hour, day: s.day, weather: s.weather.kind, pop: s.population, speed: s.speed, paused: s.paused,
        people: listRef.current ? s.agents.filter((a) => a.kind === 'villager').map((a) => ({ id: a.id, emoji: PROFESSIONS[a.prof].emoji, prof: a.prof, action: s.taskLabel(a), mood: a.needs.mood })) : [],
        log: s.log.slice(-9), banners, card: sel ? cardOf(s, sel) : null, summon: summonRef.current,
        bcard: bselRef.current !== null ? bcardOf(s, s.world.buildings[bselRef.current]) : null,
      });
    }, 250);
    const saveTimer = setInterval(() => {
      const s = simRef.current!;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ seed: s.seed, pop: s.population, minutes: s.minutes })); } catch { /* ignore */ }
    }, 3000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(hudTimer);
      clearInterval(saveTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', keyup);
    };
  }, []);

  const setSpeed = useCallback((v: number) => {
    const s = simRef.current!;
    if (v === 0) s.paused = !s.paused;
    else { s.paused = false; s.speed = v; }
  }, []);
  const trigger = (k: EventKind) => { audioRef.current?.start(); simRef.current?.trigger(k); };
  const act = (what: 'food' | 'joy' | 'gold' | 'rest') => {
    const s = simRef.current;
    const a = s && rendRef.current?.selected !== null && rendRef.current ? s.getAgent(rendRef.current.selected!) : undefined;
    if (s && a) s.boost(a, what);
  };
  const focusEvent = () => {
    const s = simRef.current!;
    const r = rendRef.current!;
    const wolf = s.agents.find((a) => a.kind === 'wolf');
    if (s.dragon) r.centerOn(s.dragon.x, s.dragon.y);
    else if (s.treasure) r.centerOn(s.treasure.x, s.treasure.y);
    else if (s.unicorn) r.centerOn(s.unicorn.x, s.unicorn.y);
    else if (s.magic) r.centerOn(30, 21);
    else if (s.ev.fire) { const b = s.world.buildings[s.ev.fire.building]; r.centerOn(b.x + b.w / 2, b.y + b.h / 2); }
    else if (wolf) r.centerOn(wolf.x, wolf.y);
    else if (s.ev.trader) { const t = s.agents.find((a) => a.kind === 'trader'); if (t) r.centerOn(t.x, t.y); }
    else if (s.ev.fair || s.ev.festival) r.centerOn(30, 20);
    r.follow = false;
  };
  const selectAgent = (id: number) => {
    if (rendRef.current) rendRef.current.selected = id;
    bselRef.current = null;
    const a = simRef.current?.getAgent(id);
    if (a) rendRef.current?.centerOn(a.x, a.y);
  };
  const updSound = (patch: Partial<{ muted: boolean; music: number; sfx: number }>) => {
    const au = audioRef.current;
    if (!au) return;
    setSound((s0) => {
      const n = { ...s0, ...patch };
      au.muted = n.muted; au.musicVol = n.music / 100; au.sfxVol = n.sfx / 100;
      au.start(); au.setVolumes();
      try { localStorage.setItem(SAVE_KEY + '-audio', JSON.stringify({ muted: n.muted, music: au.musicVol, sfx: au.sfxVol })); } catch { /* ignore */ }
      return { ...n, started: true };
    });
  };
  const onMini = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    rendRef.current?.centerOn(((e.clientX - r.left) / r.width) * 64, ((e.clientY - r.top) / r.height) * 40);
  };
  const newVillage = () => {
    const seed = Math.floor(Math.random() * 1e9);
    const sim = new Simulation(seed, pop);
    simRef.current = sim;
    rendRef.current?.setSim(sim);
    if (rendRef.current) rendRef.current.selected = null;
    (window as unknown as Record<string, unknown>).__village = { sim, rend: rendRef.current };
  };

  const T = (key: string, params?: Params) => tr(lang, key, params);
  const nm = (id: number) => {
    const n = simRef.current?.nameTable.get(id);
    return n ? `${firstName(lang, n.gender, n.nameIdx)} ${surname(lang, n.famIdx)}` : '?';
  };
  const sx = (x: Sx) => {
    const p: Params = { ...(x.params ?? {}) };
    const src = x.params ?? {};
    let g: string | undefined;
    if (typeof src.who === 'number') { p.who = nm(src.who); g = simRef.current?.nameTable.get(src.who)?.gender; }
    if (typeof src.other === 'number') p.other = nm(src.other);
    if (typeof src.fam === 'number') p.fam = surname(lang, src.fam);
    if (typeof src.place === 'string') p.place = T(src.place.startsWith("place.") ? src.place : `place.${src.place}`);
    if (typeof src.task === 'string') p.task = T(src.task);
    if (g && !p.g) p.g = g;
    return T(x.key, p);
  };
  const changeLang = (l: Lang) => {
    setLang(l); langRef.current = l;
    try { localStorage.setItem(SAVE_KEY + '-lang', l); } catch { /* ignore */ }
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = tr(lang, 'title');
    const r = rendRef.current;
    if (r) r.labels = { wolf: tr(lang, 'marker.wolf'), fire: tr(lang, 'marker.fire'), dragon: tr(lang, 'marker.dragon'), treasure: tr(lang, 'marker.treasure'), unicorn: tr(lang, 'marker.unicorn') };
  }, [lang, hud !== null]);
  const ic = (x: string) => x.split(' ')[0];
  const toggleEv = () => setEvOpen((o) => !o);
  const toggleList = () => setListOpen((o) => { listRef.current = !o; return !o; });
  const changeSeason = (s: Season) => {
    setSeason(s);
    rendRef.current?.setSeason(s);
    try { localStorage.setItem(SAVE_KEY + '-season', s); } catch { /* ignore */ }
  };
  const zoomBy = (k: number) => {
    const r = rendRef.current;
    if (r) r.zoomAt(window.innerWidth / 2, window.innerHeight / 2, k);
  };
  const toggleLog = () => {
    setLogOpen((o) => { try { localStorage.setItem(SAVE_KEY + '-log', o ? '0' : '1'); } catch { /* ignore */ } return !o; });
  };

  return (
    <>
      <canvas ref={canvasRef} />
      {hud && (
        <div style={{ display: uiHidden ? 'none' : 'contents' }}>
          <div className="panel top">
            <span><b>{fmtTime(hud.hour)}</b> {partIcon[partKey(hud.hour)]} {T(`part.${partKey(hud.hour)}`)}</span>
            <span>{T('ui.day')} <b>{hud.day}</b></span>
            <span>{WEATHER_ICON[hud.weather]} {T(`weather.${hud.weather}`)}</span>
            <button className={`btn ${listOpen ? 'on' : ''}`} onClick={toggleList} title={T('ui.people')}>👥 <b>{hud.pop}</b></button>
            <div className="sep" />
            <span style={{ display: 'flex', gap: 4 }}>
              <button className={`btn ${hud.paused ? 'on' : ''}`} onClick={() => setSpeed(0)}>⏸</button>
              {[1, 2, 4].map((v) => <button key={v} className={`btn ${!hud.paused && hud.speed === v ? 'on' : ''}`} onClick={() => setSpeed(v)}>x{v}</button>)}
            </span>
            <button className="btn menubtn" onClick={() => setMenuOpen((o) => !o)}>⚙</button>
            <div className={`extra ${menuOpen ? 'open' : ''}`}>
            <div className="sep" />
            <label>{T('ui.residents')}: <b>{pop}</b>{' '}
              <input type="range" min={5} max={100} value={pop} onChange={(e) => { const v = Number(e.target.value); setPop(v); simRef.current?.setPopulation(v); }} />
            </label>
            <div className="sep" />
            <span style={{ display: 'flex', gap: 4 }}>
              {([['spring', '🌸'], ['summer', '☀️'], ['autumn', '🍂'], ['winter', '❄️']] as [Season, string][]).map(([k, ic2]) => (
                <button key={k} className={`btn ${season === k ? 'on' : ''}`} title={T(`season.${k}`)} onClick={() => changeSeason(k)}>{ic2}</button>
              ))}
            </span>
            <div className="sep" />
            <button className="btn" onClick={newVillage} title="seed">{T('ui.newVillage')}</button>
            <div className="sep" />
            <span style={{ display: 'flex', gap: 4 }}>
              {(['uk', 'en'] as Lang[]).map((l) => <button key={l} className={`btn ${lang === l ? 'on' : ''}`} onClick={() => changeLang(l)}>{l.toUpperCase()}</button>)}
            </span>
            </div>
          </div>
          {hud.banners.length > 0 && <div className="panel banner" onClick={focusEvent} style={{ cursor: 'pointer' }}>{hud.banners.map((b) => T(`banner.${b}`)).join('  ·  ')} · <u>{T('banner.show')}</u></div>}
          {hud.summon && <div className="panel banner" style={{ top: 100 }}>{T('banner.summon')}</div>}
          <div className={`panel events ${logOpen ? '' : 'tall'}`}>
            <h4 style={{ display: 'flex', justifyContent: 'space-between', cursor: 'pointer', margin: evOpen ? undefined : 0 }} onClick={toggleEv}>
              <span>{T('ui.events')}</span><span>{evOpen ? '◂' : '▸'}</span>
            </h4>
            {evOpen && (
              <>
                <div className="grid">
                  {EVENTS.map((k) => <button key={k} className="btn" title={T(`ev.${k}`)} onClick={() => trigger(k)}>{ic(T(`ev.${k}`))}</button>)}
                </div>
                <h4>{T('ui.time')}</h4>
                <div className="grid">
                  {TIMES.map(([l, h]) => <button key={l} className="btn" title={T(`time.${l}`)} onClick={() => simRef.current?.setHour(h)}>{ic(T(`time.${l}`))}</button>)}
                </div>
                <h4>{T('ui.sound')}</h4>
                <div className="grid">
                  <button className={`btn ${sound.muted ? '' : 'on'}`} title={sound.muted ? T('ui.off') : T('ui.on')} onClick={() => updSound({ muted: !sound.muted })}>{sound.muted ? '🔇' : '🔊'}</button>
                  <button className={`btn ${bubbles ? 'on' : ''}`} title={T('ui.bubbles')} onClick={() => { setBubbles(!bubbles); if (rendRef.current) rendRef.current.showBubbles = !bubbles; }}>💬</button>
                </div>
                <label className="sl">🎵 <input type="range" min={0} max={100} value={sound.music} onChange={(e) => updSound({ music: Number(e.target.value) })} /></label>
                <label className="sl">🔔 <input type="range" min={0} max={100} value={sound.sfx} onChange={(e) => updSound({ sfx: Number(e.target.value) })} /></label>
              </>
            )}
          </div>
          <div className={`panel log ${logOpen ? '' : 'closed'}`}>
            <h4 style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', margin: logOpen ? undefined : 0 }} onClick={toggleLog} title={logOpen ? T('ui.collapse') : T('ui.expand')}>
              <span>📜 {T('ui.log')}</span><span>{logOpen ? '▾' : '▴'}</span>
            </h4>
            {logOpen && hud.log.map((l, i) => (
              <div className="row" key={i}><span className="t">{fmtTime((l.t / 60) % 24)}</span>{l.icon} {sx({ key: l.key, params: l.params })}</div>
            ))}
          </div>
          {hud.card && (
            <div className="panel card">
              <span className="close" onClick={() => { if (rendRef.current) rendRef.current.selected = null; }}>✕</span>
              <h3>{hud.card.emoji} {nm(hud.card.id)}</h3>
              <div className="sub">{T(`prof.${hud.card.prof}`)} · {T(`pers.${hud.card.personality}`)} {hud.card.mood}</div>
              <div className="row2"><span className="k">{T('card.now')}</span><span style={{ textAlign: 'right' }}>{`${hud.card.actionEmoji} ${sx(hud.card.action)}`.trim()}</span></div>
              <div style={{ margin: '8px 0' }}>
                {hud.card.needs.map(([n, v, c]) => (
                  <div className="bar" key={n}><span className="l">{T(n)}</span><div className="tr"><div className="fl" style={{ width: `${v}%`, background: c }} /></div></div>
                ))}
              </div>
              <div className="row2"><span className="k">{T('card.coins')}</span><span>🪙 {hud.card.coins}</span></div>
              <div className="row2"><span className="k">{T('card.items')}</span><span>{hud.card.inv || T('card.none')}</span></div>
              <div className="row2"><span className="k">{T('card.home')}</span><span style={{ textAlign: 'right' }}>{sx(hud.card.home)}</span></div>
              <div className="row2"><span className="k">{T('card.friends')}</span><span style={{ textAlign: 'right' }}>{hud.card.friends.map(([id, v]) => `${nm(id)} (${v})`).join(', ') || T('card.noFriends')}</span></div>
              <div className="acts">
                <button className={`btn ${hud.summon ? 'on' : ''}`} onClick={() => { summonRef.current = !summonRef.current; }}>{T('act.summon')}</button>
                <button className="btn" onClick={() => act('food')}>{T('act.feed')}</button>
                <button className="btn" onClick={() => act('joy')}>{T('act.cheer')}</button>
                <button className="btn" onClick={() => act('gold')}>{T('act.gold')}</button>
                <button className="btn" onClick={() => act('rest')}>{T('act.rest')}</button>
              </div>
              <div style={{ color: 'var(--dim)', fontSize: 11, marginTop: 4 }}>{T('card.rmb')}</div>
              <label style={{ display: 'block', marginTop: 8, color: 'var(--dim)' }}>
                <input type="checkbox" checked={follow} onChange={(e) => { setFollow(e.target.checked); if (rendRef.current) rendRef.current.follow = e.target.checked; }} /> {T('card.follow')}
              </label>
            </div>
          )}
          {hud.bcard && !hud.card && (
            <div className="panel card">
              <span className="close" onClick={() => { bselRef.current = null; }}>✕</span>
              <h3>{hud.bcard.burning ? '🔥 ' : '🏠 '}{sx(hud.bcard.name)}</h3>
              <div className="sub">{T(`k.${hud.bcard.kind}`)}</div>
              <div className="row2"><span className="k">{T('bcard.inside')}</span><span>{hud.bcard.occupants}</span></div>
              {hud.bcard.residents.length > 0 && (
                <>
                  <div className="k" style={{ margin: '8px 0 4px' }}>{T('bcard.residents')}</div>
                  <div className="chips">
                    {hud.bcard.residents.map((r) => <button key={r.id} className="btn" onClick={() => selectAgent(r.id)}>{r.emoji} {firstName(lang, r.gender, r.nameIdx)} {surname(lang, r.famIdx)}</button>)}
                  </div>
                </>
              )}
            </div>
          )}
          <div className="zoombtns panel">
            <button className="btn" onClick={() => zoomBy(1.25)} title="+">＋</button>
            <button className="btn" onClick={() => zoomBy(0.8)} title="−">－</button>
          </div>
          <div className="panel mini"><canvas ref={miniRef} width={256} height={160} onClick={onMini} /></div>
          {listOpen && (
            <div className="panel people">
              <h4 style={{ display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }} onClick={toggleList}><span>👥 {T('ui.people')}</span><span>✕</span></h4>
              <input className="search" placeholder={T('ui.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
              <div className="plist">
                {hud.people
                  .map((p) => ({ p, name: nm(p.id) }))
                  .filter(({ p, name }) => !query || `${name} ${T(`prof.${p.prof}`)}`.toLowerCase().includes(query.toLowerCase()))
                  .map(({ p, name }) => (
                    <div key={p.id} className="prow" onClick={() => selectAgent(p.id)}>
                      <span>{p.emoji}</span>
                      <span className="pn"><b>{name}</b><small>{T(`prof.${p.prof}`)} · {sx(p.action)}</small></span>
                      <span className="pm">{p.mood > 75 ? '😄' : p.mood > 50 ? '🙂' : p.mood > 30 ? '😐' : '😢'}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}
          {tip && !hud.card && (() => {
            const ag = simRef.current?.getAgent(tip.id);
            if (!ag) return null;
            const isV = ag.kind === 'villager';
            return (
              <div className="tip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
                <b>{isV ? nm(ag.id) : ag.kind === 'wolf' ? T('visitor.wolf') : ag.kind === 'trader' ? T('visitor.trader') : '🐾'}</b>
                {isV && <div>{PROFESSIONS[ag.prof].emoji} {T(`prof.${ag.prof}`)}</div>}
                {isV && simRef.current && <div className="dim">{sx(simRef.current.taskLabel(ag))}</div>}
              </div>
            );
          })()}
          <div className="panel hint">{T('hint')}</div>
        </div>
      )}
      {!hud && <canvas ref={miniRef} style={{ display: 'none' }} />}
      {hud && !sound.started && !sound.muted && <div className="panel soundhint">{T('sound.hint')}</div>}
    </>
  );
}
