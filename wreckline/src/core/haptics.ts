/** Phone buzzes. Capacitor Haptics on iOS (Safari has no vibrate), navigator.vibrate on Android, otherwise nothing. */
import type { Game, IHaptics } from './contracts';

interface CapHaptics { impact(o: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }): Promise<unknown>; vibrate?(o: { duration: number }): Promise<unknown> }
interface CapBridge {
  /** Filled in when @capacitor/core is part of the page. */ Plugins?: Record<string, unknown>;
  /** Always injected by the native shell: which plugins were compiled in. */ PluginHeaders?: { name: string }[];
  nativePromise?(plugin: string, method: string, options?: unknown): Promise<unknown>;
}

/** The native plugin, through @capacitor/core when it is there, else straight through the bridge the app shell injects. */
export function capacitorHaptics(c: CapBridge | undefined): CapHaptics | null {
  if (!c) return null;
  const p = c.Plugins?.Haptics as CapHaptics | undefined;
  if (p && typeof p.impact === 'function') return p;
  if (c.nativePromise && c.PluginHeaders?.some((h) => h.name === 'Haptics')) return { impact: (o) => c.nativePromise!('Haptics', 'impact', o), vibrate: (o) => c.nativePromise!('Haptics', 'vibrate', o) };
  return null;
}

export function createHaptics(g: Pick<Game, 'settings'>): IHaptics {
  let last = -1e9, lastStrength = 0, native: CapHaptics | null | undefined;
  const nothing = () => { /* a refused buzz is not worth a message */ };
  return {
    /** strength 0..1, ms = length. Weak pulses right after a stronger one are dropped, so a crash feels like one hit, not a rattle. */
    pulse(strength: number, ms: number): void {
      if (!g.settings.v.haptics || !(strength > 0.02)) return;
      const now = performance.now();
      if (now - last < 45 || (now - last < 130 && strength <= lastStrength)) return;
      last = now; lastStrength = strength;
      if (!native) native = capacitorHaptics((window as unknown as { Capacitor?: CapBridge }).Capacitor);
      if (native) {
        try {
          native.impact({ style: strength > 0.66 ? 'HEAVY' : strength > 0.33 ? 'MEDIUM' : 'LIGHT' }).catch(nothing);
          if (ms > 180 && strength > 0.8) native.vibrate?.({ duration: Math.min(400, ms) }).catch(nothing);
        } catch { nothing(); }
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(Math.max(8, Math.min(300, Math.round(ms * (0.35 + 0.65 * Math.min(1, strength)))))); } catch { nothing(); }
      }
    },
  };
}
