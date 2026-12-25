/**
 * REPLAY and PHOTO MODE on the screen. One screen with two faces: the time bar of the replay, and the tools of the photographer. The picture itself is the camera:
 *   one finger turns round the car, two fingers pinch and move, a tap hides everything. Mouse: drag, right button or SHIFT drags the place, the wheel comes nearer.
 *   Keys: SPACE play, arrows half a second (or the tool), C camera, X speed, P photograph, H hide, ESC back.
 * It opens from the crash bill, the results, the pause menu and the garage (openPhoto) and leads back there. All the work is done in src/replay/replay.ts.
 */
import type { Game, ScreenId } from '../../core/contracts';
import type { Replay } from '../../replay/replay';
import { Txt, anim, btn, clock, el, svg } from '../dom';
import { icon } from '../icons';
import { logo } from '../logo';
import type { Screen, Shell } from './common';

const PIC = '<svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.200h3.300l1.500-2.400h6.400l1.500 2.400H20c.600 0 1 .4 1 1v9c0 .6-.4 1-1 1H4c-.6 0-1-.4-1-1v-9c0-.6.4-1 1-1z"/><circle cx="12" cy="13.400" r="3.600"/></svg>';
export const cameraIcon = (): SVGSVGElement => svg(PIC);
let want: 'replay' | 'still' = 'replay';
const tape = (g: Game): Replay => (g as unknown as { replay: Replay }).replay;
/** Is there anything on the tape? Buttons ask before they show themselves. */ export const canReplay = (g: Game): boolean => !!tape(g)?.ready;
/** Opens the replay of the last seconds, or the camera on what is there now. Leads back to the screen it was opened from. */
export function openPhoto(g: Game, kind: 'replay' | 'still'): void { if (kind === 'replay' && !canReplay(g)) return; want = kind; g.ui.show('photo' as ScreenId); }

type Tool = 'zoom' | 'tilt' | 'light' | 'focus' | 'frame' | 'name';
const TOOLS: [Tool, string][] = [['zoom', 'Zoom'], ['tilt', 'Tilt'], ['light', 'Light'], ['focus', 'Blur'], ['frame', 'Frame'], ['name', 'Logo']];
const FRAMES: [string, number][] = [['Full', 0], ['16:9', 16 / 9], ['1:1', 1], ['9:16', 9 / 16]];

