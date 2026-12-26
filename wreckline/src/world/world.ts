/**
 * WORLD: builds the map and answers questions about it (ground height, nearest lane, safe reset places, traffic lights).
 *
 *   const world = createWorld(g)                              // all at once (tests, dev pages)
 *   const world = await createWorldAsync(g, (p, what) => {})  // the same in short slices, so a loading bar can move. p = 0..1
 *   Release builds take the ready-made island from public/assets/map.bin (tools/bake-map.mjs, bake.ts) instead of building it.
 *   Geometry, colliders, lamps, props. Needs g.gfx, g.physics, g.props, g.assets (each optional in tests).
 *
 * Extra things beyond IWorld, for the owners of traffic, set pieces and effects:
 *   world.graph      LaneGraph (paths, junctions, turns)
 *   world.skyway     LaneGraph of raised and secret roads (not used by traffic)
 *   world.terrain    Terrain (normals, surface kinds)
 *   world.anchors    where set pieces stand: { id, pos, heading (falls that way), length, halfWidth }
 *   world.horizon    waterAt(x, z): height of the sea or a lake here, or null
 *   world.steam      street vents that should breathe steam
 *   world.stats      build time, triangles, colliders
 *
 * What is drawn: land chunks (terrain.ts, 3 levels), 160 m chunks of buildings and roads (small things only up close), and for
 * anything past FAR metres one silhouette mesh per 480 m tile: big walls with lit windows and neon, nothing else. The change is a fade.
 */
import * as THREE from 'three';
import type { Game, IWorld, SpawnPoint } from '../core/contracts';
import type { DistrictId, Lane, RoadInfo, V3 } from '../core/types';
import { Rng } from '../core/rng';
import { FAR_TILE, SIZE_AT, WorldBuilder, type FinishedChunk, type SetPieceAnchor } from './builder';
import { buildLaneGraph, type LaneGraph } from './lanes';
import { feed } from '../render/packs';
import { cutHook, cutUp, fineness, ranges, type Cut } from '../render/cut';
import { Press } from '../render/press';
import { letGo } from '../render/free';
import { Horizon } from './horizon';
import { Models } from './models';
import { ShopGlass } from './shopglass';
import { Studs } from '../render/studs';
import { countryEyes } from './eyes';
import { meadows } from './meadows';
import { Terrain } from './terrain';
import { openness, type Openness } from './openness';
import { headroom } from './headroom';
import { hillsides } from './hillside';
import { keepLots, makeLots } from './lots';
import { kerbside, type KerbPlace } from './districts/kerbside';
import { bendSigns } from './bends';
import { decodeSteps, hashSteps, roundColliders, type MapSource } from './bake';
import { DISTRICTS, joinGraphs, type DistrictModule } from './districts/index';
import { joinData, type DistrictData } from './districts/data';
import { beyond, edgeLand, edgeOut } from './districts/edge';

/** What each 160 m chunk draws depends on how far away its edge is: everything, then ever bigger shapes only (builder.ts, SIZE_AT).
 *  The shadow map and the blurred mirror picture in wet roads make do with less. */
const LODS = [25, ...SIZE_AT], MIRROR = 180;
/**
 * Beyond FAR + FADE metres a whole 480 m tile is drawn as one silhouette, nearer than FAR in full. In between one turns into the other through the fine screen of holes with which the shader
 * lets one see through things (midnight.ts, uLens): first the houses grow out of nothing in front of their silhouette, the furthest ones first, then the silhouette goes.
 * Big cliffs are models with a coarse version (districts/redrock-walls.ts): those are always there.
 */
