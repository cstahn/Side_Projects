/**
 * The iPhone app only: iOS may clear web storage when the phone runs low on space, so saves and settings keep a second copy in the
 * app's own preferences. In a normal browser every function here does nothing.
 */
const KEYS = ['wreckline.save', 'wreckline.settings'] as const;
interface Prefs { get(o: { key: string }): Promise<{ value: string | null }>; set(o: { key: string; value: string }): Promise<void> }
const cap = () => (globalThis as any).Capacitor as { isNativePlatform?: () => boolean; Plugins?: Record<string, any> } | undefined;
export const native = () => !!cap()?.isNativePlatform?.();
let prefs: Prefs | null = null;

/** Before anything reads storage: bring back what iOS threw away, then copy every later write. */
export async function startBackup(): Promise<void> {
  if (!native()) return;
  try {
    prefs = (await import('@capacitor/preferences')).Preferences as Prefs;
    for (const key of KEYS) { const { value } = await prefs.get({ key }); if (value && localStorage.getItem(key) === null) localStorage.setItem(key, value); }
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) { set.call(this, k, v); if (this === localStorage && (KEYS as readonly string[]).includes(k)) void prefs?.set({ key: k, value: v }).catch(() => {}); };
  } catch (e) { console.warn('No native backup', e); }
}
/** Lets the phone sleep in menus and keeps it awake while playing. */
export function tellHost(playing: boolean): void { if (native()) try { cap()?.Plugins?.WrecklineHost?.setPlaying({ on: playing }); } catch { /* the app shell is older than the game */ } }
