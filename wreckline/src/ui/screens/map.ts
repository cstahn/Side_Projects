/** The whole bay. Left: what is picked and what you can do with it. Right: the map, nothing on top of its roads. Drag, pinch or wheel to look around, tap a mark or a road, DRIVE THERE. Arrow keys jump from mark to mark. */
import type { Goal } from '../../core/contracts';
import type { Lane, V3 } from '../../core/types';
import { Txt, btn, clock, commas, el, svg } from '../dom';
import { icon } from '../icons';
import { DISTRICT } from '../palette';
import { AREAS } from '../../world/districts/plan';
import { dirtNear, hidden, landmarks, raceEvents, siteCards, starts, type Seen } from '../places';
import { BigMap, filters, headingOf, keepFilters, type Pick } from '../hud/mapview';
import { header, type Screen, type Shell } from './common';

const LAYERS = [['start', 'RACES', 'flag'], ['site', 'CRASHES', 'crash'], ['landmark', 'PLACES', 'diamond'], ['hidden', 'FINDS', 'hidden'], ['rival', 'RIVALS', 'car']] as const;
const REGIONS = ['glasshouse', 'hill', 'candy', 'rustwater', 'redrock'] as const;
const FIND = { billboard: 'Billboard to break', gate: 'Gate to break', jump: 'Big jump' } as const;
const ICON = { site: 'crash', start: 'flag', landmark: 'diamond', hidden: 'hidden', rival: 'car', point: 'roam' } as const;
const GOAL: Record<Pick['kind'], Goal['kind']> = { site: 'site', start: 'race', landmark: 'place', hidden: 'find', rival: 'rival', point: 'point' };
/** The nearest point on a lane, so a tapped road is a place you can really reach. */
function onto(l: Lane, p: V3): V3 {
  let b: V3 = { ...l.pts[0] }, bd = 1e9; for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], c = l.pts[i], x = c.x - a.x, z = c.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1))), q = { x: a.x + x * t, y: a.y + (c.y - a.y) * t, z: a.z + z * t }, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = q; } } return b;
}