const FAR = 330, FADE = 55, CULL = 1400;
/** With a baked map, land and props are ready when everything within this distance is there. The rest follows at STREAM ms per frame. */
const NOW = 420, STREAM = 3;
interface Chunk { mesh: THREE.Mesh; /** Its squares (render/cut.ts). */ cut: Cut | null; /** Indices to draw at level 0 (all) .. 4 (only big shapes). */ n: number[]; box: THREE.Box3; far: boolean; /** Buildings: may show in wet roads. */ wall: boolean; lod: number; tile: Tile | null }
interface Tile { minX: number; minZ: number; sil: THREE.Mesh | null; near: boolean; /** Reach of the holes in metres while the tile changes, for its houses and for its silhouette. 0 = no holes. */ grow: number; go: number }
const REACH = [Math.log(290), Math.log(2100)] as const, clamp1 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

export interface BuiltMap { b: WorldBuilder; graph: LaneGraph; skyway: LaneGraph; terrain: Terrain; steam: V3[]; ms: number; /** Only in a baked map. */ sky?: Openness; /** Only in a map built here: where the things that go up stand beside the roads. */ kerb?: KerbPlace[] }
/** Fingerprint of the map sources, put in by vite.config.ts. A baked map with another fingerprint is ignored. */
declare const __MAP_HASH__: string | undefined;
const BAKED = import.meta.glob<string>('../../public/assets/map.bin', { query: '?url', import: 'default', eager: true });
/** Pure part: no renderer, no physics. Tests use this directly. */
export function buildMap(seed = 1203, districts: readonly DistrictModule[] = DISTRICTS): BuiltMap { const s = mapSteps(seed, districts); for (;;) { const r = s.next(); if (r.done) return r.value; } }
/** The same in slices. Yields progress 0..1. */
export function* mapSteps(seed = 1203, districts: readonly DistrictModule[] = DISTRICTS): Generator<number, BuiltMap> {
  let t0 = performance.now(), ms = 0; const lap = () => { ms += performance.now() - t0; }, go = () => { t0 = performance.now(); };
  const b = new WorldBuilder(), graph = buildLaneGraph(joinGraphs(districts.map((d) => d.graph()))), skyway = buildLaneGraph(joinGraphs(districts.flatMap((d) => (d.skyways ? [d.skyways()] : [])))), terrain = new Terrain([graph]), steam: V3[] = [];
  for (const { area: a } of districts) { b.bounds.minX = Math.min(b.bounds.minX, a.minX); b.bounds.maxX = Math.max(b.bounds.maxX, a.maxX); b.bounds.minZ = Math.min(b.bounds.minZ, a.minZ); b.bounds.maxZ = Math.max(b.bounds.maxZ, a.maxZ); }
  for (const d of districts) d.land?.(terrain); if (districts.some((d) => d.id === 'ring')) edgeLand(terrain); lap(); yield 0.05; go();
  for (const p of terrain.steps()) { lap(); yield 0.05 + p * 0.25; go(); } b.terrain = terrain; b.graph = graph;
  for (let i = 0; i < districts.length; i++) { steam.push(...districts[i].build(b, graph, new Rng(seed + i * 7919)).steam); lap(); yield 0.3 + (0.6 * (i + 1)) / districts.length; go(); }
  const whole = districts.length > 4; let kerb: KerbPlace[] | undefined; if (whole) keepLots(b); /* the lots of the houses that fall: from here on they are taken. Not before the districts build: then they would throw other dice and the city would move */
  if (districts.length > 1) bendSigns(b, graph, skyway); if (whole) { meadows(b, graph, skyway); hillsides(b, graph, skyway); makeLots(b); kerb = kerbside(b, graph, { ways: skyway, keep: sitesClear(districts) }); } /* needs the joined roads: a district alone ends in the middle of its streets */ clearLanes(b, graph); headroom(b); roundColliders(b.colliderDefs); b.bakeGround(); terrain.release(); lap(); return { b, graph, skyway, terrain, steam, ms, kerb };
}

