// PlayCanvas geometry, material, and Entity helpers.
import {
  Entity, StandardMaterial, MeshInstance, Vec3, Color, Mat4, Quat, Geometry,
  BoxGeometry, SphereGeometry, CylinderGeometry, ConeGeometry, PlaneGeometry, TorusGeometry, CapsuleGeometry,
  Mesh, BLEND_NORMAL, BLEND_ADDITIVE, BLEND_NONE, CULLFACE_NONE, CULLFACE_BACK, calculateNormals,
} from 'playcanvas';
import { getDevice } from './device.js';

export const R2D = 180 / Math.PI;
export const D2R = Math.PI / 180;

export function pcColor(c, out = new Color()) {
  if (c instanceof Color) return out.copy(c);
  if (typeof c === 'number') {
    out.set(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 1);
    return out;
  }
  return out.fromString(c || '#ffffff');
}

export function mkMat(color = '#ffffff', o = {}) {
  const m = new StandardMaterial();
  m.useMetalness = true;
  if (o.unlit) {
    m.diffuse.set(0, 0, 0);
    m.emissive.copy(pcColor(color));
    m.emissiveIntensity = o.emissiveIntensity ?? 1;
  } else {
    m.diffuse.copy(pcColor(color));
    m.metalness = o.metalness ?? 0;
    m.gloss = 1 - (o.roughness ?? 0.7);
    if (o.emissive) {
      m.emissive.copy(pcColor(o.emissive));
      m.emissiveIntensity = o.emissiveIntensity ?? 1;
    }
  }
  if (o.map) m.diffuseMap = o.map;
  if (o.normalMap) { m.normalMap = o.normalMap; m.bumpiness = o.bumpScale ?? 1; }
  if (o.roughnessMap) { m.glossMap = o.roughnessMap; m.glossInvert = true; }
  if (o.emissiveMap) m.emissiveMap = o.emissiveMap;
  if (o.clearcoat) { m.clearCoat = o.clearcoat; m.clearCoatGloss = 1 - (o.clearcoatRoughness ?? 0.08); }
  if (o.repeat) {
    const [rx, ry] = o.repeat;
    m.diffuseMapTiling.set(rx, ry);
    m.normalMapTiling.set(rx, ry);
    m.glossMapTiling.set(rx, ry);
  }
  if (o.transparent || (o.opacity !== undefined && o.opacity < 1)) {
    m.opacity = o.opacity ?? 1;
    m.blendType = o.additive ? BLEND_ADDITIVE : BLEND_NORMAL;
    m.depthWrite = o.depthWrite ?? false;
  } else {
    m.blendType = BLEND_NONE;
  }
  m.cull = o.doubleSide ? CULLFACE_NONE : CULLFACE_BACK;
  m.update();
  return m;
}

