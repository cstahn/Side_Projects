/** The whole bay: drag, pinch or wheel to look around, tap a mark to see what it is and go there, tap a road for its records. Arrow keys jump from mark to mark. */
import type { V3 } from '../../core/types';
import { Txt, btn, clock, commas, el, short } from '../dom';
import { icon } from '../icons';
import { DISTRICT } from '../palette';
import { AREAS } from '../../world/districts/plan';
import { landmarks, siteCards, starts, type Seen } from '../places';
import { BigMap, type Pick } from '../hud/mapview';
import { header, type Screen, type Shell } from './common';

const LAYERS = [['start', 'RACES', 'flag'], ['site', 'CRASHES', 'crash'], ['landmark', 'PLACES', 'diamond'], ['hidden', 'FINDS', 'hidden'], ['rival', 'RIVALS', 'car']] as const;
const REGIONS = ['glasshouse', 'hill', 'candy', 'rustwater', 'redrock'] as const;
export class MapScreen implements Screen {
  readonly root = el('section', 'scr s-map'); private map: BigMap; private box = el('div', 'map-b'); private nm: Txt; private di: Txt; private k1: Txt; private v1: Txt; private k2: Txt; private v2: Txt; private found: Txt; private go: HTMLButtonElement; private goT: Txt; private act: (() => void) | null = null;
  private labels: { e: HTMLElement; at: V3 }[] = []; private p: V3 = { x: 0, y: 0, z: 0 }; private pts = new Map<number, { x: number; y: number }>(); private moved = 0; private gap = 0; private w = 0; private h = 0; private built: unknown = null; private near = false; private col2: HTMLElement; private layers = new Map<string, HTMLElement>();
  constructor(private sh: Shell, seen: Seen) {
    this.map = new BigMap(seen); this.map.oy = 24; const a = el('b'), b = el('small'), k1 = el('small'), v1 = el('b'), k2 = el('small'), v2 = el('b'), f = el('span'); this.nm = new Txt(a); this.di = new Txt(b); this.k1 = new Txt(k1); this.v1 = new Txt(v1); this.k2 = new Txt(k2); this.v2 = new Txt(v2); this.found = new Txt(f);
    const gl = el('span', 'lbl'); this.goT = new Txt(gl); this.go = btn({ cls: 'btn cta nav map-go off', act: () => this.act?.() }, gl); this.col2 = el('div', 'road-r', k2, v2);
    this.box.append(this.map.s.c); this.box.classList.add('nav', 'first'); this.box.dataset.adj = ''; this.box.dataset.up = '.chipb, .hd-b'; this.box.dataset.down = '.map-go, .sysbtn'; this.go.dataset.up = '.map-b'; this.box.addEventListener('adj', (e) => this.hop((e as CustomEvent<number>).detail)); const z = (q: number) => () => { this.map.zoomBy(q); sh.sound('move'); };
    const chips = el('div', 'map-lay'); for (const [id, t, ic] of LAYERS) { const e = btn({ cls: 'chipb nav on', icon: icon(ic), label: t, act: () => { const S = this.map.show; S[id] = !S[id]; e.classList.toggle('on', S[id]); e.setAttribute('aria-pressed', String(S[id])); sh.sound('tap'); } }); e.dataset.l = id; e.dataset.down = '.map-b'; this.layers.set(id, e); chips.append(e); }
    const side = el('div', 'map-side', btn({ cls: 'sysbtn nav', label: '+', aria: 'Zoom in', act: z(1.5) }), btn({ cls: 'sysbtn nav', label: '−', aria: 'Zoom out', act: z(1 / 1.5) })); for (const e of side.children as unknown as HTMLElement[]) e.dataset.left = '.map-b';
    this.root.append(this.box, header(sh, 'MAP', chips), side,
      el('div', 'map-foot', el('div', 'road pl', el('div', 'road-n', b, a), el('div', 'road-r', k1, v1), this.col2, this.go), el('div', 'tagb map-f', icon('hidden'), f)));
    const B = this.box; B.addEventListener('pointerdown', (e) => { this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.gap = 0; try { B.setPointerCapture(e.pointerId); } catch { /* test event */ } });
    B.addEventListener('click', (e) => { if (e.detail === 0) this.act?.(); });   // Enter or A on a chosen mark goes there
    B.addEventListener('pointermove', (e) => {
      const q = this.pts.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.pts.size === 2) { const [m, n] = [...this.pts.values()], g = Math.hypot(m.x - n.x, m.y - n.y); if (this.gap) this.map.zoomBy(g / this.gap); this.gap = g; this.map.move(dx / 2, dy / 2, sh.g); } else this.map.move(dx, dy, sh.g);
    });
    const up = (e: PointerEvent) => { if (this.pts.delete(e.pointerId) && this.moved < 8 && e.type === 'pointerup') this.tap(e.clientX, e.clientY); this.gap = 0; }; B.addEventListener('pointerup', up); B.addEventListener('pointercancel', up); B.addEventListener('wheel', (e) => { e.preventDefault(); this.map.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  }
  enter(): void {
    const g = this.sh.g, r = this.box.getBoundingClientRect(); this.w = r.width; this.h = r.height; this.map.ox = this.w > this.h * 1.7 ? this.w * 0.07 : 0; this.map.sites = siteCards(g); this.map.picked = null; this.map.open(g);
    const C = (g.tasks as unknown as { collect?: { counts?: { all: { found: number; total: number } } } }).collect?.counts?.all; this.found.set(C?.total ? `${C.found} OF ${C.total} FOUND` : `${g.save.d.found.length} FOUND`);
    if (this.built !== g.world.lanes && g.world.lanes.length) {                 // one name per region, in the middle of its streets
      this.built = g.world.lanes; for (const l of this.labels) l.e.remove(); this.labels = []; const sum = new Map<string, [number, number, number]>();
      for (const l of g.world.lanes) { const p = l.pts[l.pts.length >> 1], id = REGIONS.find((q) => p.x > AREAS[q].minX && p.x < AREAS[q].maxX && p.z > AREAS[q].minZ && p.z < AREAS[q].maxZ); if (!id) continue; const s = sum.get(id) ?? [0, 0, 0]; s[0] += p.x * l.len; s[1] += p.z * l.len; s[2] += l.len; sum.set(id, s); }
      for (const [d, s] of sum) { const e = el('div', 'dist', d === 'hill' ? 'RESERVOIR HILL' : DISTRICT[d].name.toUpperCase()); e.style.setProperty('--c', DISTRICT[d]?.neon ?? '#a9c4ff'); this.box.append(e); this.labels.push({ e, at: { x: s[0] / s[2], y: 0, z: s[1] / s[2] } }); }
    }
    this.road(g.vehicles.player.pos);
  }
  private tap(cx: number, cy: number): void {
    const r = this.box.getBoundingClientRect(), k = this.map.scaleNow(), x = (this.p.x = (cx - r.left - r.width / 2 - this.map.ox) / k + this.map.cx), z = (this.p.z = (cy - r.top - r.height / 2 - this.map.oy) / k + this.map.cz); let best: Pick | null = null, bd = 24 / k; for (const q of this.map.picks(this.sh.g)) { const d = Math.hypot(q.pos.x - x, q.pos.z - z); if (d < bd) { bd = d; best = q; } }
    this.sh.sound('move'); this.map.picked = best; if (best) this.info(best); else this.road(this.p);
  }
  private hop(d: number): void { const L = this.map.picks(this.sh.g); if (!L.length) return; const now = this.map.picked, i = now ? L.findIndex((q) => q.kind === now.kind && q.id === now.id) : -1, n = L[(i + d + L.length + (i < 0 && d < 0 ? 1 : 0)) % L.length]; this.map.picked = n; this.map.go(n.pos, 1.9); this.info(n); this.sh.sound('move'); }
  private set(name: string, sub: string, a: [string, string], b: [string, string] | null, go?: [string, () => void]): void { this.nm.set(name.toUpperCase()); this.di.set(sub.toUpperCase()); this.k1.set(a[0]); this.v1.set(a[1]); this.col2.classList.toggle('off', !b); if (b) { this.k2.set(b[0]); this.v2.set(b[1]); } this.act = go?.[1] ?? null; this.go.classList.toggle('off', !go); if (go) this.goT.set(go[0]); }
  private info(q: Pick): void {
    const g = this.sh.g, d = g.save.d;
    if (q.kind === 'site') { const s = this.map.sites.find((x) => x.id === q.id)!; this.set(s.name, 'Crash site', ['BEST BILL', s.best ? '$' + commas(s.best) : 'NONE YET'], ['GOLD', '$' + short(s.medals[2])], s.open && s.ready && s.visited ? ['CRASH', () => this.sh.play('pileup', s.event)] : undefined); }
    else if (q.kind === 'start') { const s = starts(g).find((x) => x.id === q.id)!, e = d.events[s.id]; this.set(s.name, { circuit: 'Circuit', sprint: 'Sprint', scramble: 'Scramble, any order', duel: 'Duel' }[s.type], ['STARS', `${e?.stars ?? 0} OF 3`], ['BEST PLACE', e?.place ? `${e.place}` : 'NONE YET'], s.open ? ['RACE', () => this.sh.play('race', s.id)] : undefined); }
    else { const l = landmarks(g).find((x) => x.id === q.id); this.set(l?.name ?? '', l?.secret ? 'Hidden place' : 'Landmark', ['DISTRICT', DISTRICT[g.world.districtAt(q.pos.x, q.pos.z)]?.name.toUpperCase() ?? ''], null); }
  }
  private road(p: V3): void { const g = this.sh.g, id = g.world.nearestLane(p, 400)?.lane.road ?? '', r = g.world.roads.find((x) => x.id === id), rec = g.save.d.roads[id]; this.set(r?.name ?? 'Off road', r ? DISTRICT[r.district]?.name ?? '' : '', ['BEST TIME', rec?.time ? clock(rec.time, true) : 'NONE YET'], ['BEST DAMAGE', rec?.damage ? commas(rec.damage) : 'NONE YET']); }
  update(dt: number): void {
    this.map.update(this.sh.g, this.w, this.h, dt); const k = this.map.scaleNow(), near = this.map.zoom >= 1.45; if (near !== this.near) { this.near = near; this.box.classList.toggle('near', near); } for (const l of this.labels) l.e.style.transform = `translate(${((l.at.x - this.map.cx) * k + this.w / 2 + this.map.ox).toFixed(0)}px,${((l.at.z - this.map.cz) * k + this.h / 2 + this.map.oy).toFixed(0)}px) translate(-50%,-50%)`;
  }
}
