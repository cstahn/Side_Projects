/** Honest empty versions of modules that arrive in later milestones, so the game runs without them. */
import type { IPowerups, IRivals, ITasks } from './core/contracts';
export const noRivals = (): IRivals => ({ id: 'rivals', list: [], spawnGrid() {}, clear() {} });
export const noPowerups = (): IPowerups => ({ id: 'powerups', defs: {}, held: () => null, active: () => null, give() {}, use: () => false });
export const noTasks = (): ITasks => ({ id: 'tasks', current: null, offer() {}, cancel() {}, enabled: false });
import type { IAudio } from './core/contracts';
export const noAudio = (): IAudio => ({ id: 'audio', unlock() {}, play() {}, setMusic() {}, setMusicEnergy() {}, setEngine() {}, setOthers() {}, setListener() {}, setTimeScale() {}, duck() {}, ready: false });
