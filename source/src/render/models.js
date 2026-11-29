// Procedural character / trap models built from PlayCanvas primitives. Each builder returns a pc.Entity whose
// userData.parts holds the bits the view animates. Meshes and materials are shared between instances.
import { Vec3 } from 'playcanvas';
import { TEX } from './textures.js';
import { geo, geoTube, geoExtrude, mkMat, ent, addMesh, setEntityMat, R2D } from './pcutil.js';

const mats = new Map();
const M = (color, o = {}) => {
  const k = color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, mkMat(color, o));
  return mats.get(k);
};
const TM = (key, f) => { if (!mats.has(key)) mats.set(key, f()); return mats.get(key); };
const geos = new Map();
const G = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
const part = (parent, mesh, mat, x = 0, y = 0, z = 0, o = {}) => addMesh(parent, mesh, mat, x, y, z, o);
const pivot = (parent, x = 0, y = 0, z = 0) => ent(parent, x, y, z);

export function googly(parent, x, y, z, r, list, spread = 1) {
  for (const s of [-1, 1]) {
    const e = pivot(parent, s * x * spread, y, z);
    part(e, G('gw' + r, () => geo.sphere(r, 16)), M('#ffffff', { roughness: 0.2 }), 0, 0, 0, { cast: false });
    const pupil = part(e, G('gp' + r, () => geo.sphere(r * 0.55, 12)), M('#0a0a0a', { roughness: 0.15 }), 0, 0, -r * 0.62, { cast: false, sz: 0.5 });
    list.push({ pupil, r, ox: 0, oy: 0, vx: 0, vy: 0 });
  }
}

