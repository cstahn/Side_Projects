/** What guard.ts has to say on the page: one line on the title, a page instead of the game, a word when the graphics are gone, and a panel for testers. Plain elements with their own looks: they also work when nothing of the game came up. */
import type { Game } from './contracts';
import { guard } from './guard';
import { budget } from './tier';

const FACE = '"TLC Text","Helvetica Neue",Arial,sans-serif', host = (): HTMLElement => document.getElementById('stage') ?? document.body; // inside the stage: it turns with the game
function box(css: string, ...kids: (Node | string)[]): HTMLElement { const e = document.createElement('div'); e.style.cssText = css; e.append(...kids); return e; }
function button(label: string, act: () => void): HTMLButtonElement {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.style.cssText = `all:unset;box-sizing:border-box;min-height:48px;padding:0 28px;border-radius:12px;background:#f5f6f8;color:#0c0e12;font:700 17px/48px ${FACE};text-align:center;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent`; b.addEventListener('click', act); return b;
}
const cover = (z: number): string => `position:absolute;inset:0;z-index:${z};display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:16px;overflow:auto;padding:max(16px,var(--st,env(safe-area-inset-top))) max(24px,var(--sr,env(safe-area-inset-right))) max(16px,var(--sb,env(safe-area-inset-bottom))) max(24px,var(--sl,env(safe-area-inset-left)));box-sizing:border-box;background:#0c0e12;color:#f5f6f8;font:500 15px/1.45 ${FACE};text-align:center;pointer-events:auto`;
const words = (): string => (budget.phone ? 'phone' : 'device');

/** Killed three times before anybody could tap: this instead of the game, until somebody wants to try again. */
export function plainPage(retry: () => void): void {
  const li = (t: string): HTMLElement => box('padding-left:18px;text-indent:-18px', `•  ${t}`), page = box(cover(100), box(`font:700 22px/1.2 ${FACE}`, `Your ${words()} ran out of room`), box('max-width:560px;color:#c9ced8', 'The game was closed three times in a row, because there was not enough free memory. Your cars and scores are safe. This usually helps:'),
    box('max-width:560px;display:grid;gap:6px;text-align:left', li('Close other tabs and other apps.'), li('Open the link in Safari or Chrome itself, not inside another app.'), li(`Turn the ${words()} off and on again.`)), button('TRY AGAIN', () => { page.remove(); retry(); })); page.id = 'plain'; host().append(page);
}
/** The graphics are gone. Without `act` they are on their way back; with it somebody has to ask for them. */
export function lostNote(act: (() => void) | null): void {
  document.getElementById('lostpic')?.remove(); const e = box(cover(100) /* over the loading screen too */, act ? `Your ${words()} took the picture away again. What this run has brought is safe.` : 'One moment, the picture is coming back.'); e.id = 'lostpic'; if (act) e.append(button('TRY AGAIN', act)); host().append(e);
}
/** Loading broke off: the words stand on the loading screen, and this is the way out. In the Claude app there is no button for loading again. */
export function againButton(under: HTMLElement): void { under.style.display = 'none'; const e = box(cover(100), box('max-width:560px', under.textContent ?? ''), button('TRY AGAIN', () => location.reload())); e.id = 'broke'; host().append(e); }
/** One friendly line on the title, in the strip under the buttons. Nothing lies there and nothing can be tapped there. */
export function titleLine(text: string): void {
  const at = document.querySelector('#ui .s-title'); if (!at || !text) return; const e = box(`position:absolute;left:0;right:0;bottom:var(--B);font:500 1.3rem/1.3 ${FACE};color:rgba(245,246,248,.9);text-align:center;white-space:nowrap;text-shadow:0 1px 5px rgba(0,0,0,.7);pointer-events:none`, text); e.id = 'ti-guard'; at.append(e);
}

