/**
 * THE ANNOUNCER of the Overkill & Sons demolition show. Dry, a little too pleased, never mean.
 * Titles stay under 16 letters so they fit the big call-out; the joke goes in the second line.
 * Rivals speak for themselves (src/rivals), streaks and laps are called by the HUD, so none of that is in here.
 */
import type { Game } from '../core/contracts';

export type Tone = 'good' | 'bad' | 'hot' | 'cool';
type Line = readonly [string, string];
const L = {
  // ---- any mode
  tenSeconds: [['10 SECONDS', 'Time for one more chain'], ['10 SECONDS', 'Spend everything'], ['10 SECONDS', 'Break something nice']],
  time: [['TIME!', 'Step away from the city'], ['TIME!', 'Pens down, bumpers up'], ['TIME!', 'The bill is in the post']],
  weather: [['WEATHER', 'Management blames the sky'], ['WEATHER', 'Umbrellas are not provided'], ['WEATHER', 'The road has opinions now']],
  // ---- race
  perfect: [['PERFECT START', 'The lights blinked first'], ['PERFECT START', 'Left a tyre-shaped apology'], ['PERFECT START', 'Rude, but legal']],
  good: [['GOOD START', 'Nearly showed off'], ['GOOD START', 'The clutch forgives you']],
  /* only with Automatic driving on: by hand nobody starts too early */ keen: [['ALL SMOKE', 'Let go of DRIFT on GO'], ['ALL SMOKE', 'Impressive cloud. No movement']],
  lead: [['FIRST PLACE', 'The view improves'], ['FIRST PLACE', 'Now do not look back'], ['IN THE LEAD', 'Everyone knows where you are'], ['IN THE LEAD', 'Target acquired: you']],
  lostLead: [['LEAD LOST', 'It was only borrowed'], ['LEAD LOST', 'They seemed keen on it']],
  up: [['UP TO {p}', 'Keep climbing'], ['UP TO {p}', 'One bumper at a time'], ['{p} NOW', 'Politeness is over']],
  down: [['DOWN TO {p}', 'They came through sideways'], ['{p} NOW', 'Still plenty of road'], ['DOWN TO {p}', 'Shall we call it a tactic?']],
  last: [['LAST PLACE', 'Nobody behind you. Smash freely'], ['LAST PLACE', 'Great view of the wreckage']],
  lastLap: [['', 'Leave nothing standing'], ['', 'The insurance ends here']],
  route: [['ROAD BLOCKED', 'The sign knows another way'], ['NEW ROUTE', 'City planning by crane']],
  heat: [['CITY RECOVERY', 'They would like your car, please'], ['CITY RECOVERY', 'You broke something they liked']],
  heatUp: [['HEAT {n}', 'They called a friend'], ['HEAT {n}', 'Another truck, same opinion']],
  escaped: [['SHAKEN OFF', 'They will send a letter'], ['SHAKEN OFF', 'Address unknown']],
  win: [['{p}!', 'WINNER. The city needs a moment'], ['{p}!', 'WINNER. And mostly in one piece'], ['{p}!', 'WINNER. Overkill & Sons are weeping']],
  podium: [['{p}!', 'There is a step for that'], ['{p} PLACE', 'Close enough to smell it']],
  finish: [['{p} PLACE', 'The scenery came off worse'], ['{p} PLACE', 'You took the scenic route. All of it'], ['{p} PLACE', 'Points for enthusiasm']],
  wreckedHome: [['FINISHED. SORT OF', 'Crossed the line in instalments'], ['A LINE IS A LINE', 'The roof arrived first']],
  photo: [['PHOTO FINISH', 'By a coat of paint']],
  lastOrders: [['LAST ORDERS', 'They are packing up the finish line']],
  // ---- arena
  bowlIn: [['WRECK THEM ALL', 'Tail first: your engine is in the nose'], ['NO ROAD. NO RULES', 'One rule: hit things']],
  double: [['DOUBLE DAMAGE', 'Twice as many bad decisions'], ['DOUBLE DAMAGE', 'Everything counts twice']],
  whole: [['NOT A SCRATCH', 'Never wrecked. Suspicious']],
  king: [['TOP OF THE BOWL', 'Heavy hangs the bumper'], ['TOP OF THE BOWL', 'Everyone has noticed']],
  bounty: [['BOUNTY PAID', 'The leader has left the building'], ['BOUNTY PAID', 'Nobody liked that one anyway']],
  patched: [['PATCHED UP', 'Mostly tape']],
  outside: [['WRONG PARTY', 'The Bowl is behind you']],
  hatTrick: [['{n} IN A ROW', 'Leave some for the others'], ['{n} IN A ROW', 'Somebody hide the insurance']],
  // ---- pile-up
  launch: [['AIM FOR TROUBLE', 'The junction. All of it'], ['NO BRAKES', 'You will not be needing them'], ['STRAIGHT ON', 'Stop when something stops you']],
  impact: [['CONTACT', 'Steer the wreck'], ['AND WE ARE IN', 'Steer. Then DETONATE'], ['MIND THE GAP', 'There is no gap']],
  charged: [['DETONATOR READY', 'Do press the red one'], ['DETONATOR READY', 'Go on then'], ['DETONATOR READY', 'Nobody is looking']],
  boom: [['KABOOM', 'x{n}'], ['HOP', 'That was the engine'], ['AGAIN!', 'The bill winced']],
  lastBang: [['LAST BANG', 'On the house']],
  heavy: [['BILL x{n}', 'That was not a small one'], ['BILL x{n}', 'Somebody owned that']],
  piece: [['BILL x{n}', 'That was load-bearing']],
  missed: [['TOWED AWAY', 'The junction sends its regards'], ['TOO CAREFUL', 'We cannot invoice a near miss']],
  star: [['STAR {n}', 'The accountants are sweating'], ['STAR {n}', 'Another zero, please']],
  // ---- roam
  roam: [['FREE ROAM', 'Nothing here is load-bearing. Probably'], ['FREE ROAM', 'Demolition starts tomorrow. Get ahead']],
  tooFar: [['TOO FAR', 'Get closer to {n}, then flash'], ['TOO FAR', '{n} cannot see your lights']],
  arrived: [['YOU ARE HERE', '{n}'], ['ARRIVED', '{n}'], ['END OF THE LINE', '{n}']],
  rush: [['MIDNIGHT RUSH', 'Two minutes. Bank everything'], ['MIDNIGHT RUSH', 'Two minutes to ruin a city']], sundown: [['SUNDOWN RUSH', 'Two minutes. Bank everything']],
  lastChain: [['LAST CHAIN', 'Bank it. The clock has gone home'], ['LAST CHAIN', 'Bank it before it counts as litter']],
  duelOn: [['CHALLENGE!', '{n}: from here!'], ['YOU ARE ON', '{n} will race you right here']],
  duelFollow: [['CHALLENGE!', 'Follow {n} to the line'], ['YOU ARE ON', 'Follow {n}']],
  jobGone: [['TOO LATE', '{p}: somebody else took it']],
  notNow: [['NOT NOW', '{n} needs a moment'], ['NOT NOW', '{n} has only just raced you']],
  minute: [['1 MINUTE', 'Half the time, twice the damage'], ['1 MINUTE', 'Panic politely']],
} satisfies Record<string, readonly Line[]>;
export type Cue = keyof typeof L;
export const LINES: Record<Cue, readonly Line[]> = L;

