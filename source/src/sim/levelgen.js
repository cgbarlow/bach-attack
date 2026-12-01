// Level generator. Pure data, no three.js. A layout is everything the sim and renderer need for one map:
//   { n, name, seed, boxes, doors[], paths[], goal, playerSpawn, arena, pits[], decor }
// Level 1 is the handcrafted "Suburban Bach Chokepoint" (contracts.BOXES); every level after that is generated
// from a seed by stacking lane features north → south between the spawn garage and the beer fridge:
//   GULLY     raised deck between a house wall (jandal/zapper mount) and a compost drop
//   CARPORT   walled lane with a low roof (gate/stomper mount)
//   COURTYARD open lawn with hedge blocks and junk to funnel around
//   BRIDGE    a narrow plank deck with compost drops on BOTH sides (catapult heaven)
// Every generated level has at least one GULLY and one CARPORT so every trap type has somewhere to live.
import { BOXES as CLASSIC_BOXES, DOORS as CLASSIC_DOORS, PATHS as CLASSIC_PATHS, GOAL as CLASSIC_GOAL, PLAYER_SPAWN, PIT, ARENA } from '../contracts.js';

const mulberry32 = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const B = (x0, y0, z0, x1, y1, z1, kind, look) => ({ min: [x0, y0, z0], max: [x1, y1, z1], kind, look: look || kind });

const OWNERS = ['Uncle Dave', 'Nana', 'Big Trev', 'Aunty Shaz', 'Cousin Wayne', 'Gazza', 'Mum\'s mate Bev', 'Old Man Kev', 'Tama', 'Sharon from Work', 'The Johnsons', 'Barry\'s Ex'];
const PLACES = ['Raglan', 'Piha', 'Ōhope', 'Taupō', 'Mangawhai', 'Kaikōura', 'Waihi Beach', 'Gisborne', 'Ōakura', 'Whitianga', 'Hot Water Beach', 'Paekākāriki', 'Matakana', 'Golden Bay', 'Te Puke', 'Whangamatā'];
const SUFFIX = ['Bach', 'Crib', 'Holiday Shack', 'Sleepout', 'Glamping Disaster', 'Bach (Unconsented)', 'Batch'];

export function classicLevel() {
  const doors = [CLASSIC_DOORS.L, CLASSIC_DOORS.R].map((d) => ({ x: d.x, z: d.z }));
  return finish({
    n: 1, seed: 0, name: 'The Suburban Bach Chokepoint',
    boxes: CLASSIC_BOXES.map((b) => ({ min: [...b.min], max: [...b.max], kind: b.kind, look: b.look })),
    doors, paths: [CLASSIC_PATHS.L, CLASSIC_PATHS.R].map((p) => p.map((q) => ({ x: q.x, z: q.z }))),
    goal: { ...CLASSIC_GOAL }, playerSpawn: { ...PLAYER_SPAWN }, arena: { ...ARENA },
    pits: [{ x0: PIT.x0, x1: PIT.x1, z0: PIT.z0, z1: PIT.z1 }],
    fridge: { x: -1, z: 25.7 }, porchSide: 1,
    extras: { ute: { x: 11.25, z: 26.45, ry: 0 }, clothesline: { x: 7.5, z: -18 }, bee: { x: 1.2, y: 0.6, z: 9.2 }, gnome: { x: 10.3, z: -15.3 }, couch: { x: 5.3, z: 21.5 }, chillybin: { x: -10.5, z: -26.25 } },
    flax: [[-12, -15], [-12, 22], [-6.5, 28.5], [15.5, -29], [-12, -29.5], [5, 28.6]],
    signs: [{ lines: ['CAUTION:', 'COMPOST', 'GULLY'], x: 2.6, y: 1.5, z: -8.6, ry: 0 }, { lines: ['SLOW', 'PESTS AT', 'PLAY'], x: -1, y: 3.95, z: 10.9, ry: 0 }],
    envHazards: [
      { id: 1, kind: 'bbq', x: -3.5, y: 0, z: -12, r: 1.5, cd: 0, maxCd: 14 },
      { id: 2, kind: 'power', x: 1.0, y: 0, z: -15, r: 1.6, cd: 0, maxCd: 10 },
      { id: 3, kind: 'wasp', x: -4.2, y: 0, z: 2, r: 1.5, cd: 0, maxCd: 12 },
      { id: 4, kind: 'bbq', x: 2.2, y: 0, z: 15, r: 1.5, cd: 0, maxCd: 14 },
    ],
    portals: [
      { id: 'A1', kind: 'player', pair: 'A2', color: '#38d8ff', x: 13.5, y: 0, z: 20, destX: -9.5, destZ: -20 },
      { id: 'A2', kind: 'player', pair: 'A1', color: '#38d8ff', x: -9.5, y: 0, z: -20, destX: 13.5, destZ: 20 },
      { id: 'B1', kind: 'player', pair: 'B2', color: '#ff9a1a', x: -10.5, y: 0, z: 22, destX: 13.5, destZ: -12 },
      { id: 'B2', kind: 'player', pair: 'B1', color: '#ff9a1a', x: 13.5, y: 0, z: -12, destX: -10.5, destZ: 22 },
      { id: 'W1', kind: 'warp', color: '#c44dff', x: 2.4, y: 0, z: 20.5, destX: -1.5, destZ: -21 },
      { id: 'W2', kind: 'warp', color: '#c44dff', x: -4.2, y: 0, z: 20.5, destX: 1.5, destZ: -21 },
    ],
  });
}

