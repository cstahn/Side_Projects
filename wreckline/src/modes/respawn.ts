/**
 * RESPAWN: what happens around a player wreck, and getting back on the road within a breath. The mode decides WHERE you come back
 * (on the course, in a quiet corner of the Bowl, on the nearest road); in Pile-Up the wreck is the point, so nothing happens there.
 */
import type { Game } from '../core/contracts';
import type { GameSystem, Vehicle } from '../core/types';
import { ghost } from '../powerups/kit';
import type { Modes } from './modes';

/** RESET is for a car that stands, lies on its side or roof, is a wreck, or has lost the race route. The button on the screen is grey for all others (ui/hud/hud.ts). One rule for the metal: only a wreck is replaced, everything else keeps its dents. */
export const canReset = (v: Vehicle, lost = false): boolean => v.wrecked || v.speed < 5 || (v.up.y < 0.5 && v.speed < 9) /* on its side or roof, not tumbling through the air */ || lost;

export class Respawn implements GameSystem {
  readonly id = 'respawn';
  /** The player is being shown his own wreck. */ wrecked = false;
  private real = 0; private settled = 0; private stuck = 0; private flipped = 0; private pinned = 0; private backing = false; private ax = 0; private az = 0;
  /** For a moment after coming back other cars pass through: nobody is wrecked again by the pack they were put into. */ private thin: Vehicle | null = null; private thinT = 0;
  constructor(private g: Game) {
    // vehicles says who was wrecked; "the player is out" is announced here, once per wreck
    g.events.on('wreck', (e) => { if (e.victim.kind !== 'player' || this.wrecked) return; this.wrecked = true; this.real = this.settled = 0; if (g.playing) g.camera.mode = 'wreck'; g.events.emit('playerWrecked', { by: e.by }); });
    g.events.on('playerReset', () => { this.wrecked = false; this.stuck = this.flipped = this.pinned = 0; if (g.playing && g.camera.mode === 'wreck') g.camera.mode = 'chase'; });
  }
  private get m(): Modes { return this.g.modes as Modes; }
  private solid(): void { if (!this.thin) return; ghost(this.g, this.thin, false); this.thin = null; }
  reset(): void { this.solid(); this.wrecked = false; this.real = this.settled = this.stuck = this.flipped = this.pinned = 0; }
  update(_dt: number, realDt: number): void { if (this.wrecked && !this.g.paused) this.real += realDt; }

  fixedUpdate(dt: number): void {
    const g = this.g, v = g.vehicles.player, m = this.m; if (!v) return; const phase = m.view.phase; if (this.thin && ((this.thinT -= dt) <= 0 || v !== this.thin || v.wrecked) && (this.thinT < -2 || v !== this.thin || v.wrecked || !g.vehicles.list.some((o) => o !== v && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 4.6 + Math.max(0, v.def.half.z - 2.75) && Math.abs(o.pos.y - v.pos.y) < 3))) this.solid();
    if (!g.playing) { if (this.wrecked && this.real > 2.5 && g.ui.screen === 'results' && m.wreckShow !== Infinity) this.back(); return; }
    if (phase === 'intro' || phase === 'countdown') return; const show = m.wreckShow;
    if (show === Infinity) { if (v.pos.y < -25) this.back(); return; } // Pile-Up looks after itself
    const I = g.input;
    if (this.wrecked) {
      this.settled = v.speed < 1.5 ? this.settled + dt : 0;
      if ((this.real > 0.25 && (I.pressed('reset') || I.pressed('confirm'))) || (this.real > 0.7 && I.pressed('bank')) || this.real > show || (this.settled > 0.7 && this.real > 1.2)) this.back(); return;
    }
    if (I.pressed('reset')) { const still = canReset(v, m.view.lost), n = still && m.view.mode === 'race' ? 0 /* back to the race in one piece: the chain simply goes on, multiplier and all */ : (g.score as unknown as { fumble?: (still: boolean) => number }).fumble?.(still) ?? 0; this.back(false); if (still && m.view.mode === 'roam') g.ui.callout('BACK ON THE ROAD', n > 0 ? `${n.toLocaleString('en-US')} points banked. The dents stay` : 'Same car, same dents', 'cool'); return; } if (v.pos.y < -25) { this.back(); return; } if (phase !== 'play') return;
    // on its roof, wedged, or pushing against something that will not move
    this.flipped = (v.up.y < 0.25 && v.speed < 9) || (v.up.y < 0.7 && v.grounded < 3 && v.speed < 5) ? this.flipped + dt : 0; /* on its roof, or leaning against a rock with wheels in the air */ const back = v.input.brake > 0.3, trying = back || v.input.throttle > 0.3; if (back !== this.backing) { this.backing = back; this.stuck = 0; } /* trying the other way gets its own time */ this.stuck = trying && v.speed < 1.4 ? this.stuck + dt : 0; if (this.flipped > 1.4 || this.stuck > 2.4) { this.free(); return; }
    // wriggling on the spot is being stuck too: no more than a car length won in six seconds of trying
    if (Math.hypot(v.pos.x - this.ax, v.pos.z - this.az) > 6 || !trying) { this.ax = v.pos.x; this.az = v.pos.z; this.pinned = 0; } else if ((this.pinned += dt) > 6) { this.pinned = 0; this.free(); }
  }
  /** Lifted out by hand, said out loud, and nothing mended. */
  private free(): void { this.back(false); this.g.ui.callout('BACK ON THE ROAD', 'You were stuck', 'cool'); }
  /** Back on the road, rolling, in one step. A RESET by hand mends nothing. The vehicles module announces it with 'playerReset'. */
  back(repair = true, s = this.m.spot): void {
    const g = this.g, v = g.vehicles.player, boost = Math.max(v.boost, 0.3 * v.boostMax); this.wrecked = false;
    g.vehicles.place(v, s.pos, s.heading, s.speed, repair); v.boost = Math.min(v.boostMax, boost); if (g.playing && this.m.view.phase === 'play') { g.camera.mode = 'chase'; } g.camera.cut(); g.gfx.post.fade = 0.55;
    if (g.playing && (this.m.view.mode === 'race' || this.m.view.mode === 'roam')) { this.solid(); this.thin = v; this.thinT = 1.4; ghost(g, v, true); }
  }
}
export const createRespawn = (g: Game): Respawn => new Respawn(g);
