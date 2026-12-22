/**
 * The way to go: a flat road arrow with a shaft, seen straight from above, that turns on a dark disc like a compass needle. Up = straight ahead.
 * One clear tip in every direction, and the words stand below the disc, never on it.
 * Shapes, not only colours: cyan = next checkpoint, white with a chequered shaft = finish, orange with hazard bars = crash site, red = turn around.
 */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { Flag, Txt, anim, el, svg } from '../dom';
import { pal, palVersion, rgba } from '../palette';
import { Surface, TAU } from './canvas';

export type ArrowLook = 'next' | 'finish' | 'site';
const INK = '#05050f';
/** Outline, tip up, in parts of the disc's radius. */ const TIP = -0.86, WING = 0.6, NECK = -0.1, SHAFT = 0.25, TAIL = 0.72;

/** Angle of a target seen from the camera: 0 = straight ahead, + = to the right. */
export function bearing(g: Game, p: V3): number {
  const m = g.gfx.camera.matrixWorld.elements, me = g.vehicles.player.pos, fx = -m[8], fz = -m[10], dx = p.x - me.x, dz = p.z - me.z;
  return Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
}
export function distanceText(m: number, mph: boolean): string {
  if (mph) { const y = m * 1.09361; return y < 900 ? Math.round(y / 10) * 10 + ' YD' : (m / 1609.34).toFixed(1) + ' MI'; }
  return m < 995 ? Math.round(m / 10) * 10 + ' M' : (m / 1000).toFixed(1) + ' KM';
}

export class Arrow {
  readonly root = el('div', 'way'); private s = new Surface('way-c'); private dist: Txt; private name: Txt; private on: Flag; private nameOn: Flag; private turn: Flag;
  private a = 0; private t = 0; private w = 0; private drawn = ''; private look: ArrowLook = 'next'; private best = 1e9; private worse = 0; private key = 0; private red = false; private side = 0; private bend = el('div', 'way-b', svg('<svg viewBox="0 0 24 24"><path d="M17 22V14a4 4 0 0 0-4-4H6"/><path d="M10.500 4.500 5 10l5.500 5.500"/></svg>')); private bendT: Txt; private bendOn: Flag; private bendR: Flag;
  constructor() {
    const d = el('b', 'way-d'), n = el('span', 'way-n'); this.root.append(this.s.c, el('b', 'way-u', 'TURN AROUND'), el('div', 'way-t', d, n, this.bend)); { const b = el('b'); this.bend.append(b); this.bendT = new Txt(b); this.bendOn = new Flag(this.root, 'bends'); this.bendR = new Flag(this.bend, 'right'); } this.turn = new Flag(this.root, 'back'); this.dist = new Txt(d); this.name = new Txt(n); this.on = new Flag(this.root, 'on'); this.nameOn = new Flag(n, 'show');
  }
  resize(w: number): void { this.w = w; this.drawn = ''; }
  get visible(): boolean { return this.on.on; }
  /** The way is behind you. */ get turned(): boolean { return this.red; }
  hide(): void { this.on.set(false); this.best = 1e9; this.worse = 0; if (this.red) { this.red = false; this.turn.set(false); this.drawn = ''; } }

