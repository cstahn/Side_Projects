import type { Game, IInput, InputAction } from './contracts';
import type { DriveInput } from './types';
import { approach, clamp } from './math';
import { BRAKE, BrakePedal, GasPedal, Latch, lever, type BrakeFeel, type Pedal } from './pedals';
import { budget } from './tier';

const KEYS: Record<string, InputAction> = { KeyQ: 'bank', Enter: 'confirm', NumpadEnter: 'confirm', KeyE: 'mayhem', KeyF: 'powerup', KeyJ: 'powerup' /* for a right hand beside A and D */, KeyR: 'reset', Escape: 'pause', KeyP: 'pause', KeyC: 'camera', KeyH: 'flash', KeyL: 'flash', KeyX: 'detonate' };
const PADS: [number, InputAction][] = [[3, 'bank'], [5, 'mayhem'], [4, 'powerup'], [8, 'reset'], [9, 'pause'], [10, 'flash'], [11, 'camera']];
/** Keys that count as a fresh press for talk and fly-overs. */ const GO = new Set(['KeyW', 'ArrowUp', 'ShiftLeft', 'ShiftRight', 'Enter', 'NumpadEnter']);
const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ...Object.keys(KEYS)]);

/**
 * Merges keyboard, gamepad and touch into one DriveInput. The bot replaces it through `override`.
 * Two ways of driving. Setting "Automatic driving" ON: the gas is always down on touch, buttons are on or off, as in v0.3.1. OFF (hands on): the pedals of core/pedals.ts, nothing without a finger.
 */
