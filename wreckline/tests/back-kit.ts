/** Shared by the tests about coming back to the road (race-wreck, race-far). */
/** Metres from the car to where the wheel goes over for the next corner on the way, 999 = none in sight. */
export const toCorner = (R: any): number => { const w = R.way, b = R.bends; return w?.at && b.from >= 0 ? Math.max(0, (b as any).a.at - w.at.s) : 999; };
