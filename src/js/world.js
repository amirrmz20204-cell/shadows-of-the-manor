// World: the mansion layout, merged static geometry, props, doors, pickups, lights.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tex, normalOf, makePaintingTexture, makeGlowTexture } from './textures.js';
import { buildWorldB } from './world_b.js';

export const CELL = 3.0;
export const WALL_H = 3.25;
export const WALL_T = 0.26;
export const DOOR_W = 1.35;
export const DOOR_H = 2.35;
export const COLS = 16;
export const ROWS = 12;
const PI = Math.PI;

export const ROOM_DEFS = [
  { id: 'library', x1: 1, z1: 1, x2: 3, z2: 5, floor: 'woodfloor', wall: 'wallpaper', label: 'کتابخانه' },
  { id: 'bedroom', x1: 5, z1: 1, x2: 8, z2: 5, floor: 'parquet', wall: 'wallpaper', label: 'اتاق خواب پدری' },
  { id: 'bath', x1: 10, z1: 1, x2: 11, z2: 2, floor: 'tiles', wall: 'tiles', label: 'حمام' },
  { id: 'kitchen', x1: 10, z1: 3, x2: 11, z2: 5, floor: 'tiles', wall: 'plaster', label: 'آشپزخانه' },
  { id: 'nursery', x1: 13, z1: 1, x2: 14, z2: 5, floor: 'woodfloor', wall: 'wallpaper', label: 'اتاق کودک' },
  { id: 'corridor', x1: 1, z1: 6, x2: 14, z2: 6, floor: 'carpet', wall: 'wallpaper', label: 'راهرو' },
  { id: 'living', x1: 1, z1: 7, x2: 4, z2: 10, floor: 'woodfloor', wall: 'wallpaper', label: 'اتاق نشیمن' },
  { id: 'foyer', x1: 5, z1: 7, x2: 10, z2: 10, floor: 'parquet', wall: 'wallpaper', label: 'سرسرا' },
  { id: 'dining', x1: 11, z1: 7, x2: 14, z2: 10, floor: 'parquet', wall: 'wallpaper', label: 'اتاق غذاخوری' },
];

export const DOOR_DEFS = [
  { id: 'kitchenDoor', cx: 11, cz: 5, side: 'S', sign: 1, label: 'آشپزخانه' },
  { id: 'bathDoor', cx: 10, cz: 2, side: 'S', sign: -1, label: 'حمام' },
  { id: 'nurseryDoor', cx: 13, cz: 5, side: 'S', sign: 1, label: 'اتاق کودک' },
  { id: 'bedroomDoor', cx: 6, cz: 5, side: 'S', sign: 1, lock: 'bedroomKey', label: 'اتاق خواب پدری' },
  { id: 'libraryDoor', cx: 2, cz: 5, side: 'S', sign: 1, lock: 'libraryKey', label: 'کتابخانه' },
  { id: 'livingDoor', cx: 4, cz: 8, side: 'E', sign: -1, label: 'اتاق نشیمن' },
  { id: 'diningDoor', cx: 11, cz: 8, side: 'W', sign: 1, label: 'اتاق غذاخوری' },
  { id: 'frontDoor', cx: 8, cz: 10, side: 'S', width: 2.0, lock: 'masterKey', isExit: true, label: 'درِ اصلی' },
];

// Open archway between the corridor and the foyer (no wall, no door).
const OPEN_EDGES = new Set([5, 6, 7, 8, 9, 10].map((c) => `h:${c}:7`));

// Moonlit windows drawn on the inner face of outer walls: [edgeKey, offsetAlongWall, width, height]
const WINDOWS = [
  ['h:2:11', 0, 1.5, 1.9], ['h:11:11', -1.5, 1.5, 1.9], ['h:2:7', 0, 1.4, 1.8], ['h:14:1', 0, 1.3, 1.8],
];