export function generateLevel(n, seed) {
  const rnd = mulberry32(seed * 7919 + n * 104729);
  const R = (a, b) => a + rnd() * (b - a);
  const RI = (a, b) => Math.floor(R(a, b + 1));
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const even = (v) => Math.round(v / 2) * 2;

  const w = even(R(42, 52));
  const X0 = -Math.round(w / 2) + 2, X1 = X0 + w;
  const A = X0 + 2, Bx = X1 - 2; // full arena width with clean 2m perimeter margin
  const Z0 = -32;

  // ---- feature sequence (S-bends, splits, & courtyards across full arena width)
  const feats = ['GULLY', 'CARPORT', 'COURTYARD', 'SPLIT'];
  const extra = RI(2, 4);
  for (let i = 0; i < extra; i++) {
    const splits = feats.filter((f) => f === 'SPLIT').length;
    const pool = splits < 3 ? ['COURTYARD', 'BRIDGE', 'GULLY', 'CARPORT', 'SPLIT'] : ['COURTYARD', 'BRIDGE', 'GULLY', 'CARPORT'];
    feats.push(pick(pool));
  }
  for (let i = feats.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [feats[i], feats[j]] = [feats[j], feats[i]]; }

  const boxes = [], pits = [], decorSigns = [], houses = [];
  const bands = []; // {z0, z1, pits:[[x0,x1]]}
  let z = Z0;
  const spawnDepth = 12;
  bands.push({ z0: z, z1: z + spawnDepth, pits: [] });
  z += spawnDepth;
  const lane = []; // per feature {lx, z0, z1, type}
  const houseLooks = ['bach', 'bachblue', 'bachyellow', 'shed', 'brick'];
  for (let k = 0; k < feats.length; k++) {
    const type = feats[k];
    if (k > 0) { bands.push({ z0: z, z1: z + 6, pits: [] }); z += 6; } // junction: room to zig-zag around hedges/pits
    let len, lx;
    const f0 = z;
    if (type === 'GULLY') {
      len = even(R(20, 28));
      const s = rnd() < 0.5 ? 1 : -1; // pit on +x side when s = 1
      lx = s > 0 ? R(A + 6.5, Bx - 9.5) : R(A + 9.5, Bx - 6.5);
      lx = Math.round(lx * 2) / 2;
      const d0 = lx - 3.5, d1 = lx + 3.5;
      const [hx0, hx1] = s > 0 ? [A, d0] : [d1, Bx];
      const [px0, px1] = s > 0 ? [d1, Bx] : [A, d0];
      const look = pick(houseLooks);
      const hb = B(hx0, 0, f0, hx1, look === 'shed' ? 3.6 : 4.2, f0 + len, 'wall', look);
      boxes.push(hb); if (look !== 'shed' && look !== 'brick') houses.push(hb);
      boxes.push(B(d0, 0, f0, d1, 0.6, f0 + len, 'deck', 'deck'));
      pits.push({ x0: px0, x1: px1, z0: f0, z1: f0 + len });
      boxes.push(B(px0, 0, f0 - 0.6, px1, 1.0, f0, 'fence', 'lowhedge'));
      boxes.push(B(px0, 0, f0 + len, px1, 1.0, f0 + len + 0.6, 'fence', 'lowhedge'));
      bands.push({ z0: f0, z1: f0 + len, pits: [[px0, px1]] });
      decorSigns.push({ lines: ['CAUTION:', 'COMPOST', 'GULLY'], x: (px0 + px1) / 2, y: 1.5, z: f0 - 0.62, ry: Math.PI });
    } else if (type === 'BRIDGE') {
      len = even(R(14, 20));
      lx = Math.round(R(A + 6, Bx - 6) * 2) / 2;
      const d0 = lx - 2, d1 = lx + 2;
      boxes.push(B(d0, 0, f0, d1, 0.6, f0 + len, 'deck', 'deck'));
      for (const [px0, px1] of [[A, d0], [d1, Bx]]) {
        pits.push({ x0: px0, x1: px1, z0: f0, z1: f0 + len });
        boxes.push(B(px0, 0, f0 - 0.6, px1, 1.0, f0, 'fence', 'lowhedge'));
        boxes.push(B(px0, 0, f0 + len, px1, 1.0, f0 + len + 0.6, 'fence', 'lowhedge'));
      }
      bands.push({ z0: f0, z1: f0 + len, pits: [[A, d0], [d1, Bx]] });
      decorSigns.push({ lines: ['DODGY', 'BRIDGE', '(sorry)'], x: d0 - 1.2, y: 1.5, z: f0 - 0.62, ry: Math.PI });
    } else if (type === 'CARPORT') {
      len = even(R(12, 18));
      lx = Math.round(R(A + 6, Bx - 6) * 2) / 2;
      const look = pick(['carportwall', 'shed', 'bach', 'brick']);
      boxes.push(B(A, 0, f0, lx - 4, 3.4, f0 + len, 'wall', look));
      boxes.push(B(lx + 4, 0, f0, Bx, 3.4, f0 + len, 'wall', pick(['shed', 'carportwall', 'brick'])));
      boxes.push(B(lx - 4, 2.8, f0 + 1, lx + 4, 3.3, f0 + len, 'roof', 'carportroof'));
      bands.push({ z0: f0, z1: f0 + len, pits: [] });
      decorSigns.push({ lines: pick([['SLOW', 'PESTS AT', 'PLAY'], ['NO', 'PARKING', 'EVER'], ['MIND', 'YA HEAD']]), x: lx, y: 3.95, z: f0 + 0.9, ry: Math.PI });
    } else if (type === 'SPLIT') {
      // a fork: a house in the middle with a lane down each side. One side is a raised deck, the other runs under a
      // pergola (ceiling traps), and the house walls face both lanes (wall traps). Pests pick a side.
      len = even(R(20, 28));
      const cw = R(5, 6.5), c = Math.round(((A + Bx) / 2 + R(-1.2, 1.2)) * 2) / 2;
      const h0 = c - cw / 2, h1 = c + cw / 2;
      const lxL = Math.round(((A + h0) / 2) * 2) / 2, lxR = Math.round(((h1 + Bx) / 2) * 2) / 2;
      const look = pick(['bach', 'bachblue', 'bachyellow']);
      const hb = B(h0, 0, f0, h1, 4.2, f0 + len, 'wall', look);
      boxes.push(hb); houses.push(hb);
      const deckLeft = rnd() < 0.5;
      const [dx0, dx1] = deckLeft ? [A, h0] : [h1, Bx];
      const [rx0, rx1] = deckLeft ? [h1, Bx] : [A, h0];
      boxes.push(B(dx0, 0, f0, dx1, 0.6, f0 + len, 'deck', 'deck'));
      boxes.push(B(rx0, 2.8, f0 + 2, rx1, 3.3, f0 + len - 2, 'roof', 'carportroof'));
      bands.push({ z0: f0, z1: f0 + len, pits: [] });
      decorSigns.push({ lines: pick([['SHORTCUT', '(maybe)'], ['THIS WAY', 'OR THAT'], ['LEFT?', 'RIGHT?']]), x: c, y: 2.6, z: f0 - 0.08, ry: Math.PI });
      lx = c; lane.push({ lx, lxs: [lxL, lxR], z0: f0, z1: f0 + len, type }); z = f0 + len; continue;
    } else { // COURTYARD
      len = even(R(12, 18));
      lx = Math.round(R(A + 4, Bx - 4) * 2) / 2;
      const n2 = RI(2, 4);
      for (let i = 0; i < n2; i++) {
        const side = rnd() < 0.5 ? -1 : 1, sx = R(1.6, 3), sz = R(1.6, 3.5);
        const cx = side > 0 ? R(lx + 3.6 + sx / 2, Math.max(lx + 3.7 + sx / 2, Bx - sx / 2 - 0.2)) : R(Math.min(lx - 3.7 - sx / 2, A + sx / 2 + 0.2), lx - 3.6 - sx / 2);
        if (cx - sx / 2 < A || cx + sx / 2 > Bx) continue;
        const cz = R(f0 + sz / 2 + 0.5, f0 + len - sz / 2 - 0.5);
        boxes.push(B(cx - sx / 2, 0, cz - sz / 2, cx + sx / 2, rnd() < 0.5 ? 1.8 : 2.4, cz + sz / 2, 'wall', pick(['hedge', 'brick', 'shed'])));
      }
      bands.push({ z0: f0, z1: f0 + len, pits: [] });
    }
    lane.push({ lx, z0: f0, z1: f0 + len, type });
    z = f0 + len;
  }
  bands.push({ z0: z, z1: z + 4, pits: [] }); z += 4;
  const goalDepth = 11;
  bands.push({ z0: z, z1: z + goalDepth, pits: [] }); z += goalDepth;
  const Z1 = z;

  // ---- ground slabs (top y=0) with holes for the compost drops; pit floors at y=-7
  for (const b of bands) {
    const holes = b.pits.slice().sort((p, q) => p[0] - q[0]);
    let x = X0;
    for (const [h0, h1] of holes) {
      if (h0 > x) boxes.push(B(x, -8, b.z0, h0, 0, b.z1, 'ground', 'grass'));
      boxes.push(B(h0, -8, b.z0, h1, PIT.floor, b.z1, 'ground', 'compost'));
      x = h1;
    }
    if (x < X1) boxes.push(B(x, -8, b.z0, X1, 0, b.z1, 'ground', 'grass'));
  }

  // ---- boundary: garage (north), paling fences/hedges around perimeter
  boxes.push(B(X0 - 1, 0, Z0 - 2, X1 + 1, 4, Z0, 'wall', 'garage'));
  boxes.push(B(X1, 0, Z0 - 2, X1 + 2, 3.2, Z1 + 2, 'wall', 'hedge'));
  boxes.push(B(X0 - 2, 0, Z0 - 2, X0, 2.4, Z1 + 2, 'wall', 'fence'));
  boxes.push(B(X0 - 1, 0, Z1, X1 + 1, 2.4, Z1 + 2, 'wall', 'fence'));

  // ---- doors (2-3) + dividers
  const nd = rnd() < 0.55 ? 2 : 3;
  const doors = [];
  for (let i = 0; i < nd; i++) doors.push({ x: Math.round((A + (i + 1) * (Bx - A) / (nd + 1)) * 2) / 2, z: Z0 + 1.5 });
  for (let i = 0; i < nd - 1; i++) { const mx = (doors[i].x + doors[i + 1].x) / 2; boxes.push(B(mx - 1, 0, Z0, mx + 1, 3.2, Z0 + 8, 'wall', 'brick')); }

  // ---- goal: fridge + pie warmer in the south yard
  const last = lane[lane.length - 1];
  const gx = Math.min(Bx - 4, Math.max(A + 3, last.lx));
  const fz = Z1 - 4.3;
  boxes.push(B(gx - 1.2, 0, fz - 0.7, gx + 1.2, 2.2, fz + 0.7, 'fridge', 'fridge'));
  boxes.push(B(gx + 1.5, 0, fz - 0.5, gx + 2.7, 1.1, fz + 0.5, 'prop', 'piewarmer'));
  const goal = { x: gx, z: fz - 1.4, r: 1.5 };

  // ---- enemy routes: door → merge → each feature (straight down its lane, shifting in the junctions) → fridge.
  //      Forks multiply the routes: every door gets one route per combination of fork sides.
  let combos = [[]];
  for (const L of lane) { const opts = L.lxs || [L.lx]; const next = []; for (const c of combos) for (const x of opts) next.push([...c, x]); combos = next; }
  const routes = [];
  doors.forEach((d, di) => {
    for (const c of combos) {
      const p = [{ x: d.x, z: Z0 + 9 }]; // clear of the door dividers before turning
      lane.forEach((L, k) => {
        if (k > 0) {
          p.push({ x: c[k - 1], z: lane[k - 1].z1 + 2.0 });
          p.push({ x: c[k], z: L.z0 - 2.4 });
        }
        p.push({ x: c[k], z: L.z0 - 0.8 });
        p.push({ x: c[k], z: L.z1 + 0.8 });
      });
      p.push({ x: gx, z: goal.z - 1.5 });
      p.push({ x: gx, z: goal.z });
      routes.push({ door: di, pts: p });
    }
  });
  const paths = doors.map((d, di) => routes.find((r) => r.door === di).pts);

  // ---- extras placed off the lane
  const offLane = (zz) => { const lx = laneXAt(lane, zz, doors); return lx < (A + Bx) / 2 ? Bx - 3 : A + 3; };
  const ux = gx < (A + Bx) / 2 ? Math.min(Bx - 3.2, gx + 7) : Math.max(A + 3.2, gx - 7);
  boxes.push(B(ux - 2.6, 0, Z1 - 4.2, ux + 2.6, 1.6, Z1 - 0.5, 'prop', 'ute'));
  const cbx = offLane(Z0 + 5);
  boxes.push(B(cbx - 1, 0, Z0 + 4.2, cbx + 1, 0.9, Z0 + 5.7, 'prop', 'chillybin'));
  const owner = pick(OWNERS), place = pick(PLACES);
  const g = lane.find((L) => L.type === 'GULLY');
  const envHazards = [];
  const hKinds = ['bbq', 'wasp', 'power'];
  const hCds = { bbq: 14, wasp: 12, power: 10 };
  for (let i = 0; i < Math.min(5, lane.length); i++) {
    const L = lane[i];
    const kind = hKinds[(i + n) % hKinds.length];
    const side = (i % 2 ? 1 : -1) * 2.8;
    const hx = Math.max(A + 1.8, Math.min(Bx - 1.8, L.lx + side));
    const hz = (L.z0 + L.z1) / 2;
    envHazards.push({ id: i + 1, kind, x: hx, y: 0, z: hz, r: 1.55, cd: 0, maxCd: hCds[kind] });
  }
  const northX = doors[0].x, southX = Math.min(Bx - 2.5, gx + 4.5);
  const midL = lane[Math.floor(lane.length / 2)];
  const portals = [
    { id: 'A1', kind: 'player', pair: 'A2', color: '#38d8ff', x: southX, y: 0, z: fz - 4.5, destX: northX, destZ: Z0 + 9 },
    { id: 'A2', kind: 'player', pair: 'A1', color: '#38d8ff', x: northX, y: 0, z: Z0 + 9, destX: southX, destZ: fz - 4.5 },
    { id: 'B1', kind: 'player', pair: 'B2', color: '#ff9a1a', x: A + 2.5, y: 0, z: (midL.z0 + midL.z1) / 2, destX: Bx - 2.5, destZ: (midL.z0 + midL.z1) / 2 },
    { id: 'B2', kind: 'player', pair: 'B1', color: '#ff9a1a', x: Bx - 2.5, y: 0, z: (midL.z0 + midL.z1) / 2, destX: A + 2.5, destZ: (midL.z0 + midL.z1) / 2 },
    { id: 'W1', kind: 'warp', color: '#c44dff', x: Math.max(A + 2, gx - 3.2), y: 0, z: fz - 3.2, destX: doors[0].x, destZ: Z0 + 9 },
    { id: 'W2', kind: 'warp', color: '#c44dff', x: Math.min(Bx - 2, gx + 3.2), y: 0, z: fz - 3.2, destX: doors[doors.length - 1].x, destZ: Z0 + 9 },
  ];
  const spawnX = Math.max(A + 2.5, Math.min(Bx - 2.5, gx + 4));
  return finish({
    n, seed, name: `${owner}${owner.endsWith('s') ? '\'' : '\'s'} ${pick(SUFFIX)}, ${place}`,
    boxes, doors, paths, routes, goal, forks: lane.filter((L) => L.lxs).length,
    playerSpawn: { x: spawnX, y: 0, z: fz - 3.5, yaw: 0 },
    arena: { x0: X0, x1: X1, z0: Z0, z1: Z1 }, pits, fridge: { x: gx, z: fz },
    envHazards, portals,
    extras: {
      ute: { x: ux, z: Z1 - 2.35, ry: 0 }, clothesline: rnd() < 0.7 ? { x: offLane(Z0 + 9), z: Z0 + 9.5 } : null,
      bee: g ? { x: g.lx + (rnd() < 0.5 ? -2.8 : 2.8), y: 0.6, z: g.z1 - 0.8 } : null,
      gnome: { x: Math.max(A + 1.5, gx - 4.5), z: fz - 1 }, couch: { x: ux, z: Z1 - 7 }, chillybin: { x: cbx, z: Z0 + 4.95 },
    },
    flax: [[X0 + 1, Z0 + 3], [X1 - 1, Z0 + 3], [X0 + 1, Z1 - 1.5], [X1 - 1, Z1 - 1.5], [(X0 + X1) / 2 + 6, Z1 - 1.2]],
    signs: decorSigns, houses,
  });
}

