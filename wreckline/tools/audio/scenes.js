// Scenes for render.mjs: each one runs the real sound engine through an OfflineAudioContext, 60 updates a second, faster than real time.
import { createAudio } from '/src/audio/audio.ts';
import { Gearbox, CAR_VOICE } from '/src/audio/gearbox.ts';
import { DEFS } from '/src/vehicle/defs.ts';
import { Events } from '/src/core/events.ts';
import { SOUNDS } from '/src/audio/sounds.ts';
const RATE = 48000, O = { x: 0, y: 0, z: 0 };

/** step(t, audio, g, log) is called every 1/60 s. */
async function run(seconds, step, { music = 0.7, sfx = 0.9, track = 'none', auto = false } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), g = { events: new Events(), settings: { v: { music, sfx, quality: 'high' } }, time: { now: 0, real: 0, scale: 1, frame: 0 }, playing: true, paused: false }, a = createAudio(g, { auto, offline: ctx }), log = { voices: 0, squash: 0 };
  while (!a.ready) await new Promise((r) => setTimeout(r, 30));
  if (track !== 'none') { const m = (await import('/src/audio/manifest.ts')).MUSIC[track]; await Promise.all(Object.values(m.stems).map((s) => a.parts.bank.load(s[0]))); a.setMusic(track); a.update(0, 0, 0); await new Promise((r) => setTimeout(r, 50)); }
  const n = Math.floor(seconds * 60);
  for (let i = 1; i < n; i++) ctx.suspend(i / 60).then(() => { g.time.real += 1 / 60; step(i / 60, a, g, log); a.update(g.time.scale / 60, 1 / 60, 0); log.voices = Math.max(log.voices, a.parts.voices.active); if (i > 200) log.squash = Math.min(log.squash, a.parts.squash()); ctx.resume(); });
  const b = await ctx.startRendering(); log.stats = { ...a.parts.voices.stats }; log.memory = a.parts.bank.memory; log.failed = a.parts.bank.failed; log.state = a.state;
  return { b, log };
}
/** A pretend car: full throttle to `boostAt`, boost, lift, brake. */
function driver(id) {
  const box = new Gearbox(), def = DEFS[id], h = def.handling, v = { def, input: { throttle: 0, brake: 0 }, fwdSpeed: 0, latSpeed: 0, speed: 0, grounded: 4, airTime: 0, drifting: false, boosting: false, wrecked: false }, voice = CAR_VOICE[id];
  return (t, a, o = {}) => { v.input.throttle = o.gas ?? 0; v.input.brake = o.brake ?? 0; v.boosting = !!o.boost; v.drifting = !!o.drift; const top = o.boost ? h.boostSpeed : h.topSpeed; v.fwdSpeed = Math.max(0, v.fwdSpeed + ((o.gas ?? 0) * (o.boost ? h.boostAccel : h.accel) * 1.5 * Math.max(0, 1 - v.fwdSpeed / top) - (o.brake ?? 0) * h.brake - 1) / 60); v.speed = v.fwdSpeed; v.latSpeed = o.drift ? 8 : 0; const s = box.update(v, voice, 1 / 60, o.wet ?? 0, 0); a.setEngine(s, voice); return s; };
}
const trace = [];
export const scenes = {
  drive: (id) => { const d = driver(id); trace.length = 0; return run(16, (t, a) => { const s = d(t, a, { gas: t > 1 && t < 12.2 ? 1 : 0, boost: t > 9 && t < 12, brake: t > 13.2 ? 1 : 0 }); trace.push([+t.toFixed(3), +s.rpm.toFixed(3), +s.load.toFixed(2), s.gear, +s.speed.toFixed(1)]); }).then((r) => { r.log.trace = trace.slice(); return r; }); },
  /** revs sweep slowly from idle to red line at constant load: shows holes or bumps between the loops */
  sweep: (voice, load = 1) => run(10, (t, a) => a.setEngine({ rpm: t / 10, load: +load, gear: 2, speed: 0, boost: 0, skid: 0, scrape: 0, air: false, wet: 0 }, voice)),
  beds: () => run(28, (t, a) => { const k = Math.floor(t / 4), S = { rpm: 0.5, load: 0, gear: 3, speed: 45, boost: 0, skid: 0, scrape: 0, air: false, wet: 0 }; if (k === 0) S.skid = 0.8; if (k === 1) { S.skid = 0.8; S.wet = 1; } if (k === 2) S.scrape = 0.8; if (k === 3) { S.boost = 1; S.load = 1; S.rpm = 0.8; S.speed = 75; } if (k === 4) S.speed = 80; a.setEngine(k < 5 ? S : null, 'rivet'); a.parts.engines.weather(k === 5 ? 1 : 0, k === 6 ? 1 : 0, 0); }),
  passby: () => { const c = { id: 7, pos: { x: 4, y: 0.5, z: -150 }, vel: { x: 0, y: 0, z: 50 }, rpm: 0.8, load: 1, big: false, voice: 'tuner' }, L = [c]; return run(6, (t, a) => { c.pos.z = -150 + 50 * t; a.setListener({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, O); a.setOthers(L); }); },
  music: (track, secs = 62) => run(+secs, (t, a) => a.setMusicEnergy(1), { track, sfx: 0 }),
  energy: (track) => run(40, (t, a) => a.setMusicEnergy(Math.floor(t / 10) / 3), { track, sfx: 0 }),
  slowmo: (track) => { const d = driver('rivet'); return run(9, (t, a, g) => { g.time.scale = t > 3 && t < 6 ? 0.25 : 1; a.setTimeScale(g.time.scale); a.setMusicEnergy(0.8); d(t, a, { gas: 1 }); if (Math.abs(t - 3) < 0.009) { a.play('whoosh_slow'); a.play('crash_big', { pos: { x: 2, y: 0, z: -5 } }); } if (Math.abs(t - 6) < 0.009) a.play('slowmo_out'); }, { track }); },
  /** v0.4: the beat of a chain, ten bangs 0.34 s apart, the way wiring.ts plays them, nothing else on */
  chain: () => run(7, (t, a, g) => { const i = Math.round((t - 1) / 0.34); a.setListener({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: -1 }, O); if (i >= 0 && i < 10 && Math.abs(t - 1 - i * 0.34) < 0.0084) g.events.emit('explosion', { pos: { x: i % 2 ? 7 : -7, y: 0, z: -20 - i * 5 }, radius: 7, power: 9, instigator: 1, size: 'M', kind: i % 2 ? 'car' : 'prop', chain: i + 1 }); }, { auto: true }),
  /** the worst case: a pile-up with everything on */
  mayhem: (track = 'race') => { const d = driver('rivet'), N = ['crash_big', 'crash_med', 'crash_small', 'glass', 'glass_big', 'explosion', 'explosion_big', 'collapse', 'pole', 'debris', 'wood', 'concrete', 'shockwave']; let s = 5; const R = () => ((s = (s * 48271) % 2147483647) / 2147483647); return run(12, (t, a) => { a.setMusicEnergy(1); d(t, a, { gas: 1, boost: t > 4 }); a.setListener({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: -1 }, O); if (t > 4 && t < 9 && R() < 0.75) a.play(N[Math.floor(R() * N.length)], { pos: { x: R() * 40 - 20, y: 0, z: R() * 40 - 30 }, vol: 0.8 + R() * 0.4 }); if (t > 5 && t < 5.02) a.play('chain_bank'); }, { track }); },
  /** ordinary driving in a race: is the engine under the music, are hits on top? */
  normal: (track = 'race') => { const d = driver('rivet'); return run(20, (t, a) => { a.setMusicEnergy(0.6); d(t, a, { gas: t % 7 < 6 ? 1 : 0, boost: t > 8 && t < 11, drift: t > 12 && t < 14 }); a.setListener({ x: 0, y: 2, z: 5 }, { x: 0, y: 0, z: -1 }, O); for (const [at, n, x, z] of [[4, 'wood', 1, 0], [4.4, 'sign_clang', -2, -2], [6, 'whoosh_near', 3, 2], [9, 'crash_med', 0, 0], [15, 'crash_big', 0, 0], [15.3, 'glass_big', 1, -1], [17, 'explosion', 10, -30]]) if (Math.abs(t - at) < 0.009) a.play(n, { pos: { x, y: 0, z } }); }, { track }); },
  /** every effect in turn, 2 s apart; the log says when each one starts */
  effects: () => { const names = Object.keys(SOUNDS), at = {}; return run(names.length * 1.5 + 4, (t, a) => { const i = Math.floor((t - 0.1) / 1.5); if (i >= 0 && i < names.length && at[names[i]] === undefined) { at[names[i]] = +t.toFixed(4); a.play(names[i], { pos: SOUNDS[names[i]].ui ? undefined : { x: 0, y: 0, z: -5 } }); } }).then((r) => { r.log.at = at; return r; }); },
};
window.__scene = async (name, ...args) => {
  const { b, log } = await scenes[name](...args), n = b.length, o = new Int16Array(n * 2), L = b.getChannelData(0), R = b.getChannelData(1); let peak = 0; for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { pcm: btoa(s), rate: RATE, peak, log };
};
window.__scenesReady = true;
