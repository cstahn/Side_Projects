/**
 * WHERE HOUSES STAND THAT FALL. One line per house: whoever wants one more adds a line here, nothing else.
 * x, z = middle of the lot, h = heading (the front looks along it: 0 = -z, like every prop). name, look and y may be left out: then the place decides (houses-kinds.ts), and the ground does.
 * The lot must be level within 0.9 m and free of everything for the footprint of the kind + 1 m; houses.ts puts the parts into the table of props while the city loads.
 */
import type { HouseKind } from './houses-kinds';
export interface HouseSpot { kind: HouseKind; x: number; z: number; h: number; /** On the sign, in capitals. */ name?: string; /** Wall, trim, sign as 0xrrggbb, or the number of a set of colours. */ look?: number | readonly [number, number, number]; y?: number; /** Stands for ?houses in the address. */ test?: true }
export const HOUSES: readonly HouseSpot[] = [];
/** Free places a script has found (docs/DESIGN-houses-v0.4.md, 27): level, clear of walls, lanes and crash sites. A car sent straight at the front of each: BEHIND A RAIL = it never got there (parapets of the ring road, fences, kerbs), so such a house has to turn, move or go. Nobody has looked at all of them. Not in the game yet: ?houses shows one of each kind, ?houses=all every one. */
export const LOTS: readonly HouseSpot[] = [
  // the first set, those that most races pass
  { kind: 'warehouse', x: 59, z: 403.5, h: 1.92 }, // meridian, 0.22 m of slope
  { kind: 'diner', x: 20, z: -254, h: 1.57 }, // meridian, 0.56 m of slope
  { kind: 'garage', x: 23, z: -405, h: 1.57 }, // meridian, 0.54 m of slope
  { kind: 'carwash', x: 529.5, z: 13.5, h: -0.09, test: true }, // lumen, 0.53 m of slope
  { kind: 'billboard', x: 352, z: 0.5, h: 0, test: true }, // lumen, 0.52 m of slope
  { kind: 'noodle', x: 443, z: -24.5, h: 3.05, test: true }, // lumen, 0.57 m of slope
  { kind: 'garage', x: 159, z: -238, h: -1.76 }, // beacon, 0.52 m of slope
  { kind: 'tank', x: -115, z: -254.5, h: 0.02 }, // gh_encore, 0.53 m of slope
  { kind: 'diner', x: 346, z: -212.5, h: -0.17 }, // gh_paperclip, 0.6 m of slope
  { kind: 'diner', x: -326.5, z: 360.5, h: -2.86 }, // gh_fountain, 0.23 m of slope
  { kind: 'warehouse', x: -460, z: 5.5, h: 1.65 }, // ring-dockview, 0.1 m of slope BEHIND A RAIL
  { kind: 'warehouse', x: -51, z: -415.5, h: -0.1 }, // ring-north, 0.2 m of slope
  { kind: 'garage', x: -392, z: -336.5, h: 0.79 }, // ring-north, 0.33 m of slope
  { kind: 'billboard', x: 135, z: -420.5, h: 0.1 }, // ring-skyline, 0.38 m of slope BEHIND A RAIL
  { kind: 'ticket', x: 247.5, z: -418.5, h: -0.11 }, // ring-skyline, 0.45 m of slope BEHIND A RAIL
  { kind: 'tank', x: 540.5, z: -57, h: -1.58 }, // ring-eastbank, 0.38 m of slope BEHIND A RAIL
  { kind: 'warehouse', x: 469.5, z: -367.5, h: 2.36 }, // ring-eastbank, 0.28 m of slope BEHIND A RAIL
  { kind: 'billboard', x: 467, z: 394.5, h: 0.67 }, // ring-south, 0.89 m of slope BEHIND A RAIL
  { kind: 'diner', x: -118.5, z: 431.5, h: -3.1 }, // ring-rush, 0.86 m of slope BEHIND A RAIL
  { kind: 'carwash', x: -458.5, z: 75.5, h: 1.57 }, // ring-toll, 0.13 m of slope BEHIND A RAIL
  { kind: 'garage', x: -441.5, z: 335.5, h: -0.99 }, // ring-toll, 0.37 m of slope
  { kind: 'diner', x: 764.5, z: -30, h: 2.45 }, // hill-switch, 0.12 m of slope
  { kind: 'cabin', x: 654, z: -146, h: -2.57 }, // hill-switch, 0.48 m of slope
  { kind: 'garage', x: 789, z: -322, h: 1.98 }, // hill-dam, 0.41 m of slope
  { kind: 'cabin', x: 673, z: -215.5, h: 1.23 }, // hill-flood, 0.55 m of slope
  { kind: 'greenhouse', x: 228, z: 774, h: 0.03, test: true }, // cblvd, 0.14 m of slope
  { kind: 'garage', x: -169, z: 674.5, h: -0.02 }, // clinen, 0.14 m of slope
  { kind: 'diner', x: 4.5, z: 676, h: 0, test: true }, // clinen, 0.14 m of slope
  { kind: 'carwash', x: 183.5, z: 679, h: 0.01 }, // clinen, 0.14 m of slope
  { kind: 'diner', x: 35, z: 541, h: -2.94 }, // cmarz, 0.26 m of slope
  { kind: 'carwash', x: 76, z: 689, h: 1.57 }, // cparade, 0.14 m of slope
  { kind: 'garage', x: 274.5, z: 694.5, h: -1.55 }, // csherbet, 0.14 m of slope
  { kind: 'warehouse', x: -888, z: -161, h: -1.57, test: true }, // longquay_n, 0 m of slope
  { kind: 'tank', x: -606, z: -196.5, h: 0.05, test: true }, // coldstorage, 0 m of slope
  { kind: 'warehouse', x: -684, z: -231.5, h: 1.57 }, // riverroad, 0.34 m of slope
  { kind: 'garage', x: -583.5, z: 11.5, h: -0.13, test: true }, // demurrage, 0 m of slope
  { kind: 'warehouse', x: -792, z: 12.5, h: 0.01 }, // demurrage, 0 m of slope BEHIND A RAIL
  { kind: 'warehouse', x: -564, z: 331, h: -1.57 }, // customs, 0 m of slope
  { kind: 'garage', x: -818, z: 322, h: 0 }, // ballastrow, 0 m of slope BEHIND A RAIL
  { kind: 'diner', x: -690.5, z: -389.5, h: 1.62 }, // rk_canyon, 0.37 m of slope
  { kind: 'diner', x: 416.5, z: -527.5, h: -1.09 }, // rk_canyon, 0.72 m of slope
  { kind: 'cabin', x: -66.5, z: -611, h: -0.13 }, // rk_canyon, 0.44 m of slope
  { kind: 'garage', x: -279.5, z: -591.5, h: -2.94 }, // rk_canyon, 0.37 m of slope
  { kind: 'carwash', x: 227.5, z: -594.5, h: -2.91 }, // rk_canyon, 0.5 m of slope
  { kind: 'cabin', x: 690, z: -580.5, h: -1.2, test: true }, // rk_cliff, 0.4 m of slope
  { kind: 'warehouse', x: -436.5, z: -513, h: 1.48 }, // rk_arroyo, 0.66 m of slope
  { kind: 'greenhouse', x: 58.5, z: -542, h: 1.2 }, // rk_notch, 0.85 m of slope
  { kind: 'tank', x: 523, z: -546, h: 0.36 }, // rk_quarry, 0.68 m of slope
  // the rest
  { kind: 'diner', x: -388, z: 53.5, h: 0.05 }, // lumen, 0.23 m of slope
  { kind: 'noodle', x: 266.5, z: -38.5, h: -3.11 }, // lumen, 0.33 m of slope
  { kind: 'garage', x: 263, z: -142.5, h: -3.13 }, // halogen, 0.55 m of slope
  { kind: 'ticket', x: -78.5, z: -73, h: 0.04, test: true }, // halogen, 0.88 m of slope
  { kind: 'warehouse', x: 392, z: -351.5, h: -1.94 }, // gh_fountain, 0.3 m of slope
  { kind: 'billboard', x: -431, z: -275, h: 1.08 }, // ring-dockview, 0.47 m of slope BEHIND A RAIL
  { kind: 'carwash', x: 469, z: 324.5, h: -2.29 }, // ring-hillcut, 0.16 m of slope BEHIND A RAIL
  { kind: 'noodle', x: 527, z: 226.5, h: -1.86 }, // ring-hillcut, 0.78 m of slope BEHIND A RAIL
  { kind: 'diner', x: 127, z: 427.5, h: -3.09 }, // ring-south, 0.45 m of slope
  { kind: 'tank', x: -349.5, z: 437.5, h: -0.53 }, // ring-rush, 0.04 m of slope
  { kind: 'garage', x: 600.5, z: -8, h: 0.79 }, // hill-hairpin, 0.76 m of slope
  { kind: 'ticket', x: 812, z: -128, h: 1.7 }, // hill-dam, 0.89 m of slope
  { kind: 'cabin', x: 787, z: 52, h: -1.2 }, // hill-down, 0.68 m of slope
  { kind: 'tank', x: 796.5, z: 396, h: -1.95 }, // hill-down, 0.82 m of slope
  { kind: 'diner', x: -111.5, z: 770, h: -0.04 }, // cblvd, 0.14 m of slope
  { kind: 'garage', x: 504, z: 766, h: 0.16 }, // cblvd, 0.14 m of slope
  { kind: 'diner', x: 664, z: 707, h: 0.62 }, // cblvd, 0.88 m of slope
  { kind: 'greenhouse', x: 783.5, z: 561.5, h: 1.12 }, // cblvd, 0.3 m of slope
  { kind: 'greenhouse', x: -310.5, z: 685, h: -0.83 }, // cblvd, 0.43 m of slope
  { kind: 'carwash', x: 206.5, z: 562, h: -0.18 }, // cmarz, 0.14 m of slope
  { kind: 'garage', x: -148.5, z: 565, h: -3.07 }, // cmarz, 0 m of slope
  { kind: 'diner', x: 399, z: 594, h: 0.04 }, // cmarz, 0.48 m of slope BEHIND A RAIL
  { kind: 'carwash', x: -245, z: 563.5, h: -0.8 }, // csalt, 0.14 m of slope
  { kind: 'billboard', x: -304.5, z: 495.5, h: -0.86 }, // csalt, 0.8 m of slope
  { kind: 'garage', x: -81, z: 704.5, h: -1.55 }, // cnougat, 0.14 m of slope
  { kind: 'warehouse', x: 500, z: 687, h: -1.5 }, // ctaffy, 0.14 m of slope
  { kind: 'billboard', x: 503.5, z: 505, h: -1.69 }, // ctaffy, 0.19 m of slope
  { kind: 'diner', x: 39, z: 970, h: -0.5 }, // cpierw, 0 m of slope
  { kind: 'carwash', x: 89.5, z: 910.5, h: -1.63 }, // cpiere, 0 m of slope
  { kind: 'warehouse', x: -888, z: 473, h: -1.57 }, // longquay_s, 0 m of slope
  { kind: 'tank', x: -857, z: 613, h: 1.57 }, // longquay_s, 0 m of slope
  { kind: 'billboard', x: -803, z: -191, h: 0.01 }, // coldstorage, 0 m of slope
  { kind: 'garage', x: -567, z: 85, h: 3.14 }, // bilge, 0 m of slope
  { kind: 'warehouse', x: -813, z: 80, h: 3.14 }, // bilge, 0 m of slope
  { kind: 'garage', x: -721, z: 15, h: -1.57 }, // spreader, 0 m of slope BEHIND A RAIL
  { kind: 'warehouse', x: -572, z: 156, h: -1.57 }, // customs, 0 m of slope BEHIND A RAIL
  { kind: 'tank', x: -575.5, z: -99.5, h: -1.52 }, // customs, 0 m of slope BEHIND A RAIL
  { kind: 'garage', x: -647, z: 323, h: 0 }, // ballastrow, 0 m of slope BEHIND A RAIL
  { kind: 'warehouse', x: -716, z: 396, h: -1.57 }, // spreader_s, 0 m of slope
  { kind: 'garage', x: -684, z: 578, h: 1.57 }, // spreader_s, 0 m of slope
  { kind: 'carwash', x: -429, z: 450, h: 0.43 }, // flashpoint, 0.35 m of slope
  { kind: 'warehouse', x: -757, z: 462, h: 0 }, // flashpoint, 0 m of slope
  { kind: 'garage', x: -546, z: 577, h: -1.4 }, // slipway, 0 m of slope
  { kind: 'warehouse', x: -723, z: 666, h: 0 }, // haddock, 0 m of slope
  { kind: 'garage', x: -547, z: 668, h: -0.01 }, // haddock, 0 m of slope
  { kind: 'garage', x: -379, z: 629, h: -3.03 }, // haddock, 0.45 m of slope
  { kind: 'warehouse', x: -510.5, z: -600.5, h: -0.2 }, // rk_canyon, 0.5 m of slope
  { kind: 'warehouse', x: -646.5, z: -538, h: 0.95 }, // rk_canyon, 0.44 m of slope
  { kind: 'garage', x: 266, z: -728, h: -0.04 }, // rk_cliff, 0.29 m of slope BEHIND A RAIL
  { kind: 'diner', x: -153.5, z: -687, h: 0.18 }, // rk_cliff, 0.33 m of slope BEHIND A RAIL
  { kind: 'warehouse', x: 19, z: -707, h: 0.11 }, // rk_cliff, 0.51 m of slope BEHIND A RAIL
  { kind: 'garage', x: -367, z: -674.5, h: -0.22 }, // rk_cliff, 0.88 m of slope
  { kind: 'diner', x: 468.5, z: -710.5, h: -0.13 }, // rk_cliff, 0.86 m of slope BEHIND A RAIL
  { kind: 'billboard', x: -532.5, z: -733.5, h: -0.32 }, // rk_cliff, 0.75 m of slope BEHIND A RAIL
  { kind: 'noodle', x: -719.5, z: -514, h: -1.03 }, // rk_cliff, 0.88 m of slope
  { kind: 'cabin', x: 746.5, z: -422, h: -1.23 }, // rk_cliff, 0.5 m of slope
];