/** Nothing new may stand in a crash site and 12 m round it, nor where its run-up starts: the medals are measured. */
export const sitesClear = (districts: readonly DistrictModule[]): { x: number; z: number; r: number }[] => districts.flatMap((d) => d.data?.sites ?? []).flatMap((s) => [{ x: s.focus.x, z: s.focus.z, r: s.radius + 12 }, { x: s.launch.x, z: s.launch.z, r: 14 }, { x: s.ring.x, z: s.ring.z, r: 14 }]);
/** Where roads of two districts overlap (arms leaving a junction side by side), a lamp post of one can stand in a lane of the other. Out it goes, with its light. */
function clearLanes(b: WorldBuilder, g: LaneGraph): void {
  const O = { x: 0, y: 0, z: 0 }, D = { x: 0, y: 0, z: 0 }; for (let i = b.props.length - 1; i >= 0; i--) {
    const p = b.props[i]; if (!/^(lamp|trafficlight|sign_|billboard)/.test(p.type)) continue; const n = g.nearestLane({ x: p.x, y: p.y, z: p.z }, 3, undefined, true); if (!n || n.dist > n.lane.width / 2) continue; g.laneAt(n.lane, n.s, { pos: O, dir: D }); if (Math.abs(O.y - p.y) > 2) continue;
    b.props.splice(i, 1); for (const l of p.lights ?? []) { const k = b.lamps.indexOf(l); if (k >= 0) b.lamps.splice(k, 1); }
  }
}

export class World implements IWorld {
  readonly id = 'world';
  readonly data: DistrictData;
  lanes!: Lane[]; roads!: RoadInfo[]; bounds!: { minX: number; maxX: number; minZ: number; maxZ: number };
  graph!: LaneGraph; skyway!: LaneGraph; terrain!: Terrain; anchors!: SetPieceAnchor[]; steam!: V3[]; spawns!: Record<string, SpawnPoint>;
  readonly root = new THREE.Group(); groundY!: (x: number, z: number) => number; models: Models | null = null; horizon!: Horizon; /** Shop windows that break. */ glass!: ShopGlass;
  readonly stats = { ms: 0, buildMs: 0, triangles: 0, chunks: 0, colliders: 0, props: 0, lamps: 0, models: 0, land: 0, /** 1 = came from map.bin */ baked: 0, /** Longest slice in ms. */ longest: 0 };
  /** Reflectors of country roads and dirt tracks. */ private eyes: Studs | null = null;
  private rest: Generator<number | Promise<void>>[] = []; private fresh = false; private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private chunks: Chunk[] = []; private tiles = new Map<number, Tile>(); private veil: THREE.ShaderMaterial | null = null;

