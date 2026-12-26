/**
 * Steering by tilting the phone. Works from the direction of gravity on the SCREEN, so it does not care whether the phone is held upright or flat,
 * or which way round it is. iOS only gives the sensor after a tap: call ask() from a tap handler.
 */
type AskEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };
import { stage } from '../stage';
export type TiltState = 'off' | 'asking' | 'waiting' | 'on' | 'denied' | 'missing';

/** Sideways gravity on the screen, -1..1. + = right edge is lower. Exported for the tests. */
export function screenRoll(beta: number, gamma: number, angle: number): number {
  const r = Math.PI / 180, b = beta * r, c = gamma * r, a = angle * r;
  const gx = Math.cos(b) * Math.sin(c), gy = -Math.sin(b);     // gravity in device axes (x right, y to the top of the phone)
  return gx * Math.cos(a) - gy * Math.sin(a);                  // turned into screen axes
}
export class Tilt {
  state: TiltState = 'off';
  /** Latest roll in degrees, neutral removed. */ deg = 0;
  private raw = 0; private zero = 0; private seen = 0; private wantZero = true; private since = 0;
  constructor() { try { this.zero = parseFloat(localStorage.getItem('wl.tilt0') ?? '') || 0; if (this.zero) this.wantZero = false; } catch { /* private mode: calibrate again each time */ } }

  /** Must run inside a tap on iOS. Resolves to true when the sensor may be used. */
  async ask(): Promise<boolean> {
    if (this.state === 'on' || this.state === 'waiting' || this.state === 'asking') return true;
    if (typeof DeviceOrientationEvent === 'undefined') { this.state = 'missing'; return false; }
    const D = DeviceOrientationEvent as AskEvent;
    if (D.requestPermission) {
      this.state = 'asking';
      try { if ((await D.requestPermission()) !== 'granted') { this.state = 'denied'; return false; } } catch { this.state = 'denied'; return false; }
    }
    this.state = 'waiting'; this.since = performance.now();
    window.addEventListener('deviceorientation', this.on);
    return true;
  }
  stop(): void { window.removeEventListener('deviceorientation', this.on); if (this.state !== 'denied' && this.state !== 'missing') this.state = 'off'; this.deg = 0; }
  /** No reading two seconds after permission means there is no sensor (most computers). */
  check(): void { if (this.state === 'waiting' && performance.now() - this.since > 2000) { this.stop(); this.state = 'missing'; } }
  /** The way the phone is held right now becomes "straight ahead". */
  calibrate(): void { this.zero = this.raw; this.wantZero = false; this.deg = 0; try { localStorage.setItem('wl.tilt0', this.zero.toFixed(2)); } catch { /* not stored */ } }
  /** -1..1. sense 1 = full lock at 26 degrees. */
  value(sense: number): number {
    const x = Math.max(-1, Math.min(1, (this.deg * Math.max(0.2, sense)) / 26)), a = Math.abs(x);
    return a < 0.045 ? 0 : Math.sign(x) * Math.pow((a - 0.045) / 0.955, 1.25);
  }
  private on = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null) return;
    const ang = (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) + 90 * stage.turn;   // a turned stage in an upright page is held as the page would be after turning
    this.raw = (Math.asin(Math.max(-1, Math.min(1, screenRoll(e.beta, e.gamma, ang)))) * 180) / Math.PI;
    if (this.state === 'waiting') this.state = 'on';
    if (this.wantZero && ++this.seen > 8) this.calibrate();
    this.deg = this.raw - this.zero;
  };
}