// ---------------------------------------------------------------------------
// Geometry builder: merges static geometry per material into few draw calls.
// ---------------------------------------------------------------------------
class Builder {
  constructor() { this.buckets = new Map(); this.colliders = []; }
  push(geo, mat) {
    let a = this.buckets.get(mat);
    if (!a) this.buckets.set(mat, (a = []));
    a.push(geo);
  }
  add(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
    g.applyMatrix4(m);
    this.push(g, mat);
  }
  static scaleBoxUV(g, w, h, d, uv) {
    if (!uv) return g;
    const a = g.attributes.uv;
    for (let i = 0; i < a.count; i++) {
      let su, sv;
      if (i < 8) { su = d; sv = h; } else if (i < 16) { su = w; sv = d; } else { su = w; sv = h; }
      a.setXY(i, a.getX(i) * su / uv, a.getY(i) * sv / uv);
    }
    return g;
  }
  box(w, h, d, mat, x, y, z, ry = 0, uv = 0, rx = 0, rz = 0) {
    this.add(Builder.scaleBoxUV(new THREE.BoxGeometry(w, h, d), w, h, d, uv), mat, x, y, z, rx, ry, rz);
  }
  cyl(rt, rb, h, mat, x, y, z, seg = 10, uv = 0, rx = 0, rz = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    if (uv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * (rt + rb) * PI / uv, a.getY(i) * h / uv); }
    this.add(g, mat, x, y, z, rx, 0, rz);
  }
  sphere(r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 10) {
    this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), mat, x, y, z, 0, 0, 0, sx, sy, sz);
  }
  torus(r, t, mat, x, y, z, rx = 0, ry = 0, rz = 0, rs = 8, ts = 16) {
    this.add(new THREE.TorusGeometry(r, t, rs, ts), mat, x, y, z, rx, ry, rz);
  }
  plane(w, d, mat, x, y, z, ry = 0, uv = 0, vertical = false) {
    const g = new THREE.PlaneGeometry(w, d);
    if (uv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * w / uv, a.getY(i) * d / uv); }
    if (vertical) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m); }
    else { g.rotateX(-PI / 2); g.rotateY(ry); g.translate(x, y, z); }
    this.push(g, mat);
  }
  collider(x1, z1, x2, z2, tag = '') {
    const c = { x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2), active: true, tag };
    this.colliders.push(c);
    return c;
  }
  build(parent) {
    for (const [mat, arr] of this.buckets) {
      const merged = mergeGeometries(arr, false);
      arr.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}

// A placer rotates local furniture coordinates by a multiple of 90° around Y.
export class Placer {
  constructor(B, cx, cz, rot = 0, mats) { this.B = B; this.cx = cx; this.cz = cz; this.rot = rot; this.c = Math.cos(rot); this.s = Math.sin(rot); this.mats = mats; }
  w(lx, lz) { return [this.cx + lx * this.c + lz * this.s, this.cz - lx * this.s + lz * this.c]; }
  box(w, h, d, mat, lx, ly, lz, uv = 0, ry = 0) { const [x, z] = this.w(lx, lz); this.B.box(w, h, d, mat, x, ly, z, this.rot + ry, uv); }
  cyl(rt, rb, h, mat, lx, ly, lz, seg = 10, uv = 0) { const [x, z] = this.w(lx, lz); this.B.cyl(rt, rb, h, mat, x, ly, z, seg, uv); }
  sphere(r, mat, lx, ly, lz, sx = 1, sy = 1, sz = 1) { const [x, z] = this.w(lx, lz); this.B.sphere(r, mat, x, ly, z, sx, sy, sz); }
  torus(r, t, mat, lx, ly, lz, rx = 0, ry = 0, rz = 0) { const [x, z] = this.w(lx, lz); this.B.torus(r, t, mat, x, ly, z, rx, this.rot + ry, rz); }
  plane(w, d, mat, lx, ly, lz, uv = 0) { const [x, z] = this.w(lx, lz); this.B.plane(w, d, mat, x, ly, z, this.rot, uv); }
  vplane(w, h, mat, lx, ly, lz) { const [x, z] = this.w(lx, lz); this.B.plane(w, h, mat, x, ly, z, this.rot, 0, true); }
  pt(lx, ly, lz) { const [x, z] = this.w(lx, lz); return new THREE.Vector3(x, ly, z); }
  col(x1, z1, x2, z2, tag = '') { const [ax, az] = this.w(x1, z1); const [bx, bz] = this.w(x2, z2); return this.B.collider(ax, az, bx, bz, tag); }
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------
export function createMaterials() {
  const std = (name, o = {}) => {
    const n = normalOf(name);
    const m = new THREE.MeshStandardMaterial({ map: tex(name), roughness: 0.9, metalness: 0, envMapIntensity: 0.55, ...o });
    if (n) { m.normalMap = n; m.normalScale.set(o.ns ?? 1.0, o.ns ?? 1.0); }
    delete m.ns;
    return m;
  };
  const M = {
    wallpaper: std('wallpaper', { roughness: 0.94, color: 0xc4bdb0 }),
    plasterWall: std('plaster', { roughness: 0.96, color: 0xa39d90 }),
    tilesWall: std('tiles', { roughness: 0.42, color: 0xb0aba1, envMapIntensity: 0.9 }),
    ceil: std('plaster', { roughness: 1, color: 0x5f5c55 }),
    woodfloor: std('woodfloor', { roughness: 0.68, color: 0xb9a58f, envMapIntensity: 0.7 }),
    parquet: std('parquet', { roughness: 0.58, color: 0xbba78e, envMapIntensity: 0.8 }),
    carpet: std('carpet', { roughness: 1, color: 0xd8cfc6, envMapIntensity: 0.2 }),
    tilesFloor: std('tiles', { roughness: 0.38, color: 0xa6a197, envMapIntensity: 1.0 }),
    wood: std('wood', { roughness: 0.62, color: 0x9a8168, envMapIntensity: 0.6 }),
    door: std('door', { roughness: 0.72, color: 0xa08a72, envMapIntensity: 0.6 }),
    curtain: std('curtain', { roughness: 0.95, color: 0xb8a8a0, envMapIntensity: 0.15 }),
    trim: std('wood', { roughness: 0.66, color: 0x4d3b2b, envMapIntensity: 0.55 }),
    woodDark: std('wood', { roughness: 0.62, color: 0x231710, envMapIntensity: 0.5 }),
    fabric: std('fabric', { roughness: 0.98, color: 0xc9b8b0, envMapIntensity: 0.15 }),
    fabricGreen: std('fabric', { roughness: 0.98, color: 0x6f8a78, envMapIntensity: 0.15 }),
    chairSeat: std('fabric', { roughness: 0.95, color: 0x8a6f62, envMapIntensity: 0.15 }),
    metal: std('metal', { roughness: 0.34, metalness: 0.85, color: 0xb8bcc4, envMapIntensity: 1.2 }),
    gold: std('metal', { roughness: 0.28, metalness: 0.9, color: 0xc9a24a, emissive: 0x3a2808, emissiveIntensity: 0.5, envMapIntensity: 1.3 }),
    white: std('plaster', { roughness: 0.22, color: 0xd9d3c6, envMapIntensity: 0.9 }),
    stone: std('plaster', { roughness: 0.93, color: 0x554f48 }),
    black: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, envMapIntensity: 0.1 }),
    paper: std('paper', { roughness: 0.95, color: 0xe8dcc0, envMapIntensity: 0.2 }),
    books: std('books', { roughness: 0.92, color: 0xcfc7ba, envMapIntensity: 0.25 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffd28a, fog: false }),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a22, fog: false }),
    glass: new THREE.MeshStandardMaterial({ map: tex('glass'), emissive: 0xdfe8ff, emissiveMap: tex('glass'), emissiveIntensity: 0.55, roughness: 0.12, metalness: 0, color: 0x223355, envMapIntensity: 1.0 }),
    shadowGlass: new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 0.08, metalness: 0.6, emissive: 0x0a1220, emissiveIntensity: 0.4, envMapIntensity: 1.4 }),
    // soft moonlit haze that sits in every window and spills a little onto the wall
    windowGlow: new THREE.MeshBasicMaterial({ map: makeGlowTexture(), color: 0x6f93e0, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }),
  };
  for (let i = 0; i < 4; i++) M['painting' + i] = new THREE.MeshStandardMaterial({ map: makePaintingTexture(i), roughness: 0.7, envMapIntensity: 0.35 });
  return M;
}

