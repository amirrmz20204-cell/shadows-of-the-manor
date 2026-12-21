// World (part C): door leaves, pickup meshes, ambience, collision helpers, per-frame updates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tex } from './textures.js';
import { CELL, WALL_H, WALL_T, DOOR_H, COLS, ROWS, Placer, chair, armchair, table, wardrobe, bookshelf, painting, windowFrame, sconce, candle, floorLamp, grandfatherClock, rug, windowFrameAt } from './world.js';

const PI = Math.PI;

export function buildWorldC(ctx) {
  const { scene, M, B, R, doors, doorByKey, pickups, hideSpots, animated, addLight, addPickup, addHide, lights, grid, edgeWall, wallSegs, F } = ctx;

  // =========================== DOOR LEAVES ===========================
  for (const door of doors) {
    const { wx, wz, axis, width, isExit } = door;
    const leafMat = door.isExit ? M.woodDark : M.trim;
    const mkLeaf = (hingeX, hingeZ, dir, sign) => {
      const hinge = new THREE.Group();
      hinge.position.set(hingeX, 0, hingeZ);
      const geo = new THREE.BoxGeometry(width * (isExit ? 0.495 : 1), DOOR_H - 0.04, 0.06);
      const leaf = new THREE.Mesh(geo, leafMat);
      leaf.castShadow = true; leaf.receiveShadow = true;
      const lw = width * (isExit ? 0.495 : 1);
      if (axis === 'h') leaf.position.set(dir * lw / 2, (DOOR_H - 0.04) / 2, 0);
      else { leaf.rotation.y = PI / 2; leaf.position.set(0, (DOOR_H - 0.04) / 2, dir * lw / 2); }
      hinge.add(leaf);
      // panels + knob (children of the leaf so they rotate together)
      const pm = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.85 });
      for (const py of [0.62, 1.62]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.62, 0.62, 0.075), pm);
        panel.position.set(0, py - (DOOR_H - 0.04) / 2, 0);
        leaf.add(panel);
      }
      if (!isExit) {
        for (const s of [-1, 1]) {
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), M.gold);
          knob.position.set(dir * (lw / 2 - 0.12) * (axis === 'h' ? 1 : 1), 0.02, 0);
          if (axis === 'h') knob.position.set(dir * (lw / 2 - 0.12), 0.02, s * 0.06);
          else knob.position.set(s * 0.06, 0.02, dir * (lw / 2 - 0.12));
          leaf.add(knob);
        }
      } else {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 14), M.gold);
        ring.position.set(dir * (lw / 2 - 0.18) * (axis === 'h' ? 1 : 0) || 0, 0.0, axis === 'h' ? 0 : dir * (lw / 2 - 0.18));
        if (axis === 'h') ring.position.set(dir * (lw / 2 - 0.18), -0.02, 0);
        leaf.add(ring);
      }
      scene.add(hinge);
      door.leaves.push({ hinge, leaf, sign, baseAngle: 0 });
    };
    if (isExit) {
      mkLeaf(wx - width / 2, wz, 1, -1);
      mkLeaf(wx + width / 2, wz, -1, 1);
    } else if (axis === 'h') {
      mkLeaf(wx - width / 2, wz, 1, door.sign);
    } else {
      // hinge at the -z end of the opening; base rotation turns the leaf to lie along +z
      mkLeaf(wx, wz - width / 2, 1, door.sign);
    }
    // dynamic collider for the closed leaf
    door.collider = axis === 'h'
      ? { x1: wx - width / 2, z1: wz - 0.09, x2: wx + width / 2, z2: wz + 0.09, active: true, tag: 'door' }
      : { x1: wx - 0.09, z1: wz - width / 2, x2: wx + 0.09, z2: wz + width / 2, active: true, tag: 'door' };
    door.interactPos = new THREE.Vector3(wx, 1.15, wz);
  }

  // -------------------------------------------------------------------------
  // Pickup meshes
  // -------------------------------------------------------------------------
  const pickGroup = new THREE.Group();
  scene.add(pickGroup);
  for (const p of pickups) {
    const g = new THREE.Group();
    g.position.copy(p.pos);
    if (p.kind === 'key') {
      const parts = [];
      const ring = new THREE.TorusGeometry(0.055, 0.013, 6, 14); ring.rotateX(PI / 2); ring.translate(-0.07, 0, 0); parts.push(ring);
      const shaft = new THREE.BoxGeometry(0.17, 0.022, 0.022); shaft.translate(0.05, 0, 0); parts.push(shaft);
      const t1 = new THREE.BoxGeometry(0.03, 0.05, 0.022); t1.translate(0.11, -0.03, 0); parts.push(t1);
      const t2 = new THREE.BoxGeometry(0.03, 0.04, 0.022); t2.translate(0.07, -0.025, 0); parts.push(t2);
      const mesh = new THREE.Mesh(mergeGeometries(parts, false), M.gold);
      mesh.castShadow = true;
      g.add(mesh);
    } else if (p.kind === 'fuse') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.4, emissive: 0x5a4a20, emissiveIntensity: 0.7 }));
      body.rotation.z = PI / 2; body.castShadow = true; g.add(body);
      for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), M.metal); cap.rotation.z = PI / 2; cap.position.x = s * 0.055; g.add(cap); }
    } else if (p.kind === 'battery') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 10), new THREE.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.4, metalness: 0.4, emissive: 0x0e3a1a, emissiveIntensity: 0.9 }));
      body.rotation.z = PI / 2; body.castShadow = true; g.add(body);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 8), M.gold); tip.rotation.z = PI / 2; tip.position.x = 0.062; g.add(tip);
    } else {
      const n = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), new THREE.MeshStandardMaterial({ map: tex('paper'), roughness: 0.95, side: THREE.DoubleSide, emissive: 0x3a3220, emissiveIntensity: 0.5 }));
      n.rotation.x = -PI / 2; n.rotation.z = 0.3; n.position.y = 0.012; g.add(n);
    }
    pickGroup.add(g);
    p.mesh = g;
    p.spin = p.kind !== 'note';
  }

  // -------------------------------------------------------------------------
  // Scene ambience: hemispheres, moonlight, dust motes
  // -------------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0x3a4666, 0x0a0a0e, 1.0);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x8ea6dd, 0.55);
  moon.position.set(-14, 26, -18);
  scene.add(moon);
  scene.fog = new THREE.FogExp2(0x04050a, 0.034);

  // dust motes drifting in the foyer and corridor
  const dustGeo = new THREE.BufferGeometry();
  const dustCount = 180, dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = 15 + Math.random() * 18; dustPos[i * 3 + 1] = 0.3 + Math.random() * 2.8; dustPos[i * 3 + 2] = 18 + Math.random() * 15;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x9a8f78, size: 0.035, transparent: true, opacity: 0.45, depthWrite: false }));
  scene.add(dust);

  // -------------------------------------------------------------------------
  // Finish static geometry
  // -------------------------------------------------------------------------
  B.build(scene);
  const colliders = B.colliders;
  for (const d of doors) colliders.push(d.collider);

  // -------------------------------------------------------------------------
  // Collision / line-of-sight helpers
  // -------------------------------------------------------------------------
  const cellAt = (x, z) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    if (cx < 0 || cz < 0 || cx >= COLS || cz >= ROWS) return null;
    return { cx, cz, room: grid[cz][cx] };
  };
  function collideCircle(x, z, r) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.active) continue;
      const nx = Math.max(c.x1, Math.min(x, c.x2));
      const nz = Math.max(c.z1, Math.min(z, c.z2));
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }
  function inWall(x, z) {
    const m = WALL_T / 2 + 0.03;
    return !(cellAt(x, z)?.room && cellAt(x - m, z)?.room && cellAt(x + m, z)?.room && cellAt(x, z - m)?.room && cellAt(x, z + m)?.room);
  }
  function segHitsAABB(x1, z1, x2, z2, c) {
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dz = z2 - z1;
    for (const [p, d, lo, hi] of [[x1, dx, c.x1, c.x2], [z1, dz, c.z1, c.z2]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
      let a = (lo - p) / d, b = (hi - p) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) return false;
    }
    return true;
  }
  function closedDoorBlocks(x1, z1, x2, z2) {
    for (const d of doors) if (d.collider.active && segHitsAABB(x1, z1, x2, z2, d.collider)) return true;
    return false;
  }
  /** True when nothing solid (wall or closed door) lies between the two points. */
  function losClear(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    if (closedDoorBlocks(x1, z1, x2, z2)) return false;
    const steps = Math.max(2, Math.ceil(dist / 0.28));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (inWall(x1 + dx * t, z1 + dz * t)) return false;
    }
    return true;
  }
  const edgeKeyBetween = (cx, cz, nx, nz) => (nx > cx ? `v:${cx + 1}:${cz}` : nx < cx ? `v:${cx}:${cz}` : nz > cz ? `h:${cx}:${cz + 1}` : `h:${cx}:${cz}`);
  /** Edge data for monster pathfinding: {passable, door}. Walls block, doors/open arches pass. */
  function edgeInfo(cx, cz, nx, nz) {
    const key = edgeKeyBetween(cx, cz, nx, nz);
    if (edgeWall.has(key)) return { passable: false, key };
    return { passable: true, key, door: doorByKey.get(key) || null };
  }
  const cellCenter = (cx, cz) => new THREE.Vector3((cx + 0.5) * CELL, 0, (cz + 0.5) * CELL);

  // -------------------------------------------------------------------------
  // Per-frame updates (door animation, lights, pickups, props)
  // -------------------------------------------------------------------------
  let time = 0;
  let fuseInstalled = false;
  let powerSurge = 0;
  function update(dt) {
    time += dt;
    for (const d of doors) {
      if (Math.abs(d.amount - d.target) > 0.001) {
        d.amount += (d.target - d.amount) * Math.min(1, dt * 6.5);
        if (Math.abs(d.amount - d.target) < 0.01) d.amount = d.target;
        for (const lf of d.leaves) lf.hinge.rotation.y = lf.baseAngle + d.amount * 1.78 * lf.sign;
        d.collider.active = d.amount < 0.4;
      }
    }
    for (const L of lights) {
      let target = L.on ? L.base : 0;
      if (L.fuse && !fuseInstalled) target = 0;
      if (L.on && L.fuse && fuseInstalled) {
        // failing tube lights sputter a lot right after power is restored
        const sputter = powerSurge > 0 ? (Math.sin(time * 47 + L.phase) > 0.1 ? 1 : 0.05) : 1;
        target *= sputter;
      }
      const n = 1 - L.flicker + L.flicker * (0.55 + 0.45 * Math.sin(time * L.speed + L.phase) * Math.sin(time * L.speed * 0.37 + L.phase * 2.1) + (Math.random() - 0.5) * 0.35);
      L.value += (target * n - L.value) * Math.min(1, dt * 18);
      L.light.intensity = Math.max(0, L.value);
    }
    powerSurge = Math.max(0, powerSurge - dt);
    for (const p of pickups) {
      if (p.taken || !p.mesh) continue;
      if (p.spin) { p.mesh.rotation.y += dt * 1.4; p.mesh.position.y = p.pos.y + Math.sin(time * 2 + p.pos.x) * 0.03; }
    }
    for (const fn of animated) fn(time, dt);
    dust.rotation.y = Math.sin(time * 0.05) * 0.02;
    dust.position.y = Math.sin(time * 0.3) * 0.05;
  }
  function setFuse(v) { fuseInstalled = v; if (v) powerSurge = 3.2; }

  // Player spawn in the foyer, facing the corridor (north)
  const spawn = { x: 8.5 * CELL, z: 9.0 * CELL, yaw: 0 };

  return {
    M, R, grid, doors, doorByKey, pickups, hideSpots, lights, wallSegs, edgeWall, colliders, hemi, moon, spawn,
    fuseBox: { pos: new THREE.Vector3(44.1, 1.5, R.corridor.z1w + WALL_T / 2 + 0.2), radius: 2.1 },
    cellAt, collideCircle, inWall, losClear, edgeInfo, cellCenter, update, setFuse, get fuseInstalled() { return fuseInstalled; },
    get time() { return time; },
    monsterWaypoints: [
      { cx: 2, cz: 6 }, { cx: 13, cz: 6 }, { cx: 8, cz: 8 }, { cx: 2, cz: 8 }, { cx: 12, cz: 8 }, { cx: 10, cz: 4 }, { cx: 13, cz: 3 }, { cx: 2, cz: 3 }, { cx: 6, cz: 2 }, { cx: 11, cz: 6 },
    ],
  };
}
