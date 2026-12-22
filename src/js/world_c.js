// World (part C): door leaves, pickup meshes, ambience, collision/LOS, per-frame updates and world return.
import * as THREE from 'three';
import { CELL, WALL_H, WALL_T, DOOR_W, DOOR_H, COLS, ROWS, Placer } from './world.js';

const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function buildWorldC(ctx) {
  const { scene, M, B, R, doors, doorByKey, pickups, hideSpots, animated, addLight, addPickup, addHide, lights, grid, edgeWall, wallSegs, F } = ctx;

  // door leaves: a single box per door, hinged at the side
  for (const door of doors) {
    const dw = door.width, hingeX = door.wx - (door.axis === 'h' ? dw / 2 : 0), hingeZ = door.wz - (door.axis === 'v' ? dw / 2 : 0);
    const hinge = new THREE.Group();
    hinge.position.set(hingeX, 0, hingeZ);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.02, DOOR_H, WALL_T * 2.6), M.door);
    leaf.position.set(door.axis === 'h' ? dw / 2 : 0, DOOR_H / 2, door.axis === 'v' ? dw / 2 : 0);
    leaf.castShadow = true; leaf.receiveShadow = true;
    hinge.add(leaf);
    const rotY = door.side === 'N' ? PI : door.side === 'S' ? 0 : door.side === 'W' ? -PI / 2 : PI / 2;
    hinge.rotation.y = rotY;
    scene.add(hinge);
    door.leaves.push({ hinge, leaf, baseAngle: rotY });
    // door collider (active until opened)
    const c = B.collider(
      door.wx - (door.axis === 'h' ? dw / 2 : WALL_T / 2), door.wz - (door.axis === 'h' ? WALL_T / 2 : dw / 2),
      door.wx + (door.axis === 'h' ? dw / 2 : WALL_T / 2), door.wz + (door.axis === 'h' ? WALL_T / 2 : dw / 2),
      'door',
    );
    door.collider = c;
  }

  // pickup meshes (batteries glow, keys glint, fuse sparks)
  for (const p of pickups) {
    let mesh;
    if (p.kind === 'battery') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 12), M.metal); body.rotation.z = PI / 2; g.add(body);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.025, 12), M.gold); cap.rotation.z = PI / 2; cap.position.x = 0.1; g.add(cap);
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.1), M.paper); lbl.position.y = 0.01; lbl.rotation.x = -PI / 2; g.add(lbl);
      mesh = g;
    } else if (p.kind === 'key') {
      const g = new THREE.Group();
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), M.gold); bow.position.set(0, 0.02, 0); g.add(bow);
      const shank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), M.gold); shank.position.set(0.22, 0.02, 0); g.add(shank);
      const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.07), M.gold); teeth.position.set(0.34, 0.02, 0); g.add(teeth);
      mesh = g;
    } else if (p.kind === 'fuse') {
      const g = new THREE.Group();
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.26, 10), M.glass); tube.rotation.x = PI / 2; g.add(tube);
      const wire = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.02), M.ember); g.add(wire);
      mesh = g;
    } else if (p.kind === 'note') {
      const g = new THREE.Group();
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), M.paper); paper.rotation.x = -PI / 2; g.add(paper);
      mesh = g;
    }
    if (mesh) {
      mesh.position.copy(p.pos);
      mesh.castShadow = true;
      scene.add(mesh);
      p.mesh = mesh;
      animated.push((t) => {
        if (p.taken || !mesh) return;
        mesh.position.y = p.pos.y + Math.sin(t * 2.2 + p.pos.x) * 0.04;
        mesh.rotation.y = t * 0.9 + p.pos.z;
      });
    }
  }

  // ambient dust motes (small floating particles in the foyer/corridor)
  {
    const dustCount = 140;
    const positions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      positions[i * 3] = 2 + Math.random() * 44;
      positions[i * 3 + 1] = 0.4 + Math.random() * 2.6;
      positions[i * 3 + 2] = 1.5 + Math.random() * 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xc9b99a, size: 0.025, transparent: true, opacity: 0.35, depthWrite: false, sizeAttenuation: true });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    animated.push((t) => {
      const arr = geo.attributes.position.array;
      for (let i = 0; i < dustCount; i++) {
        arr[i * 3 + 1] += Math.sin(t * 0.3 + i) * 0.0005;
        if (arr[i * 3 + 1] > 2.9) arr[i * 3 + 1] = 0.4;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }

  // moon + hemisphere ambient
  const moon = new THREE.DirectionalLight(0x7da2e0, 0.55);
  moon.position.set(-8, 14, -6);
  moon.castShadow = false;
  scene.add(moon);
  const hemi = new THREE.HemisphereLight(0x3a4a6e, 0x0a0806, 1.0);
  scene.add(hemi);

  // ambient fog
  scene.fog = new THREE.FogExp2(0x0a0c12, 0.03);
  scene.background = new THREE.Color(0x05060a);

  // merge static geometry
  B.build(scene);

  // spawn point: foyer, near the front door
  const spawn = { x: 24.3, z: 27.6, yaw: Math.PI };

  // cell helpers
  function cellAt(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    if (cx < 0 || cz < 0 || cx >= COLS || cz >= ROWS) return null;
    const id = grid[cz][cx];
    if (!id) return null;
    return { room: id, gx: cx, gz: cz };
  }
  function inWall(x, z) {
    for (const c of B.colliders) {
      if (!c.active) continue;
      if (x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2) return true;
    }
    return false;
  }
  function collideCircle(x, z, r) {
    let nx = x, nz = z;
    for (const c of B.colliders) {
      if (!c.active) continue;
      const cx = clamp(x, c.x1 - r, c.x2 + r), cz = clamp(z, c.z1 - r, c.z2 + r);
      // push out if inside the expanded rect
      if (x > c.x1 - r && x < c.x2 + r && z > c.z1 - r && z < c.z2 + r) {
        const dxl = x - (c.x1 - r), dxr = (c.x2 + r) - x, dzl = z - (c.z1 - r), dzr = (c.z2 + r) - z;
        const min = Math.min(dxl, dxr, dzl, dzr);
        if (min === dxl) nx = c.x1 - r;
        else if (min === dxr) nx = c.x2 + r;
        else if (min === dzl) nz = c.z1 - r;
        else nz = c.z2 + r;
      }
    }
    // outer bounds of the mansion
    const minX = CELL * 0.6, maxX = (COLS - 0.6) * CELL, minZ = CELL * 0.6, maxZ = (ROWS - 0.6) * CELL;
    nx = clamp(nx, minX, maxX); nz = clamp(nz, minZ, maxZ);
    return { x: nx, z: nz };
  }
  function losClear(ax, az, bx, bz) {
    const steps = 12;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (inWall(x, z)) return false;
    }
    return true;
  }
  // Edge between two neighbouring cells: can it be walked through, and is there a door on it?
  function edgeInfo(gx, gz, nx, nz) {
    let key = null;
    if (nz === gz && nx === gx + 1) key = `v:${gx + 1}:${gz}`;
    else if (nz === gz && nx === gx - 1) key = `v:${gx}:${gz}`;
    else if (nx === gx && nz === gz + 1) key = `h:${gx}:${gz + 1}`;
    else if (nx === gx && nz === gz - 1) key = `h:${gx}:${gz}`;
    if (!key) return { passable: false, door: null };
    const rowB = grid[nz];
    const roomB = rowB ? rowB[nx] : null;
    const door = doorByKey.get(key) || null;
    const walled = edgeWall.has(key);
    return { passable: !!roomB && (!walled || !!door), door };
  }

  // Cells the Shadow can wander to when patrolling.
  const monsterWaypoints = [];
  for (let gz = 0; gz < ROWS; gz++) for (let gx = 0; gx < COLS; gx++) {
    if (grid[gz][gx]) monsterWaypoints.push({ gx, gz });
  }
  function cellCenter(cx, cz) { return { x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL }; }

  // fuse state
  let fuseInstalled = false;
  function setFuse(v) {
    fuseInstalled = !!v;
    for (const L of lights) {
      if (L.fuse) { L.on = !!v; L.light.visible = !!v; if (v) L.light.intensity = L.base * 0.0; }
    }
    // ramp the fuse lights up over ~1.2s
    if (v) {
      const start = performance.now();
      const ramp = () => {
        const t = Math.min(1, (performance.now() - start) / 1200);
        for (const L of lights) if (L.fuse) L.light.intensity = L.base * (0.15 + 0.85 * t);
        if (t < 1) requestAnimationFrame(ramp);
      };
      requestAnimationFrame(ramp);
    }
  }

  // per-frame world update
  function update(dt) {
    for (const d of doors) {
      d.amount += (d.target - d.amount) * Math.min(1, dt * (d.target > d.amount ? 5.5 : 4.0));
      const ang = d.amount * (PI / 2) * (d.side === 'N' || d.side === 'W' ? -1 : 1);
      for (const lf of d.leaves) lf.hinge.rotation.y = lf.baseAngle + ang;
      d.collider.active = d.amount < 0.85;
    }
    for (const a of animated) a(performance.now() / 1000);
    for (const L of lights) {
      if (!L.on) { L.light.intensity = 0; continue; }
      if (L.fuse && !fuseInstalled) { L.light.intensity = 0; continue; }
      const t = performance.now() / 1000 + L.phase;
      const flick = 1 - L.flicker * (0.5 + 0.5 * Math.sin(t * L.speed + Math.sin(t * L.speed * 0.37) * 2.3));
      L.light.intensity = L.base * Math.max(0.35, flick) * (L.tier <= (ctx._tierLights || 3) ? 1 : 0);
      L.value = L.light.intensity;
    }
  }

  // expose a tier setter used by main.js
  ctx.setTierLights = (n) => { ctx._tierLights = n; };

  // world object returned to main.js
  const world = {
    scene, M, B, R, doors, doorByKey, pickups, hideSpots, animated, lights,
    grid, edgeWall, wallSegs, F, moon, hemi,
    cellAt, inWall, collideCircle, losClear, edgeInfo, cellCenter, monsterWaypoints,
    setFuse, get fuseInstalled() { return fuseInstalled; },
    update,
    spawn,
    fuseBox: { pos: new THREE.Vector3(44.1, 1.5, R.corridor.z1w + WALL_T / 2 + 0.2), radius: 2.1 },
    // lights tier control
    lightsTier: 3,
  };
  // let main.js drive the tier of room lights
  Object.defineProperty(world, 'tierLights', { set(v) { ctx._tierLights = v; for (const L of lights) L.light.visible = L.tier <= v; } });

  return world;
}