  /** `now` = false: nothing happens until you run steps() to the end (createWorldAsync does). */
  constructor(private g: Partial<Game>, now = true, readonly districts: readonly DistrictModule[] = DISTRICTS, private packed: MapSource | null = null) { this.data = joinData(districts.map((d) => d.data)); if (now) for (const _ of this.steps()) void _; }
  /** Yields how far it is, 0..1, or a promise to wait for before going on: the next piece of the packed map is still on its way. */
  *steps(): Generator<number | Promise<void>> {
    const g = this.g, first = performance.now(); let t0 = first; const mark = () => { const t = performance.now(); this.stats.longest = Math.max(this.stats.longest, t - t0); }, go = () => { t0 = performance.now(); };
    let built: BuiltMap; if (this.packed) { const map = decodeSteps(this.packed); this.packed = null; this.stats.baked = 1; for (;;) { go(); const r = map.next(); mark(); if (r.done) { built = r.value; break; } yield typeof r.value === 'number' ? r.value * 0.4 : r.value; } } else { const map = mapSteps(1203, this.districts); for (;;) { go(); const r = map.next(); mark(); if (r.done) { built = r.value; break; } yield r.value * 0.55; } } go();
    const { b, graph, skyway, terrain, steam, ms } = built;
    this.graph = graph; this.skyway = skyway; this.terrain = terrain; this.lanes = graph.lanes; this.roads = graph.roads; this.bounds = b.bounds; this.anchors = b.anchors; this.steam = steam; this.spawns = b.spawns; this.groundY = b.groundY;
    this.horizon = new Horizon(g, terrain, b.waters);
    if (g.physics) { for (const n of terrain.colliderSteps(g.physics)) { this.stats.colliders = n; mark(); yield 0.6; go(); } let k = 0; for (const n of b.colliderSteps(g.physics)) { k = n; mark(); yield 0.65; go(); } this.stats.colliders += k; }
    const home = b.spawns.start?.pos ?? { x: 0, y: 0, z: 0 }; if (g.props) for (const _ of b.propSteps(g as Game)) { mark(); yield 0.68; go(); }
    if (g.props) (g.houses as { unfold?(b: WorldBuilder): void } | undefined)?.unfold?.(b); // houses that fall: into the same table, before the lamps are lit
    this.glass = new ShopGlass(g, b.panes, b.lamps, b.looks); if (g.props) (g.props as { glass?: ShopGlass }).glass = this.glass;
    const triangles = b.triangles;
    if (g.gfx) {
      const gfx = g.gfx; if (gfx.renderer) { cutHook(gfx.renderer as THREE.WebGLRenderer); this.press = new Press(gfx.renderer as THREE.WebGLRenderer); } this.root.name = 'world'; gfx.scene.add(this.root); this.root.add(terrain.root); this.fresh = true;
      // nearest things first; with a baked map land and props beyond NOW metres come in while you are already driving (update). The buildings and roads all come now, one chunk after the other as the file brings them: a rest that waits would keep the packed map in memory
      const props = (g.props as { stream?(at: V3): Generator<number> } | undefined)?.stream?.(home), jobs: Generator<number | Promise<void>>[] = [this.geometry(b), terrain.meshSteps(gfx, home)]; if (props) jobs.push(props); let k = 0;
      for (const job of jobs) { k++; for (;;) { const r = job.next(); mark(); if (r.done) break; if (typeof r.value !== 'number') { yield r.value; go(); continue; } if (this.stats.baked && r.value > NOW) { if (job !== props) this.rest.push(job); break; } yield 0.7 + k * 0.07; go(); } go(); }
      this.press?.done(); this.press = null; if (b.models.length) { this.models = new Models(g as Game, b.models); this.root.add(this.models.root); mark(); yield 0.92; go(); }
      this.root.userData.tri = (m: THREE.Mesh) => { const c = this.chunks.find((q) => q.mesh === m); return c ? c.n[c.lod] : m.geometry.drawRange.count === Infinity ? m.geometry.index!.count : m.geometry.drawRange.count; }; gfx.setLamps(b.lamps, this.bounds, this.groundY); (gfx as unknown as { setSky?(o?: Openness): void }).setSky?.(built.sky ?? this.open); mark(); yield 0.96; go(); this.horizon.build(b.lamps); if (gfx.scene && skyway.lanes.some((l) => l.road.startsWith('wild-'))) this.eyes = new Studs(null, gfx.scene as THREE.Scene, countryEyes(graph, this.groundY)); mark(); yield 0.98; go();
    }
    if (!this.rest.length) b.release(); mark(); Object.assign(this.stats, { buildMs: ms, ms: performance.now() - first, triangles, props: b.props.length, lamps: b.lamps.length, models: b.models.length, land: terrain.stats.chunks }); if (this.stats.baked) b.colliderDefs.length = b.props.length = 0; /* they stand in the physics and in the props now; b itself stays, for its ground heights */ yield 1;
  }
  /** Unpacks and adds buildings and roads. */
  private open: Openness | undefined;
  private *geometry(b: WorldBuilder): Generator<number | Promise<void>> {
    if (!b.baked) { const all: FinishedChunk[] = []; for (const c of b.finishSteps()) { const whole = new THREE.BufferGeometry(); whole.setAttribute('position', c.geometry.attributes.position); whole.setIndex(new THREE.BufferAttribute(c.geometry.index!.array.slice(), 1)); all.push({ ...c, geometry: whole }); /* add() sorts the list of triangles anew, openness wants the big ones first */ this.add(c); yield 0; } this.open = openness(all, b.bounds, b.groundY, (x, z) => this.terrain.groundY(x, z)); /* two seconds more, but the same light as with a baked map */ return; }
    const { parts, read, triangles } = b.baked; for (let k = 0; k < parts.length; k++) { this.add(yield* read(k)); yield 0; } b.baked = { triangles, parts: [], *read() { throw new Error('the city has been handed over'); } }; // and with the way to read it goes the packed map
  }
  /** Presses the pieces of the city and sends them to the graphics chip as they come (render/press.ts). null = no graphics here (tests). */ private press: Press | null = null;
  private add(c: FinishedChunk): void {
    const gfx = this.g.gfx!, m = new THREE.Mesh(c.geometry, gfx.material(c.variant)); m.name = `${c.variant}${c.far ? '-far' : ''}`; m.matrixAutoUpdate = false; m.updateMatrix(); this.root.add(m);
    const sil = c.tile !== null, base = m.material as THREE.ShaderMaterial; if (c.variant === 'world' && !this.veil && base.uniforms?.uLens) { this.veil = new THREE.ShaderMaterial({ name: base.name, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader, defines: base.defines, side: base.side, uniforms: { ...base.uniforms, uSee: { value: new THREE.Vector4(1, 1, 1, 0) }, uLens: { value: new THREE.Vector2(0, 0) }, uLid: { value: new THREE.Vector4(0, 0, 0, 0) } } }); this.veil.userData = base.userData; base.userData.twins = [this.veil]; /* gfx.ts warms it up as well */ } /* the same program with holes of its own */ const tile = c.tile ? this.tile(c.tile[0], c.tile[1]) : c.far ? null : this.tile(Math.floor(c.center.x / FAR_TILE), Math.floor(c.center.z / FAR_TILE)); if (sil && tile) { tile.sil = m; m.onBeforeRender = () => this.holes(tile.go); }
    else { const n = [c.fullCount, c.massCount, ...c.lods], cut = c.far ? null : cutUp(c.geometry, n), q: Chunk = { mesh: m, cut, n, box: c.geometry.boundingBox!, far: c.far, wall: c.variant === 'world', lod: 0, tile }; this.chunks.push(q); this.stats.chunks++; if (cut) m.onBeforeRender = (r, _s, cam, geo) => { if (tile?.grow) this.holes(tile.grow); ranges(r, cam, geo, cut, cam === gfx.camera ? cut.lod : cam.layers.mask & 8 ? 4 : cut.dim); }; }
    if (c.variant === 'world' && !sil) { if (!c.far) gfx.castShadow(m); gfx.reflect(m); }
    // Pressed to less than half and sent at once, so the page never holds more than one piece of the city. A piece that cannot be pressed goes the ordinary way, and most of our copy goes when it is first drawn.
    // Nothing reads the corners again but the camera of the crash sites, and it asks the graphics chip (modes/crash/veil.ts). After a lost context the page starts over anyway
    const G = c.geometry; if (!G.boundingSphere) G.computeBoundingSphere(); const small = this.press?.shape(G); if (small) { m.geometry = small; return; } if (this.press) console.warn('a piece of the city could not be pressed'); letGo(G, ['position', 'index']); /* the veil has to read these here */
  }
  /** What is still coming in, 0 = the whole map is there. */
  get pending(): number { return this.rest.length; }
  /** Sets how far the holes of the thing drawn next reach. */
  private holes(reach: number): void { const v = this.veil; if (!v || !reach) return; (v.uniforms.uLens.value as THREE.Vector2).y = reach; v.uniformsNeedUpdate = true; }
  private tile(tx: number, tz: number): Tile { const k = (tx + 64) * 128 + tz + 64; let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = { minX: tx * FAR_TILE, minZ: tz * FAR_TILE, sil: null, near: true, grow: 0, go: 0 })); return t; }
  fixedUpdate(dt: number): void { this.graph.tick(dt); this.horizon.fixedUpdate(dt); this.glass.fixedUpdate(dt); this.fence(dt); }
  /** Seconds until somebody who left the map is put back, 0 = nobody did. */ private lost = 0;
  /** The cliffs at the end of the map keep cars in. Who gets over them all the same is told so, and stands on the nearest road a moment later, looking inward. */
  private fence(dt: number): void {
    const g = this.g, v = g.vehicles?.player; if (!v || !g.playing || v.wrecked) { this.lost = 0; return; } const p = v.pos;
    if (!this.lost) { if (!beyond(p.x, p.z)) return; g.ui?.callout?.('END OF THE MAP', 'Even we stopped here.', 'cool'); this.lost = Math.max(Math.abs(p.x), Math.abs(p.z)) > 1105 ? 0.3 : 1.3; return; }
    if ((this.lost -= dt) > 0) return; this.lost = 0; if (edgeOut(p.x, p.z) < 0) return;
    if (g.modes?.view.mode !== 'roam') { const r = (g as unknown as { respawn?: { back(repair?: boolean): void } }).respawn; if (r) { r.back(false); return; } }
    const r = this.graph.resetPoint(p, Math.atan2(p.x, p.z)); g.vehicles!.place(v, r.pos, r.heading, 12, false); g.camera?.cut?.(); if (g.gfx?.post) g.gfx.post.fade = 0.55;
  }
  update(dt = 0): void {
    const view = this.g.gfx?.camera, cam = view?.position, fr = this.frustum; if (!view || !cam) return; view.updateMatrixWorld(); fr.setFromProjectionMatrix(this.pv.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
    if (this.rest.length) { const t = performance.now(); while (this.rest.length && performance.now() - t < STREAM) if (this.rest[0].next().done) this.rest.shift(); }
    for (const t of this.tiles.values()) { const d = Math.hypot(Math.max(t.minX - cam.x, 0, cam.x - t.minX - FAR_TILE), Math.max(t.minZ - cam.z, 0, cam.z - t.minZ - FAR_TILE)), u = this.veil ? (FAR + FADE - d) / FADE : d < FAR + (t.near ? 30 : 0) ? 1 : 0, a = clamp1(u / 0.6), z = clamp1((u - 0.45) / 0.55); t.near = u > 0; t.grow = u > 0 && a < 1 ? Math.exp(REACH[1] + (REACH[0] - REACH[1]) * a) : 0; t.go = z > 0 && z < 1 ? Math.exp(REACH[0] + (REACH[1] - REACH[0]) * z) : 0;
      if (t.sil) { t.sil.visible = z < 1 && d < CULL; if (this.veil) t.sil.material = t.go ? this.veil : this.g.gfx!.material('world'); } }
    const near = this.g.gfx!.detail ?? 1; // slower phones: fine detail ends sooner
    for (const c of this.chunks) {
      c.mesh.visible = !c.tile || c.tile.near; if (c.far || !c.mesh.visible) continue; if (this.veil && c.wall) c.mesh.material = c.tile?.grow ? this.veil : this.g.gfx!.material('world'); const b = c.box, dx = Math.max(b.min.x - cam.x, 0, cam.x - b.max.x), dz = Math.max(b.min.z - cam.z, 0, cam.z - b.max.z), dy = Math.max(0, cam.y - b.max.y), d = Math.sqrt(dx * dx + dz * dz), e = Math.sqrt(d * d + dy * dy) * near; // a road seen from a crane is as far away as one down the street
      let l = 0; while (l < LODS.length && e > LODS[l]) l++; if (l < c.lod && e > LODS[l] - 10) l++; c.lod = l;
      if (c.cut) fineness(c.cut, cam, LODS, near, 3); if (c.wall) { if (d < MIRROR && c.n[4]) c.mesh.layers.enable(3); else c.mesh.layers.disable(3); }
    }
    this.terrain.update(cam, this.fresh, fr); this.fresh = false; this.models?.update(cam, fr); this.eyes?.update(view); this.horizon.update(dt);
  }
  reset(): void { this.graph.time = 0; }

  spawn(name: string): SpawnPoint { const s = this.spawns[name] ?? this.spawns.start; return { pos: { ...s.pos }, heading: s.heading }; }
  /** The district whose area contains the point, otherwise the nearest one. */
  districtAt(x: number, z: number): DistrictId { let id: DistrictId = 'glasshouse', best = Infinity; for (const d of this.districts) { if (d.id === 'ring') continue; const a = d.area, k = Math.hypot(Math.max(a.minX - x, 0, x - a.maxX), Math.max(a.minZ - z, 0, z - a.maxZ)); if (k < best) { best = k; id = d.home ?? (d.id as DistrictId); } } return id; }
  nearestLane(p: V3, maxDist = 40): { lane: Lane; s: number; dist: number } | null { return this.graph.nearestLane(p, maxDist); }
  laneAt(lane: Lane, s: number, out: { pos: V3; dir: V3 }): void { this.graph.laneAt(lane, s, out); }
  resetPoint(p: V3, heading?: number): SpawnPoint {
    // on a raised road (or in a mine below) you go back onto that road, but never right at the broken end
    if (Math.abs(p.y - this.groundY(p.x, p.z)) > 4) { const n = this.skyway.nearestLane(p, 40); if (n) { const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; this.skyway.laneAt(n.lane, Math.max(6, Math.min(n.s, n.lane.len - 75)), o); if (Math.abs(o.pos.y - p.y) < 6) return { pos: o.pos, heading: Math.atan2(-o.dir.x, -o.dir.z) }; } }
    return this.graph.resetPoint(p, heading);
  }
  signal(group: number, phase: number): 'go' | 'slow' | 'stop' { return this.graph.signal(group, phase); }
}

