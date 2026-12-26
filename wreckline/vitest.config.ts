import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vite.config';
/** Simulation tests drive for minutes of game time. On a busy computer five seconds are not enough, and a time-out says nothing about the game. */
export default defineConfig(async (env) => mergeConfig(typeof base === 'function' ? await base(env) : await base, { test: { testTimeout: 30_000 } }));