// ------------------------------------------------------------------ player: BAZZA, Defender of the Bach
export function makePlayer() {
  const root = ent(), body = pivot(root);
  const skin = M('#c98a62', { roughness: 0.6 });
  const tat = TM('tatSkin', () => mkMat('#ffffff', { map: TEX.tattooSkin(), roughness: 0.6 }));
  const singlet = M('#2b2b2d', { roughness: 0.95 }), khaki = M('#8a7a52', { roughness: 0.92 }), boot = M('#141414', { roughness: 0.42 });
  const leather = M('#5a3a1e', { roughness: 0.7 }), brass = M('#c8a040', { metalness: 0.9, roughness: 0.3 }), hair = M('#3d2a18', { roughness: 1 });
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = pivot(body, s * 0.15, 0.92, 0);
    part(hip, G('bzThigh', () => geo.cyl(0.1, 0.085, 0.3, 12)), skin, 0, -0.17, 0);
    part(hip, G('bzKnee', () => geo.sphere(0.085, 12)), skin, 0, -0.33, -0.01);
    part(hip, G('bzBoot', () => geo.cyl(0.105, 0.095, 0.5, 12)), boot, 0, -0.62, 0);
    part(hip, G('bzBootRim', () => geo.torus(0.104, 0.018, 8, 16)), boot, 0, -0.37, 0, { rx: Math.PI / 2, cast: false });
    part(hip, G('bzSole', () => geo.box(0.22, 0.09, 0.36)), M('#0a0a0a', { roughness: 0.6 }), 0, -0.88, -0.05);
    part(hip, G('bzToe', () => geo.sphere(0.11, 10)), boot, 0, -0.84, -0.17, { sy: 0.55 });
    legs.push(hip);
  }
  part(body, G('bzStub', () => geo.cyl(0.27, 0.3, 0.24, 16)), khaki, 0, 0.93, 0);
  for (const s of [-1, 1]) part(body, G('bzStubLeg', () => geo.cyl(0.12, 0.135, 0.12, 12)), khaki, s * 0.15, 0.78, 0);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; part(body, G('bzFray', () => geo.cone(0.018, 0.05, 4)), khaki, Math.cos(a) * 0.13 + (i < 7 ? 0.15 : -0.15), 0.71, Math.sin(a) * 0.13, { rx: Math.PI, cast: false }); }
  part(body, G('bzBelt', () => geo.cyl(0.305, 0.305, 0.07, 16)), leather, 0, 1.06, 0);
  part(body, G('bzBuckle', () => geo.box(0.1, 0.07, 0.03)), brass, 0, 1.06, -0.31);
  for (const [x, z, ry] of [[-0.24, -0.16, 0.6], [0.25, -0.12, -0.6], [-0.27, 0.12, 2.2]]) part(body, G('bzPouch', () => geo.box(0.13, 0.15, 0.08)), leather, x, 0.98, z, { ry });

  const torso = pivot(body, 0, 1.05, 0);
  const belly = pivot(torso, 0, 0.12, -0.02);
  part(belly, G('bzGut', () => geo.sphere(0.29, 16)), singlet, 0, 0.02, -0.03, { sy: 0.85, sz: 0.9 });
  part(torso, G('bzChest', () => geo.cyl(0.34, 0.28, 0.42, 16)), singlet, 0, 0.36, 0, { sz: 0.78 });
  part(torso, G('bzPecs', () => geo.sphere(0.3, 16)), singlet, 0, 0.44, -0.04, { sy: 0.6, sz: 0.75 });
  part(torso, G('bzShoulders', () => geo.sphere(0.31, 16)), skin, 0, 0.55, 0.02, { sy: 0.38, sz: 0.62 });
  part(torso, G('bzChur', () => geo.plane(0.24, 0.12)), TM('churLbl', () => mkMat('#ffffff', { map: TEX.label('CHUR!', '#2b2b2d', '#e8e2d0'), roughness: 0.95 })), 0.06, 0.4, -0.235, { ry: Math.PI, cast: false });
  part(torso, G('bzCord', () => geo.torus(0.15, 0.006, 4, 16)), M('#2a1a10'), 0, 0.6, -0.12, { rx: 1.2, rz: Math.PI, cast: false });
  part(torso, G('bzPounamu', () => geo.capsule(0.025, 0.05)), M('#2f8a4a', { roughness: 0.15, clearcoat: 1 }), 0, 0.44, -0.27, { cast: false });

  const neck = pivot(torso, 0, 0.62, 0);
  part(neck, G('bzNeck', () => geo.cyl(0.09, 0.11, 0.14, 12)), skin, 0, 0.04, 0);
  const head = pivot(neck, 0, 0.24, 0);
  part(head, G('bzHead', () => geo.sphere(0.17, 18)), skin, 0, 0, 0, { sy: 1.12, sz: 1.05 });
  part(head, G('bzNose', () => geo.sphere(0.045, 10)), M('#d4805a', { roughness: 0.5 }), 0, -0.01, -0.175, { sy: 1.2 });
  for (const s of [-1, 1]) part(head, G('bzCheek', () => geo.sphere(0.05, 8)), M('#d8846a', { roughness: 0.6 }), s * 0.08, -0.035, -0.135, { cast: false });
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = pivot(head, s * 0.062, 0.035, -0.148);
    part(e, G('bzEyeW', () => geo.sphere(0.027, 10)), M('#f6f1e6', { roughness: 0.2 }), 0, 0, 0, { cast: false });
    const pupil = part(e, G('bzIris', () => geo.sphere(0.016, 8)), M('#4a3018', { roughness: 0.2 }), 0, 0, -0.018, { cast: false, sz: 0.5 });
    part(e, G('bzBrow', () => geo.box(0.07, 0.016, 0.02)), hair, 0, 0.04, -0.01, { rz: s * -0.18, cast: false });
    eyes.push({ pupil, r: 0.03, ox: 0, oy: 0, vx: 0, vy: 0 });
  }
  part(head, G('bzBeard', () => geo.sphere(0.15, 14)), hair, 0, -0.1, -0.06, { sy: 0.9, sz: 0.95 });
  part(head, G('bzChin', () => geo.sphere(0.1, 12)), hair, 0, -0.2, -0.08, { sy: 1.1 });
  part(head, G('bzMo', () => geo.capsule(0.025, 0.1)), hair, 0, -0.055, -0.16, { rz: Math.PI / 2, cast: false });
  part(head, G('bzGrin', () => geo.box(0.08, 0.022, 0.02)), M('#fff6e0', { roughness: 0.3 }), 0, -0.085, -0.168, { cast: false });
  for (const s of [-1, 1]) part(head, G('bzEar', () => geo.sphere(0.035, 8)), skin, s * 0.165, 0, 0, { sx: 0.5 });
  const mullet = pivot(head, 0, 0.02, 0.06);
  part(mullet, G('bzHairBack', () => geo.capsule(0.15, 0.22)), hair, 0, -0.12, 0.06, { rx: 0.2 });
  for (const s of [-1, 1]) part(mullet, G('bzHairSide', () => geo.capsule(0.06, 0.2)), hair, s * 0.15, -0.1, -0.02, { rz: s * 0.25 });
  for (let i = 0; i < 5; i++) part(mullet, G('bzLock', () => geo.cone(0.045, 0.16, 6)), hair, -0.12 + i * 0.06, -0.33, 0.12 + Math.sin(i) * 0.03, { rx: Math.PI + 0.3, rz: (i - 2) * 0.12, cast: false });

  const felt = M('#9a7448', { roughness: 0.95 });
  part(head, G('bzCrown', () => geo.cyl(0.15, 0.18, 0.14, 16)), felt, 0, 0.18, 0);
  part(head, G('bzCrownDent', () => geo.sphere(0.15, 14)), felt, 0, 0.24, 0, { sy: 0.28 });
  part(head, G('bzBand', () => geo.cyl(0.182, 0.182, 0.03, 16)), M('#4a3018'), 0, 0.125, 0, { cast: false });
  part(head, G('bzBrim', () => geo.cyl(0.36, 0.37, 0.018, 20)), felt, 0, 0.11, 0);
  const corks = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2, c = pivot(head, Math.cos(a) * 0.33, 0.1, Math.sin(a) * 0.33);
    part(c, G('bzString', () => geo.cyl(0.003, 0.003, 0.09, 4)), M('#3a2a18'), 0, -0.045, 0, { cast: false });
    part(c, G('bzCork', () => geo.cyl(0.018, 0.022, 0.06, 8)), M('#b88a52', { roughness: 0.95 }), 0, -0.12, 0, { cast: false });
    corks.push(c);
  }
  const gum = part(head, G('bzGum', () => geo.sphere(0.08, 12)), M('#ff7ac8', { roughness: 0.3, transparent: true, opacity: 0.9 }), 0, -0.09, -0.2, { cast: false });
  gum.setLocalScale(0.01, 0.01, 0.01);

  const armR = pivot(torso, 0.34, 0.5, 0), armL = pivot(torso, -0.34, 0.5, 0);
  for (const a of [armR, armL]) {
    part(a, G('bzDelt', () => geo.sphere(0.1, 12)), skin, 0, -0.02, 0);
    part(a, G('bzUpper', () => geo.cyl(0.085, 0.07, 0.3, 12)), tat, 0, -0.17, 0);
    part(a, G('bzBicep', () => geo.sphere(0.075, 10)), tat, 0, -0.14, -0.04, { sy: 1.4 });
    part(a, G('bzFore', () => geo.cyl(0.07, 0.055, 0.28, 12)), tat, 0, -0.44, 0);
    part(a, G('bzFist', () => geo.sphere(0.065, 10)), skin, 0, -0.6, 0, { sy: 0.85 });
  }

  const gun = pivot(torso, 0.14, 0.3, -0.4);
  const fizz = pivot(gun);
  part(fizz, G('fcTank', () => geo.cyl(0.13, 0.13, 0.42, 16)), TM('fcGlass', () => mkMat('#fff2a0', { roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1 })), 0, 0.03, 0.05, { rx: Math.PI / 2 });
  part(fizz, G('fcFizz', () => geo.cyl(0.115, 0.115, 0.38, 14)), M('#f2d51a', { roughness: 0.2, emissive: '#5a4a00', emissiveIntensity: 0.6 }), 0, 0, 0.05, { rx: Math.PI / 2, cast: false });
  for (const z of [-0.17, 0.27]) part(fizz, G('fcCap', () => geo.cyl(0.14, 0.14, 0.05, 16)), brass, 0, 0.03, z, { rx: Math.PI / 2 });
  part(fizz, G('fcBadge', () => geo.circle(0.075, 16)), TM('lpBadge', () => mkMat('#ffffff', { map: TEX.lpLabel(), roughness: 0.5 })), 0.135, 0.03, 0.05, { ry: Math.PI / 2, cast: false });
  part(fizz, G('fcBarrel', () => geo.cyl(0.05, 0.06, 0.4, 12)), M('#8a8f94', { metalness: 0.9, roughness: 0.3 }), 0, -0.04, -0.33, { rx: Math.PI / 2 });
  part(fizz, G('fcNozzle', () => geo.cyl(0.075, 0.045, 0.1, 12)), brass, 0, -0.04, -0.56, { rx: Math.PI / 2 });
  for (const [x, z] of [[0.09, -0.22], [-0.02, 0.32]]) {
    const gg = pivot(fizz, x, 0.16, z);
    part(gg, G('fcGauge', () => geo.cyl(0.04, 0.04, 0.025, 12)), brass, 0, 0, 0);
    part(gg, G('fcFace', () => geo.circle(0.032, 12)), M('#f6f1e6'), 0, 0.014, 0, { rx: -Math.PI / 2, cast: false });
    part(gg, G('fcNeedle', () => geo.box(0.004, 0.002, 0.026)), M('#d8302a'), 0, 0.016, -0.006, { ry: 0.6, cast: false });
  }
  part(fizz, G('fcGrip', () => geo.box(0.05, 0.14, 0.06)), leather, 0, -0.14, 0.12, { rx: 0.25 });
  part(fizz, G('fcHose', () => geo.torus(0.16, 0.014, 6, 14)), M('#222222'), 0, -0.14, 0.2, { ry: Math.PI / 2, cast: false });

  const pie = pivot(gun);
  part(pie, G('tube', () => geo.cyl(0.14, 0.16, 0.7, 12)), M('#59606a', { metalness: 0.6, roughness: 0.35 }), 0, 0, 0, { rx: Math.PI / 2 });
  part(pie, G('pieTop', () => geo.cyl(0.15, 0.13, 0.07, 12)), M('#d2903d'), 0, 0.17, 0.05);
  part(pie, G('muzz', () => geo.torus(0.15, 0.03, 6, 12)), M('#d8302a'), 0, 0, -0.36);
  pie.enabled = false;

  const blower = pivot(body, 0.36, 0.92, 0.05);
  part(blower, G('bwBody', () => geo.box(0.2, 0.26, 0.3)), TM('breeza', () => mkMat('#ffffff', { map: TEX.breeza(), roughness: 0.45, clearcoat: 0.6 })), 0, 0, 0);
  part(blower, G('bwFan', () => geo.cyl(0.11, 0.11, 0.05, 12)), M('#e8641a', { roughness: 0.45, clearcoat: 0.6 }), 0.11, 0, 0.02, { rz: Math.PI / 2 });
  part(blower, G('bwGrill', () => geo.circle(0.09, 12)), M('#2a2a2a', { metalness: 0.6 }), 0.14, 0, 0.02, { ry: Math.PI / 2, cast: false });
  part(blower, G('bwHandle', () => geo.torus(0.08, 0.018, 6, 10)), M('#e8641a'), 0, 0.16, 0);
  part(blower, G('bwTube', () => geo.cyl(0.045, 0.055, 0.55, 10)), M('#3a3a3a', { roughness: 0.6 }), 0.02, -0.04, -0.4, { rx: Math.PI / 2 - 0.25 });
  part(blower, G('bwTape', () => geo.cyl(0.057, 0.057, 0.06, 10)), M('#b8b8b8', { roughness: 0.4 }), 0.02, -0.08, -0.3, { rx: Math.PI / 2 - 0.25, cast: false });

  root.userData = { parts: { body, legs, torso, belly, neck, head, gun, fizz, pie, armR, armL, blower, eyes, mullet, gum, corks } };
  return root;
}

