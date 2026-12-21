// World (part B): rooms — living room, dining room, kitchen, bathroom, nursery, library, master bedroom.
// buildWorld() in world.js calls buildWorldB() with the shared builder, rooms, materials and registries.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tex } from './textures.js';
import { CELL, WALL_H, WALL_T, DOOR_H, COLS, ROWS, Placer, chair, armchair, table, wardrobe, bookshelf, painting, windowFrame, sconce, candle, floorLamp, grandfatherClock, rug, windowFrameAt } from './world.js';
import { buildWorldC } from './world_c.js';

const PI = Math.PI;

export function buildWorldB(ctx) {
  const { scene, M, B, R, doors, doorByKey, pickups, hideSpots, animated, addLight, addPickup, addHide, lights, grid, edgeWall, wallSegs, F } = ctx;

  // =========================== LIVING ROOM (اتاق نشیمن) ===========================
  {
    const r = R.living;
    // fireplace on the west wall
    let P = new Placer(B, r.x1w + 0.28, r.z1w + 6.0, -PI / 2, M);
    P.box(2.3, 1.5, 0.5, M.stone, 0, 0.75, 0, 1.2);
    P.box(1.2, 1.0, 0.1, M.black, 0, 0.52, -0.24);
    P.box(2.6, 0.13, 0.68, M.woodDark, 0, 1.57, 0.02);
    P.box(2.9, 0.1, 0.9, M.stone, 0, 0.05, -0.2);
    P.cyl(0.06, 0.07, 0.8, M.woodDark, -0.2, 0.24, -0.2, 7, 0, 0, PI / 2);
    P.cyl(0.06, 0.07, 0.8, M.woodDark, 0.18, 0.26, -0.22, 7, 0, 0, PI / 2);
    P.sphere(0.13, M.ember, 0, 0.28, -0.2, 1.7, 0.6, 1, 7);
    B.collider(r.x1w, r.z1w + 4.5, r.x1w + 1.0, r.z1w + 7.5, 'fireplace');
    addLight({ x: r.x1w + 0.95, y: 0.62, z: r.z1w + 6.0, color: 0xff7a2a, intensity: 55 * F, distance: 9, flicker: 0.55, speed: 14 });
    // mantel clock + candles
    P.box(0.34, 0.3, 0.16, M.woodDark, 0.75, 1.8, 0.05);
    candle(P, -0.8, 1.64, 0.08, 0.22);
    // armchairs facing the fire
    armchair(new Placer(B, r.x1w + 3.5, r.z1w + 4.7, PI / 2, M), M.fabric);
    armchair(new Placer(B, r.x1w + 3.5, r.z1w + 7.3, PI / 2, M), M.fabricGreen);
    // coffee table + battery + note
    P = new Placer(B, r.x1w + 4.9, r.z1w + 6.0, PI / 2, M);
    table(P, 1.3, 0.6, 0.46);
    addPickup('battery', 'batteryLiving', 'باتری', ...P.pt(0.3, 0.5, 0.05));
    addPickup('note', 'noteLiving', 'یادداشت', ...P.pt(-0.3, 0.5, 0.08), { text: 'صدایش از زیر زمین می‌آید. هر شب نزدیک‌تر می‌شود. چراغ‌های راهرو با فیوز روشن می‌شوند؛ شاید نور، آن را دور نگه دارد.' });
    // rug
    B.plane(4.2, 4.0, M.carpet, r.x1w + 5.6, 0.017, r.z1w + 6.0, 0, 3);
    // sofa against the south wall
    P = new Placer(B, r.cx + 0.6, r.z2w - 0.6, 0, M);
    P.box(2.1, 0.42, 0.86, M.fabric, 0, 0.3, 0);
    P.box(2.1, 0.7, 0.2, M.fabric, 0, 0.78, 0.33);
    P.box(0.2, 0.62, 0.86, M.fabric, -1.05, 0.52, 0);
    P.box(0.2, 0.62, 0.86, M.fabric, 1.05, 0.52, 0);
    P.col(-1.15, -0.46, 1.15, 0.46, 'sofa');
    // bookshelf on the north wall
    bookshelf(new Placer(B, r.x2w - 2.4, r.z1w + 0.28, PI, M), 2.2, 2.5);
    // grandfather clock in the north-west corner
    grandfatherClock(new Placer(B, r.x1w + 0.6, r.z1w + 0.65, PI, M));
    // floor lamp in the corner
    floorLamp(new Placer(B, r.x2w - 0.6, r.z1w + 1.6, 0, M), M, true);
    // portrait above the mantelpiece
    painting(new Placer(B, r.x1w + WALL_T / 2, r.z1w + 6.0, -PI / 2, M), 0.9, 1.1, M.painting3, 2.35);
    // window on the south wall
    windowFrameAt(new Placer(B, r.x1w + 3.2, r.z2w - WALL_T / 2 - 0.03, 0, M), 1.5, 1.9, 1.65, 0);
  }

  // =========================== DINING ROOM (اتاق غذاخوری) ===========================
  {
    const r = R.dining;
    // long table + 6 chairs
    let P = new Placer(B, r.cx, r.cz - 1.5, 0, M);
    table(P, 3.3, 1.25, 0.8);
    P.plane(3.3, 0.5, M.fabric, 0, 0.84, 0);
    for (const sx of [-1.0, 0, 1.0]) {
      chair(new Placer(B, r.cx + sx, r.cz - 2.65, PI, M));
      if (sx !== 0) chair(new Placer(B, r.cx + sx, r.cz - 0.35, 0, M));
    }
    // candelabra + place settings
    for (const sx of [-0.5, 0.5]) { candle(P, sx, 0.84, 0, 0.3); candle(P, sx - 0.12, 0.84, 0.08, 0.22); candle(P, sx + 0.12, 0.84, -0.08, 0.24); }
    for (const sx of [-1.3, -0.7, 0.7, 1.3]) P.sphere(0.13, M.white, sx, 0.86, 0.35, 1, 0.12, 1, 12);
    addLight({ x: r.cx, y: 1.45, z: r.cz - 1.5, color: 0xffb060, intensity: 62 * F, distance: 9.5, flicker: 0.3, speed: 7 });
    // extinguished chandelier
    B.cyl(0.03, 0.03, 0.5, M.metal, r.cx, WALL_H - 0.3, r.cz - 1.5);
    B.torus(0.5, 0.03, M.gold, r.cx, 2.55, r.cz - 1.5, PI / 2, 0, 0, 8, 18);
    // sideboard on the south wall with the library key
    P = new Placer(B, r.cx, r.z2w - 0.42, 0, M);
    P.box(2.2, 0.95, 0.62, M.wood, 0, 0.475, 0, 1.4);
    P.box(2.32, 0.08, 0.7, M.woodDark, 0, 1.0, 0);
    P.box(2.34, 0.06, 0.72, M.woodDark, 0, 0.04, 0);
    P.col(-1.16, -0.36, 1.16, 0.36, 'sideboard');
    candle(P, -0.85, 1.04, 0.05, 0.25); candle(P, 0.9, 1.04, 0.02, 0.2);
    addPickup('key', 'libraryKey', 'کلید کتابخانه', ...P.pt(0.1, 1.09, -0.06));
    // china cabinet on the east wall
    P = new Placer(B, r.x2w - 0.42, r.cz + 0.3, PI / 2, M);
    P.box(1.8, 2.2, 0.6, M.woodDark, 0, 1.1, 0, 1.4);
    P.box(1.5, 1.1, 0.04, M.shadowGlass, 0, 1.45, -0.3);
    P.col(-0.95, -0.34, 0.95, 0.34, 'cabinet');
    // rug, portraits, window
    B.plane(4.6, 3.6, M.carpet, r.cx, 0.016, r.cz, 0, 3);
    painting(new Placer(B, r.cx + 2.3, r.z1w, PI, M), 1.0, 1.3, M.painting1, 2.0);
    painting(new Placer(B, r.x2w, r.cz - 0.2, PI / 2, M), 0.95, 1.25, M.painting0, 2.0);
    // armchair in the north-east corner
    armchair(new Placer(B, r.x2w - 0.9, r.z1w + 0.9, PI / 2, M), M.fabric);
  }

  // =========================== KITCHEN (آشپزخانه) ===========================
  {
    const r = R.kitchen;
    // counter run along the west wall
    let P = new Placer(B, r.x1w + 0.38, r.cz, -PI / 2, M);
    for (let i = 0; i < 3; i++) {
      P.box(1.72, 0.88, 0.62, M.wood, -1.75 + i * 1.75, 0.44, 0, 1.2);
      P.box(1.78, 0.07, 0.68, M.stone, -1.75 + i * 1.75, 0.92, 0);
    }
    P.col(-2.68, -0.36, 2.68, 0.36, 'counter');
    // sink + tap
    P.box(0.7, 0.06, 0.46, M.black, -1.2, 0.93, -0.02);
    P.cyl(0.025, 0.025, 0.32, M.metal, -1.2, 1.1, 0.22);
    P.box(0.26, 0.03, 0.03, M.metal, -1.2, 1.26, 0.12);
    // upper cupboards
    P.box(4.6, 0.75, 0.36, M.woodDark, 0.1, 2.25, 0.16, 1.2);
    // stove + pots
    P.box(0.82, 0.9, 0.66, M.metal, 1.75, 0.45, 0, 1);
    P.box(0.86, 0.05, 0.7, M.black, 1.75, 0.92, 0);
    B.cyl(0.16, 0.14, 0.08, M.metal, r.x1w + 0.42, 0.98, r.cz + 1.75, 10);
    // hanging pots over the counter
    for (const z of [-1.0, -0.4, 0.3]) { B.cyl(0.008, 0.008, 0.6, M.metal, r.x1w + 0.85, 2.6, r.cz + z, 5); B.cyl(0.13, 0.11, 0.09, M.metal, r.x1w + 0.85, 2.26, r.cz + z, 10); }
    // fuse on the counter (glowing pickup) + spare battery at the far end
    addPickup('fuse', 'fuse', 'فیوز', r.x1w + 0.4, 1.0, r.cz - 1.9);
    addPickup('battery', 'batteryKitchen', 'باتری', r.x1w + 0.4, 1.0, r.cz + 2.45);
    // shelf with jars on the east wall
    for (let i = 0; i < 3; i++) {
      B.box(0.28, 0.05, 1.8, M.wood, r.x2w - 0.2, 1.35 + i * 0.42, r.cz - 2.6, 0, 1.2);
      for (let k = 0; k < 5; k++) B.cyl(0.07, 0.07, 0.2, k % 2 ? M.tilesFloor : M.fabricGreen, r.x2w - 0.22, 1.48 + i * 0.42, r.cz - 3.35 + k * 0.36, 8);
    }
    // prep table + chair
    P = new Placer(B, r.cx + 0.55, r.z1w + 3.1, 0, M);
    table(P, 1.5, 0.8, 0.82);
    B.cyl(0.2, 0.16, 0.1, M.wood, r.cx + 0.3, 0.9, r.z1w + 3.0, 10);
    chair(new Placer(B, r.cx + 0.55, r.z1w + 4.05, 0, M));
    // fridge-like cupboard in the north-west corner
    P = new Placer(B, r.x1w + 0.5, r.z1w + 0.6, -PI / 2, M);
    P.box(1.0, 1.95, 0.72, M.white, 0, 0.975, 0, 1.2);
    P.col(-0.54, -0.4, 0.54, 0.4, 'fridge');
    // hanging bulb
    B.cyl(0.008, 0.008, 0.75, M.metal, r.cx - 0.6, 2.9, r.z1w + 3.2, 5);
    B.sphere(0.07, M.flame, r.cx - 0.6, 2.5, r.z1w + 3.2, 1, 1.25, 1, 8);
    addLight({ x: r.cx - 0.6, y: 2.38, z: r.z1w + 3.2, color: 0xffd28a, intensity: 60 * F, distance: 10, flicker: 0.6, fuse: true, tier: 2, speed: 12 });
    windowFrameAt(new Placer(B, r.x1w + 2.2, r.z1w, PI, M), 0.9, 1.05, 1.8, 0);
  }

  // =========================== BATHROOM (حمام) ===========================
  {
    const r = R.bath;
    // claw-foot bathtub along the north wall
    let P = new Placer(B, r.cx, r.z1w + 0.62, 0, M);
    P.box(1.75, 0.62, 0.78, M.white, 0, 0.36, 0);
    P.box(1.55, 0.06, 0.58, M.shadowGlass, 0, 0.69, 0);
    for (const sx of [-0.72, 0.72]) for (const sz of [-0.28, 0.28]) P.sphere(0.07, M.gold, sx, 0.05, sz, 1, 1, 1, 7);
    P.col(-0.9, -0.42, 0.9, 0.42, 'tub');
    // sink + mirror on the east wall
    P = new Placer(B, r.x2w - 0.4, r.z1w + 3.4, PI / 2, M);
    P.box(0.9, 0.16, 0.54, M.white, 0, 0.86, 0);
    P.cyl(0.12, 0.16, 0.82, M.white, 0, 0.42, 0, 10);
    P.cyl(0.022, 0.022, 0.22, M.metal, 0, 1.04, 0.2, 7);
    P.box(0.9, 1.1, 0.05, M.woodDark, 0, 1.75, 0.3);
    P.box(0.78, 0.98, 0.02, M.shadowGlass, 0, 1.75, 0.265);
    P.col(-0.5, -0.32, 0.5, 0.32, 'sink');
    addPickup('battery', 'batteryBath', 'باتری', ...P.pt(0.3, 0.96, -0.06));
    // toilet
    P = new Placer(B, r.x1w + 0.85, r.z2w - 0.9, -PI / 2, M);
    P.box(0.42, 0.42, 0.6, M.white, 0, 0.24, 0);
    P.box(0.46, 0.42, 0.2, M.white, 0, 0.62, 0.3);
    P.box(0.44, 0.05, 0.46, M.white, 0, 0.47, -0.04);
    P.col(-0.26, -0.36, 0.26, 0.42, 'toilet');
    // small high window + dim light
    windowFrameAt(new Placer(B, r.cx + 0.6, r.z1w, PI, M), 0.7, 0.8, 2.25, 0);
    addLight({ x: r.x1w + 1.4, y: 2.2, z: r.cz, color: 0x86a6e0, intensity: 20 * F, distance: 7.5, flicker: 0.1, speed: 2 });
    // towel + drain
    B.box(0.5, 0.8, 0.06, M.fabric, r.x1w + 0.18, 1.3, r.z1w + 2.2);
    B.cyl(0.07, 0.07, 0.02, M.black, r.cx, 0.012, r.cz + 1.0, 10);
  }

  // =========================== NURSERY (اتاق کودک) ===========================
  {
    const r = R.nursery;
    // crib
    let P = new Placer(B, r.x1w + 1.05, r.z1w + 2.2, 0, M);
    P.box(1.3, 0.08, 0.7, M.woodDark, 0, 0.3, 0);
    P.box(1.24, 0.1, 0.64, M.paper, 0, 0.4, 0);
    for (let i = -3; i <= 3; i++) { P.box(0.05, 0.62, 0.05, M.wood, i * 0.2, 0.62, -0.33); P.box(0.05, 0.62, 0.05, M.wood, i * 0.2, 0.62, 0.33); }
    P.box(1.34, 0.06, 0.06, M.wood, 0, 0.92, -0.33); P.box(1.34, 0.06, 0.06, M.wood, 0, 0.92, 0.33);
    P.col(-0.7, -0.4, 0.7, 0.4, 'crib');
    // rocking horse (animated)
    const horse = new THREE.Group();
    const hm = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.7 });
    const hb = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 4, 8), hm); hb.rotation.z = PI / 2; hb.position.y = 0.7; hb.castShadow = true; horse.add(hb);
    const hh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.16), hm); hh.position.set(0.42, 0.9, 0); hh.rotation.z = -0.4; hh.castShadow = true; horse.add(hh);
    for (const [lx, lz] of [[-0.26, -0.1], [-0.26, 0.1], [0.26, -0.1], [0.26, 0.1]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), hm); leg.position.set(lx, 0.45, lz); horse.add(leg); }
    const rocker = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 6, 14, 1.1), hm); rocker.rotation.set(0, PI / 2, -0.55 - PI / 2 + 0.5); rocker.position.y = 0.05; horse.add(rocker);
    const rocker2 = rocker.clone(); rocker2.position.z = 0.26; rocker.position.z = -0.26; horse.add(rocker2);
    horse.position.set(r.x1w + 2.6, 0, r.z1w + 6.2);
    horse.rotation.y = 0.5;
    scene.add(horse);
    animated.push((t) => { horse.rotation.x = Math.sin(t * 1.6) * 0.13; });
    B.collider(r.x1w + 2.1, r.z1w + 5.7, r.x1w + 3.1, r.z1w + 6.7, 'horse');
    // dresser with music box + battery
    P = new Placer(B, r.x2w - 0.42, r.z1w + 4.4, PI / 2, M);
    P.box(1.5, 1.05, 0.58, M.wood, 0, 0.525, 0, 1.3);
    P.box(1.58, 0.07, 0.64, M.woodDark, 0, 1.08, 0);
    P.col(-0.8, -0.34, 0.8, 0.34, 'dresser');
    P.box(0.34, 0.2, 0.24, M.woodDark, -0.4, 1.22, 0);
    addPickup('battery', 'batteryNursery', 'باتری', ...P.pt(0.35, 1.14, 0.02));
    // small bed + note
    P = new Placer(B, r.x2w - 1.15, r.z1w + 10.2, PI / 2, M);
    P.box(1.05, 0.32, 2.0, M.woodDark, 0, 0.24, 0, 1.2);
    P.box(0.98, 0.16, 1.9, M.fabric, 0, 0.48, 0);
    P.box(0.8, 0.12, 0.42, M.paper, 0, 0.6, -0.72);
    P.box(1.08, 0.8, 0.08, M.woodDark, 0, 0.62, 1.0);
    P.col(-0.55, -1.04, 0.55, 1.04, 'bed');
    addPickup('note', 'noteNursery', 'یادداشت', ...P.pt(0.2, 0.68, 0.1), { text: 'بچه‌ها می‌گویند «مرد بلند» شب‌ها از راهرو می‌آید. اگر چراغ‌قوه را روی صورتش بگیری، فرار می‌کند. کلید اتاق خواب پدری در کتابخانه است.' });
    // toy blocks + drawings
    for (let i = 0; i < 6; i++) B.box(0.16, 0.16, 0.16, [M.fabric, M.fabricGreen, M.paper, M.wood][i % 4], r.x1w + 1.6 + (i % 3) * 0.3, 0.08 + Math.floor(i / 3) * 0.02, r.z1w + 8.4 + (i % 2) * 0.25, i * 0.5);
    B.collider(r.x1w + 1.4, r.z1w + 8.2, r.x1w + 2.3, r.z1w + 8.9, 'toys');
    for (let i = 0; i < 3; i++) painting(new Placer(B, r.x2w, r.z1w + 1.4 + i * 1.9, PI / 2, M), 0.62, 0.8, M['painting' + (i % 4)], 1.5, M.paper);
    // window on north wall
    windowFrameAt(new Placer(B, r.cx, r.z1w, PI, M), 1.3, 1.8, 1.65, 0);
    addLight({ x: r.cx, y: 2.1, z: r.z1w + 0.8, color: 0x7d9ce0, intensity: 20 * F, distance: 8, flicker: 0.1, speed: 2 });
    // wardrobe (hiding spot) against the west wall, facing east (+x): rot = -PI/2
    addHide('hideNursery', r.x1w + 0.36, r.z1w + 13.6, -PI / 2, [0, 1.5, 0.1], [0, 1.7, -0.78], -PI / 2, 'کمد اتاق کودک');
  }

  // =========================== LIBRARY (کتابخانه) ===========================
  {
    const r = R.library;
    // shelves: west wall, north wall, east wall
    bookshelf(new Placer(B, r.x1w + 0.26, r.z1w + 3.2, -PI / 2, M), 3.2, 2.95);
    bookshelf(new Placer(B, r.x1w + 0.26, r.z1w + 6.6, -PI / 2, M), 3.2, 2.95);
    bookshelf(new Placer(B, r.x1w + 0.26, r.z1w + 10.0, -PI / 2, M), 3.2, 2.95);
    bookshelf(new Placer(B, r.x1w + 2.2, r.z1w + 0.26, PI, M), 3.0, 2.95);
    bookshelf(new Placer(B, r.x1w + 5.5, r.z1w + 0.26, PI, M), 3.0, 2.95);
    bookshelf(new Placer(B, r.x2w - 0.26, r.z1w + 2.6, PI / 2, M), 3.2, 2.95);
    bookshelf(new Placer(B, r.x2w - 0.26, r.z1w + 6.0, PI / 2, M), 3.2, 2.95);
    bookshelf(new Placer(B, r.x2w - 0.26, r.z1w + 9.4, PI / 2, M), 3.2, 2.95);
    // writing desk + chair + banker lamp
    let P = new Placer(B, r.cx + 0.2, r.z1w + 5.6, 0, M);
    P.box(1.9, 0.09, 0.86, M.woodDark, 0, 0.8, 0, 1.2);
    P.box(0.12, 0.78, 0.78, M.woodDark, -0.84, 0.39, 0);
    P.box(0.52, 0.5, 0.76, M.wood, 0.62, 0.5, 0, 1.2);
    P.col(-0.95, -0.43, 0.95, 0.43, 'desk');
    // green banker lamp
    P.cyl(0.09, 0.11, 0.03, M.gold, -0.6, 0.85, -0.2, 10);
    P.cyl(0.018, 0.018, 0.3, M.gold, -0.6, 1.0, -0.2, 7);
    P.box(0.3, 0.1, 0.16, M.fabricGreen, -0.6, 1.17, -0.2);
    P.sphere(0.045, M.flame, -0.6, 1.11, -0.2);
    addLight({ x: r.cx - 0.4, y: 1.2, z: r.z1w + 5.4, color: 0xffc878, intensity: 58 * F, distance: 8.5, flicker: 0.22, speed: 6, fuse: true, tier: 2 });
    addPickup('key', 'bedroomKey', 'کلید اتاق خواب', ...P.pt(0.25, 0.9, -0.05));
    addPickup('note', 'noteLibrary', 'یادداشت', ...P.pt(0.62, 0.9, 0.1), { text: 'سایه از کتابخانهٔ پدربزرگ محافظت می‌کند. هرچه به کلید اصلی نزدیک‌تر می‌شویم خواب‌هایم بدتر می‌شود. فقط نور مستقیم چراغ‌قوه آزارش می‌دهد؛ بقیهٔ چراغ‌ها فقط سایه می‌سازند.' });
    // open book + scattered papers
    P.box(0.42, 0.03, 0.3, M.paper, 0.2, 0.87, 0.18, 0.3);
    chair(new Placer(B, r.cx + 0.2, r.z1w + 6.45, 0, M), M.woodDark);
    // armchair + round table in the south-east corner
    armchair(new Placer(B, r.x2w - 1.7, r.z2w - 1.8, PI / 2, M), M.fabric);
    B.cyl(0.38, 0.38, 0.05, M.wood, r.x2w - 2.7, 0.55, r.z2w - 1.4, 12);
    B.cyl(0.06, 0.12, 0.55, M.woodDark, r.x2w - 2.7, 0.27, r.z2w - 1.4, 8);
    B.collider(r.x2w - 3.12, r.z2w - 1.82, r.x2w - 2.28, r.z2w - 0.98, 'table');
    candle(new Placer(B, r.x2w - 2.7, r.z2w - 1.4, 0, M), 0, 0.58, 0, 0.18);
    // globe on a stand
    B.sphere(0.26, M.fabricGreen, r.x1w + 2.4, 1.15, r.z1w + 8.6, 1, 1, 1, 14);
    B.cyl(0.04, 0.05, 0.5, M.gold, r.x1w + 2.4, 0.72, r.z1w + 8.6, 7);
    B.cyl(0.24, 0.28, 0.06, M.woodDark, r.x1w + 2.4, 0.03, r.z1w + 8.6, 10);
    B.collider(r.x1w + 2.1, r.z1w + 8.3, r.x1w +2.7, r.z1w + 8.9, 'globe');
    // ladder against the west shelves
    B.box(0.06, 2.7, 0.06, M.wood, r.x1w + 0.95, 1.35, r.z1w + 7.9, 0, 0, 0, -0.14);
    B.box(0.06, 2.7, 0.06, M.wood, r.x1w + 0.95, 1.35, r.z1w + 8.5, 0, 0, 0, -0.14);
    for (let i = 0; i < 6; i++) B.box(0.05, 0.05, 0.6, M.wood, r.x1w + 0.78 + i * 0.09, 0.3 + i * 0.42, r.z1w + 8.2);
    // tall window on the west wall (south end) + a rug
    windowFrameAt(new Placer(B, r.x1w + WALL_T / 2 + 0.03, r.z1w + 13.4, -PI / 2, M), 1.4, 2.0, 1.65, 0);
    B.plane(2.6, 4.2, M.carpet, r.cx, 0.017, r.z1w + 5.6, 0, 3);
    addLight({ x: r.x1w + 1.2, y: 2.0, z: r.z1w + 13.0, color: 0x7392d6, intensity: 20 * F, distance: 8, flicker: 0.1, speed: 2 });
  }

  // =========================== MASTER BEDROOM (اتاق خواب پدری) ===========================
  {
    const r = R.bedroom;
    // four-poster bed against the north wall
    let P = new Placer(B, r.cx, r.z1w + 2.75, PI, M); // front faces +z after PI rotation
    P.box(1.95, 0.36, 2.3, M.woodDark, 0, 0.24, 0, 1.3);
    P.box(1.85, 0.24, 2.2, M.paper, 0, 0.52, 0);
    P.box(1.86, 0.14, 1.5, M.fabric, 0, 0.66, -0.3, 0);
    P.box(0.7, 0.14, 0.42, M.paper, -0.45, 0.7, 0.72);
    P.box(0.7, 0.14, 0.42, M.paper, 0.45, 0.7, 0.72);
    P.box(2.04, 1.5, 0.12, M.woodDark, 0, 0.75, 1.14); // headboard (at local +z = world north)
    for (const sx of [-0.98, 0.98]) for (const sz of [-1.14, 1.14]) P.box(0.1, 2.45, 0.1, M.woodDark, sx, 1.225, sz);
    P.box(2.06, 0.12, 0.12, M.woodDark, 0, 2.45, 1.14); P.box(2.06, 0.12, 0.12, M.woodDark, 0, 2.45, -1.14);
    P.box(0.08, 2.3, 0.08, M.fabric, -0.98, 1.3, -1.14); P.box(0.08, 2.3, 0.08, M.fabric, 0.98, 1.3, -1.14);
    P.box(1.5, 1.9, 0.05, M.fabric, 0, 1.35, 1.2);
    P.col(-1.05, -1.2, 1.05, 1.2, 'bed');
    // nightstands + master key
    P = new Placer(B, r.cx + 1.55, r.z1w + 0.36, 0, M);
    P.box(0.6, 0.62, 0.46, M.wood, 0, 0.31, 0, 1.2);
    P.box(0.66, 0.05, 0.5, M.woodDark, 0, 0.645, 0);
    P.col(-0.34, -0.26, 0.34, 0.26, 'nightstand');
    addPickup('key', 'masterKey', 'کلید اصلی', ...P.pt(-0.05, 0.74, 0));
    P.cyl(0.06, 0.09, 0.22, M.metal, 0.2, 0.78, 0.05, 8);
    P.cyl(0.13, 0.17, 0.2, M.fabric, 0.2, 0.98, 0.05, 9);
    P = new Placer(B, r.cx - 1.55, r.z1w + 0.36, 0, M);
    P.box(0.6, 0.62, 0.46, M.wood, 0, 0.31, 0, 1.2);
    P.box(0.66, 0.05, 0.5, M.woodDark, 0, 0.645, 0);
    candle(P, 0.1, 0.67, 0.05, 0.2);
    P.col(-0.34, -0.26, 0.34, 0.26, 'nightstand');
    // big rug
    B.plane(4.6, 4.0, M.carpet, r.cx, 0.017, r.z1w + 6.4, 0, 3);
    // fireplace + mantel on the west wall
    P = new Placer(B, r.x1w + 0.28, r.z1w + 8.4, -PI / 2, M);
    P.box(2.1, 1.4, 0.48, M.stone, 0, 0.7, 0, 1.2);
    P.box(1.1, 0.95, 0.1, M.black, 0, 0.5, -0.24);
    P.box(2.4, 0.12, 0.64, M.woodDark, 0, 1.46, 0.02);
    P.sphere(0.1, M.ember, 0, 0.25, -0.2, 1.6, 0.5, 1, 7);
    B.collider(r.x1w, r.z1w + 7.35, r.x1w + 0.95, r.z1w + 9.45, 'fireplace');
    // vanity + mirror on the west wall (south part)
    P = new Placer(B, r.x1w + 0.36, r.z1w + 13.2, -PI / 2, M);
    P.box(1.6, 0.8, 0.5, M.wood, 0, 0.4, 0, 1.3);
    P.box(1.7, 0.07, 0.56, M.woodDark, 0, 0.83, 0);
    P.box(1.1, 1.45, 0.06, M.woodDark, 0, 1.75, 0.27);
    P.box(0.98, 1.32, 0.02, M.shadowGlass, 0, 1.75, 0.235);
    P.box(0.9, 1.6, 0.34, M.fabric, 0, 1.75, -0.02);
    P.col(-0.85, -0.3, 0.85, 0.3, 'vanity');
    // overturned chair and papers
    chair(new Placer(B, r.x1w + 2.1, r.z1w + 13.6, PI * 0.5, M), M.woodDark);
    // portraits + windows
    painting(new Placer(B, r.x1w + WALL_T / 2, r.z1w + 8.4, -PI / 2, M), 1.0, 1.25, M.painting0, 2.45);
    painting(new Placer(B, r.x2w, r.z1w + 4.6, PI / 2, M), 0.95, 1.2, M.painting2, 1.95);
    windowFrameAt(new Placer(B, r.x1w + 4.2, r.z1w, PI, M), 1.5, 1.9, 1.65, 0);
    windowFrameAt(new Placer(B, r.x2w - 2.6, r.z1w, PI, M), 1.5, 1.9, 1.65, 0);
    addLight({ x: r.cx - 1.5, y: 2.0, z: r.z1w + 1.2, color: 0x7692d8, intensity: 22 * F, distance: 9, flicker: 0.1, speed: 2 });
    // wardrobe (hiding spot) against the east wall, facing west: rot = PI/2
    addHide('hideBedroom', r.x2w - 0.36, r.z1w + 10.6, PI / 2, [0, 1.5, 0.1], [0, 1.7, -0.78], PI / 2, 'کمد اتاق خواب');
    // under-bed hiding spot (interact at the foot of the bed)
    hideSpots.push({ id: 'hideUnderBed', pos: new THREE.Vector3(r.cx, 0.4, r.z1w + 4.35), camPos: new THREE.Vector3(r.cx, 0.42, r.z1w + 2.2), camYaw: PI, exitX: r.cx, exitZ: r.z1w + 4.6, exitYaw: PI, label: 'زیر تخت', radius: 1.9, under: true });
  }

  return buildWorldC({ scene, M, B, R, doors, doorByKey, pickups, hideSpots, animated, addLight, addPickup, addHide, lights, grid, edgeWall, wallSegs, F });
}
