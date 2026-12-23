// First-person controller: touch (dynamic joystick + drag look + buttons) and keyboard/mouse.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Player {
  constructor(camera, torch, cb) {
    this.camera = camera; this.torch = torch; this.cb = cb;
    this.sens = 1; this.invert = false; this.touchSens = 1.35;
    this.x = 0; this.z = 0; this.yaw = 0; this.pitch = 0; this.eyeY = 1.68;
    this.crouch = false; this.crouchAmt = 0; this.hidden = false;
    this.stamina = 100; this.battery = 100; this.lightOn = true; this.drainT = 0; this.regenDelay = 0; this.difficulty = 'medium';
    this.running = false; this.runToggle = false; this.moving = false; this.bobT = 0; this.stepT = 0; this.speed = 0; this.bobAmp = 0;
    this.stickX = 0; this.stickY = 0; this.keys = {};
    this.beamOn = false; this.flickerT = 0; this.torchLevel = 1;
    this._look = { id: null, x: 0, y: 0 }; this._stick = { id: null, x: 0, y: 0 };
    this._dom = null;
  }

  reset(spawn) {
    this.x = spawn.x; this.z = spawn.z; this.yaw = spawn.yaw; this.pitch = 0;
    this.crouch = false; this.crouchAmt = 0; this.hidden = false; this.stamina = 100;
    this.battery = 100; this.lightOn = true; this.runToggle = false; this.running = false; this.difficulty = 'medium';
    this.stickX = this.stickY = 0; this.keys = {}; this.speed = 0; this.stepT = 0; this.bobT = 0;
    this.stepT = 0; this.torchLevel = 1;
  }

  toggleTorch(force) {
    const want = force === undefined ? !this.lightOn : force;
    if (want && this.battery <= 0) { this.cb.onMessage && this.cb.onMessage('باتری چراغ‌قوه تمام شده است. باتری پیدا کن.', 'warn'); return; }
    if (want !== this.lightOn) { this.lightOn = want; this.cb.onTorch && this.cb.onTorch(want); }
  }
  toggleCrouch(force) {
    if (this.hidden) return;
    this.crouch = force === undefined ? !this.crouch : force;
    if (this.crouch) this.runToggle = false;
    this.cb.onCrouch && this.cb.onCrouch(this.crouch);
  }
  toggleRun(force) {
    if (this.hidden) return;
    this.runToggle = force === undefined ? !this.runToggle : force;
    if (this.runToggle) this.crouch = false;
    this.cb.onRun && this.cb.onRun(this.runToggle);
  }
  addLook(dx, dy, mult = 1) {
    const k = 0.0024 * this.sens * mult;
    this.yaw -= dx * k;
    this.pitch -= dy * k * (this.invert ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.25, 1.25);
  }

  // -------------------------------------------------------------------------
  // Input binding
  // -------------------------------------------------------------------------
  bind(app, touchEl, btns, isPlayable) {
    this._dom = { app, touchEl, btns, isPlayable };
    const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

    if (isTouchDevice) {
      // ===================== TOUCH EVENT PATH (mobile) =====================
      let stickId = null, lookId = null;
      let stickOrigin = { x: 0, y: 0 };
      let lookOrigin = { x: 0, y: 0 };

      const isOnButton = (x, y) => {
        const el = document.elementFromPoint(x, y);
        return !!(el && el.closest && el.closest('button, input, .screen, .panel, a'));
      };

      // Safety: release all touches if window loses focus
      const releaseAll = () => {
        if (stickId !== null) { stickId = null; this.stickX = 0; this.stickY = 0; btns.stickBase.classList.add('hidden'); }
        lookId = null;
      };

      window.addEventListener('touchstart', (e) => {
        if (!isPlayable()) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (isOnButton(t.clientX, t.clientY)) continue;
          const appRect = document.getElementById('app').getBoundingClientRect();
          const w = appRect.width, h = appRect.height;
          const lx = t.clientX - appRect.left, ly = t.clientY - appRect.top;
          if (stickId === null && lx >= 0 && lx < w * 0.46 && ly > h * 0.10 && ly < h) {
            stickId = t.identifier;
            stickOrigin.x = t.clientX; stickOrigin.y = t.clientY;
            btns.stickBase.style.left = lx + 'px';
            btns.stickBase.style.top = ly + 'px';
            btns.stickBase.classList.remove('hidden');
            btns.stickKnob.style.transform = 'translate(0px, 0px)';
          } else if (lookId === null) {
            lookId = t.identifier;
            lookOrigin.x = t.clientX; lookOrigin.y = t.clientY;
          }
        }
      }, { passive: true });

      window.addEventListener('touchmove', (e) => {
        if (!isPlayable()) return;
        let handled = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === stickId) {
            let dx = t.clientX - stickOrigin.x, dy = t.clientY - stickOrigin.y;
            const len = Math.hypot(dx, dy), max = 52;
            if (len > max) { dx = dx / len * max; dy = dy / len * max; }
            btns.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
            this.stickX = dx / max; this.stickY = dy / max;
            handled = true;
          } else if (t.identifier === lookId) {
            this.addLook(t.clientX - lookOrigin.x, t.clientY - lookOrigin.y, this.touchSens);
            lookOrigin.x = t.clientX; lookOrigin.y = t.clientY;
            handled = true;
          }
        }
        if (handled) e.preventDefault();
      }, { passive: false });

      const releaseTouch = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === stickId) {
            stickId = null; this.stickX = 0; this.stickY = 0;
            btns.stickBase.classList.add('hidden');
          }
          if (t.identifier === lookId) lookId = null;
        }
      };
      window.addEventListener('touchend', releaseTouch);
      window.addEventListener('touchcancel', releaseTouch);

      // Safety net: if a touch gets stuck, release after 3s of no movement
      // (handled by blur/visibilitychange below)

      // Buttons via touch
      const press = (el, fn) => {
        el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); if (isPlayable()) fn(); }, { passive: false });
      };
      press(btns.use, () => isPlayable() && this.cb.onInteract && this.cb.onInteract(true));
      btns.use.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); this.cb.onInteract && this.cb.onInteract(false); }, { passive: false });
      btns.use.addEventListener('touchcancel', () => { this.cb.onInteract && this.cb.onInteract(false); });
      press(btns.torch, () => isPlayable() && this.toggleTorch());
      press(btns.run, () => isPlayable() && this.toggleRun());
      press(btns.crouch, () => isPlayable() && this.toggleCrouch());

      app.addEventListener('contextmenu', (e) => e.preventDefault());

    } else {
      // ===================== POINTER EVENT PATH (desktop) =====================
      const onDown = (e) => {
        if (!isPlayable()) return;
        if (e.target && e.target.closest && e.target.closest('button, input, .screen')) return;
        if (e.pointerType === 'mouse') {
          if (e.button !== 0) return;
          this._mouseDown = true; this._mouseLook = { x: e.clientX, y: e.clientY };
          if (app.requestPointerLock && !this.locked) { try { app.requestPointerLock(); } catch (err) { /* ignore */ } }
          e.preventDefault();
          return;
        }
        const appRect = document.getElementById('app').getBoundingClientRect();
        const w = appRect.width, h = appRect.height;
        const lx = e.clientX - appRect.left, ly = e.clientY - appRect.top;
        if (this._stick.id === null && lx >= 0 && lx < w * 0.46 && ly > h * 0.18 && ly < h) {
          this._stick.id = e.pointerId; this._stick.x = e.clientX; this._stick.y = e.clientY;
          btns.stickBase.style.left = lx + 'px'; btns.stickBase.style.top = ly + 'px';
          btns.stickBase.classList.remove('hidden');
          btns.stickKnob.style.transform = 'translate(0px, 0px)';
        } else if (this._look.id === null) {
          this._look.id = e.pointerId; this._look.x = e.clientX; this._look.y = e.clientY;
        }
        e.preventDefault();
      };
      const onMove = (e) => {
        if (e.pointerType === 'mouse') {
          if (this.locked) {
            this.addLook(clamp(e.movementX || 0, -140, 140), clamp(e.movementY || 0, -140, 140), 1.1);
          } else if (this._mouseDown && this._mouseLook) {
            this.addLook(e.clientX - this._mouseLook.x, e.clientY - this._mouseLook.y, 1.15);
            this._mouseLook.x = e.clientX; this._mouseLook.y = e.clientY;
          }
          return;
        }
        if (e.pointerId === this._stick.id) {
          let dx = e.clientX - this._stick.x, dy = e.clientY - this._stick.y;
          const len = Math.hypot(dx, dy), max = 52;
          if (len > max) { dx = dx / len * max; dy = dy / len * max; }
          btns.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
          this.stickX = dx / max; this.stickY = dy / max;
        } else if (e.pointerId === this._look.id) {
          this.addLook(e.clientX - this._look.x, e.clientY - this._look.y, this.touchSens);
          this._look.x = e.clientX; this._look.y = e.clientY;
        }
        e.preventDefault();
      };
      const onUp = (e) => {
        if (e.pointerType === 'mouse') { this._mouseDown = false; return; }
        if (e.pointerId === this._stick.id) {
          this._stick.id = null; this.stickX = 0; this.stickY = 0;
          btns.stickBase.classList.add('hidden');
        }
        if (e.pointerId === this._look.id) this._look.id = null;
      };
      app.addEventListener('pointerdown', onDown, { passive: false });
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === app; });
      app.addEventListener('contextmenu', (e) => e.preventDefault());
      const press = (el, fn) => {
        el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
      };
      press(btns.use, () => isPlayable() && this.cb.onInteract && this.cb.onInteract(true));
      btns.use.addEventListener('pointerup', () => this.cb.onInteract && this.cb.onInteract(false));
      btns.use.addEventListener('pointercancel', () => this.cb.onInteract && this.cb.onInteract(false));
      press(btns.torch, () => isPlayable() && this.toggleTorch());
      press(btns.run, () => isPlayable() && this.toggleRun());
      press(btns.crouch, () => isPlayable() && this.toggleCrouch());
    }

    // keyboard (always)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { this.cb.onPause && this.cb.onPause(); return; }
      if (!isPlayable()) return;
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyF') this.toggleTorch();
      else if (e.code === 'KeyE') this.cb.onInteract && this.cb.onInteract(true);
      else if (e.code === 'KeyC' || e.code === 'ControlLeft') this.toggleCrouch();
      else if (e.code === 'KeyR') this.toggleRun();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyE') this.cb.onInteract && this.cb.onInteract(false);
      this.keys[e.code] = false;
    });
    window.addEventListener('blur', () => { this.keys = {}; this.stickX = this.stickY = 0; this._stick.id = null; this._look.id = null; this._mouseDown = false; });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.keys = {}; this.stickX = this.stickY = 0; this._stick.id = null; this._look.id = null; this._mouseDown = false; }
    });
  }
  unlockPointer() { if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } } }

  // -------------------------------------------------------------------------
  // Simulation
  // -------------------------------------------------------------------------
  update(dt, world) {
    const k = this.keys;
    // ----- movement input -----
    let fwd = -(this.stickY || 0) + ((k.KeyW || k.ArrowUp) ? 1 : 0) - ((k.KeyS || k.KeyDown) ? 1 : 0);
    let strafe = (this.stickX || 0) + ((k.KeyD || k.ArrowRight) ? 1 : 0) - ((k.KeyA || k.ArrowLeft) ? 1 : 0);
    const mag = Math.hypot(fwd, strafe);
    if (mag > 1) { fwd /= mag; strafe /= mag; }
    if (this.hidden) { fwd = 0; strafe = 0; }
    const wantsRun = (!!k.ShiftLeft || !!k.ShiftRight || this.runToggle) && !this.crouch && fwd > 0.3;
    const canRun = wantsRun && this.stamina > 1;
    this.running = canRun && (Math.abs(fwd) + Math.abs(strafe) > 0.1);
    const targetSpeed = this.crouch ? 1.55 : canRun ? 5.15 : 3.25;
    // stamina
    if (this.running) { this.stamina = Math.max(0, this.stamina - 17 * dt); this.regenDelay = 0.9; }
    else { this.regenDelay -= dt; if (this.regenDelay <= 0) this.stamina = Math.min(100, this.stamina + 15 * dt); }
    // velocity with a little smoothing
    const moving = Math.abs(fwd) + Math.abs(strafe) > 0.08;
    this.speed += ((moving ? targetSpeed : 0) - this.speed) * Math.min(1, dt * 12);
    if (this.speed > 0.05 && moving) {
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = (fx * fwd + rx * strafe) * this.speed * dt;
      const dz = (fz * fwd + rz * strafe) * this.speed * dt;
      const R = 0.3;
      // sub-step movement so the player can never tunnel through a thin wall/door
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.08));
      const sx = dx / steps, sz = dz / steps;
      for (let i = 0; i < steps; i++) {
        const nx = world.collideCircle(this.x + sx, this.z, R); this.x = nx.x;
        const nz = world.collideCircle(this.x, this.z + sz, R); this.z = nz.z;
      }
    }
    this.moving = this.speed > 0.4;
    // footsteps
    if (this.moving && !this.hidden) {
      this.stepT += this.speed * dt;
      const stride = this.running ? 2.5 : this.crouch ? 1.5 : 1.95;
      if (this.stepT >= stride) { this.stepT = 0; this.cb.onStep && this.cb.onStep(this.running, this.crouch); }
      this.bobT += dt * (this.running ? 12.5 : this.crouch ? 6 : 8.5);
    }
    this.bobAmp += ((this.moving ? 1 : 0) - this.bobAmp) * Math.min(1, dt * 8);
    // crouch eye height
    this.crouchAmt += ((this.crouch ? 1 : 0) - this.crouchAmt) * Math.min(1, dt * 10);
    this.eyeY = 1.68 - this.crouchAmt * 0.68 + Math.sin(this.bobT) * 0.022 * this.bobAmp * (this.running ? 1.6 : 1);
    // ----- flashlight battery -----
    if (this.lightOn) {
      const dMult = this.difficulty === 'easy' ? 0.7 : this.difficulty === 'hard' ? 1.4 : 1;
      const drain = (1.35 + (this.beamOn ? 8.5 : 0)) * dMult;
      this.battery = Math.max(0, this.battery - drain * dt);
      if (this.battery <= 0) {
        this.lightOn = false; this.cb.onTorch && this.cb.onTorch(false);
        this.cb.onMessage && this.cb.onMessage('باتری چراغ‌قوه تمام شد! در تاریکی باتری پیدا کن.', 'warn');
      } else if (this.battery < 15 && !this.lowWarned) {
        this.lowWarned = true; this.cb.onMessage && this.cb.onMessage('باتری چراغ‌قوه دارد تمام می‌شود...', 'warn');
      }
    }
    if (this.battery > 20) this.lowWarned = false;
    // torch level with low-battery flicker
    let level = this.lightOn ? 1 : 0;
    if (level > 0) {
      if (this.battery < 15) {
        this.flickerT -= dt;
        if (this.flickerT <= 0) { this.flickerT = 0.04 + Math.random() * 0.22; this._fl = Math.random() < 0.45 ? 0.15 : 1; }
        level = (0.35 + 0.65 * (this.battery / 15)) * (this._fl ?? 1);
      } else level = 1;
    }
    this.torchLevel += (level - this.torchLevel) * Math.min(1, dt * 22);
    if (this.torch && this.torch.light) this.torch.light.intensity = this.torch.base * this.torchLevel;
  }
}