export class MapScreen implements Screen {
  readonly root = el('section', 'scr s-map'); private map: BigMap; private box = el('div', 'map-b'); private nm: Txt; private di: Txt; private k1: Txt; private v1: Txt; private k2: Txt; private v2: Txt; private found: Txt; private tip: Txt; private ln2: HTMLElement;
  private panel = el('div', 'map-p'); private drive: HTMLButtonElement; private driveT: Txt; private go: HTMLButtonElement; private goT: Txt; private act: (() => void) | null = null; private want: Goal | null = null; /** Why you cannot go there yet. */ private shut = ''; private to: Txt; private off: HTMLButtonElement; private name = '';
  private labels: { e: HTMLElement; at: V3; w: number; h: number; x: number; y: number }[] = []; private me = el('div', 'me'); private arrow = svg('<svg viewBox="-16 -16 32 32"><path d="M0 -13L10 10L0 4L-10 10Z"/></svg>'); private p: V3 = { x: 0, y: 0, z: 0 }; private pts = new Map<number, { x: number; y: number }>(); private moved = 0; private gap = 0; private w = 0; private h = 0; private built: unknown = null; private near = false; private looked = false; private layers = new Map<string, HTMLElement>();
  constructor(private sh: Shell, seen: Seen) {
    this.map = new BigMap(seen); const a = el('b'), b = el('small'), k1 = el('span'), v1 = el('b'), k2 = el('span'), v2 = el('b'), f = el('span'), t = el('p'), g1 = el('b'); this.nm = new Txt(a); this.di = new Txt(b); this.k1 = new Txt(k1); this.v1 = new Txt(v1); this.k2 = new Txt(k2); this.v2 = new Txt(v2); this.found = new Txt(f); this.tip = new Txt(t); this.to = new Txt(g1);
    const dl = el('span', 'lbl'), gl = el('span', 'lbl'); this.driveT = new Txt(dl); this.goT = new Txt(gl); this.drive = btn({ cls: 'btn cta nav map-go', act: () => this.toggle() }, dl); this.go = btn({ cls: 'btn nav map-now', act: () => this.act?.() }, gl); this.ln2 = el('div', 'ln', k2, v2);
    this.off = btn({ cls: 'btn nav map-x', label: 'CANCEL', act: () => this.stop() });
    this.box.append(this.map.s.c, this.me, this.choice); this.choice.addEventListener('pointerdown', (e) => e.stopPropagation()); this.choice.addEventListener('pointerup', (e) => e.stopPropagation()); this.me.append(this.arrow, el('b', '', 'YOU')); this.box.classList.add('nav', 'first'); this.box.dataset.adj = ''; this.box.dataset.up = '.chipb'; this.box.dataset.down = '.map-go:not(.off), .map-now:not(.off), .map-x, .sysbtn'; this.box.addEventListener('adj', (e) => this.hop((e as CustomEvent<number>).detail)); for (const e of [this.drive, this.go, this.off]) e.dataset.right = '.map-b';
    // zoom keeps to what you picked, otherwise to your car. Whoever has dragged the map keeps the place they were looking at
    const z = (q: number) => () => { const at = this.map.picked?.pos ?? (sh.g.playing && !this.looked ? sh.g.vehicles.player.pos : null); if (at && q > 1) this.map.go(at); this.map.zoomBy(q); sh.sound('move'); };
    const chips = el('div', 'map-lay'); for (const [id, label, ic] of LAYERS) { const e = btn({ cls: 'chipb nav', icon: icon(ic), label, act: () => { filters[id] = !filters[id]; keepFilters(); this.chips(); this.map.touch(); sh.sound('tap'); } }); e.dataset.l = id; e.dataset.down = '.map-b'; this.layers.set(id, e); chips.append(e); }
    const side = el('div', 'map-side', btn({ cls: 'sysbtn nav', label: '+', aria: 'Zoom in', act: z(1.5) }), btn({ cls: 'sysbtn nav', label: '−', aria: 'Zoom out', act: z(1 / 1.5) })); for (const e of side.children as unknown as HTMLElement[]) e.dataset.down = '.map-b'; (side.lastElementChild as HTMLElement).dataset.right = '.chipb';
    this.panel.append(el('div', 'map-n', b, a), t, el('div', 'map-k', el('div', 'ln', k1, v1), this.ln2), this.drive, this.go, el('div', 'map-to', el('div', '', el('small', '', 'GOING TO'), g1), this.off), el('div', 'tagb map-f', icon('hidden'), f));
    this.root.append(this.panel, this.box, header(sh, 'MAP', chips), side);
    const B = this.box; B.addEventListener('pointerdown', (e) => { this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.gap = 0; try { B.setPointerCapture(e.pointerId); } catch { /* test event */ } });
    B.addEventListener('click', (e) => { if (e.detail === 0) this.toggle(); });   // Enter or A on a chosen mark goes there
    B.addEventListener('pointermove', (e) => {
      const q = this.pts.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy); if (this.moved > 8) { this.looked = true; this.choice.replaceChildren(); }
      if (this.pts.size === 2) { const [m, n] = [...this.pts.values()], g = Math.hypot(m.x - n.x, m.y - n.y); if (this.gap) this.map.zoomBy(g / this.gap); this.gap = g; this.map.move(dx / 2, dy / 2, sh.g); } else this.map.move(dx, dy, sh.g);
    });
    const up = (e: PointerEvent) => { if (this.pts.delete(e.pointerId) && this.moved < 8 && e.type === 'pointerup') this.tap(e.clientX, e.clientY); this.gap = 0; }; B.addEventListener('pointerup', up); B.addEventListener('pointercancel', up); B.addEventListener('wheel', (e) => { e.preventDefault(); this.map.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  }
  private chips(): void { for (const [id, e] of this.layers) { const on = filters[id as keyof typeof filters]; e.classList.toggle('on', on); e.setAttribute('aria-pressed', String(on)); } }
  enter(): void {
    this.choice.replaceChildren();
    const g = this.sh.g, r = this.box.getBoundingClientRect(); this.w = r.width; this.h = r.height; this.looked = false; this.map.sites = siteCards(g); this.map.picked = null; this.map.open(g); this.chips();
    const C = (g.tasks as unknown as { collect?: { counts?: { all: { found: number; total: number } } } }).collect?.counts?.all; this.found.set(C?.total ? `${C.found} OF ${C.total} FOUND` : `${g.save.d.found.length} FOUND`);
    if (this.built !== g.world.lanes && g.world.lanes.length) {                 // one name per region, in the middle of its streets
      this.built = g.world.lanes; for (const l of this.labels) l.e.remove(); this.labels = []; const sum = new Map<string, [number, number, number]>();
      for (const l of g.world.lanes) { const p = l.pts[l.pts.length >> 1], id = REGIONS.find((q) => p.x > AREAS[q].minX && p.x < AREAS[q].maxX && p.z > AREAS[q].minZ && p.z < AREAS[q].maxZ); if (!id) continue; const s = sum.get(id) ?? [0, 0, 0]; s[0] += p.x * l.len; s[1] += p.z * l.len; s[2] += l.len; sum.set(id, s); }
      for (const [d, s] of sum) { const e = el('div', 'dist', d === 'hill' ? 'RESERVOIR HILL' : DISTRICT[d].name.toUpperCase()); e.style.setProperty('--c', DISTRICT[d]?.neon ?? '#a9c4ff'); this.me.before(e); this.labels.push({ e, at: { x: s[0] / s[2], y: 0, z: s[1] / s[2] }, w: 0, h: 0, x: 0, y: 0 }); }
    }
    this.put = ''; for (const l of this.labels) { l.w = l.e.offsetWidth / 2 + 4; l.h = l.e.offsetHeight; }
    this.me.classList.toggle('off', !g.playing); const G = g.modes.goal, now = G && this.map.picks(g, true).find((q) => GOAL[q.kind] === G.kind && q.id === G.id);
    if (G) { const q: Pick = now ?? { kind: 'point', id: G.id, pos: G.pos }; this.map.picked = q; if (now) this.info(now); else this.road(G.pos, true); }
    else if (g.playing) this.road(g.vehicles.player.pos, false); else { this.want = null; this.show('Splinter Bay', 'The whole city', ['RACES', String(starts(g).length)], ['CRASH SITES', String(this.map.sites.length)]); }
    if (g.playing) this.map.go(g.vehicles.player.pos, 1.7);
  }
  /** A finger is 44 px wide: the nearest mark under it. Two or more so close together that nobody could tell: a short list to choose from. */
  private tap(cx: number, cy: number): void {
    const had = !!this.choice.children.length; this.choice.replaceChildren(); const r = this.box.getBoundingClientRect(), k = this.map.scaleNow(), x = (this.p.x = (cx - r.left - r.width / 2 - this.map.ox) / k + this.map.cx), z = (this.p.z = (cy - r.top - r.height / 2 - this.map.oy) / k + this.map.cz);
    const near = this.map.picks(this.sh.g, true).map((q) => ({ q, d: Math.hypot(q.pos.x - x, q.pos.z - z) * k + (q.kind === 'hidden' ? 8 : 0) })).filter((e) => e.d < 26).sort((a, b) => a.d - b.d); this.sh.sound('move'); if (!near.length) { if (had) return; this.map.picked = null; this.road(this.p, true); return; }
    /* the whole city on one screen: the little squares give way to races, crashes and finds */ const big = this.map.zoom < 1.45 && near.some((e) => e.q.kind !== 'landmark') ? near.filter((e) => e.q.kind !== 'landmark') : near, first = big[0].q, group = big.filter((e) => Math.hypot(e.q.pos.x - first.pos.x, e.q.pos.z - first.pos.z) * k < 24).slice(0, 5); if (group.length < 2) { this.take(first); return; }
    for (const { q } of group) this.choice.append(btn({ cls: 'btn map-ch', icon: icon(ICON[q.kind]), label: this.called(q).toUpperCase(), act: (e) => { e.stopPropagation(); this.choice.replaceChildren(); this.take(q); this.sh.sound('tap'); } }));
    const X = Math.min(r.width - this.choice.offsetWidth - 6, Math.max(6, cx - r.left + 14)), Y = Math.min(r.height - this.choice.offsetHeight - 6, Math.max(6, cy - r.top - 22)); this.choice.style.transform = `translate(${X.toFixed(0)}px,${Y.toFixed(0)}px)`;
  }
  private choice = el('div', 'map-choice');
  private take(q: Pick): void { this.map.picked = q; this.info(q); }
  private called(q: Pick): string { const g = this.sh.g; return (q.kind === 'site' ? this.map.sites.find((s) => s.id === q.id)?.name : q.kind === 'start' ? starts(g).find((s) => s.id === q.id)?.name : q.kind === 'landmark' ? landmarks(g).find((s) => s.id === q.id)?.name : q.kind === 'rival' ? g.rivals.list.find((s) => String(s.id) === q.id)?.name : hidden(g).find((s) => s.id === q.id)?.name) ?? FIND[(hidden(g).find((s) => s.id === q.id)?.kind ?? 'jump') as keyof typeof FIND]; }
  private hop(d: number): void { const L = this.map.picks(this.sh.g); if (!L.length) return; const now = this.map.picked, i = now ? L.findIndex((q) => q.kind === now.kind && q.id === now.id) : -1, n = L[(i + d + L.length + (i < 0 && d < 0 ? 1 : 0)) % L.length]; this.map.picked = n; this.map.go(n.pos, 1.9); this.info(n); this.sh.sound('move'); }

  private show(name: string, sub: string, a: [string, string], b: [string, string] | null, go?: [string, () => void]): void { this.name = name; this.nm.set(name.toUpperCase()); this.di.set(sub.toUpperCase()); this.k1.set(a[0]); this.v1.set(a[1]); this.ln2.classList.toggle('off', !b); if (b) { this.k2.set(b[0]); this.v2.set(b[1]); } this.act = go?.[1] ?? null; this.go.classList.toggle('off', !go); if (go) this.goT.set(go[0]); this.sync(); }
  /** Buttons and the line about where you are going. */
  private sync(): void {
    const g = this.sh.g, G = g.modes.goal ?? null, W = this.want, can = this.sh.canDrive, same = !!G && !!W && G.kind === W.kind && G.id === W.id && (W.kind !== 'point' || Math.hypot(G.pos.x - W.pos.x, G.pos.z - W.pos.z) < 3);
    this.drive.classList.toggle('off', !W || !can); this.drive.classList.toggle('stop', same); this.driveT.set(same ? 'CANCEL THE DRIVE' : 'DRIVE THERE'); this.tip.set(!can ? (W ? 'YOU CAN DRIVE THERE AFTER THIS RUN' : '') : W ? '' : this.shut || 'TAP A MARK OR A ROAD TO DRIVE THERE'); this.panel.classList.toggle('going', !!G && !same); if (G) this.to.set(G.name.toUpperCase());
  }
  private toggle(): void { const g = this.sh.g, W = this.want; if (!W || !this.sh.canDrive) return; if (this.drive.classList.contains('stop')) this.stop(); else this.sh.drive(W); }
  /** No drive any more: back to the road, like DRIVE THERE. */ private stop(): void { const g = this.sh.g; g.modes.setGoal?.(null); this.sh.sound('back'); this.sync(); if (g.playing && g.paused) g.setPaused(false); }
  private info(q: Pick): void {
    this.shut = '';
    const g = this.sh.g, d = g.save.d, want = (name: string) => { this.want = { kind: GOAL[q.kind], id: q.id, name, pos: q.pos }; }, area = DISTRICT[g.world.districtAt(q.pos.x, q.pos.z)]?.name.toUpperCase() ?? '';
    if (q.kind === 'site') { const s = this.map.sites.find((x) => x.id === q.id)!; if (s.open && s.ready) want(s.name); else { this.want = null; this.shut = s.ready ? `LOCKED. OPENS AT LEVEL ${s.level}` : 'STILL BEING BUILT'; } this.show(s.name, 'Crash site', ['BEST BILL', s.best ? '$' + commas(s.best) : 'NONE YET'], ['GOLD', '$' + commas(s.medals[2])], s.open && s.ready ? ['CRASH NOW', () => this.sh.play('pileup', s.event)] : undefined); }
    else if (q.kind === 'start') { const s = starts(g).find((x) => x.id === q.id)!, e = d.events[s.id]; if (s.open) want(s.name); else { this.want = null; this.shut = `LOCKED. OPENS AT LEVEL ${raceEvents(g).find((x) => x.id === s.id)?.level ?? '?'}`; } this.show(s.name, { circuit: 'Circuit', sprint: 'Sprint', scramble: 'Scramble, any order', duel: 'Duel' }[s.type], ['STARS', `${e?.stars ?? 0} OF 3`], ['BEST PLACE', e?.place ? `${e.place}` : 'NONE YET'], s.open ? ['RACE NOW', () => this.sh.play('race', s.id)] : undefined); }
    else if (q.kind === 'hidden') { const h = hidden(g).find((x) => x.id === q.id), t = h ? FIND[h.kind] ?? 'Find' : 'Find', got = d.found.includes(q.id); want(h?.name ?? t); this.show(h?.name ?? t, h?.name ? t : 'Find', ['DISTRICT', area], ['FOUND', got ? 'YES' : 'NOT YET']); }
    else if (q.kind === 'rival') { const r = g.rivals.list.find((x) => String(x.id) === q.id); want(r?.name ?? 'Rival'); this.show(r?.name ?? 'Rival', 'Rival', ['DISTRICT', area], ['DRIVES A', (r?.vehicle.def.name ?? '').toUpperCase()]); }
    else { const l = landmarks(g).find((x) => x.id === q.id); want(l?.name ?? 'Place'); this.show(l?.name ?? '', l?.secret ? 'Hidden place' : 'Landmark', ['DISTRICT', area], null); }
  }
  /** A tapped road, or the one you are on. */
  private road(p: V3, picked: boolean): void {
    this.shut = '';
    const g = this.sh.g, n = g.world.nearestLane(p, 160), t = dirtNear(g, p, Math.max(20, 26 / this.map.scaleNow()));
    if (t && (!n || t.dist < n.dist)) {   // a dirt track is nearer than any street
      if (picked) { const G = g.modes.goal; this.want = { kind: 'point', id: G?.kind === 'point' && Math.hypot(G.pos.x - t.pos.x, G.pos.z - t.pos.z) < 3 ? G.id : `${t.id}@${Math.round(t.pos.x)},${Math.round(t.pos.z)}`, name: t.name, pos: t.pos }; this.map.picked = { kind: 'point', id: this.want.id, pos: t.pos }; } else this.want = null;
      this.show(t.name, picked ? 'Dirt track' : 'You are here', ['GROUND', 'DIRT, JUMPS, FINDS'], null); return;
    }
    const id = n?.lane.road ?? '', r = g.world.roads.find((x) => x.id === id), rec = g.save.d.roads[id], at = n && picked ? onto(n.lane, p) : null, name = r?.name || 'This road';
    if (at) { const G = g.modes.goal; this.want = { kind: 'point', id: G?.kind === 'point' && Math.hypot(G.pos.x - at.x, G.pos.z - at.z) < 3 ? G.id : `${id || 'road'}@${Math.round(at.x)},${Math.round(at.z)}`, name, pos: at }; this.map.picked = { kind: 'point', id: this.want.id, pos: at }; } else { this.want = null; if (picked) this.map.picked = null; }
    this.show(r ? name : 'Off road', !picked ? 'You are here' : r ? DISTRICT[r.district]?.name ?? '' : 'No road here', ['BEST TIME', rec?.time ? clock(rec.time, true) : 'NONE YET'], ['BEST DAMAGE', rec?.damage ? commas(rec.damage) : 'NONE YET']);
  }
  update(dt: number): void {
    const g = this.sh.g; this.map.update(g, this.w, this.h, dt); const k = this.map.scaleNow(), near = this.map.zoom >= 1.45, X = (p: V3) => (p.x - this.map.cx) * k + this.w / 2 + this.map.ox, Y = (p: V3) => (p.z - this.map.cz) * k + this.h / 2 + this.map.oy; if (near !== this.near) { this.near = near; this.box.classList.toggle('near', near); }
    if (!near) this.regions(X, Y);
    if (g.playing) { const p = g.vehicles.player; this.me.style.transform = `translate(${X(p.pos).toFixed(1)}px,${Y(p.pos).toFixed(1)}px)`; this.arrow.style.transform = `rotate(${((headingOf(p.fwd) * 180) / Math.PI).toFixed(0)}deg)`; }
  }
  /** The names of the districts look for the free spot nearest to their middle: clear of your arrow and of each other, and on as few marks as can be. */
  private put = '';
  private regions(X: (p: V3) => number, Y: (p: V3) => number): void {
    const g = this.sh.g, me = g.playing ? g.vehicles.player.pos : null, mx = me ? X(me) : -999, my = me ? Y(me) : -999, M = this.map.picks(g, true), S = g.setpieces.list, L0 = this.labels[0], sig = `${L0 ? X(L0.at).toFixed(0) + ' ' + Y(L0.at).toFixed(0) : ''} ${this.w} ${this.h} ${this.map.zoom.toFixed(2)} ${M.length} ${(mx / 6).toFixed(0)} ${(my / 6).toFixed(0)}`; if (sig === this.put) return; this.put = sig;
    this.labels.forEach((l, i) => {
      const x0 = X(l.at), y0 = Y(l.at), hh = l.h / 2; let best = 1e9;
      for (let dy = -72; dy <= 72; dy += 8) for (let dx = -96; dx <= 96; dx += 16) {
        const x = Math.min(this.w - l.w, Math.max(l.w, x0 + dx)), y = Math.min(this.h - hh - 2, Math.max(hh + 2, y0 + dy)); let c = (Math.abs(x - x0) * 0.6 + Math.abs(y - y0)) * 0.08; const hit = (a: number, b: number, r: number) => Math.abs(a - x) < l.w + r && Math.abs(b - y) < hh + r;
        if (hit(mx, my, 22) || hit(mx, my + 34, 14)) c += 60; for (let k = 0; k < i; k++) { const q = this.labels[k]; if (Math.abs(q.x - x) < q.w + l.w + 4 && Math.abs(q.y - y) < q.h / 2 + hh) c += 100; }
        if (c < best) for (const m of M) { if (hit(X(m.pos), Y(m.pos), m.kind === 'landmark' ? 2 : 6)) c += m.kind === 'landmark' ? 0.7 : 4; } if (c < best) for (const m of S) if (hit(X(m.pos), Y(m.pos), 5)) c += 3; if (c < best) { best = c; l.x = x; l.y = y; }
      }
      l.e.style.transform = `translate(${l.x.toFixed(0)}px,${l.y.toFixed(0)}px) translate(-50%,-50%)`;
    });
  }
}
