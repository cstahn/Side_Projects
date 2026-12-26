/**
 * THE RIVALS: who they are, in numbers and in words. No logic here.
 *
 * Nobody cheats. They drive the same cars through the same DriveInput as the player: same grip, same engine, same boost bar.
 * What differs is `skill` (how much of the car they can use), taste (drifting, contact, risk) and mistakes.
 */
export type RivalKey = 'nana' | 'dex' | 'moose' | 'prudence' | 'kid' | 'accountant';
export type Say = 'start' | 'pass' | 'hitYou' | 'gotHit' | 'grudge' | 'revenge' | 'oops' | 'shortcut' | 'wrecked' | 'back' | 'win' | 'lose' | 'challenge' | 'follow' | 'here' | 'wait' | 'gone' | 'no' | 'beaten' | 'unbeaten' | 'trick' | /** far in front, taking it easy */ 'chat';
export type Mistake = 'lateBrake' | 'clipKerb' | 'overRotate' | 'missShortcut' | 'badLanding' | 'panic';
export type Move = 'pit' | 'slam' | 'check' | 'shunt' | 'block';
export type BoostHabit = 'exit' | 'sling' | 'ram' | 'clear' | 'now' | 'hunt';

export interface GrudgeRule {
  /** Added per hit of force 1, and per wreck. 1 = boiling. */ hit: number; wreck: number;
  /** Seconds until half of it is forgotten. Infinity = never. */ half: number;
  /** Shows nothing before this many hits. */ need: number;
  /** Above this it goes looking for revenge. */ act: number;
  /** Once over `act` it jumps to the full 1 and stays there until paid back. */ boil: boolean;
  /** Share that is left after a revenge has landed. */ left: number;
}
export interface Driver {
  key: RivalKey; name: string; tag: string; car: string;
  color: number; paint: number; paint2: number; glow: number;
  skill: {
    /** share of the tyres' grip used in corners */ corner: number; /** share of the brakes trusted when picking a braking point */ brake: number;
    /** 1 = the ideal line, 0 = middle of the road */ line: number; /** metres turned in early (+) or late (-) */ hug: number;
    /** seconds before something new sinks in */ react: number; /** metres of slow wandering */ wander: number; /** pedal at full on straights: 1, or a little less */ pace: number;
  };
  aggression: number; patience: number; bravery: number; drift: number;
  /** Metres kept to other cars when passing. */ room: number;
  /** How much it minds driving into light traffic: 0 = through it, 1 = round it. */ care: number;
  /** Wish to sit in a slipstream. */ tow: number;
  boost: BoostHabit;
  /** Chance of a mistake per corner (or per shortcut, jump, hit for those kinds), before the tier. */ slip: Partial<Record<Mistake, number>>;
  grudge: GrudgeRule;
  /** Taste for each move, 0..1. */ moves: Record<Move, number>;
  /** Weave a little when bored, wave, honk. */ show: number;
  /** Uses indicators, stops at red lights when nobody races. */ lawful: boolean;
  /** Lets go of money: greed for its own unbanked chain, 0 banks at once. */ greed: number;
  says: Partial<Record<Say, string[]>>;
}

/** Chosen by the player. Changes only how well they drive, never what the cars can do. */
export type Tier = 'easy' | 'normal' | 'hard';
export const TIERS: Record<Tier, { name: string; corner: number; brake: number; react: number; slip: number; boost: number; aggression: number; pace: number }> = {
  easy: { name: 'WARM-UP', corner: 0.62, brake: 0.58, react: 1.8, slip: 1.5, boost: 0.25, aggression: 0.55, pace: 0.8 },
  normal: { name: 'STREET', corner: 0.86, brake: 0.84, react: 1, slip: 1, boost: 0.7, aggression: 1, pace: 0.95 },
  hard: { name: 'MIDNIGHT', corner: 1.03, brake: 1.03, react: 0.65, slip: 0.5, boost: 1, aggression: 1.3, pace: 1 },
};

