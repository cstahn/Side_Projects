/* The photographer's hands: put into the running game by tools/store/screenshots.mjs as window.S, used by the lines in store/scenes.json. Built on window.__wl (src/debug/api.ts).
   Everything is seen from the player's car: ahead and to its right in metres. A picture is always the real game: real cars, real physics, real light. Only the camera is put down by hand. */
(() => {
  const W = window.__wl, g = W.g, me = () => g.vehicles.player, flat = (v) => { const l = Math.hypot(v.fwd.x, v.fwd.z) || 1; return { x: v.fwd.x / l, z: v.fwd.z / l }; };
  const at = (v, f, s) => { const a = flat(v); return { x: v.pos.x + a.x * f - a.z * s, z: v.pos.z + a.z * f + a.x * s }; };
  const S = (window.S = {
    g, me,
    /** Start an event (or free roam) and give it the light of a certain hour. */
    start(mode, event, hour, weather) { W.manual(true); W.seed(11); W.play(mode, event); if (hour !== undefined) W.hour(hour); if (weather) W.weather(weather); },
    /** The street as it is a minute after the rain: 0 = dry, 1 = under water. */ wet(k) { g.sky.w.wet = k; },
    /** Fast-forward without drawing until test(state) is true. Throws if it never is. */
    until(test, max = 60, every = 0.1) { for (let t = 0; t < max; t += every) { if (test(W.state())) return t; W.seconds(every, 'none'); } throw new Error('never happened: ' + test); },
    /** The player's car on a road: name of the road, how far along (0..1), direction (1 or -1), speed in m/s. */
    go(road, along = 0.5, way = 1, speed = 0) { const w = g.world, l = w.lanes.filter((k) => k.road === road && k.kind === 'road' && (way > 0) === k.forward).sort((a, b) => b.len - a.len)[0]; if (!l) throw new Error('no road ' + road); const q = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; w.laneAt(l, l.len * along, q); g.vehicles.place(me(), { x: q.pos.x, y: q.pos.y + 0.1, z: q.pos.z }, Math.atan2(-q.dir.x, -q.dir.z), speed, true); S.dir = { fwd: { x: q.dir.x, z: q.dir.z } }; g.camera.mode = 'chase'; g.camera.cut(); return q.pos; },
    /** Another car: metres ahead, metres to the right, degrees turned to the left, { kind: 'traffic' | 'rival', speed, paint, paint2 }. road: true = measured along the road of go(), not along the car (it may be sideways by now). */
    car(def, ahead, right = 0, turn = 0, o = {}) { const v = o.road ? { pos: me().pos, fwd: S.dir.fwd } : me(), p = at(v, ahead, right), a = flat(v); delete o.road; return g.vehicles.spawn(def, o.kind ?? 'traffic', { x: p.x, y: g.world.groundY(p.x, p.z) + 0.1, z: p.z }, Math.atan2(-a.x, -a.z) + (turn * Math.PI) / 180, o); },
    /** Puts a rival of the running race somewhere else: its car's id, metres ahead and to the right, speed m/s, degrees turned to the left. */
    bring(def, ahead, right, speed, turn = 0) { const v = g.vehicles.list.find((x) => x !== me() && x.kind === 'rival' && x.def.id === def && !x.wrecked); if (!v) return null; const p = at(me(), ahead, right), a = flat(me()); g.vehicles.place(v, { x: p.x, y: g.world.groundY(p.x, p.z) + 0.1, z: p.z }, Math.atan2(-a.x, -a.z) + (turn * Math.PI) / 180, speed, true); return v; },
    /** An empty road: every other car goes, and none comes for this picture. */
    alone() { for (const v of [...g.vehicles.list]) if (v !== me()) g.vehicles.despawn(v); },
    /** Takes away everything within so many metres of a place seen from the player's car (a lorry in front of the camera). */
    clear(ahead, right, r) { const p = at(me(), ahead, right); for (const v of [...g.vehicles.list]) if (v !== me() && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < r) g.vehicles.despawn(v); },
    /** The camera by hand: where it stands and what it looks at, both as (ahead, right, up) of a car. On a narrower picture (iPad) the angle opens, so that nothing at the sides is lost. */
    view(ahead, right, up, toAhead = 0, toRight = 0, toUp = 0.55, fov = 40, v = me()) { const a = at(v, ahead, right), b = at(v, toAhead, toRight), k = Math.max(1, 1.8 / (innerWidth / innerHeight)); W.cam(a.x, v.pos.y + up, a.z, b.x, v.pos.y + toUp, b.z, (Math.atan(Math.tan((fov * Math.PI) / 360) * k) * 360) / Math.PI); },
    /** The game's own camera again. */ chase() { W.chase(); },
    /** Moves the whole picture up by a share of its height, like the rising front of an old view camera: the game's own camera keeps the player's car low, where the words stand. Before the last step. */
    lift(k = 0.14) { const c = g.gfx.camera, w = innerWidth, h = innerHeight; if (k) c.setViewOffset(w, h, 0, h * k, w, h); else c.clearViewOffset(); c.updateProjectionMatrix(); },
    /** For pictures with the camera put down by hand: no interface, no arrows on the road, no light columns, no name tags. Call it after the last step. */
    bare() { let e = document.getElementById('stage-bare'); if (!e) { e = document.createElement('style'); e.id = 'stage-bare'; document.head.append(e); } e.textContent = '#ui,#ui *{visibility:hidden!important}'; g.gfx.scene.traverse((o) => { if (/^(columns|route-help|crash-marks|task-|pickups)/.test(o.name)) { o.visible = false; S.hid.push(o); } }); },
    hid: [], /** The interface and the marks on the road again. */ dressed() { document.getElementById('stage-bare')?.remove(); for (const o of S.hid.splice(0)) o.visible = true; },
    /** Where the sun (at night: the moon) stands: degrees to the right of where the car points, and degrees above the ground. Light on the side the camera sees makes the paint shine. */
    sun() { const d = g.gfx.uniforms.uSunDir.value, a = flat(me()); return [Math.round((Math.atan2(-d.x * a.z + d.z * a.x, d.x * a.x + d.z * a.z) * 180) / Math.PI), Math.round((Math.asin(d.y) * 180) / Math.PI)]; },
    /** Draw as many real pixels as the phone's screen has (the game itself stops at 2 per point). */
    sharp(on = true) { g.gfx.autoScale = false; g.gfx.scale = on ? Math.max(1, devicePixelRatio / 2) : 1; g.gfx.resize(); },
    /** Same moment, drawn a few times: reflections, exposure and smoothing come to rest. pan > 0: the camera then travels with the car for one picture, as the game's own camera does, so the road runs (1 = the game's blur of speed).
     *  Nothing is made see-through for the player's sake here (uSee). */
    rest(n = 6, pan = 0) {
      const free = g.camera.mode === 'free', c = g.gfx.camera, v = me().vel, draw = () => { if (free) g.gfx.uniforms.uSee.value.w = 0; g.gfx.render(1 / 60); }; for (let i = 0; i < n; i++) draw(); if (!pan || !free) return;
      const k = pan / 60, x = c.position.x, z = c.position.z; c.position.x -= v.x * k; c.position.z -= v.z * k; c.updateMatrixWorld(); g.gfx.pipe.cut = true; draw(); c.position.x = x; c.position.z = z; c.updateMatrixWorld(); g.gfx.pipe.cut = false; draw();
    },
    /** What is near, for finding a good moment: [car, kind, ahead, right, up, km/h]. */
    near(r = 60) { const v = me(), a = flat(v); return g.vehicles.list.filter((x) => x !== v).map((x) => { const dx = x.pos.x - v.pos.x, dz = x.pos.z - v.pos.z; return [x.def.id, x.kind + (x.wrecked ? '!' : ''), +(dx * a.x + dz * a.z).toFixed(1), +(-dx * a.z + dz * a.x).toFixed(1), +(x.pos.y - v.pos.y).toFixed(1), Math.round(x.speed * 3.6)]; }).filter((x) => Math.hypot(x[2], x[3]) < r).sort((p, q) => Math.abs(p[2]) - Math.abs(q[2])); },
  });
})();