// ---------------------------------------------------------------------------
// Generic furniture (all placed through a Placer; local -z is the "front")
// ---------------------------------------------------------------------------
export function chair(P, mat = P.mats.wood, seat = P.mats.chairSeat) {
  P.box(0.46, 0.06, 0.46, seat, 0, 0.46, 0);
  P.box(0.46, 0.62, 0.06, mat, 0, 0.82, 0.21);
  for (const sx of [-0.2, 0.2]) { P.box(0.05, 0.46, 0.05, mat, sx, 0.23, -0.2); P.box(0.05, 0.95, 0.05, mat, sx, 0.475, 0.21); }
  P.col(-0.25, -0.25, 0.25, 0.28, 'chair');
}
export function armchair(P, fabric = P.mats.fabric) {
  P.box(0.86, 0.34, 0.82, fabric, 0, 0.26, 0);
  P.box(0.86, 0.72, 0.2, fabric, 0, 0.72, 0.33);
  P.box(0.16, 0.62, 0.8, fabric, -0.42, 0.52, 0.02);
  P.box(0.16, 0.62, 0.8, fabric, 0.42, 0.52, 0.02);
  P.box(0.56, 0.14, 0.58, fabric, 0, 0.49, -0.04);
  for (const sx of [-0.36, 0.36]) for (const sz of [-0.32, 0.32]) P.box(0.08, 0.12, 0.08, P.mats.woodDark, sx, 0.06, sz);
  P.col(-0.5, -0.44, 0.5, 0.46, 'armchair');
}
export function table(P, w, d, h = 0.78, mat = P.mats.wood) {
  P.box(w, 0.07, d, mat, 0, h, 0, 1.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box(0.09, h, 0.09, mat, sx * (w / 2 - 0.1), h / 2, sz * (d / 2 - 0.1));
  P.col(-w / 2, -d / 2, w / 2, d / 2, 'table');
}
export function wardrobe(P, mats = P.mats) {
  P.box(1.5, 2.25, 0.62, mats.wood, 0, 1.125, 0, 1.4);
  P.box(1.62, 0.14, 0.7, mats.woodDark, 0, 2.32, 0);
  P.box(0.68, 1.95, 0.04, mats.trim, -0.36, 1.12, -0.32, 1.0);
  P.box(0.68, 1.95, 0.04, mats.trim, 0.36, 1.12, -0.32, 1.0);
  P.box(0.03, 0.2, 0.05, mats.gold, -0.06, 1.12, -0.36);
  P.box(0.03, 0.2, 0.05, mats.gold, 0.06, 1.12, -0.36);
  P.col(-0.78, -0.36, 0.78, 0.36, 'wardrobe');
}
export function bookshelf(P, w, h = 2.95, mats = P.mats) {
  P.box(w, h, 0.36, mats.woodDark, 0, h / 2, 0);
  P.box(w - 0.16, 0.1, 0.4, mats.wood, 0, h + 0.02, 0);
  P.vplane(w - 0.14, h - 0.2, mats.books, 0, h / 2, -0.185);
  P.col(-w / 2, -0.2, w / 2, 0.2, 'bookshelf');
}
export function painting(P, w, h, mat, y = 1.7, frame = P.mats.woodDark) {
  P.vplane(w, h, mat, 0, y, -0.042);
  P.box(w + 0.12, 0.07, 0.06, frame, 0, y + h / 2 + 0.035, -0.03);
  P.box(w + 0.12, 0.07, 0.06, frame, 0, y - h / 2 - 0.035, -0.03);
  P.box(0.07, h + 0.07, 0.06, frame, -(w / 2 + 0.035), y, -0.03);
  P.box(0.07, h + 0.07, 0.06, frame, w / 2 + 0.035, y, -0.03);
}
export function windowFrame(P, w, h, y = 1.65, mats = P.mats) {
  P.vplane(w * 2.1, h * 1.75, mats.windowGlow, 0, y, -0.021);
  P.vplane(w, h, mats.glass, 0, y, -0.03);
  P.box(w + 0.16, 0.1, 0.1, mats.trim, 0, y + h / 2 + 0.05, -0.05);
  P.box(w + 0.22, 0.09, 0.16, mats.trim, 0, y - h / 2 - 0.045, -0.07);
  P.box(0.09, h + 0.1, 0.1, mats.trim, -(w / 2 + 0.045), y, -0.05);
  P.box(0.09, h + 0.1, 0.1, mats.trim, w / 2 + 0.045, y, -0.05);
  P.box(0.05, h, 0.06, mats.trim, 0, y, -0.05);
  P.box(w, 0.05, 0.06, mats.trim, 0, y, -0.05);
  // curtains
  P.box(0.28, h + 0.5, 0.1, mats.curtain, -(w / 2 + 0.2), y - 0.05, -0.13);
  P.box(0.28, h + 0.5, 0.1, mats.curtain, w / 2 + 0.2, y - 0.05, -0.13);
  P.box(w + 0.9, 0.05, 0.05, mats.woodDark, 0, y + h / 2 + 0.3, -0.13);
}
export function sconce(P, mats = P.mats) {
  P.box(0.1, 0.22, 0.05, mats.metal, 0, 1.95, -0.04);
  P.box(0.05, 0.05, 0.16, mats.metal, 0, 1.9, -0.12);
  P.cyl(0.11, 0.07, 0.16, mats.metal, 0, 1.98, -0.2, 8);
  P.sphere(0.05, mats.flame, 0, 2.02, -0.2, 1, 1.3, 1, 8);
}
export function candle(P, lx, ly, lz, h = 0.22, mats = P.mats) {
  P.cyl(0.025, 0.03, h, mats.paper, lx, ly + h / 2, lz, 7);
  P.sphere(0.028, mats.flame, lx, ly + h + 0.04, lz, 1, 1.7, 1, 7);
}
export function floorLamp(P, mats = P.mats, lit = true) {
  P.cyl(0.16, 0.2, 0.04, mats.metal, 0, 0.02, 0);
  P.cyl(0.025, 0.03, 1.5, mats.metal, 0, 0.78, 0);
  P.cyl(0.16, 0.24, 0.3, mats.fabric, 0, 1.66, 0, 10);
  if (lit) P.sphere(0.07, mats.flame, 0, 1.56, 0);
  P.col(-0.2, -0.2, 0.2, 0.2, 'lamp');
}
export function grandfatherClock(P, mats = P.mats) {
  P.box(0.56, 0.42, 0.36, mats.woodDark, 0, 0.21, 0);
  P.box(0.42, 1.2, 0.3, mats.wood, 0, 1.02, 0, 1.2);
  P.box(0.56, 0.62, 0.36, mats.woodDark, 0, 1.95, 0);
  P.box(0.62, 0.12, 0.4, mats.woodDark, 0, 2.32, 0);
  P.sphere(0.2, mats.paper, 0, 1.98, -0.17, 1, 1, 0.12, 14);
  P.box(0.025, 0.14, 0.02, mats.black, 0.015, 2.02, -0.2);
  P.box(0.025, 0.1, 0.02, mats.black, -0.045, 1.98, -0.2);
  P.col(-0.3, -0.2, 0.3, 0.2, 'clock');
}
export function rug(P, w, d, mat = P.mats.carpet) { P.plane(w, d, mat, 0, 0.015, 0, 3); }
function sinkCabinet(P, mats = P.mats) { /* reserved */ }

// ---------------------------------------------------------------------------
// World construction
// ---------------------------------------------------------------------------
export function buildWorld(scene, quality = 'high') {
  const M = createMaterials();
  const B = new Builder();
  const R = {};
  for (const r of ROOM_DEFS) {
    R[r.id] = { ...r, x1w: r.x1 * CELL, z1w: r.z1 * CELL, x2w: (r.x2 + 1) * CELL, z2w: (r.z2 + 1) * CELL, cx: ((r.x1 + r.x2 + 1) / 2) * CELL, cz: ((r.z1 + r.z2 + 1) / 2) * CELL, w: (r.x2 - r.x1 + 1) * CELL, d: (r.z2 - r.z1 + 1) * CELL };
  }
  const grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
  for (const r of ROOM_DEFS) for (let z = r.z1; z <= r.z2; z++) for (let x = r.x1; x <= r.x2; x++) grid[z][x] = r.id;

  // ---- doors ----
  const doors = [];
  const doorByKey = new Map();
  for (const d of DOOR_DEFS) {
    const width = d.width || DOOR_W;
    let key, axis, wx, wz;
    if (d.side === 'N') { key = `h:${d.cx}:${d.cz}`; axis = 'h'; wx = (d.cx + 0.5) * CELL; wz = d.cz * CELL; }
    else if (d.side === 'S') { key = `h:${d.cx}:${d.cz + 1}`; axis = 'h'; wx = (d.cx + 0.5) * CELL; wz = (d.cz + 1) * CELL; }
    else if (d.side === 'W') { key = `v:${d.cx}:${d.cz}`; axis = 'v'; wx = d.cx * CELL; wz = (d.cz + 0.5) * CELL; }
    else { key = `v:${d.cx + 1}:${d.cz}`; axis = 'v'; wx = (d.cx + 1) * CELL; wz = (d.cz + 0.5) * CELL; }
    const door = { ...d, width, key, axis, wx, wz, amount: 0, target: 0, opened: false, locked: !!d.lock, leaves: [] };
    doors.push(door); doorByKey.set(key, door);
  }
  const edgeWall = new Set();
  const wallSegs = [];
  const SIDES = [['N', 0, -1, 'h'], ['S', 0, 1, 'h'], ['W', -1, 0, 'v'], ['E', 1, 0, 'v']];

  // ---- walls, wainscot, door frames, windows ----
  for (let cz = 0; cz < ROWS; cz++) for (let cx = 0; cx < COLS; cx++) {
    const room = grid[cz][cx];
    if (!room) continue;
    const roomDef = R[room];
    for (const [side, dx, dz, axis] of SIDES) {
      const nx = cx + dx, nz = cz + dz;
      const neighborRoom = (nx >= 0 && nz >= 0 && nx < COLS && nz < ROWS) ? grid[nz][nx] : null;
      const solid = nx < 0 || nz < 0 || nx >= COLS || nz >= ROWS || !grid[nz][nx] || grid[nz][nx] !== room;
      if (!solid) continue;
      let key, wx, wz;
      if (side === 'N') { key = `h:${cx}:${cz}`; wx = (cx + 0.5) * CELL; wz = cz * CELL; }
      else if (side === 'S') { key = `h:${cx}:${cz + 1}`; wx = (cx + 0.5) * CELL; wz = (cz + 1) * CELL; }
      else if (side === 'W') { key = `v:${cx}:${cz}`; wx = cx * CELL; wz = (cz + 0.5) * CELL; }
      else { key = `v:${cx + 1}:${cz}`; wx = (cx + 1) * CELL; wz = (cz + 0.5) * CELL; }
      if (edgeWall.has(key)) continue; // avoid duplicate walls on shared edges
      if (OPEN_EDGES.has(key)) continue;
      const wallMat = roomDef.wall === 'plaster' ? M.plasterWall : roomDef.wall === 'tiles' ? M.tilesWall : M.wallpaper;
      const normal = { x: -dx, z: -dz };
      const seg = { key, axis, wx, wz, room, nx: normal.x, nz: normal.z };
      wallSegs.push(seg);
      edgeWall.add(key);
      const door = doorByKey.get(key);
      const hz = axis === 'h';
      const place = (len, centerOff, y, h) => {
        const ox = hz ? centerOff : 0, oz = hz ? 0 : centerOff;
        if (hz) B.box(len, h, WALL_T, wallMat, wx + ox, y, wz + oz, 0, 3);
        else B.box(WALL_T, h, len, wallMat, wx + ox, y, wz + oz, 0, 3);
      };
      if (door) {
        const dw = door.width;
        const pw = (CELL - dw) / 2;
        place(pw + WALL_T / 2, -(dw / 2 + pw / 2), WALL_H / 2, WALL_H);
        place(pw + WALL_T / 2, dw / 2 + pw / 2, WALL_H / 2, WALL_H);
        place(dw, 0, DOOR_H + (WALL_H - DOOR_H) / 2, WALL_H - DOOR_H);
        // colliders for the side pieces
        for (const s of [-1, 1]) {
          const c0 = s * (dw / 2 + pw / 2), half = pw / 2 + WALL_T / 2;
          if (hz) B.collider(wx + c0 - half, wz - WALL_T / 2, wx + c0 + half, wz + WALL_T / 2, 'wall');
          else B.collider(wx - WALL_T / 2, wz + c0 - half, wx + WALL_T / 2, wz + c0 + half, 'wall');
        }
        // wooden frame
        const fm = M.trim, ft = 0.11, fd = WALL_T + 0.1;
        for (const s of [-1, 1]) {
          if (hz) B.box(ft, DOOR_H + 0.06, fd, fm, wx + s * (dw / 2 + ft / 2 - 0.01), (DOOR_H + 0.06) / 2, wz);
          else B.box(fd, DOOR_H + 0.06, ft, fm, wx, (DOOR_H + 0.06) / 2, wz + s * (dw / 2 + ft / 2 - 0.01));
        }
        if (hz) B.box(dw + ft * 2, 0.12, fd, fm, wx, DOOR_H + 0.06, wz);
        else B.box(fd, 0.12, dw + ft * 2, fm, wx, DOOR_H + 0.06, wz);
      } else {
        place(CELL + WALL_T, 0, WALL_H / 2, WALL_H);
        if (hz) B.collider(wx - CELL / 2 - WALL_T / 2, wz - WALL_T / 2, wx + CELL / 2 + WALL_T / 2, wz + WALL_T / 2, 'wall');
        else B.collider(wx - WALL_T / 2, wz - CELL / 2 - WALL_T / 2, wx + WALL_T / 2, wz + CELL / 2 + WALL_T / 2, 'wall');
        // wainscot + chair rail + skirting on the room side
        const off = WALL_T / 2;
        const ox = normal.x * (off + 0.02), oz = normal.z * (off + 0.02);
        if (room !== 'bath' && room !== 'kitchen' && room !== 'corridor') {
          if (hz) {
            B.box(CELL, 1.0, 0.045, M.trim, wx + ox, 0.5, wz + oz, 0, 1.6);
            B.box(CELL, 0.07, 0.08, M.woodDark, wx + ox + normal.x * 0.02, 1.03, wz + oz + normal.z * 0.02);
            B.box(CELL, 0.1, 0.07, M.woodDark, wx + ox + normal.x * 0.02, 0.05, wz + oz + normal.z * 0.02);
          } else {
            B.box(0.045, 1.0, CELL, M.trim, wx + ox, 0.5, wz + oz, 0, 1.6);
            B.box(0.08, 0.07, CELL, M.woodDark, wx + ox + normal.x * 0.02, 1.03, wz + oz + normal.z * 0.02);
            B.box(0.07, 0.1, CELL, M.woodDark, wx + ox + normal.x * 0.02, 0.05, wz + oz + normal.z * 0.02);
          }
        } else if (hz) {
          B.box(CELL, 0.12, 0.06, M.woodDark, wx + ox, 0.06, wz + oz);
        } else {
          B.box(0.06, 0.12, CELL, M.woodDark, wx + ox, 0.06, wz + oz);
        }
      }
    }
  }

  // ---- windows on outer walls ----
  for (const [key, offAlong, w, h] of WINDOWS) {
    const seg = wallSegs.find((s) => s.key === key);
    if (!seg) continue;
    const rot = seg.axis === 'h' ? (seg.nz > 0 ? PI : 0) : (seg.nx > 0 ? -PI / 2 : PI / 2);
    // local +x runs along the wall; shift the wall offset into local x
    const alongX = seg.axis === 'h' ? 1 : -1;
    const P = new Placer(B, seg.wx + seg.nx * (WALL_T / 2 + 0.03), seg.wz + seg.nz * (WALL_T / 2 + 0.03), rot, M);
    windowFrameAt(P, w, h, 1.65, offAlong * alongX);
  }

  // ---- floors and ceilings ----
  for (const r of Object.values(R)) {
    const fm = r.floor === 'carpet' ? M.carpet : r.floor === 'tiles' ? M.tilesFloor : r.floor === 'parquet' ? M.parquet : M.woodfloor;
    B.box(r.w + 0.2, 0.1, r.d + 0.2, fm, r.cx, -0.05, r.cz, 0, 3);
    const ceilY = WALL_H + 0.05;
    B.box(r.w + 0.2, 0.1, r.d + 0.2, M.ceil, r.cx, ceilY, r.cz, 0, 4);
  }
  // ceiling beams in the foyer and dining room
  for (const id of ['foyer', 'dining']) {
    const r = R[id];
    for (let x = r.x1w + 1.5; x < r.x2w; x += 3) B.box(0.22, 0.24, r.d, M.woodDark, x, WALL_H - 0.12, r.cz);
  }

  // -------------------------------------------------------------------------
  // Lights (flickering fixtures are tracked and updated every frame)
  // -------------------------------------------------------------------------
  const lights = [];
  function addLight({ x, y, z, color = 0xffb066, intensity = 14, distance = 11, flicker = 0.25, on = true, tier = 1, fuse = false, speed = 8, base = 0.06 }) {
    const l = new THREE.PointLight(color, 0, distance, 2.0);
    l.position.set(x, y, z);
    scene.add(l);
    const L = { light: l, x, y, z, base: intensity, flicker, on, fuse, tier, speed, phase: Math.random() * 10, value: 0, seed: base };
    lights.push(L);
    return L;
  }
  // three.js r170 uses physical light units: scale candela to look right after tone mapping
  const F = 1.0;

  // -------------------------------------------------------------------------
  // Pickups, hide spots, misc registries
  // -------------------------------------------------------------------------
  const pickups = [];
  const hideSpots = [];
  const animated = [];
  function addPickup(kind, id, name, x, y, z, extra = {}) {
    const p = { kind, id, name, pos: new THREE.Vector3(x, y, z), taken: false, radius: 1.9, ...extra };
    pickups.push(p);
    return p;
  }
  function addHide(id, x, z, rot, camLocal, exitLocal, exitYaw, label = 'کمد') {
    const Pw = new Placer(B, x, z, rot, M);
    wardrobe(Pw);
    const camPos = new THREE.Vector3(...Pw.w(camLocal[0], camLocal[2])).setY(camLocal[1]);
    const [ex, ez] = Pw.w(exitLocal[0], exitLocal[2]);
    hideSpots.push({ id, pos: Pw.pt(0, 1.2, -0.72), camPos, camYaw: rot + (rot === 0 ? 0 : 0), exitX: ex, exitZ: ez, exitYaw, label, radius: 2.1 });
  }

  // =========================== FOYER (سرسرا) ===========================
  {
    const r = R.foyer;
    // grand staircase along the west wall, rising toward -z (away from the front door)
    for (let i = 0; i < 10; i++) {
      B.box(2.2, 0.2 + i * 0.19, 0.85, i % 2 ? M.wood : M.carpet, r.x1w + 1.35, (0.2 + i * 0.19) / 2, r.z2w - 1.0 - i * 0.8, 0, 1.5);
    }
    B.box(2.2, 2.0, 1.6, M.woodDark, r.x1w + 1.35, 1.0, r.z2w - 9.3, 0, 2); // landing block (upper floor)
    B.box(2.3, 0.14, 0.16, M.woodDark, r.x1w + 1.35, 2.05, r.z2w - 8.45);
    for (let i = 0; i < 4; i++) B.box(0.1, 1.0, 0.1, M.woodDark, r.x1w + 2.45, 0.5 + i * 0.42, r.z2w - 1.2 - i * 1.9);
    // upper floor: floor, walls, ceiling, and a door of its own
    B.box(4.0, 0.12, 3.6, M.woodDark, r.x1w + 1.35, 2.0, r.z2w - 2.6);
    B.box(4.0, 3.0, 0.12, M.wallpaper, r.x1w + 1.35, 3.5, r.z2w - 0.8);
    B.box(4.0, 3.0, 0.12, M.wallpaper, r.x1w + 1.35, 3.5, r.z2w - 4.4);
    B.box(0.12, 3.0, 3.6, M.wallpaper, r.x1w - 0.65, 3.5, r.z2w - 2.6);
    B.box(0.12, 3.0, 3.6, M.wallpaper, r.x1w + 3.35, 3.5, r.z2w - 2.6);
    B.box(4.0, 0.1, 3.6, M.ceil, r.x1w + 1.35, 5.0, r.z2w - 2.6);
    B.box(1.0, 2.35, 0.26, M.door, r.x1w + 1.35, 3.175, r.z2w - 4.4);
    // no blocking collider on the stairs; only side rails
    // velvet rope at the foot of the stairs
    B.cyl(0.05, 0.07, 0.95, M.gold, r.x1w + 2.75, 0.48, r.z2w - 0.7, 8);
    B.cyl(0.05, 0.07, 0.95, M.gold, r.x1w + 1.35, 0.48, r.z2w - 0.65, 8);
    B.cyl(0.025, 0.025, 1.45, M.fabric, r.x1w + 2.05, 0.85, r.z2w - 0.66, 8, 0, 0, PI / 2);
    // chandelier
    const cx = r.cx, cz = r.cz;
    B.cyl(0.03, 0.03, 0.55, M.metal, cx, WALL_H - 0.28, cz - 0.5, 8);
    B.torus(0.62, 0.035, M.gold, cx, 2.62, cz - 0.5, PI / 2, 0, 0, 8, 20);
    B.torus(0.34, 0.03, M.gold, cx, 2.95, cz - 0.5, PI / 2, 0, 0, 8, 16);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      B.cyl(0.028, 0.035, 0.2, M.paper, cx + Math.cos(a) * 0.62, 2.74, cz - 0.5 + Math.sin(a) * 0.62, 7);
      B.sphere(0.035, M.flame, cx + Math.cos(a) * 0.62, 2.9, cz - 0.5 + Math.sin(a) * 0.62, 1, 1.8, 1, 7);
    }
    addLight({ x: cx, y: 2.45, z: cz - 0.5, color: 0xffb46a, intensity: 46 * F, distance: 16, flicker: 0.2, speed: 5, tier: 1 });
    // rug
    B.plane(4.6, 3.4, M.carpet, cx + 0.2, 0.016, r.z2w - 2.2, 0, 3);
    // console table + candelabra + note against the east wall
    let P = new Placer(B, r.x2w - 0.55, r.z1w + 3.2, PI / 2, M);
    table(P, 1.7, 0.5, 0.86);
    candle(P, -0.55, 0.895, 0, 0.26); candle(P, -0.42, 0.895, 0, 0.2); candle(P, 0.55, 0.895, 0, 0.24);
    addPickup('note', 'noteFoyer', 'یادداشت', ...P.pt(0.1, 0.9, 0.02), { text: '۹ آبان — دوباره صدایش را شنیدم. می‌گویند با نور مستقیم چراغ‌قوه می‌توان عقبش راند، اما باتری زود تمام می‌شود. اگر تعقیبت کرد، پنهان شو و نفس نکش. فیوز جعبهٔ برق را در آشپزخانه بگرد.' });
    // armchair by the stairs
    P = new Placer(B, r.x1w + 3.4, r.z2w - 1.4, -PI / 2, M);
    armchair(P, M.fabricGreen);
    // coat rack
    B.cyl(0.04, 0.05, 1.9, M.woodDark, r.x2w - 0.5, 0.95, r.z2w - 0.6, 8);
    B.cyl(0.3, 0.34, 0.06, M.woodDark, r.x2w - 0.5, 0.03, r.z2w - 0.6, 10);
    B.box(0.5, 1.1, 0.25, M.fabricGreen, r.x2w - 0.5, 1.35, r.z2w - 0.55);
    // portraits
    painting(new Placer(B, r.x1w + 4.2, r.z2w, PI, M), 0.95, 1.25, M.painting0, 2.0);
    painting(new Placer(B, r.x2w - 3.4, r.z2w, PI, M), 0.95, 1.25, M.painting2, 2.0);
    painting(new Placer(B, r.x2w, r.z1w + 1.4, PI / 2, M), 0.85, 1.15, M.painting1, 2.05);
    // wall sconce on the west wall
    sconce(new Placer(B, r.x1w, r.z1w + 2.0, -PI / 2, M));
    // broken vase on the floor
    B.cyl(0.13, 0.09, 0.34, M.tilesFloor, r.x2w - 1.2, 0.17, r.z1w + 1.0, 9, 0, 0, 0.5);
    B.collider(r.x2w - 1.5, r.z1w + 0.75, r.x2w - 0.9, r.z1w + 1.25, 'vase');
  }

  // =========================== CORRIDOR (راهرو) ===========================
  {
    const r = R.corridor;
    const z = r.cz;
    B.plane(r.w - 1.2, 1.9, M.carpet, r.cx, 0.016, z, 0, 3);
    // sconces on the north wall
    for (const [x, fuse, tier] of [[13.5, true, 1], [22.5, false, 1], [37.5, true, 2]]) {
      sconce(new Placer(B, x, r.z1w, PI, M));
      addLight({ x, y: 2.0, z: r.z1w + 0.45, color: 0xffa858, intensity: 20 * F, distance: 10, flicker: 0.42, fuse, tier, speed: 9 });
    }
    // portraits along both walls
    const northX = [4.5, 10.5, 16.5, 25.5, 31.5, 43.5];
    northX.forEach((x, i) => painting(new Placer(B, x, r.z1w, PI, M), 0.8, 1.05, M['painting' + ((i + 1) % 4)], 1.95));
    [7.5, 12.5, 36.5, 42.0].forEach((x, i) => painting(new Placer(B, x, r.z2w, 0, M), 0.8, 1.05, M['painting' + ((i + 2) % 4)], 1.95));
    // window glow at the west end
    const Pw = new Placer(B, r.x1w + WALL_T / 2 + 0.03, z, -PI / 2, M);
    windowFrame(Pw, 1.4, 2.0, 1.65, M);
    addLight({ x: r.x1w + 1.0, y: 1.9, z, color: 0x6f8fd8, intensity: 13 * F, distance: 11, flicker: 0.08, speed: 2, tier: 3 });
    // console table with dead flowers
    let P = new Placer(B, 10.3, r.z2w - 0.45, 0, M);
    table(P, 1.2, 0.4, 0.8);
    B.cyl(0.09, 0.06, 0.24, M.tilesFloor, 10.3, 0.92, r.z2w - 0.45, 8);
    B.sphere(0.16, M.fabricGreen, 10.3, 1.14, r.z2w - 0.45, 1, 0.8, 1, 7);
    P = new Placer(B, 42.2, r.z2w - 0.45, 0, M);
    table(P, 1.2, 0.4, 0.8);
    // sleeping pill bottle / battery on the far table
    addPickup('battery', 'batteryCorridor', 'باتری', 42.2, 0.9, r.z2w - 0.45);
    // fuse box on the north wall near the east end
    const fx = 44.1, fz = r.z1w + WALL_T / 2 + 0.06;
    B.box(0.52, 0.66, 0.16, M.metal, fx, 1.5, fz, 0, 0.5);
    B.box(0.44, 0.56, 0.03, M.woodDark, fx, 1.5, fz + 0.085);
    B.sphere(0.035, M.ember, fx + 0.15, 1.7, fz + 0.11, 1, 1, 0.5, 6);
    B.box(0.06, 0.16, 0.06, M.gold, fx - 0.08, 1.52, fz + 0.11);
    // fallen chair, debris
    P = new Placer(B, 28.5, r.z2w - 0.7, 0.7, M);
    chair(P, M.wood);
    B.box(0.9, 0.02, 0.6, M.paper, 17.3, 0.03, z + 0.45, 0.4);
  }


  return buildWorldB({ scene, M, B, R, doors, doorByKey, pickups, hideSpots, animated, addLight, addPickup, addHide, lights, grid, edgeWall, wallSegs, F });
}

