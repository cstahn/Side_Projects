/** What a racer wants to know: place, checkpoints to go, lap and time next to the map; pursuit heat and the way out on the right; the burnout meter on the line. */
import type { Game } from '../../core/contracts';
import { Bar, Flag, Txt, clock, el, key, ordinal, punch } from '../dom';
import { icon } from '../icons';

/** Any-order races: the places are counted, and the finish comes after them. `total` counts it as well. */
export const tally = (got: number, total: number): string => (got >= total ? 'HOME' : got >= total - 1 ? 'FINISH' : `${got} OF ${total - 1}`);
export class RaceInfo {
  readonly root = el('div', 'race'); readonly heat = el('div', 'heat'); readonly rev = el('div', 'rev');
  private plBox = el('div', 'race-p'); private pl: Txt; private plO: Txt; private plN: Txt; private cp: Txt; private lap: Txt; private tm: Txt; private big: Txt; private cpBox = el('span', 'race-cp');
  private on: Flag; private placeOn: Flag; private bigOn: Flag; private hot: Flag; private lapOn: Flag; private cpOn: Flag; /** Any order: how many are done is the only measure there is. */ private scram = new Flag(this.root, 'scram'); private last = 0; private left = -1;
  private stars: Flag[] = []; private heatOn: Flag; private esc: Bar; private escOn: Flag; private losing: Flag; private level = 0;
  private fin: Txt; private finOn: Flag; private finHot: Flag; private revOn: Flag; private needle = el('i', 'rev-n'); private zone = el('i', 'rev-z'); private revX = -1; private inZone: Flag; private over: Flag; private revHeld = false; private revK: Txt; private revKey = el('kbd');
  constructor() {
    const p = el('b', 'race-n'), o = el('sup'), n = el('small'), cp = el('b'), lap = el('span', 'race-lap'), tm = el('span', 'race-t'), big = el('b', 'race-big'), fin = el('b');
    this.plBox.append(p, el('span', 'race-o', o, n)); this.cpBox.append(icon('flag'), cp); this.root.append(this.plBox, big, el('div', 'race-l', this.cpBox, lap), tm, el('div', 'race-f', el('span', '', 'FINISH IN'), fin)); this.fin = new Txt(fin); this.finOn = new Flag(this.root, 'has-fin'); this.finHot = new Flag(this.root, 'fin-hot');
    this.pl = new Txt(p); this.plO = new Txt(o); this.plN = new Txt(n); this.cp = new Txt(cp); this.lap = new Txt(lap); this.tm = new Txt(tm); this.big = new Txt(big);
    this.on = new Flag(this.root, 'on'); this.placeOn = new Flag(this.root, 'has-place'); this.bigOn = new Flag(this.root, 'has-big'); this.hot = new Flag(this.root, 'hot'); this.lapOn = new Flag(this.root, 'has-lap'); this.cpOn = new Flag(this.root, 'has-cp');
    const eb = el('i'), st = el('span', 'heat-s'); for (let i = 0; i < 3; i++) { const s = icon('siren'); st.append(s); this.stars.push(new Flag(s, 'on')); }
    this.heat.append(el('div', 'heat-h', el('b', '', 'HEAT'), st, el('span', 'heat-t', 'ESCAPE')), el('div', 'bar', eb)); this.esc = new Bar(eb); this.heatOn = new Flag(this.heat, 'on'); this.escOn = new Flag(this.heat, 'chased'); this.losing = new Flag(this.heat, 'losing');
    const rk = el('span'); this.rev.append(el('div', 'rev-b', this.zone, this.needle), el('div', 'rev-t', this.revKey, rk)); this.revK = new Txt(rk); this.revOn = new Flag(this.rev, 'on'); this.inZone = new Flag(this.rev, 'good'); this.over = new Flag(this.rev, 'hot');
  }
  reset(): void { this.last = 0; this.left = -1; this.level = 0; this.revHeld = false; }
  device: Game['input']['device'] = 'touch'; private keyIs = '-';
  setKey(k: string | null): void { if (k === this.keyIs) return; this.keyIs = k ?? ''; this.revKey.textContent = key(k ?? ''); this.revKey.classList.toggle('off', !k); }