export function xformGeom(geom, { rx = 0, ry = 0, rz = 0, tx = 0, ty = 0, tz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  const m = new Mat4().setTRS(new Vec3(tx, ty, tz), new Quat().setFromEulerAngles(rx * R2D, ry * R2D, rz * R2D), new Vec3(sx, sy, sz));
  const p = geom.positions, n = geom.normals;
  const v = new Vec3();
  for (let i = 0; i < p.length; i += 3) {
    v.set(p[i], p[i + 1], p[i + 2]);
    m.transformPoint(v, v);
    p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z;
  }
  if (n) {
    for (let i = 0; i < n.length; i += 3) {
      v.set(n[i], n[i + 1], n[i + 2]);
      m.transformVector(v, v);
      v.normalize();
      n[i] = v.x; n[i + 1] = v.y; n[i + 2] = v.z;
    }
  }
  return geom;
}

export const geo = {
  box: (x, y, z) => Mesh.fromGeometry(getDevice(), new BoxGeometry({ halfExtents: new Vec3(x / 2, y / 2, z / 2) })),
  sphere: (r, seg = 16) => Mesh.fromGeometry(getDevice(), new SphereGeometry({ radius: r, latitudeBands: Math.max(6, seg), longitudeBands: Math.max(8, seg) })),
  cyl: (rt, rb, h, seg = 12) => Mesh.fromGeometry(getDevice(), rt === rb
    ? new CylinderGeometry({ radius: rt, height: h, capSegments: seg })
    : new ConeGeometry({ baseRadius: rb, peakRadius: rt, height: h, capSegments: seg })),
  cone: (r, h, seg = 10) => Mesh.fromGeometry(getDevice(), new ConeGeometry({ baseRadius: r, peakRadius: 0, height: h, capSegments: seg })),
  capsule: (r, len) => Mesh.fromGeometry(getDevice(), new CapsuleGeometry({ radius: r, height: len + r * 2 })),
  torus: (ringR, tubeR, sides = 10, segs = 18) => Mesh.fromGeometry(getDevice(), xformGeom(new TorusGeometry({ tubeRadius: tubeR, ringRadius: ringR, segments: segs, sides }), { rx: Math.PI / 2 })),
  plane: (w, h) => Mesh.fromGeometry(getDevice(), xformGeom(new PlaneGeometry({ width: w, length: h }), { rx: Math.PI / 2 })),
  circle: (r, seg = 20) => Mesh.fromGeometry(getDevice(), xformGeom(new CylinderGeometry({ radius: r, height: 0.004, capSegments: seg }), { rx: Math.PI / 2 })),
  fromGeom: (g) => Mesh.fromGeometry(getDevice(), g),
};

export function geoTube(pts, r, segs = 12, radSegs = 6) {
  const pos = [], idx = [], uvs = [];
  const sampled = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * (pts.length - 1);
    const k = Math.min(pts.length - 2, Math.floor(t));
    const f = t - k;
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
    const f2 = f * f, f3 = f2 * f;
    const interp = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f2 + (-a + 3 * b - 3 * c + d) * f3);
    sampled.push(new Vec3(interp(p0.x, p1.x, p2.x, p3.x), interp(p0.y, p1.y, p2.y, p3.y), interp(p0.z, p1.z, p2.z, p3.z)));
  }
  const up = new Vec3(0, 0, 1);
  for (let i = 0; i <= segs; i++) {
    const p = sampled[i];
    const tang = new Vec3().sub2(sampled[Math.min(segs, i + 1)], sampled[Math.max(0, i - 1)]).normalize();
    const binorm = new Vec3().cross(tang, Math.abs(tang.dot(up)) > 0.9 ? new Vec3(1, 0, 0) : up).normalize();
    const norm = new Vec3().cross(binorm, tang).normalize();
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(p.x + (norm.x * ca + binorm.x * sa) * r, p.y + (norm.y * ca + binorm.y * sa) * r, p.z + (norm.z * ca + binorm.z * sa) * r);
      uvs.push(i / segs, j / radSegs);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * (radSegs + 1) + j, b = a + radSegs + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new Geometry();
  g.positions = pos; g.uvs = uvs; g.indices = idx;
  g.normals = calculateNormals(pos, idx);
  return Mesh.fromGeometry(getDevice(), g);
}

export function geoExtrude(ring2D, depth) {
  const n = ring2D.length, pos = [], idx = [], uvs = [];
  let cx = 0, cy = 0;
  for (const [x, y] of ring2D) { cx += x; cy += y; }
  cx /= n; cy /= n;
  // front (+z) & back (0) center verts
  pos.push(cx, cy, depth, cx, cy, 0);
  uvs.push(0.5, 0.5, 0.5, 0.5);
  for (let i = 0; i < n; i++) {
    const [x, y] = ring2D[i];
    pos.push(x, y, depth, x, y, 0);
    uvs.push(x * 0.5 + 0.5, y * 0.5 + 0.5, x * 0.5 + 0.5, y * 0.5 + 0.5);
  }
  for (let i = 0; i < n; i++) {
    const nxt = (i + 1) % n;
    const f0 = 2 + i * 2, f1 = 2 + nxt * 2, b0 = f0 + 1, b1 = f1 + 1;
    idx.push(0, f0, f1, 1, b1, b0, f0, b0, b1, f0, b1, f1);
  }
  const g = new Geometry();
  g.positions = pos; g.uvs = uvs; g.indices = idx;
  g.normals = calculateNormals(pos, idx);
  return Mesh.fromGeometry(getDevice(), g);
}

export function ent(parent, x = 0, y = 0, z = 0) {
  const e = new Entity();
  e.setLocalPosition(x, y, z);
  if (parent) parent.addChild(e);
  return e;
}

export function addMesh(parent, mesh, material, x = 0, y = 0, z = 0, o = {}) {
  const e = new Entity();
  e.addComponent('render', {
    meshInstances: [new MeshInstance(mesh, material)],
    castShadows: o.cast !== false,
    receiveShadows: o.receive !== false,
  });
  e.setLocalPosition(x, y, z);
  e.setLocalEulerAngles((o.rx || 0) * R2D, (o.ry || 0) * R2D, (o.rz || 0) * R2D);
  if (o.sx || o.sy || o.sz) e.setLocalScale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  if (parent) parent.addChild(e);
  return e;
}

export function setEntityMat(root, mat) {
  for (const r of root.findComponents('render')) {
    for (const mi of r.meshInstances) mi.material = mat;
  }
}