// ------------------------------------------------------------------ SEAGULL BANDIT
export function makeGull() {
  const root = ent(), body = pivot(root);
  const white = M('#f2f1ec', { roughness: 0.95 }), grey = M('#a3abb2', { roughness: 0.92 }), dark = M('#5a6168', { roughness: 0.9 }), orange = M('#f08a24', { roughness: 0.6 }), yellow = M('#f6c02a', { roughness: 0.5 });
  const legs = [];
  for (const s of [-1, 1]) {
    const l = pivot(body, s * 0.11, 0.4, 0.02);
    part(l, G('sgLeg', () => geo.cyl(0.025, 0.02, 0.4, 6)), orange, 0, -0.2, 0);
    for (const a of [-0.5, 0, 0.5]) part(l, G('sgToe', () => geo.box(0.025, 0.018, 0.12)), orange, Math.sin(a) * 0.05, -0.4, -0.05, { ry: a });
    legs.push(l);
  }
  part(body, G('sgBody', () => geo.sphere(0.3, 16)), white, 0, 0.62, 0, { sz: 1.4, sy: 0.92 });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39, h = (i % 7) / 7;
    part(body, G('sgTuft', () => geo.cone(0.045, 0.13, 5)), i % 3 ? white : M('#e2e2dc', { roughness: 1 }), Math.cos(a) * 0.24 * (1 - h * 0.3), 0.5 + h * 0.42, -0.22 + Math.sin(a) * 0.12, { rx: -1.2 - h, rz: Math.cos(a) * 0.8, cast: false });
  }
  part(body, G('sgTail', () => geo.cone(0.16, 0.36, 7)), grey, 0, 0.66, 0.46, { rx: 1.95 });
  part(body, G('sgTailTip', () => geo.cone(0.1, 0.16, 6)), M('#1a1a1a'), 0, 0.71, 0.62, { rx: 1.95, cast: false });
  const head = pivot(body, 0, 0.98, -0.3);
  part(head, G('sgHead', () => geo.sphere(0.17, 16)), white, 0, 0, 0, { sz: 1.1 });
  for (let i = 0; i < 6; i++) part(head, G('sgCrest', () => geo.cone(0.03, 0.1, 4)), white, -0.06 + i * 0.025, 0.15, 0.03, { rx: 0.4 + (i % 2) * 0.3, rz: (i - 2.5) * 0.25, cast: false });
  part(head, G('sgBeakU', () => geo.cone(0.06, 0.26, 8)), yellow, 0, -0.01, -0.24, { rx: -Math.PI / 2 - 0.12 });
  part(head, G('sgBeakHook', () => geo.sphere(0.03, 8)), M('#e8a020'), 0, -0.04, -0.36, { cast: false });
  part(head, G('sgBeakL', () => geo.cone(0.045, 0.2, 8)), yellow, 0, -0.06, -0.21, { rx: -Math.PI / 2 + 0.2 });
  part(head, G('sgSpot', () => geo.sphere(0.018, 6)), M('#d8202a'), 0, -0.075, -0.29, { cast: false });
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = pivot(head, s * 0.09, 0.045, -0.1);
    part(e, G('sgEyeW', () => geo.sphere(0.042, 12)), M('#fbf6d8', { roughness: 0.2 }), 0, 0, 0, { cast: false });
    const pupil = part(e, G('sgIris', () => geo.sphere(0.026, 8)), M('#d8c22a', { roughness: 0.2 }), 0, 0, -0.03, { cast: false, sz: 0.5 });
    part(pupil, G('sgPupil', () => geo.sphere(0.012, 6)), M('#0a0a0a'), 0, 0, -0.012, { cast: false });
    part(e, G('sgBrow', () => geo.box(0.09, 0.02, 0.03)), dark, 0, 0.05, -0.02, { rz: s * -0.45, cast: false });
    eyes.push({ pupil, r: 0.04, ox: 0, oy: 0, vx: 0, vy: 0 });
  }
  const mono = pivot(head, -0.09, 0.045, -0.15);
  part(mono, G('sgCap', () => geo.cyl(0.058, 0.062, 0.018, 16)), M('#1d3f8a', { metalness: 0.8, roughness: 0.3 }), 0, 0, 0, { rx: Math.PI / 2 });
  part(mono, G('sgCapLens', () => geo.circle(0.044, 14)), TM('monoGlass', () => mkMat('#e8f4ff', { roughness: 0.02, transparent: true, opacity: 0.35, clearcoat: 1 })), 0, 0, -0.011, { ry: Math.PI, cast: false });
  const wings = [];
  for (const s of [-1, 1]) {
    const w = pivot(body, s * 0.25, 0.72, 0);
    part(w, G('sgWing', () => geo.box(0.52, 0.04, 0.46)), grey, s * 0.25, 0, 0);
    part(w, G('sgWing2', () => geo.box(0.4, 0.035, 0.34)), M('#b8bec4', { roughness: 0.9 }), s * 0.2, 0.025, -0.04, { cast: false });
    part(w, G('sgWingTip', () => geo.box(0.2, 0.03, 0.3)), M('#1d1d1d'), s * 0.56, -0.005, 0.08, { cast: false });
    wings.push(w);
  }
  const can = pivot(body, 0.12, 0.6, -0.36);
  part(can, G('sgCan', () => geo.cyl(0.07, 0.07, 0.24, 12)), TM('canLbl', () => mkMat('#ffffff', { map: TEX.canLabel(), roughness: 0.25, metalness: 0.6, clearcoat: 1 })), 0, 0, 0, { rz: 0.25 });
  part(can, G('sgCanTop', () => geo.cyl(0.066, 0.07, 0.02, 12)), M('#c8ccd0', { metalness: 0.9, roughness: 0.25 }), -0.03, 0.12, 0, { rz: 0.25, cast: false });
  root.userData = { parts: { body, legs, head, wings, chip: can, eyes } };
  return root;
}

