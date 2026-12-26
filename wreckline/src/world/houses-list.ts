/**
 * WHERE HOUSES STAND THAT FALL. One line per house: whoever wants one more adds a line here and bakes the map again (tools/bake-map.mjs), nothing else.
 * x, z = middle of the lot, h = heading (the front looks along it: 0 = -z, like every prop). name, look and y may be left out: then the place decides (houses-kinds.ts), and the ground does.
 * lots.ts keeps the place clear and levels it while the map is built; houses.ts puts the parts into the table of props while the city loads. Behind // stands the road it belongs to.
 * node tools/lots.mjs check = is every place free, level and open to the road? | find, fronts = proposes more | look = pictures of them. tests/houses-lots.test.ts and houses-often.test.ts ask the same questions.
 * The first question of all: is the way out free? Whoever breaks through at 60 mph must have 18 m of room behind the house (RULE.out in tools/lib/lots.ts), best of all a road. Only scaffolds lean on a wall.
 */
import type { HouseKind } from './houses-kinds';
export interface HouseSpot { kind: HouseKind; x: number; z: number; h: number; /** On the sign, in capitals. */ name?: string; /** Wall, trim, sign as 0xrrggbb, or the number of a set of colours. */ look?: number | readonly [number, number, number]; y?: number; /** Stands for ?houses in the address. */ test?: true }
export const HOUSES: readonly HouseSpot[] = [
  // downtown
  { kind: 'noodle', x: 132.5, z: 19, h: -1.39, name: 'SLIPPERY', look: 2 }, // beacon
  { kind: 'diner', x: 134, z: 67, h: -1.71, name: 'FLIP & SONS', look: 2 }, // beacon
  { kind: 'diner', x: 137, z: 186.5, h: -1.37, name: 'COLD COFFEE', look: 1 }, // beacon
  { kind: 'carwash', x: -289, z: 104, h: -3.04, name: 'DRY ENOUGH', look: 1 }, // canal
  { kind: 'scaffold', x: -167.2, z: 95.6, h: 1.547 }, // canal
  { kind: 'noodle', x: 222, z: 111, h: 0.15, name: 'TANGLED', look: 1 }, // canal
  { kind: 'tank', x: 186.5, z: 291, h: -0.9, name: 'ONE BIG TANK', look: 3 }, // gh_buffer
  { kind: 'ticket', x: 199.5, z: 240, h: 2.23, name: 'SOLD OUT', look: 0 }, // gh_buffer
  { kind: 'noodle', x: 251.5, z: 295.5, h: 2.65, name: 'FULL BOWL', look: 0 }, // gh_buffer
  { kind: 'scaffold', x: 294.7, z: 71.6, h: 2.765 }, // gh_buffer
  { kind: 'diner', x: 309.5, z: 347, h: -0.14, name: 'BOTTOMLESS PIT', look: 3 }, // gh_buffer
  { kind: 'tank', x: 337.5, z: 74, h: 3.09, name: 'BIG SPLASH', look: 0 }, // gh_buffer
  { kind: 'garage', x: 397.5, z: 116.5, h: -0.53, name: 'DENT FOREVER', look: 1 }, // gh_buffer
  { kind: 'tank', x: 416, z: 265.5, h: -2.02, name: 'PLAN B WATER', look: 1 }, // gh_buffer
  { kind: 'carwash', x: 453, z: 111, h: 2.21, name: 'WASH & RISK IT', look: 0 }, // gh_buffer
  { kind: 'garage', x: 349.5, z: 313, h: -3.07, name: 'BRAKES LATER', look: 0 }, // gh_buffer
  { kind: 'ticket', x: -307.5, z: -90.5, h: 1.54, name: 'QUEUE HERE', look: 3 }, // gh_chimney
  { kind: 'garage', x: -297, z: 55, h: 1.68, name: 'CHEAPER BY FAR', look: 2 }, // gh_chimney
  { kind: 'noodle', x: -290.5, z: 150.5, h: 1.67, name: 'SOUP DU HIER', look: 3 }, // gh_chimney
  { kind: 'billboard', x: -338, z: -173, h: -1.69, name: 'EXACT CHANGE', look: 3 }, // gh_encore
  { kind: 'tank', x: -323.5, z: -239.5, h: -2.15, name: 'FULL-ISH', look: 0 }, // gh_encore
  { kind: 'scaffold', x: -308.1, z: -146.1, h: 1.606 }, // gh_encore
  { kind: 'ticket', x: -15, z: -257.5, h: 1.27, name: 'ROW Z', look: 1 }, // gh_encore
  { kind: 'scaffold', x: -258.2, z: 376.9, h: 0.218 }, // gh_fountain
  { kind: 'diner', x: -219.5, z: 318.5, h: -2.99, name: 'HALF BAKED', look: 0 }, // gh_fountain
  { kind: 'scaffold', x: -35.3, z: 311.6, h: -3.029 }, // gh_fountain
  { kind: 'tank', x: 44, z: 285.5, h: -2.61, name: 'MIND THE DRIP', look: 3 }, // gh_fountain
  { kind: 'noodle', x: 100, z: 237, h: -2.41, name: 'KNOTTED', look: 2 }, // gh_fountain
  { kind: 'garage', x: 147.5, z: 246.5, h: 0.77, name: 'DUCT TAPE BROS', look: 3 }, // gh_fountain
  { kind: 'billboard', x: 201.5, z: 193, h: 0.77, name: 'PRICES MAY FALL', look: 1 }, // gh_fountain
  { kind: 'tank', x: 229, z: 165, h: 0.92, name: 'SLOW LEAK', look: 2 }, // gh_fountain
  { kind: 'warehouse', x: 392, z: -351.5, h: -1.94, name: 'FRAGILE THINGS', look: 2 }, // gh_fountain
  { kind: 'noodle', x: 15.5, z: -287, h: -2.75, name: 'TWO FORKS', look: 3 }, // gh_paperclip
  { kind: 'tank', x: 153, z: -246, h: -0.13, name: 'DAMP & CO', look: 1 }, // gh_paperclip
  { kind: 'scaffold', x: -187, z: -88.3, h: 1.401 }, // halogen
  { kind: 'scaffold', x: -95.3, z: -126.9, h: -3.088 }, // halogen
  { kind: 'noodle', x: -84, z: -93, h: 0.04, name: 'ALL DENTE', look: 2 }, // halogen
  { kind: 'ticket', x: 80, z: -98.5, h: 0.03, name: 'CLOSED SOON', look: 0 }, // halogen
  { kind: 'scaffold', x: 164.8, z: -101.2, h: -0.024 }, // halogen
  { kind: 'diner', x: -388, z: 53.5, h: 0.05, name: 'TOAST HOUSE', look: 3 }, // lumen
  { kind: 'ticket', x: -337, z: 18.5, h: -3.07, name: 'NO CHANGE', look: 1 }, // lumen
  { kind: 'garage', x: -213, z: -6, h: -3.02, name: 'STILL RATTLES', look: 1 }, // lumen
  { kind: 'carwash', x: -111.5, z: -5.5, h: -3.05, name: 'MOSTLY CLEAN', look: 0 }, // lumen
  { kind: 'billboard', x: -36, z: -12, h: -3.07, name: 'NEARLY FRESH', look: 3 }, // lumen
  { kind: 'noodle', x: 50, z: -16, h: -3.11, name: 'BROTH & BRO', look: 3 }, // lumen
  { kind: 'scaffold', x: 184.6, z: 9.9, h: -1.383 }, // lumen
  { kind: 'ticket', x: 269.5, z: 2, h: 0.03, name: 'WAY IN', look: 3 }, // lumen
  { kind: 'billboard', x: 352, z: 0.5, h: 0, name: '24 HOURS OR LESS', look: 0 }, // lumen
  { kind: 'noodle', x: 430.5, z: 4, h: -0.09, name: 'TWICE COOKED', look: 2 }, // lumen
  { kind: 'ticket', x: -32, z: -62.5, h: -1.57, name: 'ASK NEXT DOOR', look: 2 }, // meridian
  { kind: 'billboard', x: -28, z: -169, h: -1.57, name: 'LEFT GLOVES', look: 0 }, // meridian
  { kind: 'carwash', x: -27, z: 166.5, h: -1.57, name: 'SOAP OPERA', look: 3 }, // meridian
  { kind: 'noodle', x: -16, z: 231, h: -1.54, name: 'SLURP', look: 0 }, // meridian
  { kind: 'ticket', x: 4.5, z: 345, h: -1.26, name: 'NEXT PLEASE', look: 3 }, // meridian
  { kind: 'scaffold', x: 19.2, z: 259.7, h: 1.694 }, // meridian
  { kind: 'warehouse', x: 64, z: 405, h: 2.23, name: 'RETURNS DEPT', look: 3 }, // meridian
  { kind: 'tank', x: 28, z: -397, h: 1.07, name: 'DO NOT LEAN', look: 2 }, // meridian
  // Candy Coast
  { kind: 'petrol', x: -243, z: 694, h: -2.2, name: 'LAST GAS', look: [0xe2ddd2, 0xb03a2c, 0x8c2f22] }, // cblvd
  { kind: 'cabin', x: -151.5, z: 766, h: -0.09, name: 'GONE FISHING', look: 3 }, // cblvd
  { kind: 'greenhouse', x: -50, z: 771, h: -0.03, name: 'POT LUCK', look: 2 }, // cblvd
  { kind: 'noodle', x: 4.5, z: 772.5, h: 0, name: 'SOUP & RUN', look: 0 }, // cblvd
  { kind: 'garage', x: 504, z: 766, h: 0.16, name: 'BENT & SONS', look: 1 }, // cblvd
  { kind: 'carwash', x: 661, z: 708.5, h: 0.59, name: 'WET PAINT', look: 3 }, // cblvd
  { kind: 'greenhouse', x: 783.5, z: 561.5, h: 1.12, name: 'NO STONES PLEASE', look: 1 }, // cblvd
  { kind: 'carwash', x: 812.5, z: 463.5, h: 1.46, name: 'RINSE & HOPE', look: 1 }, // cblvd
  { kind: 'ticket', x: -109, z: 673.5, h: -0.01, name: 'NOT TODAY', look: 2 }, // clinen
  { kind: 'diner', x: 19.5, z: 678.5, h: 0, name: 'THE LAST FRY', look: 2 }, // clinen
  { kind: 'carwash', x: 183.5, z: 679, h: 0.01, name: 'SUDDEN SHINE', look: 1 }, // clinen
  { kind: 'greenhouse', x: 258, z: 681.5, h: 0.03, name: 'GLASS HALF FULL', look: 0 }, // clinen
  { kind: 'cabin', x: 351, z: 675, h: -0.01, name: 'QUIET PLEASE', look: 1 }, // clinen
  { kind: 'greenhouse', x: 451.5, z: 671.5, h: 0.08, name: 'TOMATO TROUBLE', look: 3 }, // clinen
  { kind: 'garage', x: -149, z: 561.5, h: -3.09, name: 'IT WAS LIKE THAT', look: 2 }, // cmarz
  { kind: 'carwash', x: 210, z: 574, h: -0.2, name: 'SCRUB CLUB', look: 2 }, // cmarz
  { kind: 'diner', x: 360, z: 563.5, h: 3, name: 'GREASE & DESIST', look: 0 }, // cmarz
  { kind: 'billboard', x: 80.5, z: 690, h: 1.57, name: 'POSTCARDS', look: 0 }, // cparade
  { kind: 'cabin', x: 42, z: 858, h: 1.33, name: 'PLEASE DISTURB', look: 2 }, // cpierw
  { kind: 'tank', x: -342.5, z: 447.5, h: -1.35, name: 'DRIP & SON', look: 1 }, // csalt
  { kind: 'billboard', x: 503.5, z: 505, h: -1.69, name: 'CORNER STORE', look: 1 }, // ctaffy
  // along the ring road
  { kind: 'tank', x: -515, z: 0, h: 2.24, name: 'STILL WATER', look: 0 }, // ring-dockview
  { kind: 'billboard', x: -394, z: -331.5, h: 0.82, name: 'ALMOST OPEN', look: 1 }, // ring-north
  { kind: 'noodle', x: -60.5, z: -413.5, h: -0.1, name: 'LONG STORY', look: 1 }, // ring-north
  { kind: 'billboard', x: -273, z: 472.5, h: -0.29, name: 'ODD SOCKS', look: 2 }, // ring-rush
  { kind: 'ticket', x: 449.5, z: 356.5, h: -2.43, name: 'LATE ENTRY', look: 3 }, // ring-south
  { kind: 'billboard', x: -500, z: 160, h: -1.52, name: 'BACK IN 5 MIN', look: 0 }, // ring-toll
  { kind: 'ticket', x: -462, z: 118.5, h: 1.57, name: 'FINAL CALL', look: 0 }, // ring-toll
  { kind: 'tank', x: 110.5, z: 426, h: -3.08, name: 'TOP UP', look: 1 }, // ring-south
  // Rustwater
  { kind: 'tank', x: -738, z: 321, h: 0, name: 'HIGH PRESSURE', look: 2 }, // ballastrow
  { kind: 'noodle', x: -786, z: 82, h: -2.74, name: 'CHOPSTICKY', look: 3 }, // bilge
  { kind: 'noodle', x: -571, z: -244.5, h: -2.37, name: 'EXTRA LONG', look: 2 }, // coldstorage
  { kind: 'noodle', x: -573, z: -23, h: -1.57, name: 'SPILL IT', look: 1 }, // customs
  { kind: 'garage', x: -567, z: 85, h: 3.14, name: 'SOUNDS FINE', look: 1 }, // customs
  { kind: 'warehouse', x: -520, z: 222, h: 1.97, name: 'MISLAID & CO', look: 1 }, // customs
  { kind: 'noodle', x: -800, z: 8, h: 0.01, name: 'DOCK AND DINE', look: 2 }, // demurrage
  { kind: 'billboard', x: -680, z: -24, h: 3.14, name: 'ONE OF EACH', look: 3 }, // demurrage
  { kind: 'warehouse', x: -461, z: 426, h: -2.86, name: 'BIG BOXES INC', look: 2 }, // flashpoint
  { kind: 'billboard', x: -481.5, z: 666.5, h: 0, name: 'USED CANDLES', look: 1 }, // haddock
  { kind: 'warehouse', x: -384, z: 631, h: -3.03, name: 'SPARE SPARES', look: 0 }, // haddock
  { kind: 'noodle', x: -825, z: 630, h: -3.14, name: 'HARBOUR SOUP', look: 2 }, // haddock
  { kind: 'warehouse', x: -682.5, z: -229.5, h: 1.57, name: 'HEAVY STUFF', look: 0 }, // riverroad
  { kind: 'garage', x: -548, z: 578, h: -1.4, name: 'NO WARRANTY', look: 0 }, // slipway
  { kind: 'noodle', x: -723, z: 486, h: -1.57, name: 'HOT BOWL', look: 1 }, // spreader_s
  { kind: 'garage', x: -684, z: 578, h: 1.57, name: 'LEFTOVER BOLTS', look: 3 }, // spreader_s
  // Redrock
  { kind: 'ticket', x: 75, z: -558, h: 1.2, name: 'GATE MAYBE', look: 0 }, // rk_notch
  { kind: 'cabin', x: -427, z: -573, h: 1.46, name: 'CABIN FEVER', look: 0 }, // rk_arroyo
  { kind: 'diner', x: -684, z: -340.5, h: 1.7, name: 'EGG ON FACE', look: 1 }, // rk_canyon
  { kind: 'warehouse', x: -510.5, z: -600.5, h: -0.2, name: 'LOST IN POST', look: 3 }, // rk_canyon
  { kind: 'ticket', x: -75.5, z: -610, h: -0.1, name: 'NEXT WINDOW', look: 3 }, // rk_canyon
  { kind: 'noodle', x: 26, z: -586.5, h: -0.3, name: 'DUSTY DUMPLING', look: 1 }, // rk_canyon
  { kind: 'petrol', x: 82, z: -641, h: 2.78, name: 'LAST GASP', look: [0xc4c0b4, 0x9c5140, 0x7a3322] }, // rk_canyon
  { kind: 'carwash', x: 227.5, z: -594.5, h: -2.91, name: 'DRIVE THROUGH', look: 2 }, // rk_canyon
  { kind: 'cabin', x: -691, z: -525, h: -2.1, name: 'NO VACANCY', look: 1 }, // rk_cliff
  { kind: 'tank', x: -361.5, z: -676, h: -0.22, name: 'TOP HEAVY', look: 3 }, // rk_cliff
  { kind: 'ticket', x: -203, z: -708.5, h: -2.97, name: 'ONE ADULT', look: 2 }, // rk_cliff
  { kind: 'noodle', x: 221, z: -755.5, h: -3.13, name: 'NOODLE DOODLE', look: 0 }, // rk_cliff
  { kind: 'ticket', x: 322, z: -752, h: 3.08, name: 'SEAT TAKEN', look: 1 }, // rk_cliff
  { kind: 'ticket', x: 683, z: -581, h: -1.2, name: 'NO REFUNDS', look: 2 }, // rk_cliff
  { kind: 'noodle', x: -124, z: -722, h: -2.98, name: 'STEAMED UP', look: 3 }, // rk_cliff
  { kind: 'cabin', x: 465.5, z: -519, h: 0.46, name: 'OLD PLANK', look: 3 }, // rk_quarry
  // Reservoir hill
  { kind: 'greenhouse', x: 777, z: -353, h: 1.84, name: 'WILTED', look: 2 }, // hill-dam
  { kind: 'ticket', x: 811, z: 359, h: -1.95, name: 'TWO HALVES', look: 0 }, // hill-down
  { kind: 'cabin', x: 654, z: -146, h: -2.57, name: 'BAIT & WAIT', look: 0 }, // hill-switch
  { kind: 'ticket', x: 655.5, z: 34, h: -0.72, name: 'BACK ROW', look: 1 }, // hill-switch
  { kind: 'diner', x: 764.5, z: -30, h: 2.45, name: 'SECOND LUNCH', look: 0 }, // hill-switch
];
/** More places to try out, not on the map: ?houses in the address shows those with `test`, ?houses=all every one. */
export const LOTS: readonly HouseSpot[] = [];
