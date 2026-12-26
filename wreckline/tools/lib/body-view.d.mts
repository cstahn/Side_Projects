type Nums = ArrayLike<number>;
export interface Unlike { /** Share of the body, worst eye. */ outline: number; /** Share of the lamps, worst eye. */ lamps: number; /** Share of the lamps, all eyes together. */ lampsAll: number; /** Wrong lamp dots, share of the body, worst eye. */ lampsBody: number; /** Share of the glass, worst eye. */ glass: number; /** Wrong glass dots, share of the body, worst eye. */ glassBody: number; /** Dots of another colour, share of the body, worst eye. */ rest: number; mean: number }
export const wrong: (d: Unlike, far?: boolean) => string;
export const MID: { dist: number; ppm: number }, FAR: { dist: number; ppm: number };
export const EYES: [number, number][];
export function look(P: Nums, N: Nums, C: Nums, M: Nums, I: Nums, turn: number, up: number, dist: number, ppm: number): { id: Int32Array; rgb: Uint8Array; W: number; H: number };
export function compare(P: Nums, N: Nums, C: Nums, M: Nums, A: Nums, B: Nums, dist?: number, ppm?: number): Unlike;
export function seen(P: Nums, N: Nums, C: Nums, M: Nums, I: Nums, dist?: number, ppm?: number, ways?: string[]): Uint32Array;
