/**
 * THE LAST FALL: where the camera stands while a set piece comes down after the last blast. Each place was looked for in the finished city: from
 * there all of it is in the picture, from letting go to lying still (or rolling off), clear of the bill at the top, with no house, sign, tree or
 * lamp in between and well above the traffic. The thing itself always falls the same way, so one place per piece will do, or one per site where
 * other things burn beside it (`site/piece`).
 *
 * A new set piece in a plan needs a line here (tests/crash-stands.test.ts says so). How to find one: fire it, write down where its parts go, and try
 * places all round at 22 to 90 m; it should look UP at the start (`pitch` below zero) and be half a turn of the head lower when the thing lies.
 */
export interface Stand { /** The lens: x, y, z. */ readonly from: readonly [number, number, number]; /** Which way it looks at first, radians: 0 = -Z, positive = to the left; and down (below zero: up). */ readonly yaw: number; readonly pitch: number; /** ... and when the thing is down. */ readonly yaw1: number; readonly pitch1: number }
const at = (x: number, y: number, z: number, yaw: number, pitch: number, pitch1: number, yaw1 = yaw): Stand => ({ from: [x, y, z], yaw, pitch, yaw1, pitch1 });

export const STANDS: Record<string, Stand> = {
  crane: at(58.3, 10.1, 12.3, 0.748, -0.18, -0.08),
  'window-shopping/crane': at(64.4, 10, -2.8, 0.781, -0.206, -0.105), // its arm comes down on the other side, over the generator
  'level-five/crane': at(126, 9, -43.5, 1.44, -0.12, -0.02), // from the building site: the burning yard in front, the half-built house beside it. Four-Way Stop looks from the crossing
  rwdepot: at(-665.5, 22, 557.9, -0.707, -0.04, 0.057),
  rwbridge: at(-837.4, 8, 180.5, 1.87, -0.254, -0.154),
  rwgantry: at(-863, 15, 10, -0.022, 0.005, 0.105),
  watertower: at(92.1, 35.7, -657.2, -2.012, 0.201, 0.301),
  trestle: at(-55.3, 34.8, -600.2, 1.205, 0.01, 0.111),
  chimney: at(543.7, 38.1, -524.4, -0.133, -0.248, -0.159),
  'wheel-candy': at(89.4, 11.4, 896.4, 0.169, -0.226, -0.128),
  'cone-brainfreeze': at(318.3, 32, 753.7, 1.12, 0.592, 0.692),
  'boardwalk-west': at(34.2, 21.4, 818.6, 0.11, 0.621, 0.721),
};
export const standFor = (id: string, site: string): Stand | undefined => STANDS[`${site}/${id}`] ?? STANDS[id];
