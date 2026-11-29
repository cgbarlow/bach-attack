// PlayCanvas Renderer, lighting, sky, sea, and procedural level builder.
import {
  Application, Entity, Color, Vec3, Geometry, Mesh, MeshInstance, BoxGeometry,
  FILLMODE_NONE, RESOLUTION_AUTO, FOG_EXP2, SHADOW_PCF3, GAMMA_SRGB, TONEMAP_ACES2,
  calculateNormals,
} from 'playcanvas';
import { CAMERA } from '../contracts.js';
import { setApp, getDevice } from './device.js';
import { TEX, pbr } from './textures.js';
import { geo, mkMat, ent, addMesh, R2D } from './pcutil.js';
import { heightAt } from '../sim/world.js';

export function createScene(canvas) {
  const app = new Application(canvas, {
    graphicsDeviceOptions: { antialias: true, powerPreference: 'high-performance', alpha: false },
  });
  app.setCanvasFillMode(FILLMODE_NONE);
  app.setCanvasResolution(RESOLUTION_AUTO);
  app.autoRender = false;
  app.start();
  setApp(app);

  const scene = app.scene;
  scene.toneMapping = TONEMAP_ACES2;
  scene.gammaCorrection = GAMMA_SRGB;
  scene.exposure = 1.1;
  scene.ambientLight.set(0.42, 0.5, 0.62);
  scene.fog = FOG_EXP2;
  scene.fogColor.fromString('#a9c9e2');
  scene.fogDensity = 0.0016;

  const root = app.root;
  const camera = new Entity('camera');
  camera.addComponent('camera', {
    fov: CAMERA.fov,
    nearClip: 0.25,
    farClip: 600,
    clearColor: new Color(0.55, 0.78, 0.92),
  });
  root.addChild(camera);

  const sun = new Entity('sun');
  sun.addComponent('light', {
    type: 'directional',
    color: new Color(1, 0.96, 0.88),
    intensity: 2.1,
    castShadows: true,
    shadowResolution: 4096,
    shadowType: SHADOW_PCF3,
    shadowDistance: 140,
    shadowBias: 0.25,
    normalOffsetBias: 0.03,
    numCascades: 2,
    cascadeDistribution: 0.5,
  });
  sun.setLocalEulerAngles(52, 36, 0);
  root.addChild(sun);

  const skyFill = new Entity('skyFill');
  skyFill.addComponent('light', {
    type: 'directional',
    color: new Color(0.62, 0.82, 1.0),
    intensity: 0.45,
    castShadows: false,
  });
  skyFill.setLocalEulerAngles(-45, -140, 0);
  root.addChild(skyFill);

  function resize() {
    app.resizeCanvas(window.innerWidth, window.innerHeight);
  }
  addEventListener('resize', resize);
  resize();

  // ---- static coastal world (sea, beach, hills, clouds)
  const world = ent(root);
  const M = {
    grass: (() => { const t = TEX.grass(), p = pbr(t, { strength: 1.8, rough: [0.75, 1] }); return mkMat('#ffffff', { map: t, ...p }); })(),
    compost: (() => { const t = TEX.compost(), p = pbr(t, { strength: 3, rough: [0.8, 1] }); return mkMat('#ffffff', { map: t, ...p }); })(),
    deck: (() => { const t = TEX.planks(), p = pbr(t, { strength: 2.2, rough: [0.4, 0.85], invert: true }); return mkMat('#ffffff', { map: t, ...p }); })(),
    porch: (() => { const t = TEX.planks(), p = pbr(t, { strength: 2, rough: [0.45, 0.9], invert: true }); return mkMat('#e8d4b4', { map: t, ...p }); })(),
    step: mkMat('#b68c60', { roughness: 0.75 }),
    bach: (() => { const t = TEX.weatherboard('#efe5c4'), p = pbr(t, { strength: 2, rough: [0.55, 0.85] }); return mkMat('#ffffff', { map: t, ...p }); })(),
    bachblue: (() => { const t = TEX.weatherboard('#cfe2ec'), p = pbr(t, { strength: 2, rough: [0.55, 0.85] }); return mkMat('#ffffff', { map: t, ...p }); })(),
    bachyellow: (() => { const t = TEX.weatherboard('#f5df8a'), p = pbr(t, { strength: 2, rough: [0.55, 0.85] }); return mkMat('#ffffff', { map: t, ...p }); })(),
    garage: (() => { const t = TEX.brick(), p = pbr(t, { strength: 2.6, rough: [0.7, 0.98], invert: true }); return mkMat('#d8cfc2', { map: t, ...p }); })(),
    brick: (() => { const t = TEX.brick(), p = pbr(t, { strength: 2.8, rough: [0.7, 0.98], invert: true }); return mkMat('#ffffff', { map: t, ...p }); })(),
    hedge: (() => { const t = TEX.hedge(), p = pbr(t, { strength: 3.5, rough: [0.85, 1] }); return mkMat('#ffffff', { map: t, ...p }); })(),
    lowhedge: (() => { const t = TEX.hedge(), p = pbr(t, { strength: 3.5, rough: [0.85, 1] }); return mkMat('#bde09c', { map: t, ...p }); })(),
    fence: (() => { const t = TEX.palings(), p = pbr(t, { strength: 2.4, rough: [0.75, 0.98] }); return mkMat('#ffffff', { map: t, ...p }); })(),
    carportwall: (() => { const t = TEX.corrugated('#9eb4b0'), p = pbr(t, { strength: 3.5, rough: [0.35, 0.7], height: (x) => 0.5 + 0.5 * Math.sin(x * Math.PI * 32) }); return mkMat('#ffffff', { map: t, ...p, metalness: 0.55 }); })(),
    shed: (() => { const t = TEX.corrugated('#7a9486'), p = pbr(t, { strength: 3.5, rough: [0.35, 0.7], height: (x) => 0.5 + 0.5 * Math.sin(x * Math.PI * 32) }); return mkMat('#ffffff', { map: t, ...p, metalness: 0.55 }); })(),
    carportroof: (() => { const t = TEX.corrugated('#b8c6cc'), p = pbr(t, { strength: 3.5, rough: [0.3, 0.65], height: (x) => 0.5 + 0.5 * Math.sin(x * Math.PI * 32) }); return mkMat('#ffffff', { map: t, ...p, metalness: 0.65 }); })(),
    roofRed: (() => { const t = TEX.corrugated('#b85242'), p = pbr(t, { strength: 3.5, rough: [0.3, 0.65], height: (x) => 0.5 + 0.5 * Math.sin(x * Math.PI * 32) }); return mkMat('#ffffff', { map: t, ...p, metalness: 0.6 }); })(),
    wood: mkMat('#6d4c33', { roughness: 0.8 }),
    steel: mkMat('#cfd6dc', { metalness: 0.85, roughness: 0.28 }),
    white: mkMat('#f4f6f8', { roughness: 0.2, metalness: 0.1, clearcoat: 0.7 }),
    black: mkMat('#1c2024', { roughness: 0.8 }),
    glass: mkMat('#8fd4f2', { roughness: 0.05, metalness: 0.25, clearcoat: 1 }),
  };

  const farGrass = (rep) => mkMat('#d8e8c8', { map: TEX.grass(), repeat: [rep, rep], roughness: 0.9 });
  const hillMat = farGrass(30);
  for (const [x, z, r, h] of [[-130, 40, 60, 28], [-65, 250, 70, 34], [75, 260, 80, 40], [150, 40, 60, 26], [-170, -20, 70, 30], [180, -40, 50, 20]]) {
    addMesh(world, geo.sphere(1, 14), hillMat, x, -3, z, { sx: r, sy: h, sz: r, cast: false });
  }
  const waterMat = mkMat('#0e4a6e', { normalMap: TEX.waterNormals(), repeat: [26, 14], roughness: 0.12, metalness: 0.4, clearcoat: 1 });
  addMesh(world, geo.plane(1600, 700), waterMat, 0, -1.5, -410, { rx: -Math.PI / 2, cast: false });
  addMesh(world, geo.plane(1600, 60), mkMat('#fff4d8', { map: TEX.grass(), repeat: [200, 8], roughness: 1 }), 0, -1.2, -65, { rx: -Math.PI / 2, cast: false });

  const cloudMat = mkMat('#ffffff', { unlit: true });
  const clouds = ent(root);
  const cloudGeo = geo.sphere(1, 10);
  for (let i = 0; i < 10; i++) {
    const g = ent(clouds, -300 + i * 70, 85 + (i % 3) * 14, -160 - (i % 4) * 50);
    for (let k = 0; k < 7; k++) addMesh(g, cloudGeo, cloudMat, k * 8 - 24, (k % 2) * 5 + (k === 3 ? 6 : 0), (k % 3) * 4, { sx: 11 + (k % 3) * 3, sy: 7 + (k % 2) * 3, sz: 10, cast: false });
  }

  const crownG = mkMat('#7fbf5a', { roughness: 0.85 }), crownG2 = mkMat('#9ccf6a', { roughness: 0.85 }), crownR = mkMat('#ff2a3a', { roughness: 0.7, emissive: '#5a0008', emissiveIntensity: 0.4 });
  const trunkMat = mkMat('#7a6250', { map: TEX.dirt(), roughness: 1 }), flaxMat = mkMat('#3f6b2a', { roughness: 0.8, doubleSide: true });
  const laneMat = mkMat('#ffe14a', { unlit: true, transparent: true, opacity: 0.55, depthWrite: false });
  const chevGeo = geo.cone(0.35, 0.7, 3);
  const ringMat = mkMat('#43ff8a', { unlit: true, transparent: true, opacity: 0.55, depthWrite: false });
  const fridgeGlow = mkMat('#ffffff', { emissive: '#7fe3ff', emissiveIntensity: 1.6 });

  let level = null, lanes = null, ring = null, clothesline = null, current = null, fridgeDoor = null, fridgeLight = null, fridgeOpenT = 0;
  const DOOR_SIGNS = [[['GULLS', 'GO HOME'], '#ffffff', '#c22'], [['MIND', 'THE MOWER'], '#ffd21f', '#111'], [['NO', 'POSSUMS'], '#ffffff', '#1d4ea8'], [['BEWARE', 'OF THE', 'GULL'], '#ffd21f', '#111'], [['TRADES', 'ENTRANCE'], '#ffffff', '#333'], [['SHUT THE', 'GATE!'], '#ff5a3c', '#fff']];

  function buildLevel(L) {
    current = L;
    if (level) level.destroy();
    level = ent(root, 0, 0, 0);

    const add = (mesh, mat, x, y, z, o = {}) => addMesh(o.parent || level, mesh, mat, x, y, z, o);
    const sign = (lines, w, h, x, y, z, ry = 0, bg = '#ffd21f', fg = '#111') => {
      add(geo.plane(w, h), mkMat('#ffffff', { map: TEX.sign(lines, bg, fg), roughness: 0.6 }), x, y, z, { ry, cast: false });
    };

    for (const b of L.boxes) {
      if (b.kind === 'rail' || b.kind === 'fridge' || b.kind === 'prop') continue;
      add(worldBoxMesh(b), M[b.look] || M.bach, 0, 0, 0, { cast: b.kind !== 'ground' });
    }

    const railBoxes = L.boxes.filter((b) => b.kind === 'rail');
    for (const r of railBoxes) {
      const len = r.max[2] - r.min[2], cx = (r.min[0] + r.max[0]) / 2, cz = (r.min[2] + r.max[2]) / 2, y0 = r.min[1];
      add(geo.box(0.14, 0.08, len), M.wood, cx, y0 + 0.96, cz);
      add(geo.box(0.1, 0.06, len), M.wood, cx, y0 + 0.45, cz);
      const np = Math.max(2, Math.round(len / 2.2));
      for (let i = 0; i <= np; i++) add(geo.box(0.12, 1.0, 0.12), M.wood, cx, y0 + 0.5, r.min[2] + (i / np) * len);
    }

    for (const b of L.houses) {
      const hx = (b.min[0] + b.max[0]) / 2, hz = (b.min[2] + b.max[2]) / 2, hw = b.max[0] - b.min[0], hd = b.max[2] - b.min[2], hy = b.max[1];
      add(geo.cone(Math.max(hw, hd) * 0.72, 1.6, 4), M.roofRed, hx, hy + 0.8, hz, { ry: Math.PI / 4 });
      const nw = Math.max(2, Math.floor(hd / 4.2));
      for (let i = 0; i < nw; i++) {
        const wz = b.min[2] + (i + 0.5) * (hd / nw);
        for (const [wx, ry] of [[b.max[0] + 0.03, Math.PI / 2], [b.min[0] - 0.03, -Math.PI / 2]]) {
          add(geo.plane(1.3, 1.0), M.glass, wx, hy * 0.58, wz, { ry, cast: false });
        }
      }
      sign(['THE BACH', 'EST. 1969'], 1.9, 0.85, b.max[0] + 0.05, hy - 0.6, hz, Math.PI / 2, '#f7f3e8', '#1d4ea8');
    }

    L.doors.forEach((d, i) => {
      const z = L.arena.z0;
      add(geo.box(4.6, 3.6, 0.3), M.black, d.x, 1.8, z + 0.1);
      add(geo.box(4.2, 3.3, 0.25), M.steel, d.x, 1.65, z + 0.22);
      const ds = DOOR_SIGNS[i % DOOR_SIGNS.length];
      sign(ds[0], 1.7, 0.85, d.x, 3.45, z + 0.35, 0, ds[1], ds[2]);
    });
    for (const s of L.signs) sign(s.lines, 1.5, 1.5, s.x, s.y, s.z, s.ry || 0, s.bg || '#ffd21f', s.fg || '#111');

    // ---- objective: Bach Beer Fridge (hinged door + stocked interior) & Pie Warmer
    const F = L.fridge;
    const fridge = ent(level, F.x, 0, F.z);
    add(geo.box(2.3, 2.2, 0.2), M.white, 0, 1.1, 0.55, { parent: fridge });
    add(geo.box(0.18, 2.2, 1.1), M.white, -1.06, 1.1, -0.05, { parent: fridge });
    add(geo.box(0.18, 2.2, 1.1), M.white, 1.06, 1.1, -0.05, { parent: fridge });
    add(geo.box(2.3, 0.2, 1.1), M.white, 0, 2.1, -0.05, { parent: fridge });
    add(geo.box(2.3, 0.25, 1.1), M.white, 0, 0.125, -0.05, { parent: fridge });
    add(geo.plane(1.9, 1.7), mkMat('#cceeff', { emissive: '#6ad8ff', emissiveIntensity: 0.75, roughness: 0.3 }), 0, 1.1, 0.44, { parent: fridge, ry: Math.PI, cast: false });
    const canMat = mkMat('#ffffff', { map: TEX.canLabel(), roughness: 0.3, metalness: 0.5 });
    for (const sy of [0.6, 1.15, 1.65]) {
      add(geo.box(1.85, 0.04, 0.8), M.steel, 0, sy, 0.02, { parent: fridge, cast: false });
      for (let i = -3; i <= 3; i++) add(geo.cyl(0.07, 0.07, 0.22, 8), canMat, i * 0.24, sy + 0.13, -0.15, { parent: fridge, cast: false });
    }
    fridgeLight = new Entity('fridgeLight');
    fridgeLight.addComponent('light', { type: 'point', color: new Color(0.5, 0.9, 1), intensity: 0, range: 8 });
    fridgeLight.setLocalPosition(0, 1.2, -0.2);
    fridge.addChild(fridgeLight);

    fridgeDoor = ent(fridge, -1.15, 0, -0.6);
    add(geo.box(2.3, 2.16, 0.12), M.white, 1.15, 1.08, 0, { parent: fridgeDoor });
    add(geo.box(2.2, 0.03, 0.02), M.black, 1.15, 1.45, -0.07, { parent: fridgeDoor, cast: false });
    for (const y of [0.8, 1.8]) add(geo.box(0.08, 0.5, 0.08), M.steel, 2.1, y, -0.1, { parent: fridgeDoor });
    add(geo.plane(1.5, 0.75), mkMat('#ffffff', { map: TEX.sign(['BEERS', 'HANDS OFF'], '#ffffff', '#1d4ea8'), roughness: 0.5 }), 1.05, 1.85, -0.075, { parent: fridgeDoor, ry: Math.PI, cast: false });
    add(geo.box(2.0, 0.08, 0.05), fridgeGlow, 1.15, 0.18, -0.07, { parent: fridgeDoor, cast: false });
    ring = add(geo.torus(2.4, 0.07, 6, 36), ringMat, 0, 0.06, -0.3, { parent: fridge, rx: Math.PI / 2, cast: false });

    const warmer = ent(level, F.x + 2.1, 0, F.z);
    add(geo.box(1.2, 0.5, 1.0), M.steel, 0, 0.25, 0, { parent: warmer });
    add(geo.box(1.15, 0.55, 0.95), mkMat('#ffb36b', { emissive: '#ff7a1a', emissiveIntensity: 0.9, transparent: true, opacity: 0.55, roughness: 0.1 }), 0, 0.78, 0, { parent: warmer, cast: false });
    const pieMat = mkMat('#c98a3c', { roughness: 0.7 });
    for (let i = 0; i < 6; i++) add(geo.cyl(0.15, 0.13, 0.08, 10), pieMat, -0.35 + (i % 3) * 0.35, 0.6 + Math.floor(i / 3) * 0.24, 0, { parent: warmer, cast: false });
    const crateMat = mkMat('#c79a52', { roughness: 0.9 }), bottleMat = mkMat('#5a2d0c', { roughness: 0.25, metalness: 0.1 });
    for (const [dx, dz, n] of [[-2.4, 0.5, 2], [-2.6, -1, 1]]) for (let k = 0; k < n; k++) {
      add(geo.box(0.9, 0.45, 0.6), crateMat, F.x + dx, 0.23 + k * 0.46, F.z + dz);
      for (let i = 0; i < 6; i++) add(geo.cyl(0.05, 0.05, 0.22, 6), bottleMat, F.x + dx - 0.3 + (i % 3) * 0.3, 0.55 + k * 0.46, F.z + dz - 0.12 + Math.floor(i / 3) * 0.24, { cast: false });
    }

    const X = L.extras || {};
    if (X.ute) {
      const ute = ent(level, X.ute.x, 0, X.ute.z);
      const uteM = mkMat('#26547c', { metalness: 0.4, roughness: 0.4, clearcoat: 0.8 }), ty = M.black;
      add(geo.box(5.0, 0.65, 2.2), uteM, 0, 0.68, 0, { parent: ute });
      add(geo.box(1.9, 0.75, 2.0), uteM, -0.9, 1.35, 0, { parent: ute });
      add(geo.box(0.12, 0.55, 1.75), M.glass, -1.86, 1.38, 0, { parent: ute, cast: false });
      for (const [wx, wz] of [[-1.5, -1.05], [-1.5, 1.05], [1.5, -1.05], [1.5, 1.05]]) add(geo.cyl(0.42, 0.42, 0.28, 14), ty, wx, 0.42, wz, { parent: ute, rx: Math.PI / 2 });
    }
    clothesline = null;
    if (X.clothesline) {
      const cl = ent(level, X.clothesline.x, 0, X.clothesline.z);
      add(geo.cyl(0.06, 0.07, 2.6, 8), M.steel, 0, 1.3, 0, { parent: cl });
      const top = ent(cl, 0, 2.55, 0); clothesline = top;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add(geo.box(1.9, 0.04, 0.04), M.steel, Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95, { parent: top, ry: -a });
        if (i % 2 === 0) add(geo.box(0.45, 0.55, 0.03), mkMat(i ? '#ff6a3d' : '#3fb0e8', { roughness: 0.9 }), Math.cos(a) * 1.4, -0.32, Math.sin(a) * 1.4, { parent: top, ry: -a });
      }
    }
    if (X.chillybin) {
      const cb = ent(level, X.chillybin.x, 0, X.chillybin.z);
      add(geo.box(1.9, 0.7, 1.4), mkMat('#2475c8', { roughness: 0.4, clearcoat: 0.6 }), 0, 0.35, 0, { parent: cb });
      add(geo.box(1.96, 0.16, 1.46), M.white, 0, 0.78, 0, { parent: cb });
    }

    // ---- Pohutukawa trees & flax
    const A = L.arena;
    const tree = (x, z, s = 1, pohu = true) => {
      const g = ent(level, x, 0, z);
      g.setLocalScale(s, s, s);
      add(geo.cyl(0.28, 0.42, 2.6, 10), trunkMat, 0, 1.3, 0, { parent: g });
      for (const [cx, cy, cz, r, mat] of [[0, 3.6, 0, 1.6, crownG], [-1.1, 3.1, 0.6, 1.15, crownG2], [1.1, 3.2, -0.5, 1.2, crownG], [0.2, 4.1, 0.9, 1.0, crownG2]]) {
        add(geo.sphere(r, 10), mat, cx, cy, cz, { parent: g });
        if (pohu) for (let i = 0; i < 4; i++) add(geo.sphere(0.32, 8), crownR, cx + Math.cos(i * 1.7 + x) * r * 0.78, cy + 0.3 + (i % 2) * 0.25, cz + Math.sin(i * 1.7 + z) * r * 0.78, { parent: g, cast: false });
      }
    };
    const midZ = (A.z0 + A.z1) / 2;
    for (const [tx, tz, ts] of [[A.x0 - 4, A.z0 + 8, 1.25], [A.x0 - 5, midZ, 1.1], [A.x0 - 4, A.z1 - 6, 1.3], [A.x1 + 4, A.z0 + 10, 1.2], [A.x1 + 5, midZ + 4, 1.35], [A.x1 + 4, A.z1 - 5, 1.15], [(A.x0 + A.x1) / 2 - 7, A.z1 + 5, 1.1], [(A.x0 + A.x1) / 2 + 8, A.z1 + 6, 1.2]]) tree(tx, tz, ts, true);
    for (const [fx, fz] of L.flax || []) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; add(geo.box(0.08, 1.15, 0.02), flaxMat, fx + Math.cos(a) * 0.15, 0.5, fz + Math.sin(a) * 0.15, { ry: -a, rz: -0.45, cast: false }); }

    // ---- lane guide chevrons along ALL open routes from every entrance door
    lanes = ent(level);
    const seen = new Set();
    const allRoutes = L.routes || L.paths.map((pts, door) => ({ door, pts }));
    allRoutes.forEach((r) => {
      const pts = [L.doors[r.door], ...r.pts];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], key = `${a.x},${a.z}>${b.x},${b.z}`;
        if (seen.has(key)) continue; seen.add(key);
        const len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.floor(len / 2.2);
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
          add(chevGeo, laneMat, x, heightAt(x, z, 2, 0) + 0.06, z, { parent: lanes, rx: Math.PI / 2, ry: Math.atan2(b.x - a.x, b.z - a.z), sy: 1, sz: 0.15, cast: false });
        }
      }
    });

    // ---- surrounding farmland planes
    for (const [x0, x1, z0, z1] of [[-600, A.x0 - 2, A.z0 - 3, 600], [A.x1 + 2, 600, A.z0 - 3, 600], [A.x0 - 2, A.x1 + 2, A.z1 + 2, 600]]) {
      const fw = x1 - x0, fd = z1 - z0;
      add(geo.plane(fw, fd), farGrass(Math.max(fw, fd) / 4), (x0 + x1) / 2, -0.05, (z0 + z1) / 2, { rx: -Math.PI / 2, cast: false });
    }

    // ---- fit sun shadow frustum to map
    const cx = (A.x0 + A.x1) / 2, cz = (A.z0 + A.z1) / 2, ext = Math.max(A.x1 - A.x0, A.z1 - A.z0) * 0.75 + 20;
    sun.setLocalPosition(cx, 0, cz);
    sun.light.shadowDistance = Math.max(120, ext * 2);
  }

  let t = 0;
  function update(dt, S) {
    t += dt;
    if (S.layout !== current) buildLevel(S.layout);
    waterMat.normalMapOffset.set(t * 0.03, t * 0.02);
    waterMat.update();
    if (clothesline) clothesline.setLocalEulerAngles(0, (t * 0.45) * R2D, 0);
    clouds.getChildren().forEach((c, i) => {
      const p = c.getLocalPosition();
      p.x += dt * (1.2 + (i % 3) * 0.5);
      if (p.x > 360) p.x = -360;
      c.setLocalPosition(p);
    });
    const gold = S.rain && S.rain.active;
    const goldK = gold ? Math.min(1, S.rain.t / 0.5) * (S.rain.t > 5 ? Math.max(0, 1 - (S.rain.t - 5) / 0.7) : 1) : 0;
    scene.fogColor.set(0.66 + goldK * 0.34, 0.79 + goldK * 0.02, 0.89 - goldK * 0.47);
    scene.fogDensity = 0.0016 + goldK * 0.004;

    if (lanes) {
      lanes.enabled = S.phase === 'build';
      if (lanes.enabled) { laneMat.opacity = 0.35 + 0.25 * Math.sin(t * 4); laneMat.update(); }
    }
    const f = S.fridge / S.fridgeMax;
    ringMat.emissive.set(f < 0.5 ? 1 : 2 * (1 - f) + 0.26, f > 0.5 ? 1 : f * 2, 0.3 * f);
    ringMat.opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * (2 + (1 - f) * 10)));
    ringMat.update();
    if (ring) ring.setLocalScale(1 + 0.04 * Math.sin(t * 3), 1 + 0.04 * Math.sin(t * 3), 1);
    fridgeGlow.emissiveIntensity = 0.6 + 1.4 * f;
    fridgeGlow.update();

    if (fridgeOpenT > 0) fridgeOpenT = Math.max(0, fridgeOpenT - dt);
    if (fridgeDoor) {
      const ang = fridgeDoor.getLocalEulerAngles();
      const target = fridgeOpenT > 0 ? 88 : 0;
      const nextY = ang.y + (target - ang.y) * Math.min(1, dt * (fridgeOpenT > 0 ? 14 : 6));
      fridgeDoor.setLocalEulerAngles(0, nextY, 0);
      if (fridgeLight) fridgeLight.light.intensity = Math.max(0, nextY / 88) * 14;
    }
  }

  return { app, scene, camera, sun, update, resize, buildLevel, openFridge: () => { fridgeOpenT = 1.5; } };
}

function worldBoxMesh(b) {
  const sx = b.max[0] - b.min[0], sy = b.max[1] - b.min[1], sz = b.max[2] - b.min[2];
  const cx = (b.max[0] + b.min[0]) / 2, cy = (b.max[1] + b.min[1]) / 2, cz = (b.max[2] + b.min[2]) / 2;
  const g = new BoxGeometry({ halfExtents: new Vec3(sx / 2, sy / 2, sz / 2) });
  const pos = g.positions, norm = g.normals, uv = g.uvs;
  const scale = b.kind === 'ground' ? 0.22 : b.kind === 'deck' || b.kind === 'porch' ? 0.35 : 0.25;
  for (let i = 0, u = 0; i < pos.length; i += 3, u += 2) {
    pos[i] += cx; pos[i + 1] += cy; pos[i + 2] += cz;
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const nx = Math.abs(norm[i]), ny = Math.abs(norm[i + 1]);
    if (ny > 0.5) { uv[u] = x * scale; uv[u + 1] = z * scale; }
    else if (nx > 0.5) { uv[u] = z * scale; uv[u + 1] = y * scale; }
    else { uv[u] = x * scale; uv[u + 1] = y * scale; }
  }
  return Mesh.fromGeometry(getDevice(), g);
}