export type Level = (typeof TIERS)['normal'];
/**
 * How well somebody drives in a race (src/modes/form.ts): 0 = warm-up, 1 = street, 2 = midnight, and everything between and a little below. Other than TIERS the
 * slow ones are slow in corners more than on the straights: a race round the ring and one round the block then ask for about the same.
 */
const STEPS: readonly (readonly [x: number, corner: number, brake: number, react: number, slip: number, boost: number, aggression: number, pace: number])[] = [
  [-3, 0.22, 0.2, 2.6, 2, 0.02, 0.15, 0.62] /* the hill roads, for somebody who is new to them (TRACK in modes/form.ts) */, [-1.8, 0.32, 0.28, 2.4, 2, 0.12, 0.2, 0.74], [-0.6, 0.5, 0.46, 2, 1.7, 0.35, 0.4, 0.86], [0, 0.62, 0.58, 1.7, 1.5, 0.45, 0.55, 0.9], [1, 0.86, 0.84, 1, 1, 0.75, 1, 0.965], [2, 1.03, 1.03, 0.65, 0.5, 1, 1.3, 1], [2.4, 1.05, 1.05, 0.55, 0.4, 1, 1.35, 1],
];
export function levelAt(x: number): Level {
  let i = 0; while (i < STEPS.length - 2 && x > STEPS[i + 1][0]) i++; const a = STEPS[i], b = STEPS[i + 1], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))), v = (k: number): number => a[k] + (b[k] - a[k]) * t;
  return { name: 'FORM', corner: v(1), brake: v(2), react: v(3), slip: v(4), boost: v(5), aggression: v(6), pace: v(7) };
}

