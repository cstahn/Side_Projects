type Nums = ArrayLike<number>;
export interface Unlike { /** Share of the body, worst eye. */ outline: number; /** Share of the lamps, worst eye. */ lamps: number; /** Share of the lamps, all eyes together. */ lampsAll: number; /** Share of the glass, worst eye. */ glass: number; /** Dots of another colour, share of the body, worst eye. */ rest: number; mean: number }
export const KEPT: (kind: number, part: number) => boolean;
export const wrong: (d: Unlike) => string;
export const EYES: [number, number][];
export function look(P: Nums, N: Nums, C: Nums, M: Nums, I: Nums, turn: number, up: number, dist: number, ppm: number): { id: Int32Array; rgb: Uint8Array; W: number; H: number };
export function compare(P: Nums, N: Nums, C: Nums, M: Nums, A: Nums, B: Nums, dist?: number, ppm?: number): Unlike;
export function seen(P: Nums, N: Nums, C: Nums, M: Nums, I: Nums, dist?: number, ppm?: number): Uint32Array;
