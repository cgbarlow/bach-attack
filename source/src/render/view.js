// View: mirrors sim.state into PlayCanvas entities every frame, runs the third-person camera rig (sphere-swept so walls
// and beams push it in), and turns sim events into particles, sounds and HUD pops. Never mutates the sim.
import { Vec3, Quat, Color } from 'playcanvas';
import { geo, mkMat, addMesh, R2D, D2R } from './pcutil.js';
import { makePlayer, ENEMY_MODEL, makeHealthBar, makeTrap, makeGhost, makeFlyingJandal } from './models.js';
import { CAMERA, ENEMIES, TRAPS, TRAP_BY_ID } from '../contracts.js';
import { sweepSphere } from '../sim/world.js';

const KILL_FX = {
  gull: { color: ['#ffffff', '#e8eaec', '#a9b1b8'], n: 26, speed: 5, size: 0.22, gravity: 2.5, drag: 2.5 },
  possum: { color: ['#6b5a4a', '#a8988a', '#3d3128'], n: 26, speed: 5, size: 0.24, gravity: 6 },
  raider: { color: ['#f2c249', '#8a4a1a', '#4dff7a', '#cfd4da', '#ffd21f'], n: 45, speed: 8.5, size: 0.28, gravity: 9 },
  mower: { color: ['#d8302a', '#333333', '#ffb43a', '#777777'], n: 50, speed: 8, size: 0.32, gravity: 9 },
};
const DIE_SFX = { gull: 'gullDie', possum: 'possumDie', raider: 'raiderBoom', mower: 'mowerDie' };

function quatFromTo(from, to) {
  const f = from.clone().normalize();
  const u = to.clone().normalize();
  const d = f.dot(u);
  const q = new Quat();
  if (d > 0.999999) return q;
  if (d < -0.999999) {
    const axis = new Vec3().cross(new Vec3(1, 0, 0), f);
    if (axis.lengthSq() < 1e-6) axis.cross(new Vec3(0, 1, 0), f);
    return q.setFromAxisAngle(axis.normalize(), 180);
  }
  const c = new Vec3().cross(f, u);
  return q.set(c.x, c.y, c.z, 1 + d).normalize();
}