  /** What to do on the line. By hand GAS revs the engine: needle in the green at GO, the thumb down. With Automatic driving it is the old start on DRIFT. */
  private startWord(g: Game, rev: number, lo: number, hi: number): string {
    const v = g.modes.view, new_ = !!v.startHint || g.save.d.stats.runs < 1, held = this.revHeld;
    if (!g.settings.v.autoDrive) { const on = g.input.drive.throttle > 0.3; return !held ? (new_ ? 'GAS: NEEDLE IN THE GREEN AT GO' : 'HOLD GAS') : rev > hi ? (on ? 'TOO MUCH. LET GO A MOMENT' : 'LET IT FALL') : rev >= lo ? (on ? 'KEEP IT IN THE GREEN' : 'NOW HOLD GAS') : on ? 'KEEP HOLDING' : 'HOLD GAS'; }
    return v.tooEarly && rev <= 0.05 ? 'TOO EARLY. HOLD DRIFT AGAIN' : new_ && rev <= hi ? (held ? 'KEEP HOLDING, LET GO ON GO' : 'HOLD DRIFT, LET GO ON GO') : !held ? 'HOLD DRIFT' : rev > hi ? 'TOO MUCH. EASE OFF' : rev >= lo ? (v.countdown < 1.2 ? 'LET GO ON GO' : 'HOLD IT THERE') : 'MORE REVS';
  }
  /** Every frame, only while the lights count down. */
  frame(g: Game, sweet: readonly [number, number]): void {
    const v = g.modes.view, r = v.race, on = !!r && v.phase === 'countdown' && v.countdown > 0; if (this.revOn.set(on) && on) { this.zone.style.left = sweet[0] * 100 + '%'; this.zone.style.width = (sweet[1] - sweet[0]) * 100 + '%'; }
    if (!on || !r) return; const x = Math.round(r.rev * 200) / 2; if (x !== this.revX) { this.revX = x; this.needle.style.transform = `translateX(${x}%)`; } const good = r.rev >= sweet[0] && r.rev <= sweet[1]; this.inZone.set(good); this.over.set(r.rev > sweet[1]);
    if (r.rev > 0.05) this.revHeld = true; this.revK.set(this.startWord(g, r.rev, sweet[0], sweet[1])); if (this.device !== 'touch') this.setKey(this.device === 'keyboard' ? (g.settings.v.autoDrive ? 'SPACE' : 'W') : g.settings.v.autoDrive ? 'A' : 'RT');
  }
  /** A few times a second. */
  slow(g: Game): void {
    const v = g.modes.view, R = v.race ?? null, race = v.mode === 'race', free = v.mode === 'roam' && v.timeLeft === null, timed = v.timeLeft !== null, placed = v.racers > 1 && v.place > 0, crash = !!v.crash;
    this.on.set(!free && !crash && v.phase !== 'intro' && v.phase !== 'countdown' && (timed || placed || race)); this.placeOn.set(placed); this.bigOn.set(timed && !race); this.lapOn.set(race && v.laps > 1); this.cpOn.set(!!R);
    if (placed && v.place !== this.last) {
      this.pl.set(String(v.place)); this.plO.set(ordinal(v.place)); this.plN.set('/' + v.racers);
      if (this.last) { const up = v.place < this.last; this.plBox.className = 'race-p ' + (up ? 'up' : 'dn'); punch(this.plBox, up ? 1.3 : 0.85, 320); setTimeout(() => (this.plBox.className = 'race-p'), 700); } this.last = v.place;
    }
    if (timed && !race) { this.big.set(clock(v.timeLeft!, v.timeLeft! < 10)); this.hot.set(v.timeLeft! < 10.5); }
    if (race) { { const S = R as { done?: number; total?: number } | null; if (R?.type === 'scramble' && S?.total) { this.lapOn.set(true); { const t = tally(S.done ?? 0, S.total); this.lap.set(t + (/OF/.test(t) ? ' PLACES' : '')); } } else this.lap.set(`LAP ${Math.max(1, v.lap)}/${v.laps}`); } this.tm.set(clock(v.timeUsed)); }
    const fin = R?.finishIn; this.finOn.set(typeof fin === 'number'); if (typeof fin === 'number') { this.fin.set(clock(Math.ceil(fin))); this.finHot.set(fin < 10); }
    if (R) { const S = R as { done?: number; total?: number }, any = R.type === 'scramble' && !!S.total; this.scram.set(any); this.cp.set(R.left === 1 ? 'LAST ONE' : `${R.left} LEFT`); if (R.left !== this.left) { if (this.left >= 0 && R.left < this.left) punch(this.cpBox, 1.35, 300); this.left = R.left; } }
    const heat = R?.heat ?? 0; this.heatOn.set(heat > 0); if (heat > 0) { for (let i = 0; i < 3; i++) this.stars[i].set(i < heat); if (heat > this.level) punch(this.heat, 1.25, 320); this.esc.set(R!.escape); this.escOn.set(R!.escape > 0.01); this.losing.set(R!.escape > 0.6); } this.level = heat;
  }
}