export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] ?? 'TH');

/** Picks lines without repeating itself and keeps quiet when it has only just spoken. */
export class Voice {
  private last = new Map<Cue, number>(); private at = -9;
  constructor(private g: Game) {}
  reset(): void { this.at = -9; }
  /** `gap`: skip this line when something was said less than that many seconds ago. 0 = always say it. */
  say(cue: Cue, tone: Tone, gap = 0, p?: string, sub?: string): boolean {
    const now = this.g.time.now; if (gap > 0 && now - this.at < gap) return false; this.at = now;
    const a = LINES[cue], was = this.last.get(cue) ?? -1; let i = Math.floor(Math.random() * a.length); if (i === was) i = (i + 1) % a.length; this.last.set(cue, i);
    const f = (s: string) => (p === undefined ? s : s.replace(/\{[pn]\}/g, p)); this.g.ui.callout(f(a[i][0]), sub ?? f(a[i][1]), tone); return true;
  }
}

// ------------------------------------------------------------------ headlines for the results screen
const pick = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)];
const ONE = ['WARM-UP LAP', 'A SOLID DENT', 'IT IS A START'], TWO = ['PROPERLY WRECKED', 'THAT LEFT A MARK', 'CITY OF BITS'], THREE = ['THE CITY NOTICED', 'ACT OF YOU', 'NOTHING LEFT TO HIT'];
/** Midnight Rush: nearly three times the points must not read the same. */
const SHARE: { to: number; say: readonly string[] }[] = [
  { to: 0.1, say: ['WARM-UP LAP', 'IT IS A START', 'STILL IN FIRST GEAR'] }, { to: 0.2, say: ['A SOLID DENT', 'GETTING LOUDER', 'NEARLY A NUISANCE'] }, { to: 0.35, say: ['PUBLIC NUISANCE', 'PROPERLY WRECKED', 'SOMEBODY CALLED IT IN'] },
  { to: 0.515, say: ['THAT LEFT A MARK', 'CITY OF BITS', 'THE SWEEPERS HATE YOU'] }, { to: 0.75, say: ['THE CITY NOTICED', 'ROADS CLOSED', 'TOMORROW\'S FRONT PAGE'] }, { to: 1, say: ['NOTHING LEFT TO HIT', 'ONE BUS SHORT OF PERFECT', 'SO CLOSE, SO LOUD'] }, { to: 9, say: ['ACT OF YOU', 'THE CITY SURRENDERS', 'MIDNIGHT BELONGS TO YOU'] },
];
export function headline(o: { mode: string; place: number; stars: number; wreckedHome?: boolean; whole?: boolean; missed?: boolean; dnf?: boolean; /** Raced in daylight. */ day?: boolean; /** Score attack: the score as a share of the three-star goal. */ share?: number }): string {
  if (o.mode === 'race') {
    if (o.dnf) return pick(['THEY WENT HOME', o.day ? 'ROAD REOPENED' : 'LIGHTS OUT']); if (o.wreckedHome) return pick(['HOME IN PIECES', 'ARRIVED. SEPARATELY']);
    if (o.place === 1) return pick(o.day ? ['KING OF THE ROAD', 'FIRST AND LOUDEST', 'HOME BEFORE DARK'] : ['KING OF THE NIGHT', 'FIRST AND LOUDEST', 'CATCH ME AT DAWN']); if (o.place <= 3) return pick(['ON THE PODIUM', 'SHINY ENOUGH', 'NEARLY FAMOUS']);
    return o.stars >= 2 ? pick(['SLOW BUT COSTLY', 'LOST THE RACE, WON THE FIGHT']) : pick(['THE LONG WAY ROUND', 'ROADWORKS AHEAD', 'WARMING UP']);
  }
  if (o.mode === 'arena') { if (o.whole) return pick(['UNTOUCHED', 'NOT EVEN A SCRATCH']); if (o.place === 1) return pick(['LORD OF THE BOWL', 'LAST LAUGH']); if (o.place <= 3) return pick(['A GOOD SHOVE', 'BRUISED. PLEASED']); return pick(['PUNCHBAG', 'SPARE PARTS']); }
  if (o.mode === 'pileup') { if (o.missed) return pick(['MISSED THE LOT', 'EXCELLENT PARKING']); return o.stars === 3 ? pick(['TOTAL WRITE-OFF', 'CLOSED UNTIL FURTHER NOTICE']) : o.stars === 2 ? pick(['EXPENSIVE MORNING', 'NICE BIG INVOICE']) : o.stars === 1 ? pick(['BIT OF A BUMP', 'CASH OR CARD?']) : pick(['MINOR SCUFF', 'IT WILL BUFF OUT']); }
  if (o.share !== undefined) { let i = 0; while (i < SHARE.length - 1 && o.share >= SHARE[i].to) i++; return pick(SHARE[i].say); }
  return o.stars === 3 ? pick(THREE) : o.stars === 2 ? pick(TWO) : pick(ONE);
}
