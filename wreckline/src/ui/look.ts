/** How much a race shows: simple (what you need to win it) or full (every number there is). Kept on this device. */
const KEY = 'wl.racehud';
export const raceLook: { full: boolean } = { full: false };
try { raceLook.full = localStorage.getItem(KEY) === 'full'; } catch { /* private mode */ }
export function setRaceLook(full: boolean): void { raceLook.full = full; try { localStorage.setItem(KEY, full ? 'full' : 'simple'); } catch { /* not stored */ } }
