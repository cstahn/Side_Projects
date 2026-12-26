/**
 * What a crash has brought besides scrap (CrashView.brought, the lines of RunResult.unlocked), as cards for the bill. A level and the thing it opens are ONE card: every level brings
 * one thing, and "Level 4" alone says nothing. At most two cards; what is left over is named in one line, so nothing that was won is kept secret. Cars announce themselves (ui.ts, `won`).
 */
import { ORDERS } from '../../tasks/club';
import { commas, sentence, title } from '../dom';

export interface Prize { small: string; big: string; /** The words of a club order: a line of its own, not a headline. */ line?: string; /** With its kind, in a few words, for the line of what has no card: "Also: new paint Bruised Plum". */ name: string; icon: 'flag' | 'trophy' | 'star' | 'burst' }
const THING: Record<string, [string, Prize['icon'], string]> = { EVENT: ['New event', 'flag', 'opens'], 'CRASH SITE': ['New crash site', 'burst', 'opens'], PAINT: ['New paint', 'star', 'brings a paint'], GLOW: ['New glow', 'star', 'brings a glow'], WEAPON: ['New weapon', 'burst', 'brings a weapon'] };
export function prizes(L: readonly string[], most = 2): { cards: Prize[]; rest: string } {
  let level = ''; const all: Prize[] = [], stamps: Prize[] = []; let car = false;
  for (const x of L) {
    const [k, ...v] = x.split(': '), what = v.join(': '), up = k.toUpperCase(), n = /^LEVEL (\d+)$/.exec(up); if (n) { level = commas(+n[1]); continue; } if (/^NEW (CAR|VEHICLE)$/.test(up)) { car = true; continue; }
    if (up === 'NEW STAMP') { const o = ORDERS.find((o) => o.text.toUpperCase() === what.toUpperCase()); stamps.push({ small: 'New club stamp', big: 'Order done', line: o?.text ?? sentence(what), name: `club stamp "${o?.short ?? sentence(what)}"`, icon: 'trophy' }); continue; } const T = THING[up.replace(/^NEW /, '')]; if (T) { all.push({ small: level ? `Level ${level} ${T[2]}` : T[0], big: title(what), name: `${T[0].toLowerCase()} ${title(what)}`, icon: T[1] }); level = ''; } else all.push({ small: what ? title(k) : 'You got', big: title(what || k), name: what ? `${title(k)}: ${title(what)}` : title(k), icon: 'star' });
  }
  if (level && !car) all.unshift({ small: 'You are now', big: `Level ${level}`, name: `Level ${level}`, icon: 'star' }); const list = [...all.slice(0, 1), ...stamps, ...all.slice(1)]; // the level first, then the order: it was asked for
  return { cards: list.slice(0, most), rest: list.slice(most).map((q) => q.name).join(', ') };
}