export class Input implements IInput {
  readonly id = 'input';
  readonly drive: DriveInput = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 };
  device: 'touch' | 'keyboard' | 'gamepad';
  override: (DriveInput & { actions?: InputAction[] }) | null = null;
  private keys = new Set<string>(); private queue: InputAction[] = []; private now = new Set<InputAction>(); private padPrev: boolean[] = [];
  private tSteer = 0; private tHold = { boost: false, drift: false, brake: false }; private kSteer = 0; private aSteer = 0;
  private gas = new GasPedal(); private brk = new BrakePedal(); private turbo = new Latch(); private news = false; private isNew = false; private oBoost = false;
  /** How BRAKE comes on in this mode (vehicle/feel.ts, handed over by game.ts). */ brakes: BrakeFeel = BRAKE.road;
  /** Held keys that menus should not see as driving. */
  enabled = true;

  constructor(private g: Pick<Game, 'settings'>, el: HTMLElement | Window = window) {
    this.device = budget.phone || matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keyboard';
    el.addEventListener('keydown', (e: any) => {
      if (e.target instanceof HTMLInputElement) return; if (GAME_KEYS.has(e.code) && this.enabled) e.preventDefault(); if (e.repeat) return;
      this.device = 'keyboard'; this.keys.add(e.code); if (GO.has(e.code)) this.news = true; const a = KEYS[e.code]; if (a) this.queue.push(a);
    });
    el.addEventListener('keyup', (e: any) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.gas.cancel(); this.tHold = { boost: false, drift: false, brake: false }; });
    addEventListener('touchstart', () => { this.device = 'touch'; }, { passive: true });
  }
  touchSteer(v: number): void { this.tSteer = clamp(v, -1, 1); }
  touchHold(b: 'boost' | 'drift' | 'brake' | 'gas', down: boolean): void { if (b === 'gas') { this.touchGas(down, performance.now()); return; } this.tHold[b] = down; if (down && b === 'boost') this.news = true; if (down && b === 'brake') this.gas.spent(); }
  press(a: InputAction): void { this.queue.push(a); }
  pressed(a: InputAction): boolean { return this.now.has(a); }
  fresh(): boolean { return this.isNew || this.now.has('confirm'); }
  touchGas(down: boolean, t: number, slid = false): void { if (!down) { this.gas.up(t); return; } this.gas.down(t, slid); if (!slid) this.news = true; if (this.tHold.brake) this.gas.spent(); }
  spent(): void { this.gas.spent(); this.turbo.spent(); }
  get pedal(): Pedal { const d = this.drive; return this.device === 'touch' && !this.g.settings.v.autoDrive ? this.gas.state : d.boost ? 'turbo' : d.throttle > 0.05 ? 'gas' : 'up'; }
  /** Drop queued presses, e.g. when a menu closes. */
  flush(): void { this.queue.length = 0; this.now.clear(); this.news = this.isNew = false; }

  /** FIRE held on keys or pad: again every 0.35 s, but only with a launcher that goes on shooting (weapons/weapons.ts). A thumb does the same in ui/hud/thumbs.ts. */ private held = 0;
  private hold(on: boolean, dt: number): void { if (!on) { this.held = 0; return; } if ((this.held += dt) < 0.35) return; this.held -= 0.35; if (((this.g as Partial<Game>).weapons as { repeats?: boolean } | undefined)?.repeats) this.queue.push('powerup'); }
  /** Poll devices once per drawn frame. */
  update(_dt: number, realDt: number): void {
    const auto = this.g.settings.v.autoDrive;
    const d = this.drive, k = this.keys, key = (a: string, b: string) => (k.has(a) || k.has(b) ? 1 : 0);
    const kt = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'); this.kSteer = approach(this.kSteer, kt, realDt * (kt === 0 ? 7 : Math.sign(kt) !== Math.sign(this.kSteer) ? 11 : 5.2));
    let steer = this.kSteer, thr = key('KeyW', 'ArrowUp'), hit = !!key('KeyS', 'ArrowDown'), direct = 0, drift = k.has('Space'), boost = k.has('ShiftLeft') || k.has('ShiftRight');
    const pad = navigator.getGamepads?.().find((p) => p && p.connected && p.mapping === 'standard'); this.hold(k.has('KeyF') || k.has('KeyJ') || !!pad?.buttons[4]?.pressed, realDt);
    if (pad) {
      const x = pad.axes[0], dz = .12, sx = Math.abs(x) < dz ? 0 : (Math.sign(x) * (Math.abs(x) - dz)) / (1 - dz), b = pad.buttons.map((q) => q.pressed), rt = pad.buttons[7]?.value ?? 0, lt = pad.buttons[6]?.value ?? 0;
      if (sx || rt > .05 || lt > .05 || b.some(Boolean)) this.device = 'gamepad';
      if (this.device === 'gamepad') { steer = Math.sign(sx) * Math.pow(Math.abs(sx), 1.35); thr = Math.max(thr, rt); direct = lt; drift ||= b[0]; boost ||= b[2] || b[1]; d.pitch = pad.axes[1]; }
      for (const [i, a] of PADS) if (b[i] && !this.padPrev[i]) this.queue.push(a); if ([0, 1, 2, 7].some((i) => b[i] && !this.padPrev[i])) this.news = true; /* A, B, X, gas */ this.padPrev = b;
    }
    if (this.device === 'touch') {
      steer = this.tSteer; drift = this.tHold.drift; hit = this.tHold.brake; boost = this.tHold.boost || (auto ? this.gas.state !== 'up' : this.gas.state === 'turbo');
      thr = auto ? (hit ? 0 : 1) : this.gas.state !== 'up' || boost ? 1 : 0; if (!auto && this.g.settings.v.steering === 'buttons') steer = this.aSteer = lever(this.aSteer, steer, realDt); else this.aSteer = 0;
    }
    const soft = this.brk.step(hit, realDt, this.brakes); const brk = Math.max(auto ? +hit : soft, direct); if (!auto) boost = this.turbo.read(boost);
    if (this.device === 'keyboard') d.pitch = brk ? 1 : drift && thr ? -.6 : 0; // gas alone must not push the nose down on a jump
    d.steer = steer; d.throttle = thr; d.brake = brk; d.drift = drift; d.boost = boost;
  }
  fixedUpdate(): void {
    this.now.clear(); for (const a of this.queue) this.now.add(a); this.queue.length = 0; this.isNew = this.news; this.news = false;
    if (this.override) { const o = this.override, d = this.drive; d.steer = o.steer; d.throttle = o.throttle; d.brake = o.brake; d.drift = o.drift; d.boost = o.boost; d.pitch = o.pitch; this.isNew = o.boost && !this.oBoost; this.oBoost = o.boost; if (o.actions) { for (const a of o.actions) this.now.add(a); o.actions.length = 0; } }
  }
}
