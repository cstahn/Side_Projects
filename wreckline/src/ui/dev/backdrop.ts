/**
 * A painted stand-in for the 3D view, so that every screen can be judged without the game. Only for ui-dev.html.
 * Three pictures: a city at night after rain (dark, with many small bright lights), the same street on a clear day (nearly white sky, pale road: the hard case for white letters) and a studio floor for the menus.
 * Real colours, no neon: the interface has to be readable in front of what the game really looks like.
 */
import { stage } from '../stage';
export type Light = 'night' | 'day';
export function paintBackdrop(c: HTMLCanvasElement, garage: boolean, light: Light = 'night'): void {
  const W = (c.width = stage.w), H = (c.height = stage.h), x = c.getContext('2d')!, day = light === 'day'; let s = 7; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647), hy = H * 0.44;
  const grad = (y0: number, y1: number, ...stops: string[]) => { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach((q, i) => g.addColorStop(i / (stops.length - 1), q)); return g; };
  if (garage) {
    x.fillStyle = grad(0, H, '#1d2024', '#2b2f34', '#8d9196', '#5b5f64', '#1b1d20'); x.fillRect(0, 0, W, H); const g = x.createRadialGradient(W * 0.62, H * 0.3, 0, W * 0.62, H * 0.3, W * 0.5); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); car(x, W / 2, H * 0.6, (H / 390) * 1.9); return;
  }
  x.fillStyle = day ? grad(0, hy, '#7fa9cf', '#c9dcea', '#eef2f3') : grad(0, hy, '#0a0d14', '#141a26', '#2b2f38'); x.fillRect(0, 0, W, hy + 1);
  x.fillStyle = day ? grad(hy, H, '#b4b2ac', '#8f8e8a', '#77767a') : grad(hy, H, '#24262b', '#15171b', '#0d0e11'); x.fillRect(0, hy, W, H - hy);
  const stone = day ? ['#b9b1a4', '#a39c92', '#8fa0ab', '#c7c2b8', '#9a8475'] : ['#1f2126', '#24262c', '#1a2027', '#2a2927', '#231f1d'], house = (px: number, w: number, top: number, bot: number, k: number) => {
    x.fillStyle = stone[k % 5]; x.fillRect(px, top, w, bot - top); const cw = Math.max(4, w / 9), ch = cw * 1.5;
    for (let a = px + cw * 0.6; a < px + w - cw; a += cw * 1.5) for (let b = top + ch * 0.6; b < bot - ch; b += ch * 1.5) { const lit = r() < 0.4; x.fillStyle = day ? 'rgba(40,56,70,.62)' : lit ? `rgba(${r() < 0.7 ? '255,214,160' : '214,228,255'},${(0.35 + r() * 0.6).toFixed(2)})` : 'rgba(10,12,16,.8)'; x.fillRect(a, b, cw, ch); }
  };
  for (let i = 0; i < 22; i++) { const w = W * (0.03 + r() * 0.05); house(r() * W, w, hy - H * (0.1 + r() * 0.3), hy + 3, i); }
  for (const side of [-1, 1]) for (let i = 5; i >= 0; i--) { const d = i / 5, px = W / 2 + side * (W * (0.62 - d * 0.44)), w = W * (0.24 - d * 0.16); house(side < 0 ? px - w : px, w, hy - H * (0.62 - d * 0.36), hy + H * (0.22 - d * 0.2), i + (side > 0 ? 2 : 0)); }
  x.fillStyle = day ? '#85847f' : '#101114'; x.beginPath(); x.moveTo(W * 0.47, hy); x.lineTo(W * 0.53, hy); x.lineTo(W * 1.02, H); x.lineTo(-W * 0.02, H); x.fill();
  if (!day) for (let i = 0; i < 34; i++) { const lx = W * (0.5 + (r() - 0.5) * 1.1), g = x.createLinearGradient(0, hy, 0, H); g.addColorStop(0, `rgba(${r() < 0.6 ? '255,220,176' : '220,232,255'},${(0.1 + r() * 0.35).toFixed(2)})`); g.addColorStop(1, 'rgba(255,220,176,0)'); x.fillStyle = g; x.fillRect(lx, hy, W * (0.004 + r() * 0.012), (H - hy) * (0.3 + r() * 0.6)); }   // wet asphalt
  x.strokeStyle = day ? '#f4f3ee' : 'rgba(235,235,228,.6)'; for (let i = 0; i < 9; i++) { const a = i / 9, b = a + 0.05, y = (t: number) => hy + (H - hy) * t * t; for (const k of [-0.18, 0.18]) { x.lineWidth = 1 + a * a * 7; x.beginPath(); x.moveTo(W / 2 + k * W * a * a, y(a)); x.lineTo(W / 2 + k * W * b * b, y(b)); x.stroke(); } }
  if (!day) for (const side of [-1, 1]) for (let i = 0; i < 6; i++) { const d = 1 - i / 6, lx = W / 2 + side * W * (0.04 + 0.42 * d * d), ly = hy - H * 0.36 * d * d - 5, R = 6 + 60 * d * d, g = x.createRadialGradient(lx, ly, 0, lx, ly, R); g.addColorStop(0, '#ffffff'); g.addColorStop(0.1, 'rgba(255,240,214,.95)'); g.addColorStop(1, 'rgba(255,226,180,0)'); x.fillStyle = g; x.fillRect(lx - R, ly - R, 2 * R, 2 * R); }
  car(x, W / 2, H * 0.72, H / 390);
}
/** The back of a red coupe, plain. */
function car(x: CanvasRenderingContext2D, cx: number, cy: number, k: number): void {
  x.save(); x.translate(cx, cy); x.scale(k, k); const sh = x.createRadialGradient(0, 32, 4, 0, 32, 74); sh.addColorStop(0, 'rgba(0,0,0,.8)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.beginPath(); x.ellipse(0, 32, 74, 12, 0, 0, 7); x.fill();
  x.fillStyle = '#0c0d0f'; x.fillRect(-49, 4, 18, 28); x.fillRect(31, 4, 18, 28); const g = x.createLinearGradient(0, -34, 0, 28); g.addColorStop(0, '#e2482f'); g.addColorStop(0.5, '#c2301c'); g.addColorStop(1, '#5e140c'); x.fillStyle = g; x.beginPath(); x.moveTo(-50, 24); x.quadraticCurveTo(-55, 6, -50, -4); x.quadraticCurveTo(-46, -11, -34, -12); x.quadraticCurveTo(-28, -33, -20, -35); x.quadraticCurveTo(0, -39, 20, -35); x.quadraticCurveTo(28, -33, 34, -12); x.quadraticCurveTo(46, -11, 50, -4); x.quadraticCurveTo(55, 6, 50, 24); x.closePath(); x.fill();
  x.fillStyle = '#14171b'; x.beginPath(); x.moveTo(-28, -13); x.quadraticCurveTo(-23, -30, -17, -31); x.quadraticCurveTo(0, -34, 17, -31); x.quadraticCurveTo(23, -30, 28, -13); x.closePath(); x.fill(); x.fillStyle = '#17191d'; x.beginPath(); x.roundRect(-46, 13, 92, 13, 4); x.fill(); x.fillStyle = '#ff5a4a'; x.beginPath(); x.roundRect(-46, -2, 92, 2.4, 1.2); x.fill(); x.restore();
}