export const createWorld = (g: Game): World => new World(g);
const breathe = (): Promise<void> => new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); });
/** The baked island if there is one and it was made from exactly these sources. In development only with ?baked in the address (sources change all the time). ?live = never. */
async function packedMap(): Promise<MapSource | null> {
  const url = Object.values(BAKED)[0], q = typeof location === 'undefined' ? '' : location.search, want = typeof __MAP_HASH__ === 'string' ? __MAP_HASH__ : ''; if (!url || q.includes('live') || (import.meta.env?.DEV && !q.includes('baked'))) return null;
  try { const f = feed(url); let h: string | null = null; for (const s = hashSteps(f); ;) { const r = s.next(); if (r.done) { h = r.value; break; } await r.value; } if (h && (h === want || q.includes('baked'))) return f; console.warn(`map.bin does not fit these sources (${h}, want ${want}): building the island live`); } catch (e) { if (!import.meta.env?.DEV) throw e; /* the connection broke: building the island on a phone would only make it worse */ console.warn('map.bin: ' + (e as Error).message); } return null;
}
/** Builds the world without freezing the page: gives the browser a turn after about 25 ms of work, and a frame now and then. */
export async function createWorldAsync(g: Partial<Game>, onProgress: (p: number, what: string) => void = () => {}): Promise<World> {
  const w = new World(g, false, DISTRICTS, await packedMap()); let t0 = performance.now(), shown = t0;
  for (const p of w.steps()) { if (typeof p !== 'number') { await p; continue; } const t = performance.now(); if (t - t0 < 25) continue; onProgress(p, p < 0.17 ? 'Land' : p < 0.55 ? 'Streets' : p < 0.7 ? 'Concrete' : 'Lights'); if (t - shown > 60 && typeof requestAnimationFrame === 'function' && !document.hidden) { await new Promise((f) => requestAnimationFrame(f)); shown = performance.now(); } await breathe(); t0 = performance.now(); }
  return w;
}
