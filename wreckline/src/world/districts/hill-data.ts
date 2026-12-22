/** What Reservoir Hill offers the rules: races, finds and named places. */
import type { DistrictData } from './data';
import { DAM, FIRE, LOOKOUT, OBSERVATORY, RUNWAY, TRAIL } from './hill-road';
import { spot } from './ring-kit';
import { lengthOf } from '../roads';

const edge = RUNWAY[RUNWAY.length - 1], back = RUNWAY[RUNWAY.length - 3], run = Math.atan2(-(edge.x - back.x), -(edge.z - back.z));
const T = lengthOf(TRAIL), on = (q: number, off = 0) => { const c = spot(TRAIL, q, off); return { pos: { x: c.x, y: c.y, z: c.z }, heading: c.h }; };
export const hillData: DistrictData = {
  sites: [],
  races: [
    { id: 'hairpin-happiness', name: 'Hairpin Happiness', blurb: 'Up the switchbacks, round the stars, down to the sea. The brakes have been told.', type: 'sprint', district: 'city', laps: 1, start: { x: 757, z: -396, heading: Math.PI - 0.12 },
      checkpoints: [{ x: 800, z: -200, name: 'The Dam' }, { x: 752, z: 6, name: 'Look-out', radius: 18 }, { x: 836, z: 170, name: 'Long Way Down' }, { x: 803, z: 402, name: 'Coast Road', radius: 16 }], rivals: 4, traffic: 0.4, hour: 0.5, weather: 'clear', level: 3 },
    { id: 'flood-warning', name: 'Flood Warning', blurb: 'Three laps over a dam and through a ford. Somebody will press the button.', type: 'circuit', district: 'city', laps: 3, start: { x: 798, z: -118, heading: 0 },
      checkpoints: [{ x: 776, z: -318, name: 'Gatehouse' }, { x: 646, z: -213, name: 'The Ford' }, { x: 655, z: 12, name: 'Switchback' }, { x: 768, z: -8, name: 'Look-out', radius: 17 }], rivals: 4, traffic: 0.3, hour: 23.5, weather: 'drizzle', later: { at: 70, weather: 'storm' }, breaker: { setPiece: 'damgate', name: 'Dam Gate' }, level: 7 },
  ],
  collectibles: [
    { id: 'jump-hill-01', kind: 'jump', pos: { x: edge.x, y: edge.y, z: edge.z }, heading: run, radius: 18, air: 2.2, name: 'Stargazer', district: 'redrock' },
    { id: 'jump-hill-02', kind: 'jump', pos: { x: 830, y: 53, z: 146 }, heading: Math.PI - 0.1, radius: 18, air: 0.9, name: 'Told You', district: 'redrock' },
    { id: 'gate-hill-01', kind: 'gate', pos: { x: FIRE[0].x, y: FIRE[0].y, z: FIRE[0].z }, heading: 0.98, width: 9, name: 'Fire Break', district: 'redrock' },
    { id: 'gate-hill-02', kind: 'gate', pos: { x: 900, y: 78, z: 54 }, heading: run, width: 12, name: 'Stargazer Runway', district: 'redrock' },
    { id: 'gate-hill-03', kind: 'gate', ...on(14), width: 8, name: 'Trail Head', district: 'redrock' }, { id: 'gate-hill-04', kind: 'gate', ...on(T - 34), width: 8, name: 'Last Fence', district: 'redrock' },
    { id: 'bb-hill-03', kind: 'billboard', pos: on(118, -7.6).pos, radius: 12, district: 'redrock' }, { id: 'bb-hill-04', kind: 'billboard', pos: on(T - 58, 7.6).pos, radius: 12, district: 'redrock' },
    { id: 'bb-hill-01', kind: 'billboard', pos: { x: 838, y: 52, z: 158 }, radius: 14, district: 'redrock' }, { id: 'bb-hill-02', kind: 'billboard', pos: { x: 676, y: 62, z: 40 }, radius: 14, district: 'redrock' },
  ],
  landmarks: [
    { id: 'hill-trail', name: 'Stargazer Trail', at: { x: 868, z: 84 } }, { id: 'hill-start', name: 'Stargazer', at: { x: 936, z: 62 } },
    { id: 'lookout', name: 'The Look-out', at: { x: LOOKOUT.x + 36, z: LOOKOUT.z - 18 } }, { id: 'observatory', name: 'Stars: Open Late', at: { x: OBSERVATORY.x - 24, z: OBSERVATORY.z + 26 } }, { id: 'dam', name: 'The Dam', at: { x: DAM.x, z: -197 } }, { id: 'ford', name: 'Floodgate Ford', at: { x: 646, z: -213 } }, { id: 'long-way-down', name: 'Long Way Down', at: { x: 845, z: 215 } },
  ],
};