// ------------------------------------------------------------------ POSSUM BURGLAR
export function makePossum() {
  const root = ent(), body = pivot(root);
  const fur = M('#6e6258', { roughness: 1 }), furL = M('#b0a496', { roughness: 1 }), furD = M('#2e2824', { roughness: 1 }), pink = M('#e7a0a8', { roughness: 0.6 });
  const leather = M('#4a301a', { roughness: 0.75 }), green = M('#2f7a3e', { roughness: 0.9 });
  const legs = [];
  for (const s of [-1, 1]) {
    const l = pivot(body, s * 0.18, 0.32, 0);
    part(l, G('pbLeg', () => geo.cyl(0.08, 0.065, 0.3, 10)), fur, 0, -0.15, 0);
    part(l, G('pbFoot', () => geo.sphere(0.07, 8)), pink, 0, -0.3, -0.06, { sy: 0.5, sz: 1.5 });
    legs.push(l);
  }
  part(body, G('pbBody', () => geo.sphere(0.34, 16)), fur, 0, 0.56, 0, { sy: 1.15 });
  part(body, G('pbBelly', () => geo.sphere(0.24, 14)), furL, 0, 0.5, -0.15);
  part(body, G('pbVest', () => geo.cyl(0.33, 0.35, 0.36, 14)), M('#5a3a22', { roughness: 0.75 }), 0, 0.62, 0.02, { sz: 0.95 });
  part(body, G('pbBelt', () => geo.cyl(0.35, 0.35, 0.05, 14)), M('#3a2414', { roughness: 0.7 }), 0, 0.44, 0);
  const sack = pivot(body, 0, 0.78, 0.33);
  part(sack, G('pbSack', () => geo.sphere(0.3, 14)), TM('swag', () => mkMat('#ffffff', { map: TEX.burlap('SWAG'), roughness: 1 })), 0, 0, 0, { sy: 1.05, ry: Math.PI });
  part(sack, G('pbNeck', () => geo.cyl(0.08, 0.13, 0.12, 10)), TM('burlapPlain', () => mkMat('#ffffff', { map: TEX.burlap(''), roughness: 1 })), 0, 0.32, 0);
  const head = pivot(body, 0, 1.0, -0.06);
  part(head, G('pbHead', () => geo.sphere(0.25, 16)), fur, 0, 0, 0);
  part(head, G('pbMuzzle', () => geo.sphere(0.13, 12)), furL, 0, -0.07, -0.19, { sz: 1.1 });
  part(head, G('pbNose', () => geo.sphere(0.05, 8)), pink, 0, -0.03, -0.32, { sy: 0.8 });
  for (const s of [-1, 1]) {
    part(head, G('pbEar', () => geo.sphere(0.1, 10)), fur, s * 0.17, 0.2, 0, { sx: 0.55, sy: 1.25, rz: s * 0.4 });
    part(head, G('pbEarIn', () => geo.sphere(0.075, 8)), pink, s * 0.17, 0.2, -0.04, { sx: 0.4, sy: 1.1, rz: s * 0.4, cast: false });
  }
  const eyes = [];
  googly(head, 0.1, 0.07, -0.18, 0.1, eyes);
  for (const s of [-1, 1]) part(head, G('pbBrow', () => geo.box(0.1, 0.022, 0.03)), furD, s * 0.1, 0.19, -0.2, { rz: s * 0.35, cast: false });
  part(head, G('pbMouth', () => geo.sphere(0.09, 10)), M('#4a1a14'), 0, -0.11, -0.25, { sx: 1.3, sy: 0.5, sz: 0.5, cast: false });
  for (let i = 0; i < 6; i++) part(head, G('pbTooth', () => geo.cone(0.012, 0.035, 4)), M('#fffbe6', { roughness: 0.3 }), -0.075 + i * 0.03, -0.115, -0.275, { rx: Math.PI, cast: false });
  part(head, G('pbBandana', () => geo.torus(0.2, 0.04, 6, 14)), green, 0, -0.17, 0.02, { rx: Math.PI / 2 + 0.2 });
  const tail = pivot(body, 0, 0.36, 0.3);
  for (let i = 0; i < 10; i++) {
    const r = 0.13 - i * 0.006, a = i * 0.22;
    part(tail, G('pbRing' + i, () => geo.sphere(r, 10)), i % 2 ? furD : fur, 0, Math.sin(a) * 0.55 + i * 0.03, 0.06 + Math.cos(a) * 0.1 + i * 0.07, { cast: i % 3 === 0 });
  }
  const arm = pivot(body, 0.3, 0.75, -0.1);
  part(arm, G('pbArm', () => geo.cyl(0.05, 0.045, 0.35, 8)), fur, 0, -0.15, 0);
  part(arm, G('pbGlove', () => geo.sphere(0.055, 8)), leather, 0, -0.32, 0);
  const cone = part(arm, G('pcone', () => geo.cone(0.1, 0.24, 8)), M('#7a4a22', { roughness: 1 }), 0, -0.4, 0, { rx: Math.PI });
  const hookArm = pivot(body, -0.3, 0.8, -0.1);
  hookArm.setLocalEulerAngles(-1.9 * R2D, 0, -0.3 * R2D);
  part(hookArm, G('pbArm', () => geo.cyl(0.05, 0.045, 0.35, 8)), fur, 0, -0.15, 0);
  const hook = pivot(hookArm, 0, -0.36, 0);
  const steel = M('#9aa2aa', { metalness: 0.95, roughness: 0.25 });
  part(hook, G('pbHookShaft', () => geo.cyl(0.012, 0.012, 0.22, 6)), steel, 0, -0.08, 0);
  for (let i = 0; i < 3; i++) part(hook, G('pbProng', () => geo.torus(0.05, 0.01, 4, 8)), steel, Math.cos(i * 2.09) * 0.03, -0.2, Math.sin(i * 2.09) * 0.03, { ry: i * 2.09, rz: Math.PI * 0.6, cast: false });
  root.userData = { parts: { body, legs, head, tail, arm, cone, eyes, hook } };
  return root;
}