export class Photo implements Screen {
  readonly root = el('section', 'scr s-photo'); private view = el('div', 'ph-view'); private head = el('div', 'ph-head'); private title: Txt; private count: Txt; private countE = el('span', 'ph-n'); private bar = el('div', 'ph-bar'); private tools = el('div', 'ph-tools'); private lines = el('div', 'ph-lines'); private stamp = el('div', 'ph-stamp'); private help: HTMLElement;
  private playB: HTMLButtonElement; private speedB: HTMLButtonElement; private camB: HTMLButtonElement; private speedT = new Txt(el('b')); private camT: Txt; private track = el('div', 'ph-track nav'); private fill = el('i', 'ph-fill'); private knob = el('b', 'ph-knob'); private marks = el('div', 'ph-marks'); private time: Txt;
  private photo = false; private tool: Tool = 'zoom'; private tabs = new Map<Tool, HTMLElement>(); private slot = el('div', 'ph-slot'); private slide = el('div', 'ph-slide nav'); private sFill = el('i'); private sKnob = el('b'); private sVal: Txt; private seg = el('div', 'seg ph-seg'); private frame = 0; private name = true; private busy = false; private playIs: boolean | null = null; private quiet = false; private pend: number | null = null; private was = false; private mark: HTMLImageElement | null = null;
  constructor(private sh: Shell) {
    const t = el('b'), n = el('span'), tm = el('span', 'ph-time'), sp = el('b'), cm = el('span'), v = el('em'); this.title = new Txt(t); this.count = new Txt(n); this.time = new Txt(tm); this.speedT = new Txt(sp); this.camT = new Txt(cm); this.sVal = new Txt(v); this.countE.append(n);
    this.head.append(btn({ cls: 'hd-b nav', icon: icon('back'), aria: 'Back', act: () => this.out() }), t, this.countE); this.help = el('div', 'ph-help', 'Drag to look round, pinch to come nearer. Tap to hide this.');
    this.playB = btn({ cls: 'ph-b ph-play nav first', aria: 'Play or pause', act: () => this.toggle() }, icon('pause')); this.speedB = btn({ cls: 'ph-b ph-t nav', aria: 'Speed', act: () => this.pace() }, sp); this.camB = btn({ cls: 'ph-b ph-t nav', aria: 'Camera', act: () => this.camera() }, icon('eye'), cm);
    this.track.append(el('i', 'ph-line'), this.fill, this.marks, this.knob); this.track.setAttribute('role', 'slider'); this.track.setAttribute('aria-label', 'Time'); this.track.dataset.adj = ''; this.track.addEventListener('adj', (e) => this.jog((e as CustomEvent<number>).detail));
    this.bar.append(this.playB, this.track, tm, this.speedB, this.camB, btn({ cls: 'ph-b ph-shot nav', aria: 'Take a photograph', act: () => { sh.sound('tap'); this.face(true); } }, cameraIcon()));
    const tabs = el('div', 'ph-tabs'); for (const [id, word] of TOOLS) { const b = btn({ cls: 'ph-tab nav', label: word, act: () => { sh.sound('tap'); this.pick(id); } }); this.tabs.set(id, b); tabs.append(b); }
    for (const [word, k] of FRAMES) { const b = btn({ cls: 'seg-b', label: word, act: () => { sh.sound('tap'); this.frame = k; this.sync(); } }); this.seg.append(b); }
    this.slide.append(el('div', 'ph-rail', this.sFill, this.sKnob), v); this.slide.dataset.adj = ''; this.slide.setAttribute('role', 'slider'); this.slide.addEventListener('adj', (e) => { this.set(this.get() + (e as CustomEvent<number>).detail * .05); });
    this.slot.append(this.slide, this.seg); this.tools.append(this.slot, tabs); this.stamp.append(logo('wide'));
    const shut = btn({ cls: 'ph-shutter nav', aria: 'Save the picture', act: () => void this.save() }, el('i')); this.root.append(this.view, this.lines, this.stamp, this.head, this.help, this.bar, this.tools, shut); this.gestures(); this.drags(); this.keys();
  }
  private get r(): Replay { return tape(this.sh.g); }
  enter(): void {
    const g = this.sh.g, r = this.r, still = want === 'still', from = (this.sh as unknown as { cameFrom?(s: ScreenId): ScreenId | undefined }).cameFrom?.('photo' as ScreenId); if (!r.open(want, still && from === 'garage')) { this.sh.back(); return; }
    this.root.classList.remove('bare'); this.frame = 0; this.name = true; this.playIs = null; this.pend = null; this.quiet = false; this.busy = false; this.marks.replaceChildren(...r.marks.map((k) => { const m = el('i'); m.style.left = `${(k * 100).toFixed(1)}%`; return m; })); this.root.classList.toggle('still', still); this.face(still, true); this.help.textContent = g.input.device === 'touch' ? 'Drag to look round, pinch to come nearer. Tap to hide the buttons.' : 'Drag to look round, wheel to come nearer, right button to move. H hides the buttons.'; anim(this.help, [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .85 }, { opacity: 0 }], 4200, 'ease-out', 'both');
    if (!this.mark) { const s = logo('wide'); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); const b = s.viewBox.baseVal; s.setAttribute('width', String(b.width * 3)); s.setAttribute('height', String(b.height * 3)); s.setAttribute('style', 'color:#fff'); this.mark = new Image(); this.mark.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(s)); }
  }
  leave(): void { this.r.close(); }
  /** Back: from the tools to the time bar, from there to where it was opened. */
  private out(): void { this.sh.sound('back'); if (this.photo && this.r.kind === 'replay') this.face(false); else this.sh.back(); }
  /** The tools of the photographer (the tape stands still), or the time bar. */
  private face(photo: boolean, first = false): void {
    const r = this.r; if (photo && r.kind === 'replay') { this.was = r.playing; r.play(false); r.direct(false); } this.photo = photo; this.root.classList.toggle('photo', photo); this.title.set(photo ? 'Photo' : 'Replay'); if (!photo && !first) { r.zoom = r.tilt = 0; r.light = 1; r.lens.blur = 0; this.frame = 0; if (this.was) r.play(true); } this.pick('zoom'); if (!first) this.sh.refocus();
  }
  private toggle(): void { this.sh.sound('tap'); this.r.play(); }
  private pace(): void { this.sh.sound('tap'); this.r.speed = this.r.speed === 1 ? .25 : 1; }
  private camera(): void { this.sh.sound('tap'); this.r.direct(!this.r.auto); }
  private jog(d: number): void { const r = this.r; r.play(false); r.scrub(Math.min(1, Math.max(0, r.share(r.at) + d * .5 / Math.max(1, r.seconds))), false); }
  private hide(on = !this.quiet): void { this.quiet = on; this.root.classList.toggle('bare', on); }

  // ---------------------------------------------------------------- tools
  private pick(t: Tool): void { this.tool = t; for (const [k, b] of this.tabs) b.classList.toggle('on', k === t); if (t === 'name') this.name = !this.name || !this.tabs.get(t)!.dataset.seen; this.tabs.get(t)!.dataset.seen = '1'; this.sync(); }
  /** The value of the tool as 0..1. */
  private get(): number { const r = this.r; return this.tool === 'zoom' ? (74 - (r.zoom || 42)) / 58 : this.tool === 'tilt' ? r.tilt / 1.04 + .5 : this.tool === 'light' ? (Math.log2(r.light) + 1.5) / 3 : r.lens.blur; }
  private set(k: number): void { const r = this.r; k = Math.min(1, Math.max(0, k)); if (this.tool === 'zoom') r.zoom = 74 - 58 * k; else if (this.tool === 'tilt') r.tilt = Math.abs(k - .5) < .025 ? 0 : (k - .5) * 1.04; else if (this.tool === 'light') r.light = Math.abs(k - .5) < .025 ? 1 : 2 ** (k * 3 - 1.5); else if (this.tool === 'focus') r.lens.blur = k < .03 ? 0 : k; this.sync(); }
  private sync(): void {
    const t = this.tool, r = this.r, bar = t !== 'frame' && t !== 'name'; this.slide.classList.toggle('off', !bar); this.seg.classList.toggle('off', t !== 'frame'); this.slot.classList.toggle('off', t === 'name'); this.slide.classList.toggle('mid', t === 'tilt' || t === 'light');
    if (bar && r) { const k = this.get(), mid = t === 'tilt' || t === 'light'; this.sKnob.style.left = `${(k * 100).toFixed(1)}%`; this.sFill.style.left = mid ? `${Math.min(50, k * 100).toFixed(1)}%` : '0'; this.sFill.style.width = `${(mid ? Math.abs(k - .5) * 100 : k * 100).toFixed(1)}%`; const s = t === 'zoom' ? `${Math.round(18 / Math.tan((r.zoom || 42) * Math.PI / 360) * .667)} mm` : t === 'tilt' ? `${Math.round(r.tilt * 57.3)}°` : t === 'light' ? `${r.light >= 1 ? '+' : ''}${Math.log2(r.light).toFixed(1)}` : k ? `${Math.round(k * 100)}%` : 'Off'; this.sVal.set(s); this.slide.setAttribute('aria-valuetext', s); this.slide.setAttribute('aria-label', t); }
    [...this.seg.children].forEach((b, i) => b.classList.toggle('on', FRAMES[i][1] === this.frame)); this.stamp.classList.toggle('off', !this.photo || !this.name); this.tabs.get('name')!.classList.toggle('lit', this.name); this.fit();
  }
  /** The part of the screen that will be the picture. */
  private fit(): void { const W = innerWidth, H = innerHeight, k = this.frame, w = k && k < W / H ? H * k : W, h = k && k > W / H ? W / k : H, x = (W - w) / 2, y = (H - h) / 2; Object.assign(this.lines.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); this.lines.classList.toggle('on', this.photo && !!k); Object.assign(this.stamp.style, { right: `${x + h * .035}px`, bottom: `${y + h * .035}px`, height: `${this.tall(w, h)}px` }); }
  /** Height of the wordmark in a picture. */ private tall(w: number, h: number): number { return Math.min(h * .052, w * .034); }
  private async save(): Promise<void> {
    if (this.busy) return; this.busy = true; const sh = this.sh; sh.sound('star'); sh.g.haptics.pulse(.5, 25); anim(this.view, [{ background: 'rgba(255,255,255,.75)' }, { background: 'rgba(255,255,255,0)' }], 260);
    try {
      const m = this.mark, b = await this.r.shoot(this.frame, this.name && m?.complete && m.width ? (c, w, h) => { const t = this.tall(w, h), l = t * m.width / m.height, e = h * .035; c.globalAlpha = .9; c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = t * .5; c.drawImage(m, w - l - e, h - t - e, l, t); } : null); if (!b) throw new Error('no picture');
      const f = new File([b], `total-loss-club-${Date.now().toString(36)}.jpg`, { type: 'image/jpeg' }), N = navigator as Navigator & { canShare?(d: object): boolean };
      if (N.canShare?.({ files: [f] }) && sh.g.input.device === 'touch') await N.share({ files: [f] }); /* the sheet of the phone: save it, send it, or neither */ else { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 20000); sh.note('Picture saved', 'Look in your downloads', 'good'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') sh.note('No picture', 'This phone would not take it. Try once more.', 'bad'); } finally { this.busy = false; }
  }

  // ---------------------------------------------------------------- fingers, mouse and keys
  private gestures(): void {
    const P = new Map<number, { x: number; y: number }>(), v = this.view; let gone = 0, moved = 0, t0 = 0, many = false; const two = (): { x: number; y: number; d: number } => { const [a, b] = [...P.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    v.addEventListener('pointerdown', (e) => { try { v.setPointerCapture(e.pointerId); } catch { /* test event */ } if (!P.size) { moved = 0; t0 = performance.now(); many = false; } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size > 1) many = true; gone = 0; });
    v.addEventListener('pointermove', (e) => { const p = P.get(e.pointerId); if (!p) return; const H = innerHeight, r = this.r, dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); if (moved < 7 && !many) return; if (P.size === 1) { p.x = e.clientX; p.y = e.clientY; if ((e.buttons & 2) || e.shiftKey) r.slide(dx / H, dy / H); else if (!many) r.orbit(dx / H * 2.6, dy / H * 2.2); } else if (P.size === 2) { const a = two(); p.x = e.clientX; p.y = e.clientY; const b = two(); r.nearer(b.d / a.d); r.slide((b.x - a.x) / H, (b.y - a.y) / H); } });
    const end = (e: PointerEvent): void => { if (!P.delete(e.pointerId) || P.size) return; if (!many && moved < 7 && performance.now() - t0 < 350 && e.type === 'pointerup' && !gone++) this.hide(); }; v.addEventListener('pointerup', end); v.addEventListener('pointercancel', end);
    v.addEventListener('wheel', (e) => { e.preventDefault(); this.r.nearer(Math.exp(-e.deltaY * .0012)); }, { passive: false });
  }
  private drags(): void {
    const grab = (e: HTMLElement, move: (k: number) => void, end: () => void, rail: HTMLElement): void => { let id = -1; const at = (q: PointerEvent): void => { const b = rail.getBoundingClientRect(); move(Math.min(1, Math.max(0, (q.clientX - b.left) / b.width))); }; e.addEventListener('pointerdown', (q) => { id = q.pointerId; try { e.setPointerCapture(id); } catch { /* test event */ } at(q); }); e.addEventListener('pointermove', (q) => { if (q.pointerId === id) at(q); }); const up = (q: PointerEvent): void => { if (q.pointerId === id) { id = -1; end(); } }; e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); };
    grab(this.track, (k) => { this.pend = k; this.root.classList.add('scrubs'); }, () => { this.root.classList.remove('scrubs'); this.r.scrub(this.pend ?? this.r.share(this.r.at), false); this.pend = null; }, this.track); grab(this.slide, (k) => this.set(k), () => this.sh.sound('move'), this.slide.firstElementChild as HTMLElement);
  }
  private keys(): void {
    addEventListener('keydown', (e) => {
      if (!this.root.classList.contains('open') || e.metaKey || e.ctrlKey || e.altKey) return; const c = e.code, L = c === 'ArrowLeft' || c === 'ArrowRight' ? (c === 'ArrowLeft' ? -1 : 1) : 0; if (this.quiet && c !== 'KeyH' && c !== 'Escape' && !L && c !== 'Space') this.hide(false);
      if (L) { if (this.photo) this.set(this.get() + L * .03); else this.jog(L); } else if (c === 'Space' && !e.repeat) { if (this.photo) void this.save(); else this.toggle(); } else if (c === 'Escape' && !e.repeat) { if (this.quiet) this.hide(false); else this.out(); } else if (c === 'KeyC' && !this.photo) this.camera(); else if (c === 'KeyX' && !this.photo) this.pace(); else if (c === 'KeyH') this.hide(); else if (c === 'KeyP' && !e.repeat) { if (this.photo) void this.save(); else this.face(true); } else return; e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }
  update(): void {
    const r = this.r; if (!r.on) return; if (this.pend !== null) r.scrub(this.pend, true); if (r.kind === 'still') { this.countE.classList.add('off'); return; } const k = r.share(r.at), n = r.wrecks; this.fill.style.transform = `scaleX(${k.toFixed(4)})`; this.knob.style.left = `${(k * 100).toFixed(2)}%`; this.time.set(clock(Math.max(0, (r.at - r.start) / 30), true)); this.countE.classList.toggle('off', !n); this.count.set(`${n} wrecked`);
    const on = r.playing && r.at < r.end - .01; if (on !== this.playIs) { this.playIs = on; this.playB.replaceChildren(icon(on ? 'pause' : r.at >= r.end - .5 ? 'retry' : 'play')); } this.speedT.set(r.speed === 1 ? '1x' : '¼x'); this.camT.set(r.auto ? 'Auto' : 'Free'); this.speedB.classList.toggle('on', r.speed !== 1);
  }
}
