// Visual effects: pooled PlayCanvas billboard particle mesh + pooled projectile / pickup entities.
import {
  Entity, Mesh, MeshInstance, VertexFormat, VertexBuffer, IndexBuffer,
  SEMANTIC_POSITION, SEMANTIC_COLOR, TYPE_FLOAT32, BUFFER_DYNAMIC, BUFFER_STATIC, INDEXFORMAT_UINT16,
  PRIMITIVE_TRIANGLES, Vec3, Color,
} from 'playcanvas';
import { getDevice } from './device.js';
import { geo, mkMat, addMesh, ent, R2D, pcColor } from './pcutil.js';

const N = 1200;

export function createFX(root) {
  const dev = getDevice();
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
  const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N), drag = new Float32Array(N), grow = new Float32Array(N), baseA = new Float32Array(N);

  const fmt = new VertexFormat(dev, [
    { semantic: SEMANTIC_POSITION, components: 3, type: TYPE_FLOAT32 },
    { semantic: SEMANTIC_COLOR, components: 4, type: TYPE_FLOAT32 },
  ]);
  const vb = new VertexBuffer(dev, fmt, N * 4, { usage: BUFFER_DYNAMIC });
  const idxData = new Uint16Array(N * 6);
  for (let i = 0; i < N; i++) {
    const v = i * 4, k = i * 6;
    idxData[k] = v; idxData[k + 1] = v + 1; idxData[k + 2] = v + 2;
    idxData[k + 3] = v; idxData[k + 4] = v + 2; idxData[k + 5] = v + 3;
    life[i] = 0; pos[i * 3 + 1] = -999;
  }
  const ib = new IndexBuffer(dev, INDEXFORMAT_UINT16, N * 6, BUFFER_STATIC, idxData);
  const pMesh = new Mesh(dev);
  pMesh.vertexBuffer = vb;
  pMesh.indexBuffer[0] = ib;
  pMesh.primitive[0] = { type: PRIMITIVE_TRIANGLES, base: 0, count: N * 6, indexed: true };

  const pMat = mkMat('#ffffff', { unlit: true, transparent: true, opacity: 1, depthWrite: false, doubleSide: true });
  pMat.vertexColors = true;
  pMat.update();

  const pEnt = new Entity('fxParticles');
  pEnt.addComponent('render', { meshInstances: [new MeshInstance(pMesh, pMat)], castShadows: false, receiveShadows: false });
  root.addChild(pEnt);

  let head = 0;
  const c = new Color();
  function emit(x, y, z, n, o = {}) {
    const color = o.color || '#ffffff', spd = o.speed ?? 3, lf = o.life ?? 0.8, sz = o.size ?? 0.25;
    const colors = Array.isArray(color) ? color : [color];
    for (let k = 0; k < n; k++) {
      const i = head; head = (head + 1) % N;
      const sp = o.spread ?? 0.1;
      pos[i * 3] = x + (Math.random() - 0.5) * sp; pos[i * 3 + 1] = y + (Math.random() - 0.5) * sp; pos[i * 3 + 2] = z + (Math.random() - 0.5) * sp;
      let vx = (Math.random() - 0.5) * 2, vy = (Math.random() - 0.5) * 2, vz = (Math.random() - 0.5) * 2;
      const l = Math.hypot(vx, vy, vz) || 1, s = spd * (0.4 + Math.random() * 0.6);
      vx = (vx / l) * s; vy = (vy / l) * s; vz = (vz / l) * s;
      if (o.dir) { vx = vx * (o.cone ?? 0.3) + o.dir[0] * s; vy = vy * (o.cone ?? 0.3) + o.dir[1] * s; vz = vz * (o.cone ?? 0.3) + o.dir[2] * s; }
      vel[i * 3] = vx; vel[i * 3 + 1] = vy + (o.up ?? 0); vel[i * 3 + 2] = vz;
      pcColor(colors[(Math.random() * colors.length) | 0], c);
      col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = o.alpha ?? 1;
      baseA[i] = o.alpha ?? 1;
      max[i] = life[i] = lf * (0.6 + Math.random() * 0.4);
      size[i] = sz * (0.6 + Math.random() * 0.8); grav[i] = o.gravity ?? 9; drag[i] = o.drag ?? 1.5; grow[i] = o.grow ?? 0;
    }
  }

  // ---- projectile / pickup pools
  const pools = {};
  const mk = (name, n, build) => {
    const g = ent(root);
    const items = [];
    for (let i = 0; i < n; i++) { const m = build(g); m.enabled = false; items.push(m); }
    pools[name] = items;
  };
  const fizzMat = mkMat('#fff27a', { unlit: true });
  mk('fizz', 60, (g) => addMesh(g, geo.sphere(0.09, 8), fizzMat, 0, 0, 0, { sz: 3, cast: false }));
  const pieMat = mkMat('#d2903d', { roughness: 0.6 });
  mk('pie', 16, (g) => addMesh(g, geo.cyl(0.2, 0.17, 0.1, 12), pieMat, 0, 0, 0, { cast: false }));
  const coneMat = mkMat('#7a4a22', { roughness: 1 });
  mk('cone', 30, (g) => addMesh(g, geo.cone(0.11, 0.26, 8), coneMat, 0, 0, 0, { cast: false }));
  const poopMat = mkMat('#f4f2ea', { roughness: 0.4 });
  mk('poop', 30, (g) => addMesh(g, geo.sphere(0.11, 8), poopMat, 0, 0, 0, { sy: 0.7, sz: 1.3, cast: false }));
  const coinMat = mkMat('#ffcc33', { metalness: 0.9, roughness: 0.25, emissive: '#6a4a00', emissiveIntensity: 0.6 });
  mk('coin', 60, (g) => addMesh(g, geo.cyl(0.2, 0.2, 0.05, 14), coinMat, 0, 0, 0, { rx: Math.PI / 2, cast: false }));

  function syncPool(name, list, fn) {
    const items = pools[name];
    let j = 0;
    for (let i = 0; i < list.length && j < items.length; i++) { const it = list[i]; if (!fn(items[j], it)) continue; items[j].enabled = true; j++; }
    for (; j < items.length; j++) items[j].enabled = false;
  }

  let t = 0;
  const _tgt = new Vec3(), _r = new Vec3(), _u = new Vec3();
  function update(dt, S, camera) {
    t += dt;
    _r.copy(camera.right); _u.copy(camera.up);
    const vData = new Float32Array(vb.lock());
    for (let i = 0; i < N; i++) {
      const o = i * 28; // 4 verts * 7 floats (x,y,z, r,g,b,a)
      if (life[i] <= 0) {
        for (let k = 0; k < 4; k++) { vData[o + k * 7 + 1] = -999; vData[o + k * 7 + 6] = 0; }
        continue;
      }
      life[i] -= dt;
      if (life[i] <= 0) {
        for (let k = 0; k < 4; k++) { vData[o + k * 7 + 1] = -999; vData[o + k * 7 + 6] = 0; }
        continue;
      }
      const dr = Math.max(0, 1 - drag[i] * dt);
      vel[i * 3] *= dr; vel[i * 3 + 1] = vel[i * 3 + 1] * dr - grav[i] * dt; vel[i * 3 + 2] *= dr;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      size[i] += grow[i] * dt;
      const a = Math.min(1, (life[i] / max[i]) * 2.5) * baseA[i];
      const hs = size[i] * 0.55;
      const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
      const rx = _r.x * hs, ry = _r.y * hs, rz = _r.z * hs;
      const ux = _u.x * hs, uy = _u.y * hs, uz = _u.z * hs;
      const cr = col[i * 4], cg = col[i * 4 + 1], cb = col[i * 4 + 2];
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let k = 0; k < 4; k++) {
        const sx = corners[k][0], sy = corners[k][1], vo = o + k * 7;
        vData[vo] = px + rx * sx + ux * sy;
        vData[vo + 1] = py + ry * sx + uy * sy;
        vData[vo + 2] = pz + rz * sx + uz * sy;
        vData[vo + 3] = cr; vData[vo + 4] = cg; vData[vo + 5] = cb; vData[vo + 6] = a;
      }
    }
    vb.unlock();

    syncPool('fizz', S.shots, (m, s) => { if (s.w !== 'fizz') return false; m.setLocalPosition(s.x, s.y, s.z); m.lookAt(_tgt.set(s.x + s.vx, s.y + s.vy, s.z + s.vz)); if (Math.random() < 0.5) emit(s.x, s.y, s.z, 1, { color: ['#fff7b0', '#ffe066'], speed: 0.4, life: 0.25, size: 0.12, gravity: -1 }); return true; });
    syncPool('pie', S.shots, (m, s) => { if (s.w !== 'pie') return false; m.setLocalPosition(s.x, s.y, s.z); m.setLocalEulerAngles((t * 12) * R2D, 0, 0); return true; });
    syncPool('cone', S.cones, (m, cn) => { if (cn.kind === 'poop') return false; m.setLocalPosition(cn.x, cn.y, cn.z); m.setLocalEulerAngles((t * 9) * R2D, (t * 5) * R2D, 0); return true; });
    syncPool('poop', S.cones, (m, cn) => { if (cn.kind !== 'poop') return false; m.setLocalPosition(cn.x, cn.y, cn.z); m.lookAt(_tgt.set(cn.x + cn.vx, cn.y + cn.vy, cn.z + cn.vz)); return true; });
    syncPool('coin', S.pickups, (m, p) => { m.setLocalPosition(p.x, p.y + Math.sin(t * 5 + p.id) * 0.08, p.z); m.setLocalEulerAngles(90, 0, (t * 6 + p.id) * R2D); return true; });
  }

  return { emit, update };
}