// ------------------------------------------------------------------ THE GRIM CUTTER (feral ride-on mower)
export function makeMower() {
  const root = ent(), body = pivot(root);
  const iron = TM('ironRunes', () => mkMat('#ffffff', { map: TEX.ironRunes(), emissiveMap: TEX.runeGlow(), emissive: '#ff3a1a', emissiveIntensity: 1.4, metalness: 0.75, roughness: 0.55, clearcoat: 0.2 }));
  const darkIron = M('#2a2b2e', { metalness: 0.8, roughness: 0.5 }), rust = M('#6b3a1e', { metalness: 0.5, roughness: 0.8 }), black = M('#141414', { roughness: 0.9 });
  const bone = M('#e8dcc0', { roughness: 0.7 }), fang = M('#e8e4d8', { roughness: 0.35 });
  part(body, G('gcDeck', () => geo.box(1.6, 0.25, 2.0)), darkIron, 0, 0.36, 0);
  part(body, G('gcBody', () => geo.box(1.25, 0.5, 1.75)), iron, 0, 0.72, 0.05);
  part(body, G('gcHood', () => geo.box(1.1, 0.5, 0.9)), iron, 0, 1.0, -0.45);
  part(body, G('gcHoodSlope', () => geo.box(1.08, 0.12, 0.5)), iron, 0, 1.28, -0.62, { rx: 0.35 });
  part(body, G('gcMaw', () => geo.box(0.9, 0.34, 0.08)), M('#0a0505'), 0, 0.78, -0.9);
  for (let i = 0; i < 7; i++) {
    part(body, G('gcFangT', () => geo.cone(0.045, 0.2, 5)), fang, -0.36 + i * 0.12, 0.88, -0.93, { rx: Math.PI, cast: false });
    part(body, G('gcFangB', () => geo.cone(0.04, 0.15, 5)), fang, -0.3 + i * 0.1, 0.66, -0.93, { cast: false });
  }
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = pivot(body, s * 0.3, 1.08, -0.9);
    part(e, G('gcEyeSock', () => geo.cyl(0.15, 0.15, 0.06, 12)), black, 0, 0, 0, { rx: Math.PI / 2, cast: false });
    const pupil = part(e, G('gcEye', () => geo.sphere(0.11, 12)), M('#ff2a1a', { emissive: '#ff1a0a', emissiveIntensity: 6, roughness: 0.2 }), 0, 0, -0.03, { cast: false, sz: 0.6 });
    part(e, G('gcBrow', () => geo.box(0.38, 0.08, 0.1)), darkIron, 0, 0.13, -0.03, { rz: s * 0.5, cast: false });
    eyes.push({ pupil, r: 0.04, ox: 0, oy: 0, vx: 0, vy: 0 });
  }
  part(body, G('gcBumper', () => geo.box(1.5, 0.16, 0.16)), rust, 0, 0.45, -1.05);
  for (let i = 0; i < 5; i++) part(body, G('gcSpike', () => geo.cone(0.05, 0.3, 6)), M('#8a8f94', { metalness: 0.9, roughness: 0.4 }), -0.6 + i * 0.3, 0.45, -1.25, { rx: -Math.PI / 2 });
  part(body, G('gcSkull', () => geo.sphere(0.15, 12)), bone, 0.1, 1.42, -0.55, { sy: 0.9 });
  part(body, G('gcJaw', () => geo.box(0.16, 0.06, 0.12)), bone, 0.1, 1.31, -0.62);
  part(body, G('gcSeat', () => geo.box(0.62, 0.12, 0.52)), black, 0, 1.05, 0.48);
  part(body, G('gcBack', () => geo.box(0.62, 0.62, 0.12)), darkIron, 0, 1.38, 0.74);
  for (const s of [-1, 1]) part(body, G('gcHorn', () => geo.cone(0.07, 0.42, 8)), bone, s * 0.36, 1.78, 0.74, { rz: -s * 0.6 });
  part(body, G('gcCol', () => geo.cyl(0.04, 0.04, 0.5, 6)), black, 0, 1.35, -0.05, { rx: 0.4 });
  part(body, G('gcWheel', () => geo.torus(0.2, 0.035, 6, 14)), black, 0, 1.58, -0.15, { rx: 1.2 });
  const horn = pivot(body, -0.45, 1.3, 0.35);
  part(horn, G('gcExhaust', () => geo.cyl(0.07, 0.08, 0.6, 10)), rust, 0, 0.15, 0);
  const exhaust = pivot(body, 0.45, 1.3, 0.35);
  part(exhaust, G('gcExhaust', () => geo.cyl(0.07, 0.08, 0.6, 10)), rust, 0, 0.15, 0);
  const wheels = [];
  for (const [x, z, r] of [[-0.72, -0.62, 0.3], [0.72, -0.62, 0.3], [-0.74, 0.62, 0.42], [0.74, 0.62, 0.42]]) {
    const w = pivot(body, x, r, z);
    part(w, G('gcTyre' + r, () => geo.cyl(r, r, 0.3, 14)), M('#1a1612', { roughness: 0.95 }), 0, 0, 0, { rz: Math.PI / 2 });
    part(w, G('gcRim' + r, () => geo.cyl(r * 0.55, r * 0.55, 0.32, 10)), rust, 0, 0, 0, { rz: Math.PI / 2, cast: false });
    wheels.push(w);
  }
  const blade = part(body, G('gcBlade', () => geo.box(1.4, 0.03, 0.14)), M('#8a5a3a', { metalness: 0.7, roughness: 0.5 }), 0, 0.2, 0, { cast: false });
  root.userData = { parts: { body, wheels, blade, exhaust, eyes, horn } };
  return root;
}

// ------------------------------------------------------------------ DAIRY RAM RAIDER (Angry Merino Ram)
export function makeRaider() {
  const root = ent(), body = pivot(root);
  const wool = M('#dfd5ba', { roughness: 1 }), woolD = M('#b5a789', { roughness: 1 }), mud = M('#6e5438', { roughness: 0.95 });
  const hoof = M('#1e1a16', { roughness: 0.85 }), hornMat = M('#c8b68c', { roughness: 0.65 }), card = M('#b8925a', { roughness: 0.9 });
  const legs = [];
  for (const [x, z] of [[-0.28, -0.42], [0.28, -0.42], [-0.3, 0.42], [0.3, 0.42]]) {
    const l = pivot(body, x, 0.42, z);
    part(l, G('drLeg', () => geo.cyl(0.08, 0.06, 0.36, 8)), woolD, 0, -0.18, 0);
    part(l, G('drHoof', () => geo.cyl(0.065, 0.075, 0.1, 8)), hoof, 0, -0.37, 0);
    legs.push(l);
  }
  part(body, G('drFleece0', () => geo.sphere(0.56, 16)), wool, 0, 0.78, 0, { sz: 1.35, sy: 0.95 });
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39, z = -0.48 + (i % 5) * 0.24;
    part(body, G('drPuff', () => geo.sphere(0.24, 10)), i % 4 === 0 ? mud : i % 2 ? wool : woolD, Math.cos(a) * 0.38, 0.78 + Math.sin(a) * 0.28, z, { cast: false });
  }
  for (const [z, col] of [[-0.2, '#e85a2a'], [0.22, '#2a7fd4']]) {
    part(body, G('drCord', () => geo.torus(0.54, 0.022, 6, 18)), M(col, { roughness: 0.7 }), 0, 0.78, z, { sx: 1.05, sy: 0.98, cast: false });
  }
  const head = pivot(body, 0, 0.96, -0.68);
  part(head, G('drSkull', () => geo.sphere(0.27, 14)), wool, 0, 0.04, 0, { sz: 1.1 });
  part(head, G('drSnout', () => geo.box(0.22, 0.2, 0.28)), M('#d6c6b2', { roughness: 0.9 }), 0, -0.05, -0.22, { rx: 0.22 });
  part(head, G('drMouth', () => geo.box(0.18, 0.07, 0.14)), M('#3a1010'), 0, -0.14, -0.24, { cast: false });
  for (let i = 0; i < 4; i++) part(head, G('drTooth', () => geo.cone(0.018, 0.045, 4)), M('#fffbe6'), -0.06 + i * 0.04, -0.11, -0.31, { rx: Math.PI, cast: false });
  const eyes = [];
  for (const s of [-1, 1]) {
    part(head, G('drEyeRim', () => geo.sphere(0.078, 8)), M('#c83030', { roughness: 0.5 }), s * 0.14, 0.08, -0.18, { cast: false });
    googly(head, s * 0.15, 0.08, -0.21, 0.065, eyes);
    part(head, G('drHornA', () => geo.torus(0.23, 0.075, 8, 14)), hornMat, s * 0.28, 0.08, 0.02, { ry: s * 0.5, rx: 0.4, rz: s * -0.4 });
    part(head, G('drHornB', () => geo.cone(0.06, 0.22, 7)), hornMat, s * 0.42, -0.06, -0.16, { rx: -1.1, rz: s * 0.6 });
  }
  part(body, G('drCrate', () => geo.box(0.76, 0.34, 0.36)), card, 0, 0.56, -0.62, { rx: 0.18 });
  for (const x of [-0.24, 0.24]) part(body, G('drVCan', () => geo.cyl(0.06, 0.06, 0.22, 10)), M('#22dd44', { metalness: 0.5, roughness: 0.25 }), x, 0.72, -0.68, { rz: x * 0.9 });
  for (const [x, y] of [[-0.08, 0.7], [0.1, 0.68], [0, 0.76]]) part(body, G('drPie', () => geo.box(0.18, 0.09, 0.15)), M('#d89a3a', { roughness: 0.7 }), x, y, -0.68, { ry: x * 1.4, rz: y * 0.25 });
  for (const x of [-0.15, 0.16]) part(body, G('drLump', () => geo.box(0.09, 0.07, 0.09)), M('#ffd21f', { roughness: 0.5 }), x, 0.66, -0.78, { ry: 0.5 });

  const sign = pivot(body, 0, 1.38, 0.05);
  sign.setLocalEulerAngles(0.08 * R2D, 0.1 * R2D, -0.14 * R2D);
  part(sign, G('drSignBox', () => geo.box(0.92, 0.4, 0.1)), M('#121826', { roughness: 0.4 }), 0, 0, 0);
  const openMat = mkMat('#ffffff', { map: TEX.sign(['OPEN'], '#121826', '#ff6a2b'), emissive: '#ff5a1a', emissiveIntensity: 1.5, roughness: 0.3 });
  part(sign, G('drSignF', () => geo.plane(0.84, 0.32)), openMat, 0, 0, -0.055, { ry: Math.PI, cast: false });
  part(sign, G('drSignB', () => geo.plane(0.84, 0.32)), openMat, 0, 0, 0.055, { cast: false });
  for (const [x, col] of [[-0.28, '#e85a2a'], [0.28, '#2a7fd4']]) part(sign, G('drBungee', () => geo.cyl(0.018, 0.018, 0.65, 6)), M(col, { roughness: 0.7 }), x, -0.05, 0, { rz: x * 0.9, cast: false });

  const fuse = pivot(body, 0, 0.76, 0.72);
  part(fuse, G('drFuseCord', () => geo.cyl(0.03, 0.04, 0.42, 8)), M('#443322', { roughness: 0.9 }), 0, 0.08, 0.14, { rx: -1.0 });
  const fuseMat = mkMat('#ff4a1a', { emissive: '#ff3a00', emissiveIntensity: 2.2, roughness: 0.3 });
  const fuseTip = part(fuse, G('drFuseTip', () => geo.sphere(0.08, 8)), fuseMat, 0, 0.18, 0.32, { cast: false });

  root.userData = { parts: { body, head, eyes, legs, sign, fuseTip, fuseMat } };
  return root;
}

