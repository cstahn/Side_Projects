/**
 * The mark of the automatic aim (weapons/aim.ts): four thin corners round what the next shot goes for. White with a dark edge, so that they read on bright sand as well, and orange when a shot is ready. Never a cross: it is a frame, as in a camera.
 * The second one (`sign`) is a lesson that points: the same corners in amber, beating, round the orange diamond or the yellow band the words are about.
 * As big as the thing it is round, but never smaller than 34 units and never bigger than 96. It lies under everything else of the display.
 */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { Flag, el, svg } from '../dom';
import { project, scr } from './project';

const D = 'M4 13V4h9M31 4h9v9M40 31v9h-9M13 40H4v-9', AT: V3 = { x: 0, y: 0, z: 0 };
export class Lock {
  readonly root = el('div', 'lock', svg(`<svg viewBox="0 0 44 44"><path class="e" vector-effect="non-scaling-stroke" d="${D}"/><path class="l" vector-effect="non-scaling-stroke" d="${D}"/></svg>`)); private on = new Flag(this.root, 'on'); private ready = new Flag(this.root, 'ready'); private key = ''; private pop = 0; private size = 34; private said = '';
  constructor(sign = false) { if (sign) this.root.classList.add('sign'); }
  hide(): void { this.on.set(false); this.key = ''; }
  update(g: Game, dt: number, w: number, h: number, u: number, alpha: number): void {
    const M = g.weapons?.target ?? null, p = g.vehicles.player; if (!M || p.wrecked) { this.hide(); return; } const v = M.v, L = g.weapons.look(); let r = 1.6;
    if (v) { const k = 1 - alpha; AT.x = v.pos.x - (v.pos.x - v.prevPos.x) * k; AT.y = v.pos.y - (v.pos.y - v.prevPos.y) * k + v.def.half.y * v.mods.scale; AT.z = v.pos.z - (v.pos.z - v.prevPos.z) * k; r = (v.def.half.x + v.def.half.y * 0.5) * v.mods.scale; } else { AT.x = M.pos.x; AT.y = M.pos.y; AT.z = M.pos.z; if (M.house !== undefined) r = 3; }
    this.ready.set(!!g.powerups.held(p) || (L?.shots ?? 0) > 0); this.put(g, dt, v ? 'v' + v.id : M.house !== undefined ? 'h' + M.house : 'p' + M.prop, r, w, h, u, 34, 96);
  }
  /** Round this place, null = nothing. */
  at(g: Game, dt: number, F: { pos: V3; r: number } | null, w: number, h: number, u: number): void { if (!F) { this.hide(); return; } AT.x = F.pos.x; AT.y = F.pos.y; AT.z = F.pos.z; this.put(g, dt, 'sign', F.r, w, h, u, 46, 150); }
  /** r = metres round AT, least and most = units on the screen. */
  private put(g: Game, dt: number, key: string, r: number, w: number, h: number, u: number, least: number, most: number): void {
    project(g, AT, w, h); if (scr.behind || scr.x < 0 || scr.x > w || scr.y < 0 || scr.y > h) { this.hide(); return; } const q = g.gfx.camera.projectionMatrix.elements[5], big = ((r * 2.1 * q) / Math.max(1, scr.depth)) * h * 0.5, want = Math.min(most * u, Math.max(least * u, big));
    if (key !== this.key) { this.key = key; this.pop = 1; this.size = want; } this.size += (want - this.size) * Math.min(1, dt * 10); this.pop = Math.max(0, this.pop - dt / 0.16);
    const s = (this.size / 44) * (1 + 0.7 * this.pop * this.pop), t = `translate(${scr.x.toFixed(1)}px,${scr.y.toFixed(1)}px) scale(${s.toFixed(3)})`; if (t !== this.said) { this.said = t; this.root.style.transform = t; } this.on.set(true);
  }
}