// Window frames need a wall-offset along the wall; Placer local x runs along the wall.
export function windowFrameAt(P, w, h, y, offsetAlongX = 0) {
  // shift the placer target by drawing through a temporary offset placer
  windowFrame(new OffsetPlacer(P, offsetAlongX), w, h, y, P.mats);
}
class OffsetPlacer {
  constructor(P, along) { this.P = P; this.along = along; const [x, z] = P.w(along, 0); Object.assign(this, { cx: x, cz: z, rot: P.rot, B: P.B, c: P.c, s: P.s, mats: P.mats }); }
  w(lx, lz) { return this.P.w(this.along + lx, lz); }
  box(w, h, d, mat, lx, ly, lz, uv = 0, ry = 0) { const [x, z] = this.w(lx, lz); this.B.box(w, h, d, mat, x, ly, z, this.rot + ry, uv); }
  cyl(rt, rb, h, mat, lx, ly, lz, seg = 10, uv = 0) { const [x, z] = this.w(lx, lz); this.B.cyl(rt, rb, h, mat, x, ly, z, seg, uv); }
  sphere(r, mat, lx, ly, lz, sx = 1, sy = 1, sz = 1) { const [x, z] = this.w(lx, lz); this.B.sphere(r, mat, x, ly, z, sx, sy, sz); }
  torus(r, t, mat, lx, ly, lz, rx = 0, ry = 0, rz = 0) { const [x, z] = this.w(lx, lz); this.B.torus(r, t, mat, x, ly, z, rx, this.rot + ry, rz); }
  vplane(w, h, mat, lx, ly, lz) { const [x, z] = this.w(lx, lz); this.B.plane(w, h, mat, x, ly, z, this.rot, 0, true); }
  col() {}
}