function addLootBeer(body, parts, y = 1.25) {
  const loot = pivot(body, 0.2, y, -0.15);
  part(loot, G('lbCan', () => geo.cyl(0.11, 0.11, 0.34, 12)), TM('canLbl', () => mkMat('#ffffff', { map: TEX.canLabel(), roughness: 0.25, metalness: 0.6, clearcoat: 1 })), 0, 0, 0);
  part(loot, G('lbTop', () => geo.cyl(0.105, 0.11, 0.03, 12)), M('#d0d4d8', { metalness: 0.9, roughness: 0.2 }), 0, 0.18, 0, { cast: false });
  for (let i = 0; i < 4; i++) part(loot, G('lbFoam', () => geo.sphere(0.055, 8)), M('#ffffff', { roughness: 0.6 }), Math.cos(i * 1.57) * 0.06, 0.22 + (i % 2) * 0.03, Math.sin(i * 1.57) * 0.06, { cast: false });
  loot.enabled = false;
  parts.loot = loot;
}

export const ENEMY_MODEL = {
  gull: () => { const r = makeGull(); addLootBeer(r.userData.parts.body, r.userData.parts, 1.25); return r; },
  possum: () => { const r = makePossum(); addLootBeer(r.userData.parts.body, r.userData.parts, 1.35); return r; },
  raider: () => { const r = makeRaider(); addLootBeer(r.userData.parts.body, r.userData.parts, 1.75); return r; },
  mower: () => { const r = makeMower(); addLootBeer(r.userData.parts.body, r.userData.parts, 1.85); return r; },
};

// health bar (billboarded by the view)
export function makeHealthBar(width = 0.9) {
  const g = ent();
  const bgMat = mkMat('#1b1b1b', { unlit: true, transparent: true, opacity: 0.75, depthWrite: false, doubleSide: true });
  const fgMat = mkMat('#5cff5c', { unlit: true, transparent: true, opacity: 0.95, depthWrite: false, doubleSide: true });
  part(g, G('hbbg', () => geo.plane(1, 0.11)), bgMat, 0, 0, 0, { cast: false });
  const fg = part(g, G('hbfg', () => geo.plane(1, 0.07)), fgMat, 0, 0, 0.002, { cast: false });
  g.setLocalScale(width, 1, 1);
  g.userData = {
    fg, fgMat,
    setHp: (f) => {
      const s = Math.max(0.001, Math.min(1, f));
      fg.setLocalScale(s, 1, 1);
      fg.setLocalPosition(-0.5 + s * 0.5, 0, 0.002);
      fgMat.emissive.set(f < 0.35 ? 1 : 0.36, f < 0.35 ? 0.25 : 1, 0.2);
      fgMat.update();
    },
  };
  return g;
}

// ------------------------------------------------------------------ TRAPS (8 Kiwi traps)
const JANDAL_RING = [
  [0, -0.78], [0.24, -0.74], [0.34, -0.45], [0.31, -0.1], [0.36, 0.28], [0.38, 0.58],
  [0.24, 0.80], [0.02, 0.86], [-0.22, 0.76], [-0.38, 0.48], [-0.35, 0.1], [-0.35, -0.45], [-0.24, -0.74],
];

function buildJandalMesh() {
  const j = ent();
  const blue = M('#1b58d6', { roughness: 0.55 }), white = M('#f4f7fb', { roughness: 0.7 }), strapMat = M('#ffffff', { roughness: 0.45 });
  part(j, G('jsole', () => geoExtrude(JANDAL_RING, 0.08)), blue, 0, 0, 0);
  part(j, G('jsoleTop', () => geoExtrude(JANDAL_RING, 0.03)), white, 0, 0, 0.08, { sx: 0.94, sy: 0.94 });
  part(j, G('jbadge', () => geo.box(0.36, 0.16, 0.015)), M('#ff3b2f', { roughness: 0.5 }), 0, -0.48, 0.115, { cast: false });
  for (let i = 0; i < 4; i++) part(j, G('jrib', () => geo.box(0.46, 0.05, 0.02)), M('#0f2d73', { roughness: 0.8 }), 0, -0.45 + i * 0.32, -0.02, { cast: false });
  part(j, G('jstrapL', () => geoTube([new Vec3(0.03, 0.42, 0.12), new Vec3(-0.08, 0.34, 0.3), new Vec3(-0.24, 0.16, 0.25), new Vec3(-0.31, -0.04, 0.1)], 0.042, 12, 6)), strapMat, 0, 0, 0);
  part(j, G('jstrapR', () => geoTube([new Vec3(0.03, 0.42, 0.12), new Vec3(0.14, 0.32, 0.29), new Vec3(0.28, 0.14, 0.24), new Vec3(0.31, -0.08, 0.1)], 0.042, 12, 6)), strapMat, 0, 0, 0);
  part(j, G('jpost', () => geo.cyl(0.035, 0.04, 0.14, 8)), strapMat, 0.03, 0.42, 0.14, { rx: Math.PI / 2 });
  for (const [px, py] of [[0.03, 0.42], [-0.31, -0.04], [0.31, -0.08]]) part(j, G('jplug', () => geo.cyl(0.055, 0.055, 0.03, 8)), blue, px, py, 0.105, { rx: Math.PI / 2, cast: false });
  return j;
}