  /** `aim` is the street to take, `to` is the place itself, `metres` the way there along the road (without it: as the crow flies), `then` the angle of the turn behind it, + = left. `wrong` comes from the race: only then it is red and says TURN AROUND. */
  update(g: Game, dt: number, to: V3, look: ArrowLook, name = '', id = 0, wrong = false, aim: V3 = to, metres?: number, then?: number): void {
    if (this.on.set(true)) { this.a = bearing(g, aim); this.drawn = ''; }
    const me = g.vehicles.player.pos, d = metres ?? Math.hypot(to.x - me.x, to.z - me.z); this.t += dt;
    if (id !== this.key || look !== this.look) { this.key = id; this.look = look; this.best = d; this.worse = 0; this.drawn = ''; anim(this.root, [{ transform: 'translateX(-50%) scale(1.25)' }, { transform: 'translateX(-50%) scale(1)' }], 300); }
    // further away for six seconds: it pulses, and that is all the nagging there is
    if (d < this.best + 4) { this.best = Math.min(this.best, d); this.worse = 0; } else if ((this.worse += dt) > 14) { this.best = d; this.worse = 0; }
    this.dist.set(distanceText(d, g.settings.v.units === 'mph')); this.name.set(name); this.nameOn.set(!!name);
    // the corner after this one takes the place of the name: that has been read by now
    const side = then === undefined || Math.abs(then) < 0.35 ? 0 : then > 0 ? -1 : 1; if (side !== this.side) { this.side = side; this.bendOn.set(side !== 0); this.bendR.set(side > 0); if (side) { this.bendT.set(side < 0 ? 'THEN LEFT' : 'THEN RIGHT'); anim(this.bend, [{ transform: 'scale(1.35)' }, { transform: 'none' }], 260); } }
    if (wrong !== this.red) { this.red = wrong; this.turn.set(wrong); this.drawn = ''; if (wrong) anim(this.root, [{ transform: 'translateX(-50%) scale(1.4)' }, { transform: 'translateX(-50%) scale(1)' }], 360); }
    let e = bearing(g, aim) - this.a; e = Math.atan2(Math.sin(e), Math.cos(e)); this.a += e * Math.min(1, dt * 11);
    const pulse = wrong || this.worse > 6 ? Math.round((0.5 + 0.5 * Math.sin(this.t * 9)) * 12) : 0, sig = `${Math.round(this.a * 60)} ${pulse} ${palVersion}`;
    if (sig !== this.drawn && this.w) { this.drawn = sig; this.s.fit(this.w, this.w); this.draw(this.a, pulse / 12); }
  }
  private path(x: CanvasRenderingContext2D, r: number): void {
    x.beginPath(); x.moveTo(0, TIP * r); x.lineTo(WING * r, NECK * r); x.lineTo(SHAFT * r, NECK * r); x.lineTo(SHAFT * r, TAIL * r); x.lineTo(-SHAFT * r, TAIL * r); x.lineTo(-SHAFT * r, NECK * r); x.lineTo(-WING * r, NECK * r); x.closePath();
  }
  private draw(a: number, pulse: number): void {
    const x = this.s.begin(), W = this.w, r = W * 0.47, main = this.red ? pal.bad : this.look === 'site' ? pal.heat : this.look === 'finish' ? '#ffffff' : pal.boost; x.translate(W / 2, W / 2);
    // the disc, with a tick for straight ahead
    x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fillStyle = this.red ? 'rgba(52,6,12,.86)' : 'rgba(8,9,28,.74)'; x.fill(); x.lineWidth = r * (0.05 + pulse * 0.07); x.strokeStyle = this.red ? '#fff' : pulse ? main : 'rgba(200,214,255,.45)'; x.stroke();
    x.fillStyle = '#fff'; x.fillRect(-r * 0.045, -r * 1.02, r * 0.09, r * 0.13);
    x.rotate(a); x.lineJoin = 'round'; this.path(x, r); x.lineWidth = r * 0.24; x.strokeStyle = INK; x.stroke(); x.fillStyle = main; x.fill();
    if (this.look !== 'next' && !this.red) {
      x.save(); this.path(x, r); x.clip(); const q = SHAFT * r;
      if (this.look === 'finish') { x.fillStyle = pal.mayhem; for (let i = 0; i < 4; i++) x.fillRect(i & 1 ? 0 : -q, NECK * r + i * q * 0.82, q, q * 0.82); } else { x.fillStyle = '#1b0f12'; for (let i = 0; i < 2; i++) { const y = (0.12 + i * 0.32) * r; x.beginPath(); x.moveTo(-q, y + q * 0.5); x.lineTo(q, y - q * 0.5); x.lineTo(q, y + q * 0.2); x.lineTo(-q, y + q * 1.2); x.fill(); } }
      x.restore();
    }
    this.path(x, r); x.lineWidth = r * 0.07; x.strokeStyle = this.look === 'finish' && !this.red ? rgba(pal.mayhem, 0.9) : '#fff'; x.stroke();
  }
}