export const DRIVERS: Record<RivalKey, Driver> = {
  // Never a wheel wrong. Follows you for half a lap, puts her indicator on, and removes you from the race.
  nana: {
    key: 'nana', name: 'Nana Torque', tag: 'NANA', car: 'rivet', color: 0xc79bff, paint: 0x3b2a5c, paint2: 0xcfcad2, glow: 0,
    skill: { corner: 0.865, brake: 0.88, line: 1, hug: 0, react: 0.16, wander: 0.05, pace: 1 },
    aggression: 0.42, patience: 1, bravery: 0.45, drift: 0.04, room: 0.65, care: 1, tow: 0.55, boost: 'exit',
    slip: { lateBrake: 0.004 },
    grudge: { hit: 0.3, wreck: 0.8, half: 90, need: 2, act: 0.5, boil: true, left: 0 },
    moves: { pit: 1, slam: 0.08, check: 0, shunt: 0, block: 0.1 }, show: 0, lawful: true, greed: 0.2,
    says: {
      start: ['Seatbelts, everyone.', 'I shall be gentle. Mostly.', 'Mind the wet patches, dears.'],
      pass: ['On your left, poppet.', 'Excuse me, dear. Coming through.'],
      gotHit: ['That is one, dear.', 'Manners cost nothing. Panels cost plenty.', 'I felt that in my good hip.'],
      grudge: ['Right. The cardigan is off.', 'I did ask nicely.', 'Oh, now I am cross.'],
      revenge: ['Off you go, dear.', 'There. Nice and tidy.', 'Indicate. Tap. Breathe.', 'I did indicate.'],
      hitYou: ['Pardon me.', 'Was that your bumper?'],
      oops: ['The road moved.'],
      wrecked: ['Oh, sugar lumps.', 'I have had softer landings off a ladder.'], back: ['Where were we?'],
      win: ['Home in time for the news.', 'And I stopped for petrol.'], lose: ['Lovely drive. I know where you all park.'],
      challenge: ['Fancy a little drive, dear?'], follow: ['Follow me, dear. Do keep up.', 'I know a nice straight road. Come along.'], here: ['From here? How modern. Ready?', 'Right here will do. Belts on.'], wait: ['Tick tock, poppet.'], gone: ['Lost already? Oh dear.'], no: ['Not just now, dear. My tea is on the dash.'], chat: ['Plenty of time, dears. Do look at the view.'], beaten: ['Well driven. Do not tell the others.'], unbeaten: ['You will get there, dear. Slowly.'],
    },
  },
  // Lives in other people's slipstream. Owes everybody a bumper.
  dex: {
    key: 'dex', name: 'Dex Overdraft', tag: 'DEX', car: 'vesper', color: 0xffe14a, paint: 0xd9b012, paint2: 0x16171a, glow: 0,
    skill: { corner: 0.92, brake: 0.92, line: 0.9, hug: 2, react: 0.26, wander: 0.3, pace: 0.96 },
    aggression: 0.4, patience: 0.3, bravery: 1, drift: 0.12, room: 0.3, care: 0.85, tow: 1, boost: 'sling',
    slip: { lateBrake: 0.05, clipKerb: 0.05, missShortcut: 0.25 },
    grudge: { hit: 0.5, wreck: 1, half: 7, need: 1, act: 0.4, boil: false, left: 0 },
    moves: { pit: 0, slam: 0.3, check: 0.7, shunt: 0.15, block: 0.5 }, show: 0.4, lawful: false, greed: 0.8,
    says: {
      start: ['I am borrowing this win.', 'Spend it all on the first straight.'],
      pass: ['Thanks for the tow.', 'Interest-free overtake.', 'Put it on my tab.'],
      shortcut: ['Discount route.', 'Why pay for the whole road?'],
      gotHit: ['That is coming out of your deposit.', 'Hey! I still owe money on that door.'],
      grudge: ['You just went overdrawn with me.'], revenge: ['Payment received.', 'Call it a late fee.'],
      oops: ['The map was wrong.', 'That was a long shortcut.', 'The brakes were a rental.'],
      wrecked: ['Insufficient brakes.', 'I can still sell this for parts.'], back: ['New car. Do not ask.'],
      win: ['I would like that in small coins.'], lose: ['Second is just first on credit.'],
      challenge: ['Race you. Loser pays my parking.'], follow: ['Follow me. I know a spot with no cameras.', 'Tail me. It is free for now.'], here: ['Right here, right now. No deposit.', 'From here. Sign nothing.'], wait: ['Clock is running. So is my meter.'], gone: ['You just missed a bargain.'], no: ['Ask again when I can afford it.'], chat: ['Nobody behind us? I could stop for a coffee.'], beaten: ['Best of three. Best of nine?'], unbeaten: ['Pleasure doing business.'],
    },
  },
  // Big truck, short sentences. Drives through things. Runs out of corner.
  moose: {
    key: 'moose', name: 'Moose', tag: 'MOOSE', car: 'tusk', color: 0xff7a2e, paint: 0x8a3a1c, paint2: 0xd4c8ae, glow: 0,
    skill: { corner: 1.04, brake: 1.06, line: 0.9, hug: -3, react: 0.34, wander: 0.4, pace: 1.02 },
    aggression: 1, patience: 0.15, bravery: 0.4, drift: 0.05, room: 0, care: 0.12, tow: 0.1, boost: 'ram',
    slip: { lateBrake: 0.17, clipKerb: 0.07, missShortcut: 0.1 },
    grudge: { hit: 0.45, wreck: 1, half: Infinity, need: 1, act: 0.3, boil: false, left: 0.5 },
    moves: { pit: 0, slam: 1, check: 0.1, shunt: 0.8, block: 0.9 }, show: 0.1, lawful: false, greed: 0.5,
    says: {
      start: ['Moose is here. Move.', 'Road is for Moose.'],
      pass: ['Beep.', 'Moose now in front.'], hitYou: ['Small car.', 'You were in the Moose lane.', 'Oops. Not oops.'],
      gotHit: ['Moose felt a tickle.', 'Moose saw that.'], grudge: ['Moose remembers.', 'You are on the list. It is a short list.'],
      revenge: ['List is shorter now.', 'Moose feels better.'],
      oops: ['Corner too small.', 'Brakes are for later.', 'Moose meant wall.'],
      wrecked: ['Moose needs a bigger truck.', 'Hrm.'], back: ['Moose is back.'],
      win: ['Moose wins. Moose nap.'], lose: ['Moose was winning on the inside.'],
      challenge: ['You. Me. Forward.'], follow: ['Follow Moose.', 'Moose knows place.'], here: ['Here. Now.', 'Moose starts here.'], wait: ['Moose waits. Once.'], gone: ['Small car got lost.'], no: ['Moose busy.'], chat: ['Too easy. Moose hums a song.'], beaten: ['Hrm. Fast small thing.'], unbeaten: ['Road is still for Moose.'],
    },
  },
  // Two car lengths, both hands on the wheel. One bump and the whole system crashes.
  prudence: {
    key: 'prudence', name: 'Prudence Vale', tag: 'PRU', car: 'pico', color: 0x4de8c2, paint: 0x1d6f60, paint2: 0xdcdedf, glow: 0,
    skill: { corner: 0.76, brake: 0.76, line: 0.92, hug: 1, react: 0.22, wander: 0.08, pace: 0.965 },
    aggression: 0, patience: 0.8, bravery: 0.1, drift: 0, room: 1.25, care: 1.3, tow: 0.15, boost: 'clear',
    slip: { lateBrake: 0.01, panic: 0.8 },
    grudge: { hit: 0.34, wreck: 0.4, half: 120, need: 3, act: 0.6, boil: true, left: 0 },
    moves: { pit: 0, slam: 0.35, check: 0.5, shunt: 1, block: 0 }, show: 0, lawful: true, greed: 0,
    says: {
      start: ['Two car lengths, please.', 'Mirrors. Signal. Mayhem, apparently.'],
      pass: ['Passing safely.', 'Overtaking. Sorry. Overtaking.'],
      gotHit: ['Oh no no no no.', 'That is a reportable incident!', 'I have a form for this!'],
      grudge: ['I have read the rulebook. It does not mention THIS.', 'Three strikes. I counted.'],
      revenge: ['Section nine: consequences!', 'I am so sorry. I am not.'],
      hitYou: ['I will leave a note!'], oops: ['That was within tolerance.'],
      wrecked: ['My no-claims bonus!', 'I would like to speak to the road.'], back: ['Checking mirrors. Again.'],
      win: ['And nobody was tailgated.'], lose: ['I finished with all my mirrors. Mostly.'],
      challenge: ['Would you care to race? Safely?'], follow: ['Please follow me at a safe distance.', 'I have picked a suitable start line. Follow me.'], here: ['Here is acceptable. Checking mirrors.', 'From here, then. Three, two, one, carefully.'], wait: ['I am waiting with my hazard lights on.'], gone: ['I shall note that you did not attend.'], no: ['One moment, I am filling in a form.'], chat: ['Splendid. Time to check my mirrors again.'], beaten: ['Very good. Please drink some water.'], unbeaten: ['Preparation beats horsepower.'],
    },
  },
  // Every corner sideways, every bump a ramp. Forgets why he was cross while being cross.
  kid: {
    key: 'kid', name: 'Kid Static', tag: 'KID', car: 'dunerat', color: 0x9dff3a, paint: 0x6f9a1f, paint2: 0x17181b, glow: 0,
    skill: { corner: 0.89, brake: 0.88, line: 0.84, hug: 3, react: 0.2, wander: 0.35, pace: 0.985 },
    aggression: 0.15, patience: 0.1, bravery: 0.8, drift: 1, room: 0.3, care: 0.8, tow: 0.2, boost: 'now',
    slip: { overRotate: 0.09, clipKerb: 0.05, badLanding: 0.45, missShortcut: 0.12 },
    grudge: { hit: 0.3, wreck: 0.6, half: 1.5, need: 1, act: 0.95, boil: false, left: 0 },
    moves: { pit: 0, slam: 0.2, check: 0, shunt: 0.2, block: 0 }, show: 1, lawful: false, greed: 1,
    says: {
      start: ['Watch this. No, watch THIS.', 'Is this thing filming?'],
      pass: ['Did you see that? Say you saw that.', 'Sideways is a direction.'],
      trick: ['Gravity owes me one.', 'Nailed it. Mostly.', 'Rate that. Out of ten. Ten?'],
      gotHit: ['Ha! Do it again!', 'Free spin!'], grudge: ['Wait, what was I angry about?'], revenge: ['Tag! You are it!'],
      oops: ['Meant to do that.', 'That was the outtake.', 'New trick. No name yet.'],
      wrecked: ['BEST. CRASH. EVER.', 'Somebody replay that!'], back: ['Take two!'],
      win: ['First AND stylish? Rude of me.'], lose: ['I won the parts that matter.'],
      challenge: ['Bet you cannot keep up with my bad side.'], follow: ['Follow me! Sideways if you can!', 'Come on, I found a really good ramp!'], here: ['HERE! NOW! GO! Wait. Count first.', 'Right here! Everybody watching?'], wait: ['Hurry up, I am bored already!'], gone: ['Did you stop to read a map?'], no: ['Hang on, I am practising a trick!'], chat: ['Boring! Somebody catch up!'], beaten: ['Okay, okay. That was sick.'], unbeaten: ['Style beats you. Also I beat you.'],
    },
  },
  // Does not care who wins. Cares very much who is holding unbanked points.
  accountant: {
    key: 'accountant', name: 'The Accountant', tag: 'AUDIT', car: 'ballast', color: 0xcfd8e6, paint: 0x474f58, paint2: 0xb08a34, glow: 0,
    skill: { corner: 1.04, brake: 1.05, line: 1, hug: 0, react: 0.24, wander: 0, pace: 1.02 },
    aggression: 0.3, patience: 0.9, bravery: 0.5, drift: 0, room: 0.4, care: 0.7, tow: 0.6, boost: 'hunt',
    slip: { lateBrake: 0.02 },
    grudge: { hit: 0.12, wreck: 0.3, half: 45, need: 1, act: 0.35, boil: false, left: 0.1 },
    moves: { pit: 0.15, slam: 1, check: 0.35, shunt: 1, block: 0.2 }, show: 0, lawful: true, greed: 0.1,
    says: {
      start: ['Please have your receipts ready.', 'I am only here for the paperwork.'],
      grudge: ['Your chain has been selected for audit.', 'That is a lot of unbanked income.'],
      hitYou: ['A small deduction.', 'Sign here.'], revenge: ['Audit complete.', 'Balance: zero.', 'Nothing personal. It is arithmetic.'],
      gotHit: ['I will need a receipt for that.', 'Noted. Itemised.'], pass: ['Do carry on.'],
      oops: ['A rounding error.'],
      wrecked: ['This is deductible.', 'I shall write that off.'], back: ['As per my previous van.'],
      win: ['Unplanned income. How awkward.'], lose: ['The race was never on the books.'],
      challenge: ['Shall we compare figures?'], follow: ['Follow me. Mileage will be deducted.', 'This way. Keep your receipts.'], here: ['Here is as good a location as any.', 'We begin at this address.'], wait: ['Your time is being invoiced.'], gone: ['Written off.'], no: ['I am in the middle of an audit.'], chat: ['We are ahead of schedule. No need to hurry.'], beaten: ['The numbers do not lie. Regrettably.'], unbeaten: ['As forecast.'],
    },
  },
};
export const RIVAL_KEYS = Object.keys(DRIVERS) as RivalKey[];
/** Accepts 'nana', 'Nana Torque' or 'NANA'. */
export function driverOf(key: string): Driver { const k = key.toLowerCase(); return DRIVERS[k as RivalKey] ?? Object.values(DRIVERS).find((d) => d.name.toLowerCase() === k || d.tag.toLowerCase() === k) ?? DRIVERS.nana; }

