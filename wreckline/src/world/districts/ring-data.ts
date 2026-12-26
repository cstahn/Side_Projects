/** What the Write-Off offers the rules: crash site, races, finds and named places. Positions are measured along the legs, so they follow the road if it moves. */
import { secretPlaces, SECRETS } from './secrets-data';
import type { At, AtDir, DistrictData } from './data';
import { LEGS, legLines } from './ring-road';
import { spot, type Spot } from './ring-kit';
import { lengthOf } from '../roads';

const lines = legLines(9), of = (id: string) => lines[LEGS.findIndex((l) => l.id === id)];
/** s = metres from the node at the start of the leg, or a share of the leg when it is 1 or less. off = metres to the right. */
export function on(id: string, s: number, off = 0): Spot { const l = of(id); return spot(l, s <= 1 ? s * lengthOf(l) : s, off); }
const at = (id: string, s: number, off = 0): At => { const q = on(id, s, off); return { x: +q.x.toFixed(1), y: +q.y.toFixed(2), z: +q.z.toFixed(1) }; };
const dir = (id: string, s: number, off = 0, turn = 0): AtDir => { const q = on(id, s, off); return { x: +q.x.toFixed(1), y: +q.y.toFixed(2), z: +q.z.toFixed(1), heading: +(q.h + turn).toFixed(3) }; };
const cam = (id: string, s: number, off: number, up: number) => { const q = on(id, s, off); return { x: q.x, y: q.y + up, z: q.z }; };
const R = 'ring-rush', B = Math.PI;
/** Where the shoulder ramp of Rush Hour stands (ring.ts builds it). */
export const RAMP = { leg: R, s: 186, off: 19.1 } as const;
const F = 258; // metres to the middle of the chaos