// ------------------------------------------------------------------ the panel for testers
/** What a part of the game holds, in bytes. Any of these may be missing. */
interface Holds { audio?: { parts?: { bank?: { memory?: number }; ctx?: { state: string } | null } }; gfx?: { firstCorner?: boolean; level?: string; scale?: number; stats?: { fps: number; triangles: number; drawCalls: number }; renderer?: { info: { memory: { geometries: number; textures: number } }; domElement: HTMLCanvasElement }; scene?: { traverse(f: (o: unknown) => void): void } } }
interface Attr { array?: ArrayBufferView; count: number; itemSize: number; data?: { array?: ArrayBufferView; count: number; stride: number } }
const mb = (n: number): string => `${Math.round(n / 1048576)} MB`;
/** Shapes in the scene: what the page itself still holds, and what the graphics chip was given. Counted only when the panel is open. */
function shapes(g: Holds): { page: number; chip: number } {
  let page = 0, chip = 0; const seen = new Set<unknown>(), of = (a: Attr | null | undefined): void => { const d = a?.data ?? a; if (!d || seen.has(d)) return; seen.add(d); const arr = d.array as (ArrayBufferView & { BYTES_PER_ELEMENT?: number }) | undefined; page += arr?.byteLength ?? 0; chip += d.count * ('stride' in d ? (d.stride ?? 0) : (d as Attr).itemSize) * (arr?.BYTES_PER_ELEMENT ?? 4); };
  g.gfx?.scene?.traverse((o) => { const m = o as { geometry?: { attributes: Record<string, Attr>; index: Attr | null }; instanceMatrix?: Attr; instanceColor?: Attr | null }; if (m.geometry && !seen.has(m.geometry)) { seen.add(m.geometry); for (const a of Object.values(m.geometry.attributes)) of(a); of(m.geometry.index); } of(m.instanceMatrix); of(m.instanceColor); }); return { page, chip };
}
const ago = (t: number): string => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 90 ? `${s} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };
function report(g: (Game & Holds) | null, version: string): string {
  const N = navigator, S = document.getElementById('stage'), r = g?.gfx?.renderer, L: string[] = [], P = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory, turned = S?.classList.contains('turned') ? 'turned by the game' : innerWidth > innerHeight ? 'wide' : 'upright', framed = ((): boolean => { try { return window.top !== window; } catch { return true; } })();
  L.push(`TOTAL LOSS CLUB ${version}`, N.userAgent, `page ${innerWidth} x ${innerHeight}, ${turned}, ${devicePixelRatio} dots per point, screen ${screen.width} x ${screen.height}${framed ? ', inside another page' : ''}`, `memory: ${budget.phone ? 'phone' : 'computer'}, light ${guard.words}`);
  if (g?.gfx && r) { const s = shapes(g), q = g.gfx, c = r.domElement; L.push(`picture ${q.level} ${Math.round((q.scale ?? 1) * 100)}%, ${c.width} x ${c.height} dots, ${Math.round(q.stats?.fps ?? 0)} pictures a second, ${Math.round((q.stats?.triangles ?? 0) / 1000)}k triangles, ${q.stats?.drawCalls ?? 0} calls, first corner ${q.firstCorner ? 'yes' : 'no'}`, `sound ${mb(g.audio?.parts?.bank?.memory ?? 0)} (${g.audio?.parts?.ctx?.state ?? 'none'}), shapes ${mb(s.page)} in the page, ${mb(s.chip)} on the chip, ${r.info.memory.textures} pictures, ${r.info.memory.geometries} shapes${P ? `, program ${mb(P.usedJSHeapSize)}` : ''}`, `map ${(((g as unknown as { ui?: { hud?: { map?: { ms?: number } } } }).ui?.hud?.map?.ms) ?? 0).toFixed(2)} ms a picture, without the painting`, `now: ${guard.now}`); }
  L.push(guard.kills.length ? 'Closed by the phone:' : 'Never closed by the phone.', ...guard.kills.map((k) => `  ${ago(k.at)}: ${k.doing} (light ${k.light}, ${k.why === 'picture' ? 'picture lost' : 'page gone'}, ${k.v})`)); return L.join('\n');
}
/** Open and shut. Renewed every second, so that a photograph shows the moment. */
let panel: HTMLElement | null = null, clock = 0;
export function infoPanel(g: Game | null, version: string): void {
  if (panel) { panel.remove(); panel = null; clearInterval(clock); return; }
  const text = box('white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text'), write = (): void => { try { text.textContent = report(g as (Game & Holds) | null, version); } catch (e) { text.textContent = String(e); } }, shut = button('CLOSE', () => infoPanel(g, version)); shut.style.cssText += ';position:sticky;top:0;float:right;min-height:44px;line-height:44px;font-size:14px;padding:0 18px;margin:0 0 8px 12px';
  panel = box(`position:absolute;z-index:97;left:max(12px,var(--sl,env(safe-area-inset-left)));right:max(12px,var(--sr,env(safe-area-inset-right)));top:10px;max-height:calc(100% - 20px);overflow:auto;box-sizing:border-box;padding:12px 14px;border-radius:10px;background:rgba(8,9,12,.92);color:#f5f6f8;font:500 13px/1.45 ui-monospace,Menlo,Consolas,monospace;pointer-events:auto`, shut, text); panel.id = 'info'; (document.getElementById('ui') ?? host()).append(panel); /* in there a list also scrolls on a turned stage */ write(); clock = window.setInterval(write, 1000);
}
/** Five taps in a row on the version number, or ?info behind the address. */
export function infoOn(g: Game, version: string): void {
  if (/[?&]info\b/.test(location.search)) infoPanel(g, version);
  const v = document.querySelector<HTMLElement>('#ui .ver'); if (!v) return; v.style.cssText += ';pointer-events:auto;padding:14px;margin:-14px'; let n = 0, last = 0; v.addEventListener('pointerup', () => { const t = performance.now(); n = t - last < 1500 ? n + 1 : 1; last = t; if (n === 5) { n = 0; infoPanel(g, version); } });
}
