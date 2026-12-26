/**
 * THE SAFETY OFFICER of Overkill & Sons: cheerful, dry, has filled in every form. Speaks through captions (view.crash.caption).
 * Every line is short enough to read at speed: 60 letters at most.
 */
import type { CrashSite } from '../../world/districts/data';

const L = {
  cruise: ['Any orange pillar will do. They are all terrible ideas.', 'Follow the arrow. Mind the city. Or do not.', 'I have a clipboard and a very long shift. Go on.'],
  arrive: ['Ah, good, you found it. Hard hats on.', 'Splendid. Sign here, here and here.', 'You are early. The damage is not. Shall we?'],
  again: ['Back so soon? The paint is still wet.', 'You know the drill. The drill is also broken.', 'We put it all back for you. Mostly.'],
  pods: ['Lots of these. More are on the way.', 'Nobody inside. We checked twice.', 'They were told to brake. They forgot.'],
  heavy: ['That one is expensive. Do be careful. Ha.', 'Big ones raise the whole bill. Just saying.', 'It weighs as much as my paperwork.'],
  setpiece: ['Structurally sound. Until about now.', 'That is held up by habit, mostly.', 'One good knock. I did not say that.'],
  glass: ['Glass. So much glass. Goggles, please.', 'Cleaned this morning. What a waste.'],
  explosive: ['That goes boom. We tested it. Twice.', 'Do not smoke near that. Do everything else.', 'Perfectly safe if nobody hits it.'],
  props: ['The edge. It is exactly where it stops.', 'All of this is on the inventory. For now.'],
  plan: ['Here is the plan. Plans are only a suggestion.', 'Three steps. Even I can remember three.', 'In that order, if it is all the same to you.'],
  launch: ['Off you go. Brakes are optional.', 'Straight on. You cannot miss it.', 'Seat belt on. Eyes shut, if you prefer.'],
  impact: ['Contact! Lean on the stick. Steer the mess.', 'Lovely. Now steer what is left of it.', 'Form 12-B: "It was like that when I got here."'],
  heavyHit: ['That was a heavy one. The bill just went up.', 'Oh, that was somebody\'s favourite.', 'I felt that in my clipboard.'],
  tanker: ['Tanker! Lovely colours. Stand well back.', 'And there goes the tanker. And the street.', 'Fuel surcharge applies.'],
  piece: ['Timber! Well. Steel. Expensive steel.', 'That will need more than tape.', 'I did say one good knock.'],
  house: ['They were closing anyway.', 'That one had a permit. I signed it.', 'Open plan. Very open.'],
  crane: ['Doughnut on the loose. I repeat: doughnut.', 'Somebody call a baker. And a crane.'],
  ready: ['Detonator is warm. Press the big one.', 'You may press it now. I am not looking.', 'The red button is lonely.'],
  blast: ['Was that necessary? Lovely, though.', 'There goes my eyebrows. Well done.', 'I will put "gust of wind".', 'That was on the good insurance.'],
  fire: ['The fire wants that one too. I would hurry.', 'It is getting warm over there. Quick, please.', 'If you want it, now would be good.'],
  bus: ['The bus is rolling. Buses should not roll.', 'Next stop: upside down.'],
  sea: ['The sea did not want it either.', 'Returned to sender. Slightly damp.', 'Item refused by the harbour.'],
  deck: ['It was under the floor. Now it is not.', 'Found it. It was in the basement.', 'Mind the boards. Those were the boards.'],
  wave: ['Oh good, more traffic.', 'Second helping, coming in from the side.', 'They really should look where they are going.'],
  hush: ['Is that it? I shall just close the f...', 'Quiet. Too qui...', 'Well, that seems to be ev...', 'Right. Lids on pens, every...'],
  close: ['Right. That is everything. Pens down.', 'Nothing left moving. I shall fetch the bill.', 'And that is that. Mind the glass.'],
  encore: ['...no. No, it is not over.', '...oh. Oh dear. Here comes another.', '...spoke too soon.', '...is that a lorry?'],
  last: ['One left in the tin. On the house.', 'We do not take live ones home.'],
  /** Time is up and the star attraction still stands ({it}): the fire has won the race to it. */
  beaten: ['The fire got to {it} first. So close.', 'Too late for {it}. The fire was quicker.', 'The fire takes {it}. Off the record.'],
  /** Time is up and something else in the plan is open. */
  time: ['Time! The rest stays on the drawing.', 'That is time. We nearly had a full page.'],
  shut: ['Time is up. The bill will not wait.', 'I need that for the bill. Hands off, please.'],
  burst: ['You found the only gap. The tyre did not.', 'Threaded the needle. Then the needle broke.', 'Missed them all. Luckily, so did your tyre.'],
  missed: ['You missed. The entire crossing. How?', 'Not a scratch. I am very disappointed.', 'The tow truck thanks you for your restraint.'],
  late: ['You never set off. The tow truck did.', 'We waited. The traffic went home.', 'Full marks for safety. No marks for anything else.'],
  step: ['Just like on the drawing!', 'Textbook. We should write the textbook.', 'Tick. I love a tick.'],
  bill: ['Let us see what that comes to.', 'I will need the long paper.', 'Do you have it smaller?'],
  none: ['That will mostly buff out. Again?', 'My nan does more damage parking.', 'Under budget. Please, not again.'],
  bronze: ['Bronze. A respectable catastrophe.', 'Bronze! They noticed on the next street.'],
  silver: ['Silver! The insurers have hung up.', 'Silver. I had to sit down for a moment.'],
  gold: ['GOLD! There is nothing left to sign for.', 'Gold. The city would like a word.', 'Gold! I am framing this invoice.'],
} satisfies Record<string, readonly string[]>;
export type Say = keyof typeof L;
export const OFFICER: Record<Say, readonly string[]> = L;
const last = new Map<string, number>();
/** A line for the occasion, never the same one twice in a row. Jokes need no replayable dice. */
export function line(k: Say): string { const a = OFFICER[k], was = last.get(k) ?? -1; let i = Math.floor(Math.random() * a.length); if (i === was) i = (i + 1) % a.length; last.set(k, i); return a[i]; }
export const forKind = (k: CrashSite['targets'][number]['kind']): Say => k;

/** Names on the till receipt. */
export const ITEM: Record<string, string> = { hatch: 'City pods', sedan: 'Sedans', taxi: 'Cabs, meter running', van: 'Parcel vans, late', boxtruck: 'Box trucks', bus: 'Buses, one careful owner', mixer: 'Cement mixers', tanker: 'Fuel tankers' };
export const PIECE: [RegExp, string][] = [[/crane/, 'Crane, tower, one'], [/wheel|ferris/, 'Ferris wheel, rolling'], [/cone|ice/, 'Ice cream, enormous'], [/bridge/, 'Bridge, slightly used'], [/tower|water/, 'Water tower, emptied'], [/fuel|depot/, 'Fuel depot, all of it'], [/gantry/, 'Gantry and contents'], [/trestle|rail/, 'Railway, elevated'], [/chimney/, 'Chimney, retired'], [/pier/, 'Pier, part of'], [/boardwalk/, 'Boardwalk, now planks'], [/./, 'Landmark, one']];
