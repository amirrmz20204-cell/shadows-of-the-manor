// The Shadow: a tall dark figure that hunts the player with sight and hearing.
// Grid pathfinding, door opening, flashlight stun, search behaviour and the jumpscare.
import * as THREE from 'three';
import { CELL, COLS, ROWS } from './world.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class Monster {
  constructor(scene, world, audio, onAttack) {
    this.world = world; this.audio = audio; this.onAttack = onAttack;
    this.state = 'dormant';
    this.x = 4.5; this.z = 19.5; this.yaw = 0;
    this.path = []; this.pathIdx = 0; this.repathT = 0; this.target = null;
    this.lastSeen = { x: 0, z: 0 }; this.lastKnown = { x: 0, z: 0 }; this.searchRooms = []; this.searchAttempts = 0; this.searchT = 0; this.lookT = 0; this.waitT = 0;
    this.stunT = 0; this.beamT = 0; this.attackT = 0; this.growlT = 0; this.chaseT = 0; this.time = 0;
    this.opening = null; this.enraged = false; this.seesPlayer = false; this.dist = 99; this.stunFlash = 0;
    this.moving = false;
    this._build(scene);
  }

  _build(scene) {
    const dark = new THREE.MeshStandardMaterial({ color: 0x07070b, roughness: 0.95, metalness: 0.05 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x040407, roughness: 1, transparent: true, opacity: 0.94, side: THREE.DoubleSide });
    const g = (this.group = new THREE.Group());
    const torso = (this.torso = new THREE.Group());
    g.add(torso);
    const shroud = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.55, 12, 1, true), cloth);
    shroud.position.y = 0.82; torso.add(shroud);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.15, 4, 10), dark);
    body.position.y = 1.42; body.scale.set(1.05, 1, 0.72); body.castShadow = true; torso.add(body);
    const head = (this.head = new THREE.Group());
    head.position.set(0, 2.16, -0.04);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), dark);
    skull.scale.set(0.86, 1.18, 0.92); skull.castShadow = true; head.add(skull);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 8), dark);
    jaw.position.set(0, -0.2, -0.05); jaw.rotation.x = Math.PI; head.add(jaw);
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    this.mouth.position.set(0, -0.11, -0.16); this.mouth.scale.set(1, 1.9, 0.4); this.mouth.visible = false; head.add(this.mouth);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc });
    this.eyes = [];
    for (const sx of [-0.075, 0.075]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), this.eyeMat);
      e.position.set(sx, 0.045, -0.185); head.add(e); this.eyes.push(e);
    }
    torso.add(head);
    this.arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.36, 1.92, -0.02);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 1.5, 4, 8), dark);
      upper.position.y = -0.78; upper.castShadow = true; arm.add(upper);
      for (let i = -1; i <= 1; i++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.24, 5), dark);
        claw.position.set(i * 0.04, -1.72, -0.02); claw.rotation.x = Math.PI + i * 0.12; arm.add(claw);
      }
      arm.rotation.z = sx * 0.1;
      torso.add(arm); this.arms.push(arm);
    }
    g.visible = false;
    scene.add(g);
  }

  reset() {
    this.state = 'dormant'; this.group.visible = false; this.path = []; this.pathIdx = 0; this.target = null;
    this.stunT = 0; this.beamT = 0; this.chaseT = 0; this.attackT = 0; this.opening = null; this.enraged = false;
    this.lastSeen = { x: 0, z: 0 }; this.lastKnown = { x: 0, z: 0 }; this.searchRooms = []; this.searchAttempts = 0; this.seesPlayer = false; this.dist = 99; this.moving = false; this.stunFlash = 0;
  }

  awaken(x, z) {
    this.x = x; this.z = z; this.state = 'patrol'; this.group.visible = true;
    this.path = []; this.target = null; this.waitT = 1.2;
    this.group.position.set(x, 0, z);
  }

  enrage(px, pz) {
    this.enraged = true;
    if (this.state === 'patrol' || this.state === 'investigate' || this.state === 'search') {
      this.lastSeen = { x: px, z: pz };
      this.state = 'investigate'; this.target = { x: px, z: pz }; this.path = []; this.waitT = 0; this.searchT = 0;
    }
  }

  hear(x, z, radius) {
    if (this.state === 'chase' || this.state === 'attack' || this.state === 'stun' || this.state === 'dormant') return;
    if (Math.hypot(x - this.x, z - this.z) > radius) return;
    this.state = 'investigate'; this.target = { x, z }; this.path = []; this.waitT = 0; this.searchT = 0;
  }

  _findPath(fromX, fromZ, toX, toZ) {
    const w = this.world;
    const s = w.cellAt(fromX, fromZ), t = w.cellAt(toX, toZ);
    if (!s || !t || !s.room || !t.room) return [];
    const start = s.cz * COLS + s.cx, goal = t.cz * COLS + t.cx;
    if (start === goal) return [];
    const prev = new Int32Array(COLS * ROWS).fill(-1);
    prev[start] = start;
    const q = [start];
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      if (cur === goal) break;
      const cx = cur % COLS, cz = (cur / COLS) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= COLS || nz >= ROWS) continue;
        if (!w.grid[nz][nx]) continue;
        const id = nz * COLS + nx;
        if (prev[id] !== -1) continue;
        if (!w.edgeInfo(cx, cz, nx, nz).passable) continue;
        prev[id] = cur; q.push(id);
      }
    }
    if (prev[goal] === -1) return [];
    const cells = [];
    for (let c = goal; c !== start; c = prev[c]) cells.push([c % COLS, (c / COLS) | 0]);
    cells.reverse();
    return cells;
  }

  _setTarget(x, z) { this.target = { x, z }; this.path = []; this.repathT = 0; }

  _pickSearchTarget(w, diff) {
    let cx = 0, cz = 0;
    if (this.searchRooms.length) {
      const key = this.searchRooms[(Math.random() * this.searchRooms.length) | 0];
      cx = key % COLS; cz = (key / COLS) | 0;
    } else {
      const c = w.cellAt(this.lastKnown.x, this.lastKnown.z);
      if (c) { cx = c.cx; cz = c.cz; }
    }
    const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const off = offsets[(Math.random() * offsets.length) | 0];
    cx = Math.max(0, Math.min(COLS - 1, cx + off[0]));
    cz = Math.max(0, Math.min(ROWS - 1, cz + off[1]));
    if (!w.grid[cz][cx]) {
      const wps = w.monsterWaypoints;
      if (wps && wps.length) { const pick = wps[(Math.random() * wps.length) | 0]; cx = pick.cx; cz = pick.cz; }
    }
    const center = w.cellCenter(cx, cz);
    this._setTarget(center.x, center.z);
  }

  update(dt, P, info) {
    if (this.state === 'dormant') return;
    this.time += dt;
    const w = this.world, g = this.group;
    const diff = info.difficulty || 'medium';
    const diffMult = diff === 'easy' ? 0.7 : diff === 'hard' ? 1.35 : 1;
    const dx = P.x - this.x, dz = P.z - this.z;
    const dist = (this.dist = Math.hypot(dx, dz));
    const toPlayerYaw = Math.atan2(-dx, -dz);

    let sees = false;
    if (!info.hidden && this.state !== 'stun') {
      const range = (info.crouch ? 8.5 : 15.5) * diffMult;
      const fov = this.state === 'chase' ? 1.45 : 1.0;
      if (dist < range && (dist < 2.2 || Math.abs(angDiff(toPlayerYaw, this.yaw)) < fov) && w.losClear(this.x, this.z, P.x, P.z)) sees = true;
    }
    this.seesPlayer = sees;
    if (sees) { this.lastSeen.x = P.x; this.lastSeen.z = P.z; this.lastKnown.x = P.x; this.lastKnown.z = P.z;
      const cell = w.cellAt(P.x, P.z);
      if (cell && cell.room) {
        const key = cell.cz * COLS + cell.cx;
        if (!this.searchRooms.includes(key)) { this.searchRooms.push(key); if (this.searchRooms.length > 4) this.searchRooms.shift(); }
      }
    }

    if (this.state !== 'stun' && this.state !== 'attack') {
      if (sees) {
        if (this.state !== 'chase') {
          this.audio.growl(g.position, 1.2);
          this.audio.stinger(0.45);
          this.growlT = 1.2;
        }
        this.state = 'chase'; this.chaseT += dt;
      } else if (this.state === 'chase') {
        if (Math.hypot(this.lastSeen.x - this.x, this.lastSeen.z - this.z) < 1.1) {
          this.state = 'search'; this.searchT = 9 * (diff === 'easy' ? 0.6 : diff === 'hard' ? 1.4 : 1); this.lookT = 0; this.path = []; this.chaseT = 0; this.searchAttempts = 0;
          this._pickSearchTarget(w, diff);
        }
      }
    }

    if (this.state === 'chase' && info.beamOn) {
      this.beamT += dt;
      if (this.beamT > 0.8) {
        this.state = 'stun'; this.stunT = 3.8; this.beamT = 0; this.stunFlash = 1;
        this.audio.growl(g.position, 1.5); this.audio.stinger(0.7);
      }
    } else if (this.beamT > 0) this.beamT = Math.max(0, this.beamT - dt * 1.5);

    if (this.state !== 'attack' && this.state !== 'stun' && !info.hidden && dist < 1.25 && w.losClear(this.x, this.z, P.x, P.z)) {
      this.state = 'attack'; this.attackT = 0; this.mouth.visible = true;
      this.audio.scream();
      if (this.onAttack) this.onAttack(this);
    }

    let speed = 0;
    let moveYaw = this.yaw;
    switch (this.state) {
      case 'attack': {
        this.attackT += dt;
        const fwdX = -Math.sin(info.camYaw), fwdZ = -Math.cos(info.camYaw);
        const tx = P.x + fwdX * 0.78, tz = P.z + fwdZ * 0.78;
        this.x += (tx - this.x) * Math.min(1, dt * 16);
        this.z += (tz - this.z) * Math.min(1, dt * 16);
        this.yaw += angDiff(info.camYaw, this.yaw) * Math.min(1, dt * 18);
        const shake = Math.sin(this.attackT * 60) * 0.018;
        g.position.set(this.x, info.eyeY - 2.16 + 0.02 + shake, this.z);
        g.rotation.y = this.yaw;
        this.torso.rotation.x = 0.12 + Math.min(0.16, this.attackT * 0.5);
        this.torso.rotation.z = Math.sin(this.attackT * 46) * 0.06;
        this.head.rotation.x = 0.16 - Math.min(0.2, this.attackT * 0.4) + Math.sin(this.attackT * 34) * 0.04;
        this.head.rotation.z = Math.sin(this.attackT * 29) * 0.12;
        this.mouth.visible = true; this.mouth.scale.set(1.2 + Math.sin(this.attackT * 40) * 0.3, 2.6 + Math.sin(this.attackT * 30) * 0.4, 0.5);
        this.eyeMat.color.setRGB(1.0, 0.22, 0.08);
        this.arms[0].rotation.x = -1.9; this.arms[1].rotation.x = -1.7;
        this.arms[0].rotation.z = -0.35; this.arms[1].rotation.z = 0.35;
        return;
      }
      case 'stun': {
        this.stunT -= dt;
        this.stunFlash = Math.max(0, this.stunFlash - dt * 2);
        this.yaw += angDiff(info.camYaw + Math.PI, this.yaw) * Math.min(1, dt * 4);
        if (this.stunT <= 0) {
          this.state = sees || dist < 9 ? 'chase' : 'search';
          if (this.state === 'search') { this.searchT = 5 * (diff === 'easy' ? 0.6 : diff === 'hard' ? 1.4 : 1); this._pickSearchTarget(w, diff); }
          this.lastSeen = { x: P.x, z: P.z }; this.path = [];
        }
        break;
      }
      case 'chase': {
        this._setTarget(P.x, P.z);
        speed = 3.7 * diffMult * (info.beamOn ? 0.6 : 1) * (this.enraged ? 1.15 : 1);
        break;
      }
      case 'search': {
        this.searchT -= dt; this.lookT -= dt;
        if (this.lookT <= 0) { this.lookT = 1.3; this.yaw += (Math.random() - 0.5) * 2.2; }
        if (this.target && Math.hypot(this.target.x - this.x, this.target.z - this.z) < 1.0) {
          this.target = null; this.path = []; this.searchAttempts++;
          if (this.searchAttempts < 3) this._pickSearchTarget(w, diff); else { this.state = 'patrol'; this.waitT = 0; this.target = null; this.searchRooms = []; }
        }
        if (this.searchT <= 0) { this.state = 'patrol'; this.waitT = 0; this.target = null; this.searchRooms = []; }
        break;
      }
      case 'investigate': {
        speed = 2.4;
        if (this.target && Math.hypot(this.target.x - this.x, this.target.z - this.z) < 1.0) {
          this.waitT += dt; this.lookT -= dt;
          if (this.lookT <= 0) { this.lookT = 1.1; this.yaw += (Math.random() - 0.5) * 2.0; }
          if (this.waitT > 2.6) { this.state = 'patrol'; this.target = null; this.waitT = 0; }
        } else if (!this.target) { this.state = 'patrol'; }
        break;
      }
      case 'patrol': {
        speed = this.enraged ? 2.2 : 1.55;
        if (!this.target) {
          this.waitT -= dt;
          if (this.waitT <= 0) {
            const wps = w.monsterWaypoints;
            const pick = wps[(Math.random() * wps.length) | 0];
            const c = w.cellCenter(pick.cx, pick.cz);
            this._setTarget(c.x, c.z);
          }
        } else if (Math.hypot(this.target.x - this.x, this.target.z - this.z) < 0.9) {
          this.target = null; this.waitT = 1.5 + Math.random() * 2.5; this.path = [];
        }
        break;
      }
    }

    this.moving = false;
    if (speed > 0) {
      this.repathT -= dt;
      if ((!this.path.length || this.repathT <= 0) && this.target) {
        this.path = this._findPath(this.x, this.z, this.target.x, this.target.z);
        this.pathIdx = 0; this.repathT = this.state === 'chase' ? 0.35 : 1.2;
        if (!this.path.length) {
          const d = Math.hypot(this.target.x - this.x, this.target.z - this.z);
          if (d > 0.5) { this._step((this.target.x - this.x) / d * speed * dt, (this.target.z - this.z) / d * speed * dt); moveYaw = Math.atan2(-(this.target.x - this.x), -(this.target.z - this.z)); this.moving = true; }
        }
      }
      if (this.path.length && this.pathIdx < this.path.length) {
        const [cx, cz] = this.path[this.pathIdx];
        const c = w.cellCenter(cx, cz);
        const cur = w.cellAt(this.x, this.z);
        let doorBlocked = false;
        if (cur && cur.room && (cur.cx !== cx || cur.cz !== cz)) {
          const edge = w.edgeInfo(cur.cx, cur.cz, cx, cz);
          const door = edge.door;
          if (door && door.amount < 0.55) {
            if (!this.opening || this.opening !== door) {
              this.opening = door; door.target = 1; door.opened = true;
              this.audio.doorCreak(new THREE.Vector3(door.wx, 1.3, door.wz), true);
            }
            if (door.amount < 0.5) doorBlocked = true;
          }
        }
        if (doorBlocked) {
          moveYaw = Math.atan2(-(c.x - this.x), -(c.z - this.z));
        } else {
          const ddx = c.x - this.x, ddz = c.z - this.z, d = Math.hypot(ddx, ddz);
          if (d < 0.22) { this.pathIdx++; }
          else {
            const step = Math.min(d, speed * dt);
            this.x += ddx / d * step; this.z += ddz / d * step;
            moveYaw = Math.atan2(-ddx, -ddz);
            this.moving = true;
            if (this.pathIdx > 0) { const pc = w.cellCenter(...this.path[this.pathIdx - 1]); if (Math.hypot(pc.x - this.x, pc.z - this.z) > CELL * 1.8) this.pathIdx--; }
          }
        }
      }
    }
    if (this.state === 'search' || (this.state === 'investigate' && this.waitT > 0)) moveYaw = this.yaw;

    const turnRate = this.state === 'chase' ? 7 : 4;
    this.yaw += angDiff(moveYaw, this.yaw) * Math.min(1, dt * turnRate);
    const t = this.time;
    const chase = this.state === 'chase' ? 1 : 0;
    const bob = Math.sin(t * (2.1 + chase * 1.6)) * 0.05;
    g.position.set(this.x, 0.06 + bob + (this.state === 'stun' ? -0.12 : 0), this.z);
    g.rotation.y = this.yaw;
    this.torso.rotation.x = (chase ? 0.22 : this.state === 'stun' ? -0.35 : 0.05) + Math.sin(t * 1.3) * 0.025;
    this.torso.rotation.z = Math.sin(t * 0.9) * 0.035 + (this.state === 'stun' ? Math.sin(t * 30) * 0.03 : 0);
    this.head.rotation.z = Math.sin(t * 1.7) * 0.12 + (this.state === 'stun' ? Math.sin(t * 26) * 0.14 : 0);
    this.head.rotation.x = Math.sin(t * 1.1) * 0.06;
    const armSwing = Math.sin(t * (2 + chase * 2.2)) * (0.18 + chase * 0.25);
    if (this.state === 'stun') {
      this.arms[0].rotation.x = -2.2 + Math.sin(t * 22) * 0.2; this.arms[1].rotation.x = -2.0 + Math.cos(t * 19) * 0.2;
      this.arms[0].rotation.z = -0.5; this.arms[1].rotation.z = 0.5;
    } else {
      this.arms[0].rotation.x = armSwing - chase * 0.9; this.arms[1].rotation.x = -armSwing - chase * 0.9;
      this.arms[0].rotation.z = -0.1 - chase * 0.15; this.arms[1].rotation.z = 0.1 + chase * 0.15;
    }
    this.mouth.visible = false;
    if (this.state === 'stun') {
      const dim = 0.25 + 0.25 * Math.abs(Math.sin(t * 30));
      this.eyeMat.color.setRGB(1.0 * dim, 0.6 * dim, 0.4 * dim);
      this.group.scale.setScalar(1 - 0.06 * Math.sin(t * 24));
    } else {
      this.group.scale.setScalar(1);
      if (chase) this.eyeMat.color.setRGB(1, 0.28 + 0.12 * Math.sin(t * 18), 0.12);
      else this.eyeMat.color.setRGB(1.0, 0.92, 0.78);
    }
    this.growlT -= dt;
    if (this.growlT <= 0 && this.state !== 'stun') {
      const near = clamp(1 - dist / 22, 0.25, 1);
      if (this.state === 'chase') { this.growlT = 1.5; this.audio.growl(g.position, 1.0 * near + 0.2); }
      else { this.growlT = 5 + Math.random() * 5; this.audio.growl(g.position, 0.55 * near); }
    }
    if (this.state === 'stun') { if (this.stunT > 0.5 && Math.random() < dt * 3) this.audio.growl(g.position, 0.6); }
  }

  _step(dx, dz) {
    const w = this.world;
    const nx = this.x + dx, nz = this.z + dz;
    const rx = w.collideCircle(nx, this.z, 0.35); this.x = rx.x;
    const rz = w.collideCircle(this.x, nz, 0.35); this.z = rz.z;
  }
}