export function makeTrap(type) {
  const root = ent(), P = {};
  if (type === 'wet') {
    part(root, G('wdeck', () => geo.box(1.96, 0.04, 1.96)), M('#8a6a48', { roughness: 0.25 }), 0, 0.02, 0, { cast: false });
    part(root, G('wpuddle', () => geo.circle(0.88, 22)), M('#5ad1ff', { roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.55, emissive: '#1e6f9a', emissiveIntensity: 0.45 }), 0, 0.05, 0, { rx: -Math.PI / 2, cast: false, sx: 1.05 });
    const arrows = pivot(root, 0, 0.07, 0);
    for (const x of [-0.52, 0, 0.52]) part(arrows, G('warrow', () => geo.cone(0.24, 0.42, 3)), M('#ffffff', { emissive: '#9ff2ff', emissiveIntensity: 0.9, transparent: true, opacity: 0.92 }), x, 0, 0, { rz: -Math.PI / 2, sy: 1, sz: 0.15, cast: false });
    const sign = pivot(root, 0.72, 0, 0.72);
    const signMat = mkMat('#ffffff', { map: TEX.sign(['CAUTION', 'WET', 'DECK'], '#ffd21f', '#111'), roughness: 0.6 });
    part(sign, G('wsign', () => geo.plane(0.4, 0.6)), signMat, 0, 0.3, 0.1, { rx: -0.28 });
    part(sign, G('wsign', () => geo.plane(0.4, 0.6)), signMat, 0, 0.3, -0.1, { rx: -0.28, ry: Math.PI });
    P.arrows = arrows;
  } else if (type === 'marmite') {
    const goo = mkMat('#180902', { roughness: 0.03, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 });
    part(root, G('mpool', () => geo.cyl(0.96, 1.02, 0.06, 20)), goo, 0, 0.03, 0, { cast: false, sz: 0.92 });
    const blobs = [];
    for (let i = 0; i < 8; i++) blobs.push(part(root, G('mblob', () => geo.sphere(0.18 + (i % 3) * 0.06, 12)), goo, Math.cos(i * 0.8) * 0.58, 0.06, Math.sin(i * 0.8) * 0.58, { sy: 0.32, cast: false }));
    const jar = pivot(root, 0.74, 0.14, -0.74);
    jar.setLocalEulerAngles(0.35 * R2D, -0.7 * R2D, 1.25 * R2D);
    part(jar, G('mjar', () => geo.cyl(0.18, 0.21, 0.42, 12)), M('#1a0a02', { roughness: 0.1, clearcoat: 0.8 }), 0, 0, 0);
    part(jar, G('mlbl', () => geo.cyl(0.215, 0.215, 0.18, 12)), mkMat('#ffffff', { map: TEX.sign(['MARMITE'], '#f2c21a', '#b81d18'), roughness: 0.4 }), 0, 0, 0, { cast: false });
    part(root, G('mlid', () => geo.cyl(0.17, 0.17, 0.08, 10)), M('#ffcf1a', { roughness: 0.35 }), 0.88, 0.04, -0.42);
    part(root, G('mooze', () => geo.cyl(0.08, 0.18, 0.34, 10)), goo, 0.54, 0.09, -0.54, { rz: 0.65, ry: -0.7, cast: false });
    P.blobs = blobs;
  } else if (type === 'sizzle') {
    part(root, G('sbase', () => geo.box(1.9, 0.18, 1.9)), M('#2a2a2a', { metalness: 0.6, roughness: 0.5 }), 0, 0.09, 0, { cast: false });
    const glowMat = mkMat('#ff5a1a', { unlit: true, transparent: true, opacity: 0.25 });
    const glow = part(root, G('sglow', () => geo.plane(1.7, 1.7)), glowMat, 0, 0.185, 0, { rx: -Math.PI / 2, cast: false });
    for (let i = 0; i < 9; i++) part(root, G('sbar', () => geo.box(0.04, 0.04, 1.8)), M('#777777', { metalness: 0.8, roughness: 0.3 }), -0.8 + i * 0.2, 0.21, 0, { cast: false });
    for (let i = 0; i < 5; i++) part(root, G('ssnag', () => geo.capsule(0.06, 0.45)), M('#8a3d1a', { roughness: 0.4 }), -0.6 + i * 0.3, 0.27, (i % 2) * 0.4 - 0.2, { rx: Math.PI / 2 });
    part(root, G('sbread', () => geo.box(0.3, 0.05, 0.3)), M('#f2d6a0'), 0.65, 0.25, 0.6, { ry: 0.3 });
    part(root, G('ssauce', () => geo.cyl(0.06, 0.07, 0.3, 8)), M('#d81f1f', { roughness: 0.3 }), -0.75, 0.33, 0.7);
    P.glow = glow; P.glowMat = glowMat;
  } else if (type === 'jandal') {
    part(root, G('jplate', () => geo.box(1.6, 1.4, 0.08)), M('#6d5a48', { roughness: 0.8 }), 0, 0, -0.04);
    for (let i = 0; i < 4; i++) part(root, G('jspring', () => geo.torus(0.16, 0.025, 6, 10)), M('#c8c8c8', { metalness: 0.9, roughness: 0.25 }), 0, 0, -0.12 - i * 0.07);
    const arm = pivot(root, 0, -0.6, -0.12);
    part(arm, G('jpaddle', () => geo.box(0.9, 1.5, 0.06)), M('#8a6a48', { roughness: 0.8 }), 0, 0.7, -0.18);
    const loaded = pivot(arm);
    const jm = buildJandalMesh();
    jm.setLocalPosition(0, 0.65, -0.23);
    jm.setLocalEulerAngles(0, 180, 0);
    loaded.addChild(jm);
    P.arm = arm; P.loaded = loaded;
  } else if (type === 'gate') {
    const steel = M('#c9d2d8', { metalness: 0.85, roughness: 0.3 });
    part(root, G('gbr', () => geo.box(1.9, 0.08, 0.2)), M('#555555'), 0, -0.04, 0);
    const drop = pivot(root, 0, -0.25, 0);
    for (const z of [-0.85, 0.85]) part(drop, G('grail', () => geo.cyl(0.04, 0.04, 1.9, 8)), steel, 0, 0, z, { rz: Math.PI / 2 });
    for (const x of [-0.92, 0.92]) part(drop, G('gstile', () => geo.cyl(0.045, 0.045, 1.75, 8)), steel, x, 0, 0, { rx: Math.PI / 2 });
    for (let i = 1; i < 5; i++) part(drop, G('gbar', () => geo.cyl(0.025, 0.025, 1.85, 6)), steel, 0, 0, -0.85 + i * 0.34, { rz: Math.PI / 2 });
    part(drop, G('gdiag', () => geo.cyl(0.03, 0.03, 2.5, 6)), steel, 0, 0, 0, { rz: Math.PI / 2, ry: 0.75 });
    part(drop, G('gweight', () => geo.box(0.5, 0.3, 0.5)), M('#3a3a3a', { metalness: 0.4 }), 0, 0.1, 0);
    const wires = [];
    for (const [x, z] of [[-0.9, -0.85], [0.9, -0.85], [-0.9, 0.85], [0.9, 0.85]]) {
      const wp = pivot(root, x, 0, z);
      part(wp, G('gwire', () => geo.cyl(0.008, 0.008, 1, 4)), M('#9a9a9a', { metalness: 0.8 }), 0, -0.5, 0, { cast: false });
      wires.push(wp);
    }
    P.drop = drop; P.wires = wires;
  } else if (type === 'catapult') {
    part(root, G('cbase', () => geo.box(1.9, 0.12, 1.9)), M('#3a3f45', { metalness: 0.5, roughness: 0.5 }), 0, 0.06, 0, { cast: false });
    const hinge = pivot(root, -0.9, 0.14, 0), lid = pivot(hinge);
    part(lid, G('clid', () => geo.box(1.8, 0.14, 1.75)), M('#f4f4f2', { roughness: 0.35 }), 0.9, 0.07, 0);
    part(lid, G('cbin', () => geo.box(1.7, 0.18, 1.65)), M('#2a7fd4', { roughness: 0.4 }), 0.9, -0.06, 0);
    part(lid, G('chandle', () => geo.box(0.5, 0.06, 0.12)), M('#ffffff'), 0.9, 0.17, 0);
    const arrows = pivot(root, 0, 0.3, 0);
    part(arrows, G('carrow', () => geo.cone(0.18, 0.35, 3)), M('#ffd21f', { emissive: '#ffb000', emissiveIntensity: 0.6 }), 0.95, 0, 0, { rz: -Math.PI / 2, sz: 0.15, cast: false });
    P.hinge = hinge; P.lid = lid; P.arrows = arrows;
  } else if (type === 'zapper') {
    part(root, G('zplate', () => geo.box(1.8, 1.2, 0.06)), M('#6d5a48', { roughness: 0.9 }), 0, 0, -0.03);
    const wireMat = mkMat('#c9d0d4', { metalness: 0.9, roughness: 0.3, emissive: '#66ccff', emissiveIntensity: 0 });
    for (const x of [-0.8, 0.8]) for (const y of [-0.45, 0, 0.45]) part(root, G('zins', () => geo.cyl(0.04, 0.05, 0.14, 8)), M('#f6f0e0', { roughness: 0.3 }), x, y, -0.1, { rx: Math.PI / 2 });
    for (const y of [-0.45, 0, 0.45]) part(root, G('zwire', () => geo.cyl(0.012, 0.012, 1.75, 5)), wireMat, 0, y, -0.17, { rz: Math.PI / 2, cast: false });
    part(root, G('zbox', () => geo.box(0.32, 0.4, 0.16)), M('#e8c21a', { roughness: 0.5 }), 0.62, 0.65, -0.1);
    part(root, G('zsign', () => geo.plane(0.5, 0.32)), mkMat('#ffffff', { map: TEX.sign(['ELECTRIC', 'FENCE'], '#ffd21f', '#111'), roughness: 0.6 }), -0.4, 0.68, -0.07, { ry: Math.PI, cast: false });
    P.wireMat = wireMat;
  } else if (type === 'stomper') {
    part(root, G('sbr', () => geo.box(0.9, 0.12, 0.9)), M('#555b60', { metalness: 0.7, roughness: 0.4 }), 0, -0.06, 0);
    const drop = pivot(root, 0, -0.3, 0);
    const piston = pivot(root, 0, -0.1, 0);
    part(piston, G('spist', () => geo.cyl(0.09, 0.09, 1, 10)), M('#c9d2d8', { metalness: 0.9, roughness: 0.2 }), 0, -0.5, 0);
    const rub = M('#141414', { roughness: 0.35 });
    part(drop, G('sshaft', () => geo.cyl(0.42, 0.46, 1.1, 14)), rub, 0, 0, 0);
    part(drop, G('sfoot', () => geo.box(0.95, 0.4, 1.5)), rub, 0, -0.6, -0.3);
    part(drop, G('stoe', () => geo.sphere(0.48, 14)), rub, 0, -0.62, -0.95, { sy: 0.45 });
    part(drop, G('ssole', () => geo.box(1.0, 0.1, 1.95)), M('#3a2a1a', { roughness: 0.9 }), 0, -0.84, -0.48);
    part(drop, G('sband', () => geo.cyl(0.47, 0.47, 0.08, 14)), M('#d8302a'), 0, 0.5, 0, { cast: false });
    P.drop = drop; P.piston = piston;
  }

  const gum = part(root, G('gum', () => geo.sphere(0.25, 14)), M('#5a3a1a', { roughness: 1 }), 0, type === 'jandal' || type === 'zapper' ? 0 : type === 'gate' || type === 'stomper' ? -0.4 : 0.3, type === 'jandal' || type === 'zapper' ? -0.3 : 0, { cast: false });
  gum.enabled = false; P.gum = gum;
  root.userData = { parts: P, type };
  return root;
}