export function createView({ root, app, camera, fx, audio, hud, onFridgeSteal }) {
  const player = makePlayer();
  root.addChild(player);
  const PP = player.userData.parts;

  const enemies = new Map(); // id -> {root, bar, type, lastHp, pop, roll, lastYaw, lastSp, honk}
  const traps = new Map();   // id -> root
  const ghosts = {};
  const ghostZoneMat = mkMat('#4dff7a', { unlit: true, transparent: true, opacity: 0.18, depthWrite: false, doubleSide: true });
  const ghostZone = addMesh(root, geo.plane(1, 1), ghostZoneMat, 0, 0, 0, { cast: false, receive: false });
  ghostZone.setLocalEulerAngles(-90, 0, 0);
  ghostZone.enabled = false;

  // flying jandal pool + lightning bolt pool (electric fence)
  const flyers = [];
  for (let i = 0; i < 12; i++) {
    const f = makeFlyingJandal();
    f.enabled = false;
    root.addChild(f);
    flyers.push(f);
  }
  const bolts = [];
  for (let i = 0; i < 10; i++) {
    const pts = [];
    for (let j = 0; j < 10; j++) pts.push(new Vec3());
    bolts.push({ pts, life: 0 });
  }
  function bolt(ax, ay, az, bx, by, bz) {
    const b = bolts.find((x) => x.life <= 0) || bolts[0];
    for (let i = 0; i < 10; i++) {
      const k = i / 9, j = i === 0 || i === 9 ? 0 : 0.35;
      b.pts[i].set(
        ax + (bx - ax) * k + (Math.random() - 0.5) * j,
        ay + (by - ay) * k + (Math.random() - 0.5) * j,
        az + (bz - az) * k + (Math.random() - 0.5) * j
      );
    }
    b.life = 0.16;
  }

  // ---- RAIN OF CHIPS: pooled golden fries tumbling out of the sky
  const MAXCHIPS = 700;
  const chipGeo = geo.box(0.16, 0.16, 0.95);
  const chipMat = mkMat('#f7c948', { roughness: 0.5, emissive: '#7a5000', emissiveIntensity: 0.9 });
  const chipPool = [];

  const cam = { pivot: new Vec3(14, 4, 2), dist: CAMERA.dist, kick: 0, recoil: 0, shake: 0, fwd: new Vec3(), right: new Vec3() };
  let t = 0, hitMark = 0, lastSquawk = 0;

  function reset() {
    for (const [, e] of enemies) { e.root.destroy(); e.bar.destroy(); }
    enemies.clear();
    for (const [, r] of traps) r.destroy();
    traps.clear();
  }

  // ------------------------------------------------------------------ camera rig
  const o3 = { x: 0, y: 0, z: 0 }, d3 = { x: 0, y: 0, z: 0 };
  function updateCamera(dt, S, ctl) {
    const P = S.player;
    const k = Math.min(1, dt * 16), ky = Math.min(1, dt * 9);
    cam.pivot.x += (P.x - cam.pivot.x) * k;
    cam.pivot.z += (P.z - cam.pivot.z) * k;
    cam.pivot.y += (P.y + CAMERA.pivotY - cam.pivot.y) * ky;
    cam.recoil *= Math.max(0, 1 - dt * 12); cam.kick *= Math.max(0, 1 - dt * 8); cam.shake *= Math.max(0, 1 - dt * 6);
    const yaw = ctl.yaw, pitch = (ctl.pitch - cam.recoil) * D2R;
    const cp = Math.cos(pitch);
    const f = cam.fwd.set(-Math.sin(yaw) * cp, -Math.sin(pitch), -Math.cos(yaw) * cp);
    const r = cam.right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    // 1) shoulder offset, swept (a wall at your right shoulder slides the camera over)
    o3.x = cam.pivot.x; o3.y = cam.pivot.y; o3.z = cam.pivot.z; d3.x = r.x; d3.y = 0; d3.z = r.z;
    const sh = Math.max(0, sweepSphere(o3, d3, CAMERA.shoulder, CAMERA.radius) - 0.02);
    o3.x += r.x * sh; o3.z += r.z * sh;
    // 2) boom back along -forward, swept (walls / the carport roof push the camera forward instead of clipping)
    d3.x = -f.x; d3.y = -f.y; d3.z = -f.z;
    const want = Math.max(0.15, sweepSphere(o3, d3, CAMERA.dist, CAMERA.radius) - 0.05);
    cam.dist = want < cam.dist ? want : cam.dist + (want - cam.dist) * Math.min(1, dt * 4);
    const sx = (Math.random() - 0.5) * cam.shake, sy = (Math.random() - 0.5) * cam.shake;
    const cx = o3.x - f.x * cam.dist + sx, cy = o3.y - f.y * cam.dist + sy, cz = o3.z - f.z * cam.dist;
    camera.setLocalPosition(cx, cy, cz);
    camera.lookAt(cx + f.x, cy + f.y, cz + f.z);
    const fov = CAMERA.fov + cam.kick;
    if (Math.abs(camera.camera.fov - fov) > 0.01) camera.camera.fov = fov;
    player.enabled = cam.dist > 0.8 || P.dead;
  }

  // title-screen flyover
  function titleCamera(dt) {
    t += dt;
    const a = t * 0.08;
    camera.setLocalPosition(2 + Math.sin(a) * 30, 17 + Math.sin(a * 0.7) * 3, -1 + Math.cos(a) * 34);
    camera.lookAt(0, 0, 0);
    if (camera.camera.fov !== CAMERA.fov) camera.camera.fov = CAMERA.fov;
  }

  // ------------------------------------------------------------------ actors
  function wobbleEyes(eyes, kx, ky, dt) {
    for (const e of eyes) {
      e.vx += (-e.ox * 160 - e.vx * 7 + kx + (Math.random() - 0.5) * 6) * dt;
      e.vy += (-e.oy * 160 - e.vy * 7 + ky - 9) * dt;
      e.ox += e.vx * dt; e.oy += e.vy * dt;
      const lim = e.r * 0.42, l = Math.hypot(e.ox, e.oy);
      if (l > lim) { e.ox *= lim / l; e.oy *= lim / l; e.vx *= -0.4; e.vy *= -0.4; }
      const p = e.pupil.getLocalPosition();
      e.pupil.setLocalPosition(e.ox, e.oy, p.z);
    }
  }

  // ---- BAZZA: bobble head, belly jiggle, waddle, and idle antics when you leave him alone
  const DOWN = new Vec3(0, -1, 0);
  const holdQ = (shoulder, hand) => quatFromTo(DOWN, hand.clone().sub(shoulder).normalize());
  const Q_ARM_R = holdQ(new Vec3(0.34, 0.5, 0), new Vec3(0.16, 0.12, -0.3));
  const Q_ARM_L = holdQ(new Vec3(-0.34, 0.5, 0), new Vec3(0.06, 0.24, -0.52));
  const BZ = { lastYaw: 0, lastSp: 0, lastVy: 0, headX: 0, headZ: 0, headVX: 0, headVZ: 0, belly: 0, bellyV: 0, idleT: 0, antic: -1, gum: 0, chat: 4 };
  const BAZZA_IDLE = ['Is this thing on?', 'Bored as, bro', 'Wanna see me belly button?', 'Got any pies?', 'Yeah nah yeah nah', 'Hurry up, pests!', '*whistles badly*', 'Mum, look! No traps!'];
  const BAZZA_HYPE = ['CHUR!', 'Sweet as, bro!', 'Hard out!', 'Too easy!', 'Mean as!', 'Yeah the boys!', 'Ka pai!', 'Get wrecked!', 'Oi oi oi!', 'She\'ll be right!'];
  const BAZZA_HURT = ['OI!', 'Aw, mate!', 'Me mullet!', 'Not the face!', 'Rude!', 'Ow, ya egg!'];
  const BAZZA_JUMP = ['Hup!', 'Wheee!', 'Look at me go!', 'Yeehaa!'];
  let lastSpeech = 0, killChain = 0, killChainT = 0;
  const bazzaPos = () => {
    const p = player.getLocalPosition();
    return { x: p.x, y: p.y + 2.55, z: p.z };
  };
  function bazzaSay(list, force) {
    if (!force && t - lastSpeech < 2.5) return;
    lastSpeech = t;
    const text = typeof list === 'string' ? list : list[Math.floor(Math.random() * list.length)];
    hud.speech(text, bazzaPos, 'bazza', 1.9);
    audio.play('blurt', text.length, 0.3);
  }

  function syncPlayer(dt, S, ctl) {
    const P = S.player;
    player.setLocalPosition(P.x, P.y, P.z);
    player.setLocalEulerAngles(0, P.yaw * R2D, 0);
    const sp = Math.hypot(P.vx, P.vz);
    const ph = t * (sp > 0.5 ? 2.0 + sp * 0.8 : 0);
    const sw = Math.min(1, sp / 6) * 0.8;
    PP.legs[0].setLocalEulerAngles(Math.sin(ph) * sw * R2D, 0, 0);
    PP.legs[1].setLocalEulerAngles(-Math.sin(ph) * sw * R2D, 0, 0);
    let bodyYPos = Math.abs(Math.sin(ph)) * 0.07 * sw;
    let bodyRz = Math.sin(ph) * 0.16 * sw;
    PP.torso.setLocalEulerAngles(((P.dashT > 0 ? -0.5 : 0) - (ctl.pitch * D2R) * 0.3 * (P.onGround ? 1 : 0.5)) * R2D, 0, 0);
    // springs driven by acceleration
    const dyaw = Math.atan2(Math.sin(P.yaw - BZ.lastYaw), Math.cos(P.yaw - BZ.lastYaw)); BZ.lastYaw = P.yaw;
    const acc = (sp - BZ.lastSp) / Math.max(dt, 1e-3); BZ.lastSp = sp;
    const dvy = (P.vy - BZ.lastVy) / Math.max(dt, 1e-3); BZ.lastVy = P.vy;
    BZ.headVX += (-BZ.headX * 90 - BZ.headVX * 5 - acc * 0.25 + Math.sin(ph * 2) * sw * 8) * dt;
    BZ.headVZ += (-BZ.headZ * 90 - BZ.headVZ * 5 + dyaw / Math.max(dt, 1e-3) * 0.6) * dt;
    BZ.headX += BZ.headVX * dt; BZ.headZ += BZ.headVZ * dt;
    BZ.headX = Math.max(-0.6, Math.min(0.6, BZ.headX)); BZ.headZ = Math.max(-0.6, Math.min(0.6, BZ.headZ));
    PP.neck.setLocalEulerAngles(BZ.headX * R2D, 0, BZ.headZ * R2D);
    BZ.bellyV += (-BZ.belly * 140 - BZ.bellyV * 4 + (dvy < -30 ? 0 : -dvy * 0.02) + Math.sin(ph * 2) * sw * 10) * dt;
    BZ.belly += BZ.bellyV * dt; BZ.belly = Math.max(-0.25, Math.min(0.25, BZ.belly));
    PP.belly.setLocalScale(1 - BZ.belly * 0.5, 1 + BZ.belly, 1 - BZ.belly * 0.3);
    PP.mullet.setLocalEulerAngles((-BZ.headX * 0.8 + sw * 0.12 * Math.sin(ph * 2 + 1)) * R2D, 0, 0);
    for (let i = 0; i < PP.corks.length; i++) {
      PP.corks[i].setLocalEulerAngles(
        (Math.sin(t * 7 + i * 1.7) * (0.15 + sw * 0.6) - BZ.headX * 2) * R2D,
        0,
        (Math.cos(t * 6 + i) * (0.1 + sw * 0.5) - BZ.headZ * 2) * R2D
      );
    }
    wobbleEyes(PP.eyes, -dyaw / Math.max(dt, 1e-3) * 2 + acc * 0.1, -dvy * 0.08, dt);
    // idle antics (dance / belly drum / bubble gum) after 3 s of doing nothing
    const busy = sp > 0.5 || S.t - P.firedT < 1.5 || S.t - P.blowT < 1 || ctl.build || P.dead || !P.onGround;
    BZ.idleT = busy ? 0 : BZ.idleT + dt;
    const anticT = BZ.idleT - 3;
    const callIn = S.rain.active && S.rain.t < 2.2;
    const antic = callIn ? 0 : anticT > 0 ? Math.floor(anticT / 4) % 3 : -1;
    if (antic !== BZ.antic) { BZ.antic = antic; if (antic >= 0 && !callIn) bazzaSay(BAZZA_IDLE, true); }
    PP.gun.enabled = antic < 0;
    let armRx = 0, armRz = 0, armLx = 0, armLz = 0, bodyY = 0;
    if (antic === 0) {
      const d = t * 9;
      armRx = Math.sin(d) * 0.4; armLx = -Math.sin(d) * 0.4; armRz = 2.3 + Math.sin(d * 2) * 0.25; armLz = -2.3 - Math.sin(d * 2) * 0.25;
      bodyY = Math.sin(d * 0.5) * 0.6; bodyYPos = Math.abs(Math.sin(d)) * 0.08; bodyRz = Math.sin(d) * 0.2;
    } else if (antic === 1) {
      const d = t * 12;
      armRx = 0.9 + Math.max(0, Math.sin(d)) * 0.4; armLx = 0.9 + Math.max(0, -Math.sin(d)) * 0.4; armRz = 0.35; armLz = -0.35;
      if (Math.sin(d) > 0.97 || Math.sin(d) < -0.97) BZ.bellyV += 3;
    } else if (antic === 2) {
      const g = (anticT % 4) / 3.2;
      if (g < 1) { const sc = 0.01 + g * 2.4; PP.gum.setLocalScale(sc, sc, sc); }
      else if (PP.gum.getLocalScale().x > 0.5) {
        PP.gum.setLocalScale(0.01, 0.01, 0.01);
        audio.play('pop');
        fx.emit(P.x, P.y + 2.3, P.z, 8, { color: '#ff7ac8', speed: 2, life: 0.4, size: 0.12, gravity: 4 });
      }
    }
    if (antic !== 2) PP.gum.setLocalScale(0.01, 0.01, 0.01);
    if (antic < 0) { PP.armR.setLocalRotation(Q_ARM_R); PP.armL.setLocalRotation(Q_ARM_L); }
    else { PP.armR.setLocalEulerAngles(armRx * R2D, 0, armRz * R2D); PP.armL.setLocalEulerAngles(armLx * R2D, 0, armLz * R2D); }
    PP.body.setLocalEulerAngles((P.dead ? -90 : 0), bodyY * R2D, bodyRz * R2D);
    PP.body.setLocalPosition(0, bodyYPos, P.dead ? 0.6 : 0);
    PP.fizz.enabled = P.weapon === 'fizz'; PP.pie.enabled = P.weapon === 'pie';
    const since = S.t - P.firedT;
    const gp = PP.gun.getLocalPosition();
    PP.gun.setLocalPosition(gp.x, gp.y, -0.4 + (since < 0.08 ? 0.06 * (1 - since / 0.08) : 0));
    const bsince = S.t - P.blowT;
    PP.blower.setLocalEulerAngles(0, 0, (bsince < 0.4 ? Math.sin(bsince * 50) * 0.08 : 0) * R2D);
    killChainT -= dt; if (killChainT <= 0) killChain = 0;
  }

  // ---- pests talk too. Constantly.
  const PEST_LINES = {
    gull: ['MINE!', 'Indeed. MINE.', 'Cheers for the tinny, old sport', 'Hot chips? Splendid. MINE.', 'One does love a bach fridge', 'Squawk off, bro', 'Monocle says: MINE.'],
    possum: ['Heh heh heh', 'Yoink!', 'Into the swag!', 'Nice stuff ya got there', 'Don\'t mind me...', 'Mine now, bro', 'Is that a pie? IN THE SACK'],
    raider: ['CHUR BRO, WATCH OUT!', 'OUTTA THE WAY, PIE RUN!', 'YEAH NAH, BRAKES ARE COOKED!', 'GIZ US A DURRY!'],
    mower: ['I AM THE GRIM CUTTER', 'YOUR LAWN IS MINE', 'MOW... THEM... ALL', 'LAWN AND ORDER!', 'BOW BEFORE THE BLADES', 'NO BLADE OF GRASS IS SAFE'],
  };
  const TAUNT = ['GOT YA BRO!', 'Hehehe, sucked in!', 'Bullseye!', 'Pine cone to the face!'];
  let pestChat = 3;
  function pestSay(e, text) {
    const id = e.id;
    hud.speech(text, () => {
      const v = enemies.get(id);
      if (!v) return null;
      const p = v.root.getLocalPosition();
      return { x: p.x, y: p.y + ENEMIES[v.type].height + 0.9, z: p.z };
    }, 'pest', 1.7);
  }

  function syncEnemies(dt, S) {
    const seen = new Set();
    for (const e of S.enemies) {
      seen.add(e.id);
      let v = enemies.get(e.id);
      if (!v) {
        const rootEnt = ENEMY_MODEL[e.type]();
        const bar = makeHealthBar(e.type === 'mower' ? 1.4 : 0.8);
        root.addChild(rootEnt);
        root.addChild(bar);
        v = { root: rootEnt, bar, type: e.type, lastHp: e.hp, pop: 0, roll: 0 };
        enemies.set(e.id, v);
      }
      const D = ENEMIES[e.type], R = v.root, Pp = R.userData.parts;
      R.setLocalPosition(e.x, e.y, e.z);
      let rootYaw = e.yaw;
      if (e.hp < v.lastHp) v.pop = 1;
      v.lastHp = e.hp;
      v.pop = Math.max(0, v.pop - dt * 6);
      const sp = Math.hypot(e.vx, e.vz);
      v.roll += sp * dt;
      const s = 1 + v.pop * 0.15;
      let sx = s, sy = s * (1 - v.pop * 0.1), sz = s;
      let bodyRx = 0, bodyRz = 0, bodyY = 0;

      if (e.stealing > 0) {
        bodyRz = Math.sin(t * 24) * 0.38;
        bodyRx = -0.22 + Math.sin(t * 28) * 0.16;
        if (Pp.head) Pp.head.setLocalEulerAngles((-0.52 + Math.sin(t * 32) * 0.28) * R2D, 0, 0);
        if (Pp.loot) {
          Pp.loot.enabled = true;
          Pp.loot.setLocalEulerAngles(0, 0, Math.sin(t * 18) * 0.45 * R2D);
          const lp = Pp.loot.getLocalPosition();
          Pp.loot.setLocalPosition(lp.x, (e.type === 'mower' ? 1.85 : 1.35) + Math.abs(Math.sin(t * 20)) * 0.22, lp.z);
        }
        sx = 1 + Math.sin(t * 24) * 0.08; sy = 1 - Math.sin(t * 24) * 0.06; sz = 1 + Math.sin(t * 24) * 0.08;
      } else {
        if (Pp.loot) Pp.loot.enabled = false;
        if (Pp.head) Pp.head.setLocalEulerAngles(0, 0, 0);
        bodyRz = e.stunT > 0 ? Math.sin(t * 18) * 0.25 : !e.onGround ? Math.sin(t * 14 + e.id) * 0.5 : 0;
        bodyRx = !e.onGround && e.vy < -3 ? -0.6 : 0;
      }

      const dyawE = Math.atan2(Math.sin(e.yaw - (v.lastYaw ?? e.yaw)), Math.cos(e.yaw - (v.lastYaw ?? e.yaw))); v.lastYaw = e.yaw;
      if (Pp.eyes) wobbleEyes(Pp.eyes, -dyawE / Math.max(dt, 1e-3) * 1.5 + (sp - (v.lastSp || 0)) * 3, (e.onGround ? 0 : e.vy * 2) + (v.pop > 0.5 ? 30 : 0), dt);
      v.lastSp = sp;

      if (e.type === 'gull') {
        const ph = v.roll * 5;
        Pp.legs[0].setLocalEulerAngles(Math.sin(ph) * 0.9 * R2D, 0, 0);
        Pp.legs[1].setLocalEulerAngles(-Math.sin(ph) * 0.9 * R2D, 0, 0);
        const flap = !e.onGround || e.onWet ? Math.sin(t * 30) * 0.9 : Math.sin(t * 6 + e.id) * 0.1;
        Pp.wings[0].setLocalEulerAngles(0, 0, (0.2 + flap) * R2D);
        Pp.wings[1].setLocalEulerAngles(0, 0, (-0.2 - flap) * R2D);
        const hp = Pp.head.getLocalPosition();
        Pp.head.setLocalPosition(hp.x, 0.86 + Math.abs(Math.sin(ph)) * 0.05, hp.z);
      } else if (e.type === 'possum') {
        const ph = v.roll * 4;
        Pp.legs[0].setLocalEulerAngles(Math.sin(ph) * 0.7 * R2D, 0, 0);
        Pp.legs[1].setLocalEulerAngles(-Math.sin(ph) * 0.7 * R2D, 0, 0);
        let tailRz = Math.sin(t * 3 + e.id) * 0.4;
        if (e.tauntT > 0) {
          rootYaw = e.yaw + Math.PI;
          bodyRz = Math.sin(t * 22) * 0.35;
          tailRz = Math.sin(t * 30) * 0.9;
          bodyY = Math.abs(Math.sin(t * 11)) * 0.12;
        }
        Pp.tail.setLocalEulerAngles(0, 0, tailRz * R2D);
        Pp.arm.setLocalEulerAngles((e.mode === 'shoot' ? -2.4 + (1 - Math.min(1, e.shootT)) * 2 : 0) * R2D, 0, 0);
        Pp.cone.enabled = e.mode !== 'shoot' || e.shootT < ENEMIES.possum.every - 0.4;
        if (Pp.hook) Pp.hook.setLocalEulerAngles(0, (t * 9 + e.id) * R2D, 0);
      } else if (e.type === 'raider') {
        const ph = v.roll * 5.2;
        Pp.legs[0].setLocalEulerAngles(Math.sin(ph) * 0.95 * R2D, 0, 0);
        Pp.legs[1].setLocalEulerAngles(Math.sin(ph + 0.6) * 0.95 * R2D, 0, 0);
        Pp.legs[2].setLocalEulerAngles(-Math.sin(ph) * 0.95 * R2D, 0, 0);
        Pp.legs[3].setLocalEulerAngles(-Math.sin(ph + 0.6) * 0.95 * R2D, 0, 0);
        bodyY = Math.abs(Math.sin(ph)) * 0.08;
        if (e.stealing <= 0 && Pp.head) Pp.head.setLocalEulerAngles((e.lockedOn ? 0.42 : 0) * R2D, 0, 0);
        if (Pp.sign) Pp.sign.setLocalEulerAngles(0, 0, (-0.14 + Math.sin(t * 16 + e.id) * 0.09) * R2D);
        const pd = Math.hypot(S.player.x - e.x, S.player.z - e.z);
        const prox = Math.max(0, Math.min(1, 1 - pd / 24));
        if (Pp.fuseMat) { Pp.fuseMat.emissiveIntensity = 1.6 + prox * 6 + Math.sin(t * 40) * 0.8; Pp.fuseMat.update(); }
        const cy = Math.cos(e.yaw), sy = Math.sin(e.yaw);
        const fxX = e.x + 1.04 * sy, fxZ = e.z + 1.04 * cy;
        if (Math.random() < dt * (14 + prox * 24)) fx.emit(fxX, e.y + 0.94, fxZ, 1, { color: ['#ff3a00', '#ffd21f', '#ffffff'], speed: 2.8, up: 1.5, life: 0.35, size: 0.14, gravity: 6 });
        if (Math.random() < dt * 10) fx.emit(fxX, e.y + 0.94, fxZ, 1, { color: ['#2a2a2a', '#555555'], speed: 0.8, up: 1.4, life: 1.0, size: 0.34, gravity: -1.2, grow: 0.6, alpha: 0.7 });
      } else {
        for (const w of Pp.wheels) w.setLocalEulerAngles(-v.roll * 3 * R2D, 0, 0);
        Pp.blade.setLocalEulerAngles(0, t * 40 * R2D, 0);
        const hk = v.honk = Math.max(0, (v.honk || 0) - dt * 3);
        Pp.horn.setLocalScale(1 + hk * 0.6, 1 + hk * 0.6, 1 - hk * 0.4);
        bodyY = Math.sin(t * 45) * 0.012;
        const cy = Math.cos(e.yaw), sy = Math.sin(e.yaw);
        for (const ex of [-0.45, 0.45]) {
          const wx = e.x + ex * cy + 0.35 * sy, wz = e.z - ex * sy + 0.35 * cy;
          if (Math.random() < dt * 9) fx.emit(wx, e.y + 1.9, wz, 1, { color: ['#1a1a1a', '#2a2a2a', '#3a3a3a'], speed: 0.7, up: 1.2, life: 1.6, size: 0.45, gravity: -1.2, grow: 0.9, alpha: 0.85 });
          if (Math.random() < dt * 1.2) fx.emit(wx, e.y + 1.9, wz, 4, { color: ['#ff5a1a', '#ffb43a'], speed: 1.2, up: 2, life: 0.3, size: 0.25, gravity: -2 });
        }
        if (Math.random() < dt * 4) fx.emit(e.x + (Math.random() - 0.5), e.y + 0.15, e.z + (Math.random() - 0.5), 2, { color: ['#ffb43a', '#ff7a1a'], speed: 2.5, up: 1, life: 0.25, size: 0.08, gravity: 6 });
      }

      R.setLocalEulerAngles(0, rootYaw * R2D, 0);
      R.setLocalScale(sx, sy, sz);
      Pp.body.setLocalEulerAngles(bodyRx * R2D, 0, bodyRz * R2D);
      Pp.body.setLocalPosition(0, bodyY, 0);

      if (e.burnT > 0 && Math.random() < dt * 25) fx.emit(e.x, e.y + D.height * 0.6, e.z, 1, { color: ['#ff7a1a', '#ffd23a', '#ff3a1a'], speed: 1, life: 0.5, size: 0.25, gravity: -3 });
      if (e.mar && Math.random() < dt * 8) fx.emit(e.x, e.y + 0.1, e.z, 1, { color: '#2c1606', speed: 0.6, life: 0.6, size: 0.18, gravity: 4 });
      if (e.stunT > 0 && Math.random() < dt * 10) fx.emit(e.x + Math.cos(t * 9) * 0.4, e.y + D.height + 0.25, e.z + Math.sin(t * 9) * 0.4, 1, { color: '#ffe14a', speed: 0.2, life: 0.4, size: 0.16, gravity: 0 });

      const bar = v.bar;
      bar.enabled = e.hp < e.maxHp;
      if (bar.enabled) {
        bar.setLocalPosition(e.x, e.y + D.height + 0.45, e.z);
        bar.setLocalRotation(camera.getLocalRotation());
        bar.userData.setHp(Math.max(0, e.hp / e.maxHp));
      }
    }
    for (const [id, v] of enemies) if (!seen.has(id)) { v.root.destroy(); v.bar.destroy(); enemies.delete(id); }
  }

  const _qYaw = new Quat(), _qPitch = new Quat();
  function syncTraps(dt, S) {
    const seen = new Set();
    for (const tr of S.traps) {
      seen.add(tr.id);
      let R = traps.get(tr.id);
      if (!R) {
        R = makeTrap(tr.type);
        orientTrap(R, tr);
        root.addChild(R); traps.set(tr.id, R);
      }
      const P = R.userData.parts, T = TRAP_BY_ID[tr.type];
      P.gum.enabled = tr.disabledT > 0;
      if (tr.disabledT > 0) { const gs = 1 + Math.sin(t * 8) * 0.1; P.gum.setLocalScale(gs, gs, gs); }
      if (tr.type === 'wet') {
        const phase = (t * 1.35) % 0.52;
        const ap = P.arrows.getLocalPosition();
        P.arrows.setLocalPosition(phase - 0.26, ap.y, ap.z);
      } else if (tr.type === 'marmite' && P.blobs) {
        P.blobs.forEach((b, i) => {
          const bs = b.getLocalScale();
          b.setLocalScale(bs.x, 0.28 + 0.12 * Math.sin(t * 2.5 + i * 1.1), bs.z);
        });
      } else if (tr.type === 'sizzle') {
        const g = P.glowMat;
        if (tr.phase === 'warn') {
          g.opacity = 0.45 + 0.45 * Math.abs(Math.sin(t * 22));
          g.emissive.fromString('#ff8a1a');
          g.update();
          if (Math.random() < dt * 40) fx.emit(tr.x + (Math.random() - 0.5) * 1.6, tr.y + 0.3, tr.z + (Math.random() - 0.5) * 1.6, 1, { color: ['#ffffff', '#dddddd'], speed: 0.8, up: 2.5, life: 0.8, size: 0.4, gravity: -1, grow: 0.8, alpha: 0.6 });
        } else {
          g.opacity = tr.cd > 0 ? 0.12 : 0.22 + 0.06 * Math.sin(t * 5 + tr.id);
          g.emissive.fromString('#ff5a1a');
          g.update();
        }
      } else if (tr.type === 'jandal') {
        const cd = T.cd - tr.cd;
        let a = 0;
        if (tr.fired && cd < 0.08) a = -1.3 * (cd / 0.08);
        else if (tr.fired && cd < 0.6) a = -1.3 * (1 - (cd - 0.08) / 0.52);
        const armYawDeg = R.userData.armYawDeg || 0;
        _qYaw.setFromEulerAngles(0, armYawDeg, 0);
        _qPitch.setFromEulerAngles(a * R2D, 0, 0);
        P.arm.setLocalRotation(_qYaw.mul(_qPitch));
        P.loaded.enabled = !tr.fired || cd > T.cd * 0.65;
        if (P.loaded.enabled && tr.fired && cd < T.cd * 0.65 + 0.15) {
          const ls = Math.min(1, (cd - T.cd * 0.65) / 0.15 + 0.01);
          P.loaded.setLocalScale(ls, ls, ls);
        } else {
          P.loaded.setLocalScale(1, 1, 1);
        }
      } else if (tr.type === 'catapult') {
        const since = T.cd - tr.cd;
        let a = 0;
        if (tr.phase === 'drop') a = -0.04;
        else if (tr.fired && since < 0.1) a = 1.25 * (since / 0.1);
        else if (tr.fired && since < 1.2) a = 1.25 * (1 - (since - 0.1) / 1.1);
        P.lid.setLocalEulerAngles(0, 0, a * R2D);
        const ap = P.arrows.getLocalPosition();
        P.arrows.setLocalPosition(((t * 0.7) % 0.4) - 0.2, ap.y, ap.z);
      } else if (tr.type === 'zapper') {
        const since = T.cd - tr.cd;
        P.wireMat.emissiveIntensity = tr.fired && since < 0.25 ? 6 * (1 - since / 0.25) : 0.15 + 0.15 * Math.max(0, Math.sin(t * 9 + tr.id));
        P.wireMat.update();
        if (tr.cd <= 0 && Math.random() < dt * 3) fx.emit(tr.x + tr.wnx * 0.2 + (Math.random() - 0.5) * 1.6 * Math.abs(tr.wnz), tr.y + (Math.floor(Math.random() * 3) - 1) * 0.45, tr.z + tr.wnz * 0.2 + (Math.random() - 0.5) * 1.6 * Math.abs(tr.wnx), 2, { color: ['#cfefff', '#66ccff'], speed: 1.2, life: 0.18, size: 0.08, gravity: 0 });
      } else if (tr.type === 'stomper') {
        const bottom = -(tr.y - tr.floor) + 0.9;
        let y = -0.3;
        if (tr.phase === 'drop') { const p = 1 - Math.max(0, tr.pt) / T.delay; y = -0.3 + (bottom + 0.3) * p * p; }
        else if (tr.fired) { const since = T.cd - tr.cd; if (since < 0.15) y = bottom; else if (since < 0.9) y = bottom + (-0.3 - bottom) * ((since - 0.15) / 0.75); }
        const dp = P.drop.getLocalPosition();
        P.drop.setLocalPosition(dp.x, y, dp.z);
        P.piston.setLocalScale(1, Math.max(0.05, -y - 0.2), 1);
      } else if (tr.type === 'gate') {
        const bottom = -(tr.y - tr.floor) + 0.12;
        let y = -0.25;
        if (tr.phase === 'drop') { const p = 1 - Math.max(0, tr.pt) / T.delay; y = -0.25 + (bottom + 0.25) * p * p; }
        else if (tr.fired) {
          const since = T.cd - tr.cd;
          if (since < 0.45) y = bottom;
          else if (since < 2.2) y = bottom + (-0.25 - bottom) * ((since - 0.45) / 1.75);
        }
        const dp = P.drop.getLocalPosition();
        P.drop.setLocalPosition(dp.x, y, dp.z);
        for (const w of P.wires) w.setLocalScale(1, Math.max(0.01, -y), 1);
      }
    }
    for (const [id, R] of traps) if (!seen.has(id)) { R.destroy(); traps.delete(id); }
  }

  function orientTrap(R, tr) {
    R.setLocalPosition(tr.x, tr.y, tr.z);
    if (tr.mount === 'wall') {
      R.setLocalEulerAngles(0, Math.atan2(-tr.wnx, -tr.wnz) * R2D, 0);
      const P = R.userData.parts;
      if (P.arm) {
        const yawDeg = -Math.atan2(tr.wnx * tr.nz - tr.wnz * tr.nx, tr.wnx * tr.nx + tr.wnz * tr.nz) * R2D;
        R.userData.armYawDeg = yawDeg;
        P.arm.setLocalEulerAngles(0, yawDeg, 0);
      }
    } else if (tr.type === 'wet') {
      R.userData.parts.arrows.setLocalEulerAngles(0, Math.atan2(-tr.nz, tr.nx) * R2D, 0);
    } else if (tr.type === 'catapult') {
      R.setLocalEulerAngles(0, Math.atan2(-tr.nz, tr.nx) * R2D, 0);
    }
  }

  // ------------------------------------------------------------------ build ghost
  const _qGzX = new Quat().setFromEulerAngles(-90, 0, 0), _qGzZ = new Quat();
  function updateGhost(ctl, q) {
    for (const k in ghosts) ghosts[k].enabled = false;
    ghostZone.enabled = false;
    if (!ctl.build || !q || !q.hit) return;
    const T = TRAPS[ctl.trap];
    let g = ghosts[T.id];
    if (!g) { g = ghosts[T.id] = makeGhost(T.id); root.addChild(g); }
    const valid = q.ok;
    g.userData.setOk(valid);
    ghostZoneMat.emissive.fromString(valid ? '#4dff7a' : '#ff3b3b');
    ghostZoneMat.update();
    g.enabled = true;
    if (q.key || q.ok) {
      orientTrap(g, { ...q, wnx: q.wnx || 0, wnz: q.wnz || 0, type: T.id, mount: T.mount });
      const pulse = 1 + Math.sin(t * 8) * 0.02;
      g.setLocalScale(pulse, pulse, pulse);
      if (g.userData.dirGroup) {
        const dg = g.userData.dirGroup;
        if (T.id === 'jandal') {
          const ang = Math.atan2(q.wnx * q.nz - q.wnz * q.nx, q.wnx * q.nx + q.wnz * q.nz);
          dg.setLocalEulerAngles(0, (Math.PI / 2 - ang) * R2D, 0);
          dg.setLocalPosition(0, -0.35, -0.55 - ((t * 1.4) % 0.45));
        } else {
          const dp = dg.getLocalPosition();
          dg.setLocalPosition(((t * 1.6) % 0.5) - 0.15, dp.y, dp.z);
        }
      }
      if (T.mount === 'wall' && q.floor !== undefined) {
        const reach = T.reach;
        const dx = T.id === 'jandal' ? q.nx : q.wnx;
        const dz = T.id === 'jandal' ? q.nz : q.wnz;
        ghostZone.enabled = true;
        ghostZone.setLocalScale(2.6, reach, 1);
        ghostZone.setLocalPosition(q.x + dx * reach / 2, q.floor + 0.04, q.z + dz * reach / 2);
        _qGzZ.setFromEulerAngles(0, 0, Math.atan2(dx, dz) * R2D);
        ghostZone.setLocalRotation(_qGzX.clone().mul(_qGzZ));
      } else if (T.mount === 'ceil' && q.floor !== undefined) {
        ghostZone.enabled = true;
        ghostZone.setLocalScale(2.8, 2.8, 1);
        ghostZone.setLocalPosition(q.x, q.floor + 0.04, q.z);
        ghostZone.setLocalEulerAngles(-90, 0, 0);
      }
    } else {
      g.setLocalPosition(q.x, q.y, q.z); g.setLocalEulerAngles(0, 0, 0); g.setLocalScale(0.8, 0.8, 0.8);
    }
  }

  // ------------------------------------------------------------------ events -> fx / audio / hud
  function handle(events, S) {
    for (const e of events) {
      switch (e.type) {
        case 'fire':
          audio.play(e.w === 'pie' ? 'pie' : 'fizz', null, 0.05);
          fx.emit(e.x + e.dx * 0.2, e.y + e.dy * 0.2, e.z + e.dz * 0.2, e.w === 'pie' ? 6 : 4, { color: e.w === 'pie' ? ['#ffffff', '#d2903d'] : ['#fff7b0', '#e8ffd0', '#ffffff'], dir: [e.dx, e.dy, e.dz], speed: 4, life: 0.3, size: 0.14, gravity: 1, cone: 0.5 });
          cam.kick += e.w === 'pie' ? 2.5 : CAMERA.fireKick * 0.6; cam.recoil += e.w === 'pie' ? 2.2 : 0.45;
          break;
        case 'hit':
          if (e.src === 'fizz' || e.src === 'pie') hitMark = 0.12;
          if (e.dmg >= 1) {
            hud.floater(String(Math.round(e.dmg)), e.crit ? 'crit' : (e.src in TRAP_BY_ID ? 'trap' : ''), e.x, e.y, e.z);
            audio.play(e.crit ? 'crit' : 'hit', null, 0.04);
            const kf = KILL_FX[e.etype];
            fx.emit(e.x, e.y, e.z, e.crit ? 8 : 3, { color: kf.color, speed: 3, life: 0.5, size: 0.15, gravity: 6 });
          }
          if (e.crit) hud.floater('CRACKER!', 'crit', e.x, e.y + 0.5, e.z);
          break;
        case 'kill': {
          const kf = KILL_FX[e.etype];
          fx.emit(e.x, e.y + 0.6, e.z, kf.n, { ...kf, life: 1.1, up: 2 });
          if (e.etype === 'mower') { fx.emit(e.x, e.y + 0.8, e.z, 24, { color: ['#444', '#666', '#888'], speed: 3, life: 1.6, size: 0.6, gravity: -1.5, grow: 1, alpha: 0.7 }); cam.shake = 0.25; }
          audio.play(DIE_SFX[e.etype], null, 0.05);
          killChain++; killChainT = 3; if (killChain === 4 || killChain === 8) bazzaSay(killChain === 8 ? 'UNSTOPPABLE, BRO!' : BAZZA_HYPE, true);
          if (e.how !== 'pit') hud.floater('+' + e.bounty, 'money', e.x, e.y + 1.4, e.z);
          break;
        }
        case 'yeet':
          hud.floater('YEET!', 'yeet', e.x, -1.5, e.z);
          audio.play('yeet', null, 0.1);
          fx.emit(e.x, -6.6, e.z, 22, { color: ['#3d2a17', '#6b5a2a', '#c9a227', '#8a9a3a'], speed: 5, up: 4, life: 1, size: 0.3, gravity: 12 });
          break;
        case 'combo':
          hud.callout(e.text, `${e.chain}  +${e.bonus}`);
          if (e.n >= 3 || Math.random() < 0.3) bazzaSay(BAZZA_HYPE);
          audio.play('combo', e.n, 0.08);
          hud.floater(`${e.n}-HIT COMBO`, 'crit', e.x, e.y + 2, e.z);
          break;
        case 'pickup': audio.play('coin', null, 0.05); hud.floater('+' + e.v, 'money', e.x, e.y + 0.4, e.z); break;
        case 'trap': trapEvent(e); break;
        case 'fridge': {
          onFridgeSteal && onFridgeSteal();
          audio.play('fridge', null, 0.1);
          audio.play('laugh', null, 0.14);
          const name = ENEMIES[e.etype].name;
          hud.toast(`Yeah, nah! A ${name} nicked ${e.dmg} beer${e.dmg > 1 ? 's' : ''} (${e.left} left)`, 'deny');
          const m = S.enemies.find((q) => q.id === e.id);
          const laughs = e.etype === 'gull' ? ['MWAHAHAHA! MINE!!', 'AHAHA! CHUR FOR THE TINNY!'] : e.etype === 'possum' ? ['LOOOOL! COLD ONE SECURED!', 'AHAHAHA! CHEAP AS, BRO!'] : ['MWAHAHA! SKOL!!', 'AHAHA! YEAH NAH, OURS!'];
          const line = laughs[Math.floor(Math.random() * laughs.length)];
          if (m) pestSay(m, line);
          else hud.speech(line, () => ({ x: S.layout.goal.x, y: 3, z: S.layout.goal.z }), 'pest', 2.2);
          bazzaSay(['OI! GET BACK HERE!', 'NOT ME BEERS!!', 'Yeah, nah!'], false);
          hud.floater(`-${e.dmg} 🍺 HAHAHA!`, 'yeet', S.layout.goal.x, 2.6, S.layout.goal.z + 1);
          fx.emit(S.layout.goal.x, 1.5, S.layout.goal.z + 1, 18, { color: ['#ffd21f', '#ffffff', '#7fe3ff'], speed: 5, up: 3, life: 0.9, size: 0.22, gravity: 8 });
          break;
        }
        case 'waveStart': audio.play('horn'); hud.banner(`WAVE ${e.wave + 1}: ${e.name.toUpperCase()}`, 'Here they come — chuck another snag on!', '#ffd21f'); break;
        case 'levelClear': audio.play('win'); hud.banner(`LEVEL ${e.level} SORTED!`, 'Chucking the traps in the ute — new bach incoming…', '#4dff7a'); break;
        case 'levelStart': audio.play('horn'); hud.banner(`LEVEL ${e.level}`, `${e.name}${S.layout.forks ? ' · watch the forks — they\'ll take the other path' : ''}`, '#ffd21f'); hud.toast(`Traps refunded: +${e.refund} shrapnel · fridge restocked from the dairy`); break;
        case 'waveClear': audio.play('clear'); hud.banner('WAVE CLEARED — CHUR!', `+${e.bonus} shrapnel · build up, then press G`, '#4dff7a'); break;
        case 'playerHurt': hud.hurt(); audio.play('hurt', null, 0.1); if (Math.random() < 0.5) bazzaSay(BAZZA_HURT); cam.shake = Math.max(cam.shake, 0.08); break;
        case 'playerDead': hud.toast('Munted by a pine cone. Respawning…', 'deny'); break;
        case 'respawn': hud.toast(e.text); break;
        case 'msg': hud.toast(e.text); break;
        case 'deny': hud.toast(e.text, 'deny'); audio.play('deny', null, 0.2); break;
        case 'cone': audio.play('cone', null, 0.1); break;
        case 'coneHit': fx.emit(e.x, e.y, e.z, 10, { color: ['#7a4a22', '#4a2a10'], speed: 3, life: 0.5, size: 0.15, gravity: 9 }); break;
        case 'impact':
          fx.emit(e.x, e.y + 0.05, e.z, e.w === 'cone' ? 6 : 5, { color: e.w === 'cone' ? ['#7a4a22', '#4a2a10'] : ['#fff7b0', '#ffffff', '#e0ffb0'], speed: 2.5, up: 1.5, life: 0.4, size: 0.12, gravity: 8 });
          if (e.w !== 'cone') audio.play('impact', null, 0.05);
          break;
        case 'splash':
          audio.play('splat', null, 0.05);
          fx.emit(e.x, e.y + 0.2, e.z, 30, { color: ['#d2903d', '#8a4a1a', '#5a2d0c', '#f2d6a0'], speed: 6, up: 3, life: 0.8, size: 0.24, gravity: 12 });
          cam.shake = Math.max(cam.shake, 0.05);
          break;
        case 'blow': {
          audio.play('blow', null, 0.1);
          const fx0 = -Math.sin(e.yaw), fz0 = -Math.cos(e.yaw);
          fx.emit(e.x + fx0 * 0.8, e.y, e.z + fz0 * 0.8, 40, { color: ['#7fb04a', '#c7a04a', '#5a8a2a', '#e0e0d0'], dir: [fx0, 0.08, fz0], speed: 13, cone: 0.35, life: 0.6, size: 0.18, gravity: 1, drag: 2.5 });
          cam.kick += 1.5;
          break;
        }
        case 'squawk': if (t - lastSquawk > 0.7) { lastSquawk = t; audio.play('squawk'); } break;
        case 'spawn': fx.emit(e.x, 0.3, e.z, 8, { color: ['#d8d2bf', '#aaaaaa'], speed: 2, life: 0.6, size: 0.4, gravity: 0, grow: 0.5, alpha: 0.6 }); break;
        case 'land': fx.emit(e.x, e.y + 0.1, e.z, e.etype === 'mower' ? 14 : 6, { color: ['#c8b89a', '#8a7a5a'], speed: 2.5, life: 0.6, size: 0.35, gravity: 1, grow: 0.5, alpha: 0.6 }); break;
        case 'jandalHit': audio.play('slap', null, 0.04); hud.floater('SLAP!', 'trap', e.x, e.y + 0.6, e.z); fx.emit(e.x, e.y, e.z, 10, { color: ['#ffffff', '#2f6ff0'], speed: 4, life: 0.4, size: 0.15, gravity: 5 }); cam.shake = Math.max(cam.shake, 0.04); break;
        case 'jandalLand': audio.play('thud', null, 0.08); fx.emit(e.x, e.y + 0.05, e.z, 6, { color: ['#c8b89a', '#8a7a5a'], speed: 1.5, life: 0.5, size: 0.3, gravity: 1, grow: 0.4, alpha: 0.6 }); break;
        case 'dodge': {
          const lines = { swoop: ['MIIIINE!', 'Tally-ho!', 'Swooping in!'], jump: ['Nice try!', 'Hup!', 'Too slow, bro', 'Parkour!'], step: ['Nah yeah, nah', 'Saw that coming', 'Not today!'], dash: ['YOINK!', 'Missed me!', 'Ha!'], reroute: ['Other way, lads!', 'Shortcut!', 'Nah, round the back'] }[e.kind];
          const label = { swoop: 'SWOOP!', jump: 'JUMPED!', step: 'SIDESTEP!', dash: 'DODGED!', reroute: 'REROUTE!' }[e.kind];
          hud.floater(label, 'yeet', e.x, e.y + 1.8, e.z);
          const m = S.enemies.find((q) => q.id === e.id);
          if (m && (e.kind !== 'reroute' || Math.random() < 0.5)) pestSay(m, lines[Math.floor(Math.random() * lines.length)]);
          audio.play(e.kind === 'jump' ? 'jump' : 'dash', null, 0.15);
          if (e.kind !== 'reroute' && Math.random() < 0.25) bazzaSay(['Oi, cheater!', 'They\'re learning!', 'Clever little...', 'That\'s not fair!']);
          break;
        }
        case 'raiderShout': {
          audio.play('raiderRev', null, 0.1);
          const m = S.enemies.find((q) => q.id === e.id);
          const shouts = ['BAAAA-CHUR BRO!', 'BAAAA! PIE RUN!', 'BAAAA-OUTTA THE WAY!', 'BAAAA! BRAKES ARE COOKED!'];
          if (m) pestSay(m, shouts[Math.floor(Math.random() * shouts.length)]);
          hud.floater('BAAAA-CHUR BRO!', 'yeet', e.x, (e.y || 0) + 2.0, e.z);
          break;
        }
        case 'raiderBoom': {
          audio.play('raiderBoom', null, 0.08);
          cam.shake = Math.max(cam.shake, 0.35);
          cam.kick += 4;
          fx.emit(e.x, e.y + 0.8, e.z, 55, { color: ['#dfd5ba', '#2a2622', '#8a4a1a', '#f2c249', '#22dd44', '#cfd4da'], speed: 9.5, up: 5, life: 1.15, size: 0.3, gravity: 11 });
          hud.floater(e.trapped ? 'WOOL-SPLOSION! +35' : 'WOOL-SPLOSION!', 'crit', e.x, e.y + 1.8, e.z);
          bazzaSay(['SINGED WOOL EVERYWHERE!', 'MY PIES!!', 'WHOA, ANGRY RAM!'][Math.floor(Math.random() * 3)], true);
          break;
        }
        case 'chipsReady':
          audio.play('chipsReady');
          hud.banner('RAIN OF CHIPS READY!', 'Press F (or click the chip box) to call it in', '#ffd21f');
          bazzaSay('CHIPS ARE READY, BRO!', true);
          break;
        case 'chipsStart':
          audio.play('chipsCall'); cam.shake = 0.35; cam.kick += 10;
          hud.speech('IT\'S RAININ\' CHIPS!!!', bazzaPos, 'bazza', 2.6);
          audio.play('blurt', 20);
          for (const m of S.enemies) if (Math.random() < 0.5) pestSay(m, m.type === 'gull' ? ['...chips?', 'CHIPS?!', 'Is that... CHIPS?'][Math.floor(Math.random() * 3)] : m.type === 'possum' ? ['Uh oh', 'Not the chips!', 'Mum?'][Math.floor(Math.random() * 3)] : ['NO... NOT LIKE THIS', 'CARBS?!'][Math.floor(Math.random() * 2)]);
          break;
        case 'chipHit':
          hud.floater(e.etype === 'gull' ? 'WORTH IT!' : 'CHIPPED!', 'crit', e.x, e.y + 0.6, e.z);
          fx.emit(e.x, e.y, e.z, 18, { color: ['#f7c948', '#ffe9a0', '#ffffff', '#e8302a'], speed: 6, up: 3, life: 0.7, size: 0.22, gravity: 9 });
          audio.play('chipThunk', null, 0.03);
          break;
        case 'chipLand': fx.emit(e.x, e.y + 0.05, e.z, 3, { color: ['#f7c948', '#ffe9a0'], speed: 1.5, up: 1, life: 0.3, size: 0.1, gravity: 8 }); break;
        case 'chipsEnd':
          audio.play('win');
          hud.callout(e.kills >= 20 ? 'CHIP-NADO!' : e.kills >= 8 ? 'SWEET AS!' : 'CHUR!', `Rain of Chips: ${e.kills} pests sorted`);
          break;
        case 'jump': audio.play('jump'); if (Math.random() < 0.35) bazzaSay(BAZZA_JUMP); break;
        case 'splat': hud.splat(); audio.play('poosplat'); bazzaSay(['Aw, MATE!', 'Right in the mullet!', 'Not again!', 'Is that... yep.'], true); break;
        case 'poopLaunch': audio.play('squawk', null, 0.2); if (Math.random() < 0.4) { const g = S.enemies.find((q) => q.id === e.id); if (g) pestSay(g, ['Bombs away!', 'Special delivery!', 'Incoming!', 'Hehe, gotcha'][Math.floor(Math.random() * 4)]); } break;
        case 'honk': { audio.play('roar', null, 0.4); const v = enemies.get(e.id); if (v) v.honk = 1; const m = S.enemies.find((q) => q.id === e.id); if (m && Math.random() < 0.5) pestSay(m, PEST_LINES.mower[Math.floor(Math.random() * PEST_LINES.mower.length)]); break; }
        case 'taunt': { audio.play('giggle', null, 0.3); const m = S.enemies.find((q) => q.id === e.id); if (m) pestSay(m, TAUNT[Math.floor(Math.random() * TAUNT.length)]); break; }
        case 'dash': audio.play('dash'); fx.emit(e.x, e.y + 0.3, e.z, 10, { color: ['#ffffff', '#c8d8e8'], speed: 2, life: 0.4, size: 0.3, gravity: 0, alpha: 0.6 }); break;
        case 'swap': audio.play('swap'); hud.toast(e.w === 'pie' ? 'Mince Pie Launcher — splash damage, big arc' : 'L&P Fizz Cannon — aim high for cracker shots'); break;
        default: break;
      }
    }
  }

  function trapEvent(e) {
    const tr = e.trap;
    if (e.act === 'place') { audio.play('place'); fx.emit(tr.x, tr.y + 0.1, tr.z, 14, { color: ['#d8c8a8', '#ffffff'], speed: 2.5, life: 0.5, size: 0.3, gravity: 2, alpha: 0.7 }); return; }
    if (e.act === 'sell') { audio.play('sell'); hud.floater('+' + e.value, 'money', tr.x, tr.y + 1, tr.z); return; }
    if (e.act === 'disable') { fx.emit(tr.x, tr.y + 0.3, tr.z, 16, { color: ['#7a4a22', '#4a2a10'], speed: 3, life: 0.7, size: 0.2, gravity: 8 }); return; }
    if (e.act === 'warn') { if (tr.type === 'sizzle') audio.play('sizzleWarn', null, 0.2); return; }
    if (e.act !== 'fire') return;
    switch (tr.type) {
      case 'wet': audio.play('slip', null, 0.08); fx.emit(e.x, tr.y + 0.1, e.z, 10, { color: ['#bff0ff', '#7fd8ff', '#ffffff'], speed: 3, up: 2, life: 0.5, size: 0.14, gravity: 9 }); break;
      case 'marmite': audio.play('squelch', null, 0.08); fx.emit(e.x, tr.y + 0.1, e.z, 8, { color: ['#2c1606', '#3a1f0a'], speed: 2, up: 1.5, life: 0.5, size: 0.18, gravity: 8 }); break;
      case 'sizzle':
        audio.play('sizzle', null, 0.1);
        fx.emit(tr.x, tr.y + 0.4, tr.z, 40, { color: ['#ff7a1a', '#ffd23a', '#ff3a1a', '#fff2a0'], speed: 3, up: 5, life: 0.7, size: 0.3, gravity: -2, spread: 1.6 });
        fx.emit(tr.x, tr.y + 0.6, tr.z, 16, { color: ['#ffffff', '#dddddd'], speed: 1, up: 3, life: 1.2, size: 0.6, gravity: -1, grow: 1, alpha: 0.5, spread: 1.4 });
        break;
      case 'jandal': audio.play('twang', null, 0.06); fx.emit(tr.x + tr.wnx * 0.4, tr.floor + 0.85, tr.z + tr.wnz * 0.4, 8, { color: ['#ffffff', '#d8c8a8'], speed: 2, life: 0.35, size: 0.2, gravity: 0, alpha: 0.6 }); break;
      case 'zapper':
        audio.play('zap', null, 0.08);
        for (const g of e.targets || []) bolt(tr.x + tr.wnx * 0.18, tr.y, tr.z + tr.wnz * 0.18, g.x, g.y, g.z);
        for (const g of e.targets || []) fx.emit(g.x, g.y, g.z, 8, { color: ['#cfefff', '#66ccff', '#ffffff'], speed: 4, life: 0.3, size: 0.12, gravity: 4 });
        break;
      case 'catapult': audio.play('boing', null, 0.08); fx.emit(tr.x, tr.y + 0.3, tr.z, 16, { color: ['#d8c8a8', '#ffffff'], speed: 3, up: 2, life: 0.5, size: 0.3, gravity: 3, alpha: 0.7, spread: 1.5 }); hud.floater('BOING!', 'trap', tr.x, tr.y + 1.5, tr.z); break;
      case 'stomper': audio.play('stomp', null, 0.08); fx.emit(tr.x, tr.floor + 0.15, tr.z, 22, { color: ['#c8b89a', '#a8987a', '#ffffff'], speed: 4, life: 0.6, size: 0.35, gravity: 1, grow: 0.5, alpha: 0.7, spread: 1.6 }); cam.shake = Math.max(cam.shake, 0.08); break;
      case 'gate': audio.play('clang', null, 0.1); fx.emit(tr.x, tr.floor + 0.2, tr.z, 26, { color: ['#c8b89a', '#a8987a', '#ffffff'], speed: 4, life: 0.7, size: 0.4, gravity: 1, grow: 0.6, alpha: 0.7, spread: 2 }); cam.shake = Math.max(cam.shake, 0.12); break;
    }
  }

  const boltPos = [], boltCol = [];
  function update(dt, S, ctl, q) {
    t += dt;
    hitMark = Math.max(0, hitMark - dt);
    syncPlayer(dt, S, ctl);
    syncEnemies(dt, S);
    syncTraps(dt, S);
    updateGhost(ctl, q);

    // Rain of Chips pool
    const C = S.chips, n = Math.min(C.length, MAXCHIPS);
    for (let i = 0; i < n; i++) {
      const c = C[i];
      let m = chipPool[i];
      if (!m) { m = chipPool[i] = addMesh(root, chipGeo, chipMat, 0, 0, 0, { cast: true, receive: false }); }
      m.enabled = true;
      m.setLocalPosition(c.x, c.y, c.z);
      m.setLocalEulerAngles(c.spin * R2D, c.spin * 0.7 * R2D, c.spin * 0.3 * R2D);
      if (i % 6 === 0 && Math.random() < 0.5) fx.emit(c.x, c.y + 0.4, c.z, 1, { color: ['#fff3b0', '#ffd21f'], speed: 0.2, life: 0.35, size: 0.18, gravity: 0, alpha: 0.8 });
    }
    for (let i = n; i < chipPool.length; i++) chipPool[i].enabled = false;
    if (S.rain.active && S.rain.t > 1.2) cam.shake = Math.max(cam.shake, 0.06);

    pestChat -= dt;
    if (pestChat <= 0 && S.enemies.length) {
      pestChat = 2.5 + Math.random() * 3.5;
      const e = S.enemies[Math.floor(Math.random() * S.enemies.length)];
      if (Math.hypot(e.x - S.player.x, e.z - S.player.z) < 30) {
        const L = PEST_LINES[e.type]; pestSay(e, L[Math.floor(Math.random() * L.length)]);
        if (e.type === 'gull') audio.play('mine', null, 1); else if (e.type === 'possum') audio.play('giggle', null, 1);
      }
    }

    for (let i = 0; i < flyers.length; i++) {
      const m = flyers[i], f = S.flyers[i];
      m.enabled = !!f;
      if (!f) continue;
      m.setLocalPosition(f.x, f.y, f.z);
      m.setLocalEulerAngles((Math.sin(t * 13 + f.id) * 0.25) * R2D, (t * 26 + f.id) * R2D, (Math.cos(t * 11 + f.id) * 0.2) * R2D);
      if (Math.random() < 0.6) fx.emit(f.x, f.y, f.z, 1, { color: ['#ffffff', '#cfe0ff'], speed: 0.3, life: 0.25, size: 0.18, gravity: 0, alpha: 0.5 });
    }

    boltPos.length = 0; boltCol.length = 0;
    for (const b of bolts) {
      if (b.life > 0) {
        b.life -= dt;
        const a = Math.max(0, b.life / 0.16);
        if (a > 0) {
          const c = new Color(0.81 * a, 0.94 * a, 1.0 * a, 1);
          for (let i = 0; i < 9; i++) {
            boltPos.push(b.pts[i], b.pts[i + 1]);
            boltCol.push(c, c);
          }
        }
      }
    }
    if (boltPos.length) app.drawLines(boltPos, boltCol);

    let near = 99;
    for (const e of S.enemies) if (e.type === 'mower') near = Math.min(near, Math.hypot(e.x - S.player.x, e.z - S.player.z));
    audio.setMower(near < 40 ? 1 - near / 40 : 0);
  }

  return { update, updateCamera, titleCamera, handle, reset, cam, BZ, get hitMark() { return hitMark; } };
}
