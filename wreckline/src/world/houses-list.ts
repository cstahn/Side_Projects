/**
 * WHERE HOUSES STAND THAT FALL. One line per house: whoever wants one more adds a line here and bakes the map again (tools/bake-map.mjs), nothing else.
 * x, z = middle of the lot, h = heading (the front looks along it: 0 = -z, like every prop). name, look and y may be left out: then the place decides (houses-kinds.ts), and the ground does.
 * lots.ts keeps the place clear and levels it while the map is built; houses.ts puts the parts into the table of props while the city loads. Behind // stands the road it belongs to.
 * node tools/lots.mjs check = is every place free, level and open to the road? | find, fronts = proposes more | look = pictures of them. tests/houses-lots.test.ts and houses-often.test.ts ask the same questions.
 */
import type { HouseKind } from './houses-kinds';
export interface HouseSpot { kind: HouseKind; x: number; z: number; h: number; /** On the sign, in capitals. */ name?: string; /** Wall, trim, sign as 0xrrggbb, or the number of a set of colours. */ look?: number | readonly [number, number, number]; y?: number; /** Stands for ?houses in the address. */ test?: true }
export const HOUSES: readonly HouseSpot[] = [
  // downtown
  { kind: 'tank', x: 123, z: -42, h: -1.56, name: 'ONE BIG TANK', look: 3 }, // beacon
  { kind: 'diner', x: 134, z: 71, h: -1.73, name: 'FLIP & SONS', look: 2 }, // beacon
  { kind: 'noodle', x: 169.5, z: -163, h: 1.27, name: 'SLIPPERY', look: 2 }, // beacon
  { kind: 'scaffold', x: -167.2, z: 95.6, h: 1.547 }, // canal
  { kind: 'ticket', x: 60, z: 96, h: -3.11, name: 'SOLD OUT', look: 0 }, // canal
  { kind: 'noodle', x: 222, z: 111, h: 0.15, name: 'TANGLED', look: 1 }, // canal
  { kind: 'noodle', x: 251.5, z: 295.5, h: 2.65, name: 'FULL BOWL', look: 0 }, // gh_buffer
  { kind: 'scaffold', x: 294.7, z: 71.6, h: 2.765 }, // gh_buffer
  { kind: 'diner', x: 309.5, z: 347, h: -0.14, name: 'BOTTOMLESS PIT', look: 3 }, // gh_buffer
  { kind: 'tank', x: 337.5, z: 74, h: 3.09, name: 'BIG SPLASH', look: 0 }, // gh_buffer
  { kind: 'garage', x: 397.5, z: 116.5, h: -0.53, name: 'DENT FOREVER', look: 1 }, // gh_buffer
  { kind: 'tank', x: 416, z: 265.5, h: -2.02, name: 'PLAN B WATER', look: 1 }, // gh_buffer
  { kind: 'tank', x: -308, z: -88.5, h: 1.54, name: 'SLOW LEAK', look: 2 }, // gh_chimney
  { kind: 'garage', x: -297, z: 55, h: 1.68, name: 'CHEAPER BY FAR', look: 2 }, // gh_chimney
  { kind: 'noodle', x: -291, z: 157.5, h: 1.67, name: 'SOUP DU HIER', look: 3 }, // gh_chimney
  { kind: 'billboard', x: -338, z: -173, h: -1.69, name: 'EXACT CHANGE', look: 3 }, // gh_encore
  { kind: 'scaffold', x: -308.1, z: -146.1, h: 1.606 }, // gh_encore
  { kind: 'ticket', x: -266, z: -240.5, h: 0.42, name: 'QUEUE HERE', look: 3 }, // gh_encore
  { kind: 'ticket', x: -85.5, z: -284, h: -3.12, name: 'ROW Z', look: 1 }, // gh_encore
  { kind: 'diner', x: 20, z: -254, h: 1.57, name: 'COLD COFFEE', look: 1 }, // gh_encore
  { kind: 'diner', x: -293.5, z: 348, h: -2.87, name: 'HALF BAKED', look: 0 }, // gh_fountain
  { kind: 'scaffold', x: -258.2, z: 376.9, h: 0.218 }, // gh_fountain
  { kind: 'noodle', x: -206, z: 335, h: -2.99, name: 'KNOTTED', look: 2 }, // gh_fountain
  { kind: 'scaffold', x: -35.3, z: 311.6, h: -3.029 }, // gh_fountain
  { kind: 'tank', x: 44, z: 285.5, h: -2.61, name: 'MIND THE DRIP', look: 3 }, // gh_fountain
  { kind: 'garage', x: 147.5, z: 246.5, h: 0.77, name: 'DUCT TAPE BROS', look: 3 }, // gh_fountain
  { kind: 'billboard', x: 201.5, z: 193, h: 0.77, name: 'PRICES MAY FALL', look: 1 }, // gh_fountain
  { kind: 'ticket', x: 269, z: 13.5, h: -1.82, name: 'WAY IN', look: 3 }, // gh_fountain
  { kind: 'warehouse', x: 392, z: -351.5, h: -1.94, name: 'FRAGILE THINGS', look: 2 }, // gh_fountain
  { kind: 'tank', x: 143, z: -248, h: -0.13, name: 'DAMP & CO', look: 1 }, // gh_paperclip
  { kind: 'noodle', x: 258, z: -230.5, h: -0.17, name: 'TWO FORKS', look: 3 }, // gh_paperclip
  { kind: 'scaffold', x: -187, z: -88.3, h: 1.401 }, // halogen
  { kind: 'scaffold', x: -95.3, z: -126.9, h: -3.088 }, // halogen
  { kind: 'noodle', x: -84, z: -93, h: 0.04, name: 'ALL DENTE', look: 2 }, // halogen
  { kind: 'ticket', x: 80, z: -127.5, h: -3.11, name: 'CLOSED SOON', look: 0 }, // halogen
  { kind: 'scaffold', x: 164.8, z: -101.2, h: -0.024 }, // halogen
  { kind: 'garage', x: 263, z: -142.5, h: -3.13, name: 'BRAKES LATER', look: 0 }, // halogen
  { kind: 'diner', x: -388, z: 53.5, h: 0.05, name: 'TOAST HOUSE', look: 3 }, // lumen
  { kind: 'tank', x: -217.5, z: 5.5, h: -3.02, name: 'LID MISSING', look: 1 }, // lumen
  { kind: 'carwash', x: -111.5, z: -5.5, h: -3.05, name: 'MOSTLY CLEAN', look: 0 }, // lumen
  { kind: 'billboard', x: -36, z: -12, h: -3.07, name: 'NEARLY FRESH', look: 3 }, // lumen
  { kind: 'noodle', x: 50, z: -16, h: -3.11, name: 'BROTH & BRO', look: 3 }, // lumen
  { kind: 'scaffold', x: 184.6, z: 9.9, h: -1.383 }, // lumen
  { kind: 'billboard', x: 352, z: 0.5, h: 0, name: '24 HOURS OR LESS', look: 0 }, // lumen
  { kind: 'carwash', x: 529.5, z: 13.5, h: -0.09, name: 'WASH & RISK IT', look: 0 }, // lumen
  { kind: 'carwash', x: -21.5, z: 162, h: -1.57, name: 'SOAP OPERA', look: 3 }, // meridian
  { kind: 'ticket', x: -14.5, z: -149.5, h: -1.57, name: 'ASK NEXT DOOR', look: 2 }, // meridian
  { kind: 'billboard', x: 14.5, z: -79.5, h: 1.57, name: 'LEFT GLOVES', look: 0 }, // meridian
  { kind: 'scaffold', x: 19.2, z: 259.7, h: 1.694 }, // meridian
  { kind: 'warehouse', x: 59, z: 403.5, h: 1.92, name: 'RETURNS DEPT', look: 3 }, // meridian
  { kind: 'tank', x: -166, z: -243.5, h: -1.55, name: 'FULL-ISH', look: 0 }, // tanner
  { kind: 'noodle', x: -161.5, z: -129, h: -1.55, name: 'SLURP', look: 0 }, // tanner
  { kind: 'billboard', x: -155.5, z: 61, h: -1.59, name: 'JUST LOOKING', look: 2 }, // tanner
  // Candy Coast
  { kind: 'petrol', x: -243, z: 694, h: -2.2, name: 'LAST GAS', look: [0xe2ddd2, 0xb03a2c, 0x8c2f22] }, // cblvd
  { kind: 'cabin', x: -151.5, z: 766, h: -0.09, name: 'GONE FISHING', look: 3 }, // cblvd
  { kind: 'greenhouse', x: -50, z: 771, h: -0.03, name: 'POT LUCK', look: 2 }, // cblvd
  { kind: 'noodle', x: 112.5, z: 773, h: -0.03, name: 'SOUP & RUN', look: 0 }, // cblvd
  { kind: 'greenhouse', x: 228, z: 774, h: 0.03, name: 'GLASS HALF FULL', look: 0 }, // cblvd
  { kind: 'garage', x: 504, z: 766, h: 0.16, name: 'BENT & SONS', look: 1 }, // cblvd
  { kind: 'carwash', x: 661, z: 708.5, h: 0.59, name: 'WET PAINT', look: 3 }, // cblvd
  { kind: 'greenhouse', x: 783.5, z: 561.5, h: 1.12, name: 'NO STONES PLEASE', look: 1 }, // cblvd
  { kind: 'carwash', x: 812.5, z: 463.5, h: 1.46, name: 'RINSE & HOPE', look: 1 }, // cblvd
  { kind: 'ticket', x: -109, z: 673.5, h: -0.01, name: 'NOT TODAY', look: 2 }, // clinen
  { kind: 'diner', x: 4.5, z: 676, h: 0, name: 'THE LAST FRY', look: 2 }, // clinen
  { kind: 'carwash', x: 183.5, z: 679, h: 0.01, name: 'SUDDEN SHINE', look: 1 }, // clinen
  { kind: 'cabin', x: 351, z: 675, h: -0.01, name: 'QUIET PLEASE', look: 1 }, // clinen
  { kind: 'greenhouse', x: 451.5, z: 671.5, h: 0.08, name: 'TOMATO TROUBLE', look: 3 }, // clinen
  { kind: 'garage', x: -148.5, z: 565, h: -3.07, name: 'IT WAS LIKE THAT', look: 2 }, // cmarz
  { kind: 'carwash', x: 206.5, z: 562, h: -0.18, name: 'SCRUB CLUB', look: 2 }, // cmarz
  { kind: 'diner', x: 39, z: 970, h: -0.5, name: 'GREASE & DESIST', look: 0 }, // cpierw
  { kind: 'cabin', x: 42, z: 858, h: 1.33, name: 'PLEASE DISTURB', look: 2 }, // cpierw
  { kind: 'tank', x: -349.5, z: 437.5, h: -0.53, name: 'DRIP & SON', look: 1 }, // csalt
  { kind: 'billboard', x: 503.5, z: 505, h: -1.69, name: 'CORNER STORE', look: 1 }, // ctaffy
  // along the ring road
  { kind: 'ticket', x: -501, z: 8.5, h: 1.65, name: 'NO CHANGE', look: 1 }, // ring-dockview
  { kind: 'billboard', x: 437, z: -334.5, h: 2.36, name: 'USED CANDLES', look: 3 }, // ring-eastbank
  { kind: 'noodle', x: 578.5, z: -27.5, h: -1.57, name: 'NO SPOONS', look: 1 }, // ring-eastbank
  { kind: 'billboard', x: -394, z: -331.5, h: 0.82, name: 'ALMOST OPEN', look: 1 }, // ring-north
  { kind: 'noodle', x: -60.5, z: -413.5, h: -0.1, name: 'LONG STORY', look: 1 }, // ring-north
  { kind: 'tank', x: 60, z: -411.5, h: 0.05, name: 'DO NOT LEAN', look: 2 }, // ring-skyline
  { kind: 'billboard', x: 135, z: -420.5, h: 0.1, name: 'ODD SOCKS', look: 2 }, // ring-skyline
  { kind: 'ticket', x: 449.5, z: 356.5, h: -2.43, name: 'LATE ENTRY', look: 3 }, // ring-south
  { kind: 'billboard', x: -500, z: 160, h: -1.52, name: 'BACK IN 5 MIN', look: 0 }, // ring-toll
  // Rustwater
  { kind: 'noodle', x: -753, z: 113, h: 0, name: 'CHOPSTICKY', look: 3 }, // bilge
  { kind: 'tank', x: -606, z: -196.5, h: 0.05, name: 'STILL WATER', look: 0 }, // coldstorage
  { kind: 'noodle', x: -571.5, z: -96, h: -1.52, name: 'SPILL IT', look: 1 }, // customs
  { kind: 'garage', x: -567, z: 85, h: 3.14, name: 'SOUNDS FINE', look: 1 }, // customs
  { kind: 'warehouse', x: -564, z: 331, h: -1.57, name: 'MISLAID & CO', look: 1 }, // customs
  { kind: 'billboard', x: -802, z: 14, h: 0.01, name: 'THINGS & MORE', look: 2 }, // demurrage
  { kind: 'noodle', x: -637, z: 423.5, h: 3.13, name: 'HOT BOWL', look: 1 }, // flashpoint
  { kind: 'billboard', x: -481.5, z: 666.5, h: 0, name: 'USED CANDLES', look: 1 }, // haddock
  { kind: 'warehouse', x: -384, z: 631, h: -3.03, name: 'SPARE SPARES', look: 0 }, // haddock
  { kind: 'billboard', x: -890.5, z: -61, h: -1.57, name: 'ONE OF EACH', look: 3 }, // longquay_n
  { kind: 'warehouse', x: -888, z: -161, h: -1.57, name: 'HEAVY STUFF', look: 0 }, // longquay_n
  { kind: 'warehouse', x: -888, z: 473, h: -1.57, name: 'BIG BOXES INC', look: 2 }, // longquay_s
  { kind: 'tank', x: -857, z: 613, h: 1.57, name: 'HIGH PRESSURE', look: 2 }, // longquay_s
  { kind: 'garage', x: -546, z: 577, h: -1.4, name: 'NO WARRANTY', look: 0 }, // slipway
  { kind: 'noodle', x: -686, z: -134.5, h: 1.57, name: 'EXTRA LONG', look: 2 }, // spreader
  { kind: 'garage', x: -684, z: 578, h: 1.57, name: 'LEFTOVER BOLTS', look: 3 }, // spreader_s
  // Redrock
  { kind: 'cabin', x: -439.5, z: -473.5, h: 1.53, name: 'KNOT MY PROBLEM', look: 2 }, // rk_arroyo
  { kind: 'diner', x: -684, z: -340.5, h: 1.7, name: 'EGG ON FACE', look: 1 }, // rk_canyon
  { kind: 'warehouse', x: -510.5, z: -600.5, h: -0.2, name: 'LOST IN POST', look: 3 }, // rk_canyon
  { kind: 'cabin', x: -238.5, z: -602.5, h: -2.79, name: 'CABIN FEVER', look: 0 }, // rk_canyon
  { kind: 'ticket', x: -75.5, z: -610, h: -0.1, name: 'NEXT WINDOW', look: 3 }, // rk_canyon
  { kind: 'petrol', x: 82, z: -641, h: 2.78, name: 'LAST GASP', look: [0xc4c0b4, 0x9c5140, 0x7a3322] }, // rk_canyon
  { kind: 'carwash', x: 227.5, z: -594.5, h: -2.91, name: 'DRIVE THROUGH', look: 2 }, // rk_canyon
  { kind: 'cabin', x: -693, z: -530, h: 2.11, name: 'NO VACANCY', look: 1 }, // rk_cliff
  { kind: 'noodle', x: -616.5, z: -777.5, h: -3.11, name: 'NO SPOONS', look: 0 }, // rk_cliff
  { kind: 'ticket', x: -453, z: -731.5, h: 2.74, name: 'WRONG QUEUE', look: 3 }, // rk_cliff
  { kind: 'tank', x: -361.5, z: -676, h: -0.22, name: 'TOP HEAVY', look: 3 }, // rk_cliff
  { kind: 'ticket', x: -222.5, z: -703.5, h: -2.98, name: 'ONE ADULT', look: 2 }, // rk_cliff
  { kind: 'noodle', x: -124, z: -722, h: -2.98, name: 'STEAMED UP', look: 3 }, // rk_cliff
  { kind: 'cabin', x: -21, z: -705.5, h: 0.08, name: 'SPLINTER INN', look: 2 }, // rk_cliff
  { kind: 'noodle', x: 221, z: -755.5, h: -3.13, name: 'NOODLE DOODLE', look: 0 }, // rk_cliff
  { kind: 'ticket', x: 322, z: -752, h: 3.08, name: 'SEAT TAKEN', look: 1 }, // rk_cliff
  { kind: 'ticket', x: 41, z: -500.5, h: 1.2, name: 'GATE MAYBE', look: 0 }, // rk_notch
  { kind: 'cabin', x: 465.5, z: -519, h: 0.46, name: 'OLD PLANK', look: 3 }, // rk_quarry
  { kind: 'ticket', x: 621.5, z: -567, h: -0.01, name: 'NO REFUNDS', look: 2 }, // rk_quarry
  // Reservoir hill
  { kind: 'greenhouse', x: 777, z: -353, h: 1.84, name: 'WILTED', look: 2 }, // hill-dam
  { kind: 'ticket', x: 811, z: 359, h: -1.95, name: 'TWO HALVES', look: 0 }, // hill-down
  { kind: 'cabin', x: 654, z: -146, h: -2.57, name: 'BAIT & WAIT', look: 0 }, // hill-switch
  { kind: 'ticket', x: 655.5, z: 34, h: -0.72, name: 'BACK ROW', look: 1 }, // hill-switch
  { kind: 'diner', x: 764.5, z: -30, h: 2.45, name: 'SECOND LUNCH', look: 0 }, // hill-switch
];
/** More places to try out, not on the map: ?houses in the address shows those with `test`, ?houses=all every one. */
export const LOTS: readonly HouseSpot[] = [];