/** More to say, so that an event never runs out of new lines. */
const MORE: Record<RivalKey, Partial<Record<Say, string[]>>> = {
  nana: { start: ['I packed sandwiches. You will not need any.', 'Hands at ten and two, everybody.'], pass: ['Mind your mirrors, sweetheart.', 'Do not get up on my account.'], gotHit: ['I have knitted tougher things than you.', 'Somebody missed their nap.'], hitYou: ['Just straightening your collar, dear.'], grudge: ['I am putting you on the list. Under naughty.'], oops: ['Who put that corner there?'], wrecked: ['Well. That will need a stitch.'], back: ['Nothing a cup of tea did not fix.'], revenge: ['And that is why we say please.'], win: ['I would do another lap, but my programme is on.'], lose: ['Second helpings next time.'] },
  dex: { start: ['Odds are good. Mine, not yours.', 'First one there pays nothing.'], pass: ['Limited offer. Gone already.', 'I will send you an invoice.'], gotHit: ['Careful, that paint is on hire.', 'You break it, you buy it.'], hitYou: ['Consider that a free sample.'], grudge: ['I charge interest on bumps, you know.'], revenge: ['Debt settled. Lovely doing business.'], oops: ['That exit was cheaper on paper.'], wrecked: ['Slightly used. One careless owner.', 'Everything must go. It just did.'], back: ['Same smile, different bumper.'], win: ['Winner takes most. The rest is fees.'], lose: ['I will call it an investment.'] },
  moose: { start: ['Engine loud. Good.', 'Moose had breakfast.'], pass: ['You are small in mirror.', 'Moose goes through.'], gotHit: ['Was that rain?', 'Do again. Moose bets you will not.'], hitYou: ['Your car was in front of my car.'], grudge: ['Now Moose has a plan. Plan is you.'], revenge: ['Plan worked.'], oops: ['Building moved.', 'Moose needs wider city.'], wrecked: ['Truck is resting.'], back: ['Moose found the wheels.'], win: ['Big truck. Big win. Big sandwich.'], lose: ['Finish line was too thin.'] },
  prudence: { start: ['Seat, belt, checklist, second checklist.', 'I have informed the relevant departments.'], pass: ['Excuse me. I did signal.', 'Overtaking within the guidelines.'], gotHit: ['That was not a parking manoeuvre!', 'Please exchange details at once!'], hitYou: ['Oh! Was that me? That was me.'], grudge: ['You have been entered in the incident book.'], revenge: ['I believe that closes the case.'], oops: ['The cone was not on my diagram.'], wrecked: ['I should have taken the bus.'], back: ['Fresh indicators. Fresh start.'], win: ['First, and under the noise limit.'], lose: ['A safe result for everyone.'] },
  kid: { start: ['Three, two, one, wheeeee!', 'Everybody look at my tyres!'], pass: ['Smile! You are in my video!', 'That was my slow one.'], trick: ['I closed my eyes for that one.', 'Somebody count the spins!'], gotHit: ['Bumper cars! I love bumper cars!'], hitYou: ['High five! With cars!'], grudge: ['Okay, now it is on. What is on? IT is on.'], revenge: ['Boing! Your turn!'], oops: ['Do not put that in the video.'], wrecked: ['Ten out of ten. Would explode again.'], back: ['Did I miss anything? I missed me.'], win: ['Winner gets ice cream. I decided.'], lose: ['I took the fun way.'] },
  accountant: { start: ['All movements will be recorded.', 'I have budgeted for this.'], pass: ['Moving you to another column.', 'You are now past due.'], gotHit: ['That goes under miscellaneous.', 'I shall amortise the bumper.'], hitYou: ['A minor adjustment to your figures.'], grudge: ['I have opened a file with your name on it.'], revenge: ['File closed.', 'The books balance again.'], oops: ['I carried the one. Into a wall.'], wrecked: ['Total loss. Technically correct.'], back: ['A replacement has been approved.'], win: ['The numbers never lie. They overtake.'], lose: ['An acceptable shortfall.'] },
};
for (const k of Object.keys(MORE) as RivalKey[]) for (const s of Object.keys(MORE[k]) as Say[]) DRIVERS[k].says[s] = [...(DRIVERS[k].says[s] ?? []), ...MORE[k][s]!];