export const ringData: DistrictData = {
  sites: [{
    id: 'rush-hour', name: 'Rush Hour', district: 'ring', blurb: 'Eight lanes, one form, and I have already signed it. Mind the tankers. Or do not mind them, that also works.',
    ring: at(R, 62, 8), launch: { ...dir(R, 52, 11.4), speed: 36 },
    line: [at(R, 52, 11.4), at(R, 85, 11.8), at(R, 118, 14), at(R, 150, 17.6), at(R, 176, 19.1), { ...at(R, 192, 19.1), y: 3 }, { ...at(R, 212, 17.5), y: 6.4 }, { ...at(R, 234, 14.5), y: 4.6 }, at(R, 250, 11.4)],
    focus: at(R, F, 1), radius: 36,
    targets: [
      { label: 'HARD SHOULDER RAMP', note: 'for emergencies only', at: { ...at(R, 188, 19.1), y: 4 }, kind: 'props' },
      { label: 'THE QUEUE', note: 'nobody is moving', at: { ...at(R, 247, 7.2), y: 4 }, kind: 'pods', ref: 'sedan' },
      { label: 'BUS, OUT OF SERVICE', note: 'soon even more so', at: { ...at(R, 262, 3), y: 6 }, kind: 'heavy', ref: 'bus' },
      { label: 'FIRST TANKER', note: '$3,000,000, goes boom', at: { ...at(R, 276, 11.4), y: 6 }, kind: 'explosive', ref: 'tanker' },
      { label: 'SECOND TANKER', note: 'they come in pairs', at: { ...at(R, 268, -7.2), y: 6 }, kind: 'explosive', ref: 'tanker' },
      { label: 'ONCOMING: 4 LANES', note: 'the gap is on purpose', at: { ...at(R, 240, -8), y: 4 }, kind: 'pods' },
    ],
    plan: [{ text: 'Take the hard shoulder ramp', kind: 'jump', at: at(R, 212, 17), radius: 45, bonus: 400000, name: 'the ramp', mark: { ...at(R, 188, 19.1), y: 4 } }, { text: 'Land on the tanker', kind: 'hit', ref: 'tanker', land: true, bonus: 750000, name: 'the tanker' }, { text: 'Roll into the oncoming lanes', kind: 'steer', at: at(R, F, -20), radius: 19.5, bonus: 1000000, name: 'the oncoming lanes', mark: { ...at(R, F, -8), y: 4 } }],
    shots: [
      { from: cam(R, 330, 26, 34), to: cam(R, 300, 18, 24), look: cam(R, F, 0, 1), seconds: 1.7 },
      { from: cam(R, 306, 14, 5.5), to: cam(R, 284, 16, 3.2), look: cam(R, 268, 9, 2.5), seconds: 1.5 },
      { from: cam(R, 226, -2, 5), to: cam(R, 244, -4, 4), look: cam(R, 272, -6, 2), seconds: 1.4 },
      { from: cam(R, 160, 15, 7), to: cam(R, 120, 13, 3.4), look: cam(R, 190, 18, 2), seconds: 1.4 },
    ],
    parked: [
      { ...dir(R, 250, 7.2), def: 'sedan', count: 2 }, { ...dir(R, 262, 3), def: 'bus' }, { ...dir(R, 278, 11.4), def: 'tanker' }, { ...dir(R, 256, 11.4), def: 'taxi', count: 1 }, { ...dir(R, 276, 7.2), def: 'van', count: 1 },
      { ...dir(R, 251, 15.4), def: 'van' }, { ...dir(R, 264, 17.4, 1.25), def: 'bus' }, // the landing: without them the shoulder is a free way past everything
      { ...dir(R, 268, -7.2, B), def: 'tanker' }, { ...dir(R, 262, -11.4, B), def: 'boxtruck' }, { ...dir(R, 254, -3, B), def: 'hatch', count: 1 },
    ],
    pickups: [{ kind: 'cash', at: at(R, 110, 12.6) }, { kind: 'x2', at: { ...at(R, 208, 17.8), up: 5.2 } }, { kind: 'traffic', at: at(R, 140, 7.2) }, { kind: 'boom', at: at(R, 244, -5) }, { kind: 'cash', at: at(R, 160, 18.6) }],
    feed: 1.5, heavies: 0.22, medals: [95_000_000, 190_000_000, 300_000_000], hour: 17.1, weather: 'clear', level: 1,
  }],
  races: [
    { id: 'wreckline-lap', name: 'Once Round the Clock', blurb: 'The whole Write-Off, flat out. The tunnel echoes. So do mistakes.', type: 'circuit', district: 'city', laps: 2, start: dir(R, 128, 7),
      checkpoints: [{ ...at('ring-toll', 0.5), name: 'Tollgate', radius: 16 }, { ...at('ring-dockview', 0.6), name: 'Dockview', radius: 16 }, { ...at('ring-north', 0.55), name: 'North Viaduct', radius: 16 }, { ...at('ring-skyline', 0.55), name: 'Skyline Viaduct', radius: 16 }, { ...at('ring-eastbank', 0.4), name: 'Eastbank', radius: 16 }, { ...at('ring-hillcut', 0.4), name: 'Hillcut Tunnel', radius: 16 }, { ...at('ring-south', 0.48), name: 'Southbank Flyover', radius: 16 }, { ...at(R, 150), name: 'Rush Hour Mile', radius: 20 }],
      rivals: 5, traffic: 0.8, pursuit: 1, hour: 12, weather: 'clear', level: 1 },
    { id: 'wreckline-widdershins', name: 'Wrong Way Round', blurb: 'The same road, the other way, in the rain. All of it is news.', type: 'circuit', district: 'city', laps: 2, start: dir(R, 330, -7, B),
      checkpoints: [{ ...at('ring-south', 0.5), name: 'Southbank Flyover', radius: 16 }, { ...at('ring-hillcut', 0.4), name: 'Hillcut Tunnel', radius: 16 }, { ...at('ring-eastbank', 0.4), name: 'Eastbank', radius: 16 }, { ...at('ring-north', 0.55), name: 'North Viaduct', radius: 16 }, { ...at('ring-toll', 0.5), name: 'Tollgate', radius: 16 }, { ...at(R, 300), name: 'Rush Hour Mile', radius: 20 }],
      rivals: 6, traffic: 1, pursuit: 2, hour: 1.5, weather: 'drizzle', later: { at: 60, weather: 'rain' }, level: 6 },
  ],
  collectibles: [...SECRETS.ring],
  landmarks: [...secretPlaces('ring'),
    { id: 'tollgate', name: 'The Tollgate', at: at('ring-toll', 0.5) }, { id: 'north-viaduct', name: 'North Viaduct', at: at('ring-north', 0.5) }, { id: 'skyline-viaduct', name: 'Skyline Viaduct', at: at('ring-skyline', 0.5) },
    { id: 'hillcut', name: 'Hillcut Tunnel', at: at('ring-hillcut', 0.36) }, { id: 'southbank', name: 'Southbank Flyover', at: at('ring-south', 0.5) }, { id: 'rush-hour-mile', name: 'Rush Hour Mile', at: at(R, 0.5) },
  ],
};
