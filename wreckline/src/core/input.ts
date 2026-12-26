import type { Game, IInput, InputAction } from './contracts';
import type { DriveInput } from './types';
import { approach, clamp } from './math';
import { budget } from './tier';

const KEYS: Record<string, InputAction> = { KeyQ: 'bank', Enter: 'confirm', NumpadEnter: 'confirm', KeyE: 'mayhem', KeyF: 'powerup', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', KeyC: 'camera', KeyH: 'flash', KeyL: 'flash', KeyX: 'detonate' };
const PADS: [number, InputAction][] = [[3, 'bank'], [5, 'mayhem'], [4, 'powerup'], [8, 'reset'], [9, 'pause'], [10, 'flash'], [11, 'camera']];
const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ...Object.keys(KEYS)]);

/** Merges keyboard, gamepad and touch into one DriveInput. The bot replaces it through `override`. */
export class Input implements IInput {
  readonly id = 'input';
  readonly drive: DriveInput = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 };
  device: 'touch' | 'keyboard' | 'gamepad';
  override: (DriveInput & { actions?: InputAction[] }) | null = null;
  private keys = new Set<string>(); private queue: InputAction[] = []; private now = new Set<InputAction>(); private padPrev: boolean[] = [];
  private tSteer = 0; private tHold = { boost: false, drift: false, brake: false, gas: false }; private kSteer = 0;
  /** Held keys that menus should not see as driving. */
  enabled = true;

  constructor(private g: Pick<Game, 'settings'>, el: HTMLElement | Window = window) {
    this.device = budget.phone || matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keyboard';
    el.addEventListener('keydown', (e: any) => {
      if (e.target instanceof HTMLInputElement) return; if (GAME_KEYS.has(e.code) && this.enabled) e.preventDefault(); if (e.repeat) return;
      this.device = 'keyboard'; this.keys.add(e.code); const a = KEYS[e.code]; if (a) this.queue.push(a);
    });
    el.addEventListener('keyup', (e: any) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.tHold = { boost: false, drift: false, brake: false, gas: false }; });
    addEventListener('touchstart', () => { this.device = 'touch'; }, { passive: true });
  }
  touchSteer(v: number): void { this.tSteer = clamp(v, -1, 1); }
  touchHold(b: 'boost' | 'drift' | 'brake' | 'gas', down: boolean): void { this.tHold[b] = down; }
  press(a: InputAction): void { this.queue.push(a); }
  pressed(a: InputAction): boolean { return this.now.has(a); }
  /** A fresh press of GAS, turbo or confirm in this step: skips talk and fly-overs. */ fresh(): boolean { const b = this.drive.boost || this.drive.throttle > 0.5; const f = b && !this.wasDown; this.wasDown = b; return f; } private wasDown = false;
  touchGas(down: boolean, _t: number, _slid = false): void { this.tHold.gas = down; }
  /** The turbo is empty: it needs a new double tap. */ spent(): void { /* core/pedals.ts */ }
  readonly pedal: 'up' | 'gas' | 'turbo' = 'up';
  /** Drop queued presses, e.g. when a menu closes. */
  flush(): void { this.queue.length = 0; this.now.clear(); }

  /** Poll devices once per drawn frame. */
  update(_dt: number, realDt: number): void {
    const d = this.drive, k = this.keys, key = (a: string, b: string) => (k.has(a) || k.has(b) ? 1 : 0);
    const kt = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'); this.kSteer = approach(this.kSteer, kt, realDt * (kt === 0 ? 7 : Math.sign(kt) !== Math.sign(this.kSteer) ? 11 : 5.2));
    let steer = this.kSteer, thr = key('KeyW', 'ArrowUp'), brk = key('KeyS', 'ArrowDown'), drift = k.has('Space'), boost = k.has('ShiftLeft') || k.has('ShiftRight');
    const pad = navigator.getGamepads?.().find((p) => p && p.connected && p.mapping === 'standard');
    if (pad) {
      const x = pad.axes[0], dz = .12, sx = Math.abs(x) < dz ? 0 : (Math.sign(x) * (Math.abs(x) - dz)) / (1 - dz), b = pad.buttons.map((q) => q.pressed), rt = pad.buttons[7]?.value ?? 0, lt = pad.buttons[6]?.value ?? 0;
      if (sx || rt > .05 || lt > .05 || b.some(Boolean)) this.device = 'gamepad';
      if (this.device === 'gamepad') { steer = Math.sign(sx) * Math.pow(Math.abs(sx), 1.35); thr = Math.max(thr, rt); brk = Math.max(brk, lt); drift ||= b[0]; boost ||= b[2] || b[1]; d.pitch = pad.axes[1]; }
      for (const [i, a] of PADS) if (b[i] && !this.padPrev[i]) this.queue.push(a); this.padPrev = b;
    }
    if (this.device === 'touch') { steer = this.tSteer; thr = this.g.settings.v.autoDrive ? (this.tHold.brake ? 0 : 1) : this.tHold.gas ? 1 : 0; brk = this.tHold.brake ? 1 : 0; drift = this.tHold.drift; boost = this.tHold.boost; }
    else if (this.device === 'keyboard') d.pitch = brk ? 1 : drift && thr ? -.6 : 0; // gas alone must not push the nose down on a jump
    d.steer = steer; d.throttle = thr; d.brake = brk; d.drift = drift; d.boost = boost;
  }
  fixedUpdate(): void {
    this.now.clear(); for (const a of this.queue) this.now.add(a); this.queue.length = 0;
    if (this.override) { const o = this.override, d = this.drive; d.steer = o.steer; d.throttle = o.throttle; d.brake = o.brake; d.drift = o.drift; d.boost = o.boost; d.pitch = o.pitch; if (o.actions) { for (const a of o.actions) this.now.add(a); o.actions.length = 0; } }
  }
}