export function makeFlyingJandal() {
  const g = ent(), inner = buildJandalMesh();
  inner.setLocalEulerAngles(-90, 0, 0);
  g.addChild(inner);
  return g;
}

const ghostOk = mkMat('#4dff7a', { unlit: true, transparent: true, opacity: 0.42, depthWrite: false });
const ghostBad = mkMat('#ff3b3b', { unlit: true, transparent: true, opacity: 0.42, depthWrite: false });
const ghostDirOk = mkMat('#ffd21f', { unlit: true, transparent: true, opacity: 0.95, depthWrite: false, doubleSide: true });
const ghostDirBad = mkMat('#ff6b5a', { unlit: true, transparent: true, opacity: 0.85, depthWrite: false, doubleSide: true });

export function makeGhost(type) {
  const g = makeTrap(type);
  setEntityMat(g, ghostOk);
  for (const r of g.findComponents('render')) r.castShadows = false;
  g.userData.parts.gum.enabled = false;
  if (type === 'wet' || type === 'marmite' || type === 'sizzle' || type === 'catapult') {
    part(g, G('ghostPad', () => geo.plane(2, 2)), ghostOk, 0, 0.03, 0, { rx: -Math.PI / 2, cast: false });
  }
  const dirMeshes = [];
  let dirGroup = null, dirRing = null;
  if (type === 'wet' || type === 'catapult' || type === 'jandal') {
    dirGroup = pivot(g, 0, type === 'jandal' ? -0.35 : 0.35, type === 'jandal' ? -0.5 : 0);
    for (let i = 0; i < 3; i++) {
      const ch = part(dirGroup, G('gchev', () => geo.cone(0.28, 0.52, 3)), ghostDirOk, (i - 1) * 0.55, 0, 0, { rz: -Math.PI / 2, sz: 0.15, cast: false });
      dirMeshes.push(ch);
    }
    if (type === 'catapult') {
      dirRing = part(g, G('glandring', () => geo.torus(0.75, 0.08, 6, 20)), ghostDirOk, 5.4, 0.08, 0, { rx: Math.PI / 2, cast: false });
      dirMeshes.push(dirRing);
    }
    g.userData.dirGroup = dirGroup;
    g.userData.dirRing = dirRing;
  }
  g.userData.setOk = (ok) => {
    setEntityMat(g, ok ? ghostOk : ghostBad);
    for (const dm of dirMeshes) setEntityMat(dm, ok ? ghostDirOk : ghostDirBad);
  };
  return g;
}
