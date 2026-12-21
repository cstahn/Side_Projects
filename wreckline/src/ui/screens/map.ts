/** The full map: drag, pinch or wheel to look around, tap a road to see its records. */
import type { V3 } from '../../core/types';
import { Txt, btn, clock, commas, el } from '../dom';
import { icon } from '../icons';
import { DISTRICT } from '../palette';
import { BigMap } from '../hud/mapview';
import { header, type Screen, type Shell } from './common';

export class MapScreen implements Screen {
  readonly root = el('section', 'scr s-map'); private map = new BigMap(); private box = el('div', 'map-b'); private nm: Txt; private di: Txt; private tm: Txt; private dm: Txt; private found: Txt; private labels: { e: HTMLElement; at: V3 }[] = []; private road = ''; private p: V3 = { x: 0, y: 0, z: 0 }; private pts = new Map<number, { x: number; y: number }>(); private moved = 0; private gap = 0; private w = 0; private h = 0;
  constructor(private sh: Shell) {
    const a = el('b'), b = el('small'), c = el('b'), d = el('b'), f = el('span'); this.nm = new Txt(a); this.di = new Txt(b); this.tm = new Txt(c); this.dm = new Txt(d); this.found = new Txt(f);
    const lg = (cls: string, t: string) => el('span', '', el('i', 'lg ' + cls), t);
    this.box.append(this.map.s.c); const z = (f2: number) => () => { this.map.zoomBy(f2); sh.sound('move'); };
    this.root.append(this.box, header(sh, 'SPLINTER BAY', el('div', 'tagb', icon('hidden'), f)), el('div', 'map-side', btn({ cls: 'sysbtn nav first', label: '+', aria: 'Zoom in', act: z(1.5) }), btn({ cls: 'sysbtn nav', label: '−', aria: 'Zoom out', act: z(1 / 1.5) })),
      el('div', 'map-foot', el('div', 'road pl', el('div', 'road-n', b, a), el('div', 'road-r', el('small', '', 'BEST TIME'), c), el('div', 'road-r', el('small', '', 'BEST DAMAGE'), d)), el('div', 'map-lg', lg('you', 'YOU'), lg('riv', 'RIVAL'), lg('pc', 'SET PIECE'), lg('rb', 'ROUTE BREAKER'), lg('tg', 'JOB'), lg('nx', 'NEXT'))));
    const B = this.box; B.addEventListener('pointerdown', (e) => { this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.gap = 0; try { B.setPointerCapture(e.pointerId); } catch { /* test event */ } });
    B.addEventListener('pointermove', (e) => {
      const q = this.pts.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.pts.size === 2) { const [m, n] = [...this.pts.values()], g = Math.hypot(m.x - n.x, m.y - n.y); if (this.gap) this.map.zoomBy(g / this.gap); this.gap = g; this.map.move(dx / 2, dy / 2, sh.g); } else this.map.move(dx, dy, sh.g);
    });
    const up = (e: PointerEvent) => { if (this.pts.delete(e.pointerId) && this.moved < 8 && e.type === 'pointerup') this.pick(e.clientX, e.clientY); this.gap = 0; }; B.addEventListener('pointerup', up); B.addEventListener('pointercancel', up);
    B.addEventListener('wheel', (e) => { e.preventDefault(); this.map.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  }
  private size(): void { const r = this.box.getBoundingClientRect(); this.w = r.width; this.h = r.height; }
  enter(): void {
    const g = this.sh.g; this.size(); this.map.open(g); this.found.set(`${g.save.d.found.length} HIDDEN THINGS FOUND`);
    if (!this.labels.length && g.world.roads.length) {                 // one name per district, at the middle of its roads
      const sum = new Map<string, [number, number, number]>(); for (const r of g.world.roads) { const s = sum.get(r.district) ?? [0, 0, 0]; s[0] += (r.start.x + r.end.x) / 2; s[1] += (r.start.z + r.end.z) / 2; s[2]++; sum.set(r.district, s); }
      for (const [d, s] of sum) { const e = el('div', 'dist', DISTRICT[d]?.name.toUpperCase() ?? d); e.style.setProperty('--c', DISTRICT[d]?.neon ?? '#fff'); this.box.append(e); this.labels.push({ e, at: { x: s[0] / s[2], y: 0, z: s[1] / s[2] } }); }
    }
    this.road = '-'; this.show(g.vehicles.player.pos);
  }
  private pick(cx: number, cy: number): void { const r = this.box.getBoundingClientRect(), k = this.map.scaleNow(); this.p.x = (cx - r.left - r.width / 2) / k + this.map.cx; this.p.z = (cy - r.top - r.height / 2) / k + this.map.cz; this.show(this.p); this.sh.sound('move'); }
  private show(p: V3): void {
    const g = this.sh.g, n = g.world.nearestLane(p, 400), id = n?.lane.road ?? ''; if (id === this.road) return; this.road = id; const r = g.world.roads.find((x) => x.id === id), rec = g.save.d.roads[id];
    this.nm.set((r?.name ?? 'OFF ROAD').toUpperCase()); this.di.set(r ? DISTRICT[r.district]?.name.toUpperCase() ?? '' : ''); this.tm.set(rec?.time ? clock(rec.time, true) : 'NONE YET'); this.dm.set(rec?.damage ? commas(rec.damage) : 'NONE YET');
  }
  update(dt: number): void {
    this.map.update(this.sh.g, this.w, this.h, dt); const k = this.map.scaleNow();
    for (const l of this.labels) l.e.style.transform = `translate(${((l.at.x - this.map.cx) * k + this.w / 2).toFixed(0)}px,${((l.at.z - this.map.cz) * k + this.h / 2).toFixed(0)}px) translate(-50%,-50%)`;
  }
}