function laneXAt(lane, z, doors) { for (const L of lane) if (z <= L.z1) return L.lx; return lane[lane.length - 1].lx; }

// shared post-processing: pit themes, signs, and a stable id
const PIT_THEMES = ['shark', 'mud', 'mulcher', 'compost'];
const PIT_SIGN = {
  shark: ['CAUTION:', 'SHARK', 'TIDE POOL'],
  mud: ['CAUTION:', 'ROTORUA', 'MUD PIT'],
  mulcher: ['CAUTION:', 'RUSTY', 'MULCHER'],
  compost: ['CAUTION:', 'COMPOST', 'GULLY'],
};
let nextId = 1;
function finish(L) {
  L.id = nextId++;
  L.signs ||= [];
  L.pits ||= [];
  for (let i = 0; i < L.pits.length; i++) {
    const p = L.pits[i];
    if (!p.theme) p.theme = PIT_THEMES[((L.seed || 0) + i) % PIT_THEMES.length];
  }
  for (const s of L.signs) {
    if (s.lines && s.lines[0] === 'CAUTION:' && s.lines[1] === 'COMPOST') {
      const near = L.pits.find((p) => s.z >= p.z0 - 2 && s.z <= p.z1 + 2 && s.x >= p.x0 - 3 && s.x <= p.x1 + 3) || L.pits[0];
      if (near && PIT_SIGN[near.theme]) s.lines = PIT_SIGN[near.theme];
    }
  }
  L.routes ||= L.paths.map((pts, door) => ({ door, pts }));
  L.forks ||= 0;
  L.houses ||= L.boxes.filter((b) => b.look === 'bach');
  return L;
}
