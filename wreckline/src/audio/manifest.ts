// TEMPORARY silent stand-in, overwritten by tools/audio/build.py
import type { FileId } from './files';
export type Slice = [file: FileId, start: number, length: number, rpm?: number];
export const PULSE = 0.05;
export const CLIPS: Record<string, Slice> = {};
export const LOOPS: Record<string, Slice> = {};
export const ENGINES: Record<string, Slice> = {};
export type StemId = 'drums' | 'bass' | 'chords' | 'lead';
export interface TrackInfo { bpm: number; bars: number; stems: Record<StemId, Slice> }
export const MUSIC: Record<string, TrackInfo> = {};
