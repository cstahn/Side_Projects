/**
 * The number over the car that carries a HOT POTATO: seconds until the bang, and whose business it is.
 *   'me'    on the player: red, with teeth. Get rid of it.
 *   'mine'  thrown by the player: cyan, round. Seen through houses, so that one knows where it went.
 *   'other' between two others: small and orange.
 * One sprite with a small picture that is only painted again when the number changes. Shape and colour both tell the three apart.
 */
import * as THREE from 'three';
import type { V3 } from '../core/types';
import { clamp } from '../core/math';

export type Whose = 'me' | 'mine' | 'other';
const LOOK: Record<Whose, { ring: string; ink: string; face: string; size: number; word: string }> = {
  me: { ring: '#ff3b30', ink: '#ffffff', face: '#7d0b0b', size: 0.115, word: 'ON YOU' },
  mine: { ring: '#29e0ff', ink: '#eafcff', face: '#07283a', size: 0.1, word: 'YOURS' },
  other: { ring: '#ff9a3c', ink: '#fff2e0', face: '#2a1508', size: 0.055, word: '' },
};
/** Clocks nobody needs right now, hidden in the scene. They are used again and never thrown away: with the last one its shader would go too, and be built again in the middle of play. */
const spare: { s: THREE.Sprite; x: CanvasRenderingContext2D; map: THREE.CanvasTexture }[] = [];
export class BombClock {
  private s: THREE.Sprite | null = null; private x: CanvasRenderingContext2D | null = null; private map: THREE.CanvasTexture | null = null; private drawn = '';
  constructor(private scene: { add?(o: THREE.Object3D): unknown; remove?(o: THREE.Object3D): unknown } | undefined) {}
  private make(): boolean {
    if (this.s) return true; if (!this.scene?.add || typeof document === 'undefined') return false; const old = spare.findIndex((o) => o.s.parent === (this.scene as unknown)); if (old >= 0) { const [o] = spare.splice(old, 1); this.s = o.s; this.x = o.x; this.map = o.map; this.drawn = ''; return true; } const c = document.createElement('canvas'); c.width = c.height = 128; this.x = c.getContext('2d'); if (!this.x) return false; this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace;
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, sizeAttenuation: false })); this.s.renderOrder = 60; this.s.name = 'bomb-clock'; this.scene.add(this.s); return true;
  }
  /** Every frame. `beat` 0..1 = just ticked. */
  show(p: V3, left: number, whose: Whose, beat: number): void {
    if (!this.make()) return; const n = Math.ceil(Math.max(0, left)), L = LOOK[whose], key = whose + n; if (key !== this.drawn) { this.drawn = key; this.paint(n, whose); }
    const s = this.s!, k = L.size * (1 + beat * 0.16) * (left < 3 && whose !== 'other' ? 1.15 : 1); s.position.set(p.x, p.y, p.z); s.scale.set(k, k, 1); s.visible = true;
  }
  private paint(n: number, whose: Whose): void {
    const x = this.x!, L = LOOK[whose], C = 64, R = 50; x.clearRect(0, 0, 128, 128); x.beginPath();
    if (whose === 'me') for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = i & 1 ? R - 5 : R + 12; x[i ? 'lineTo' : 'moveTo'](C + Math.cos(a) * r, C + Math.sin(a) * r); } else x.arc(C, C, R, 0, 7);
    x.closePath(); x.fillStyle = L.ring; x.fill(); x.lineWidth = 5; x.strokeStyle = '#05050f'; x.stroke(); x.beginPath(); x.arc(C, C, R - 11, 0, 7); x.fillStyle = L.face; x.fill();
    x.fillStyle = L.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${L.word ? 58 : 66}px "Barlow Condensed", Impact, sans-serif`; x.fillText(String(clamp(n, 0, 99)), C, L.word ? C - 6 : C + 4); if (L.word) { x.font = '800 17px "Barlow Condensed", Impact, sans-serif'; x.fillText(L.word, C, C + 27); } this.map!.needsUpdate = true;
  }
  free(): void { if (!this.s) return; this.s.visible = false; spare.push({ s: this.s, x: this.x!, map: this.map! }); this.s = null; }
  /** Behind the loading bar: one clock in stock. */
  prime(): void { if (!spare.length && this.make()) this.free(); }
}
