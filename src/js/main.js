// سایه‌های سرا — Shadows of the Manor
// Main: renderer, post-processing, game state machine, objectives, HUD and adaptive quality.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { preloadTextures, noiseDataURL, texStatus, setMaxAniso } from './textures.js';
import { createEnvironment, GradeShader, buildTorchRig, applyTorchFx, createWeather } from './fx.js';
import { buildWorld, CELL } from './world.js';
import { AudioEngine } from './audio.js';
import { Player } from './player.js';
import { Monster } from './monster.js';
import { CHAPTERS, LEVELS } from './levels.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const fa = (n) => String(n).replace(/\d/g, (d) => FA_DIGITS[+d]);

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
const SETTINGS_KEY = 'som-settings-v1';
const settings = { quality: 'auto', sens: 1, volume: 0.8, vibrate: true, invert: false, difficulty: 'medium' };
const PROGRESS_KEY = 'som-progress-v2';
const OLD_PROGRESS_KEY = 'som-progress-v1';
let progress = { unlocked: [0], best: {}, items: [], difficulty: 'medium', collectibles: [] };
function loadProgress() {
  try {
    let raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) {
      const oldRaw = localStorage.getItem(OLD_PROGRESS_KEY);
      if (oldRaw) {
        const old = JSON.parse(oldRaw);
        progress = Object.assign(progress, old);
        if (!Array.isArray(progress.unlocked) || progress.unlocked.length < 1) progress.unlocked = [0];
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
      }
    } else {
      progress = Object.assign(progress, JSON.parse(raw));
    }
  } catch (e) { /* ignore */ }
  if (!Array.isArray(progress.unlocked)) progress.unlocked = [0];
  if (!progress.best) progress.best = {};
  if (!Array.isArray(progress.items)) progress.items = [];
  if (!Array.isArray(progress.collectibles)) progress.collectibles = [];
  if (progress.difficulty) settings.difficulty = progress.difficulty;
  // ensure at least 30 levels exist as locked/unlocked tree
  if (progress.unlocked.length === 0) progress.unlocked = [0];
}
function saveProgress() { try { progress.difficulty = settings.difficulty; localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch (e) { /* ignore */ } }
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { /* ignore */ }
loadProgress();
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } saveProgress(); };

const TIERS = {
  high: { dpr: 1.6, shadow: 1024, bloom: true, grade: true, lights: 3, fog: 0.027, env: true, beam: true },
  medium: { dpr: 1.2, shadow: 512, bloom: false, grade: true, lights: 2, fog: 0.031, env: true, beam: true },
  low: { dpr: 0.85, shadow: 256, bloom: false, grade: false, lights: 1, fog: 0.036, env: false, beam: false },
};
const MAX_PIXELS = 2.4e6; // keep the drawing buffer small enough for phone GPUs
const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
const devMem = navigator.deviceMemory || 4, devCores = navigator.hardwareConcurrency || 4;
let autoTier = !isTouch ? 'high' : (devMem <= 2 || devCores <= 2) ? 'low' : 'medium';
let tierName = 'medium';
let fpsStrikes = 0, fpsAcc = 0, fpsFrames = 0, warmup = 0;

// ---------------------------------------------------------------------------
// DOM handles
// ---------------------------------------------------------------------------
const app = $('app'), canvas = $('gl'), grainEl = $('grain'), fearEl = $('fear'), flashEl = $('flash');
const hud = $('hud'), touchEl = $('touch');
const el = {
  battery: $('battery-fill'), stamina: $('stamina-fill'), objective: $('objective'), objectiveText: $('objective-text'),
  crosshair: $('crosshair'), messages: $('messages'), prompt: $('prompt'), promptKey: $('prompt-key'), promptText: $('prompt-text'),
  hold: $('hold'), holdFill: $('hold-fill'), hiddenOverlay: $('hidden-overlay'), desktopHint: $('desktop-hint'),
  stickBase: $('stick-base'), stickKnob: $('stick-knob'), btnUse: $('btn-use'), btnTorch: $('btn-torch'), btnRun: $('btn-run'), btnCrouch: $('btn-crouch'),
  loadFill: $('load-fill'), loadText: $('load-text'), deathStats: $('death-stats'), endingStats: $('ending-stats'),
};
const SCREENS = ['screen-boot', 'screen-menu', 'screen-settings', 'screen-howto', 'screen-pause', 'screen-death', 'screen-ending', 'screen-fade', 'screen-levels'];
function showScreen(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
function hideScreens() { for (const s of SCREENS) $(s).classList.add('hidden'); }

if (isTouch) document.body.classList.add('has-touch');
grainEl.style.backgroundImage = `url(${noiseDataURL()})`;

// ---------------------------------------------------------------------------
// Renderer / scene / camera
// ---------------------------------------------------------------------------
let renderer, scene, camera, composer = null, gradePass = null, bloomPass = null, envTex = null;
let world, player, monster, audio, torch = { light: null, base: 30 };
let tier = TIERS.medium;
let weather = null;
const portraitFrame = () => window.innerWidth > window.innerHeight || document.body.classList.contains('portrait-fit');
const W = () => portraitFrame() ? Math.min(window.innerWidth, window.innerHeight * 9 / 16) : (document.documentElement.clientWidth || window.innerWidth || 360);
const H = () => portraitFrame() ? window.innerHeight : (document.documentElement.clientHeight || window.innerHeight || 640);

function showBootError(msg) {
  try {
    if (window.__SOM_SHOW_ERR) window.__SOM_SHOW_ERR(msg);
    else { el.loadText.textContent = msg; el.loadText.style.color = '#ff9a85'; }
  } catch (e) { /* ignore */ }
}

// Ask for a WebGL2 context with the strictest settings first and relax them if the phone refuses.
function acquireGL() {
  const tries = [
    { antialias: false, alpha: false, stencil: false, depth: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false },
    { antialias: false, alpha: false, stencil: false, depth: true, powerPreference: 'default' },
    { antialias: false, alpha: false, depth: true },
    {},
  ];
  for (const opt of tries) {
    try { const gl = canvas.getContext('webgl2', opt); if (gl) return gl; } catch (e) { /* try the next one */ }
  }
  return null;
}

function initRenderer() {
  const gl = acquireGL();
  if (!gl) { const err = new Error('WebGL2 is not available'); err.code = 'NOWEBGL'; throw err; }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    state = 'paused';
    showBootError('ارتباط با کارت گرافیک گوشی قطع شد. «تلاش دوباره» را بزن.');
    showScreen('screen-boot');
  }, false);
  canvas.addEventListener('webglcontextrestored', () => { try { location.reload(); } catch (e) { /* ignore */ } }, false);
  renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.2));
  renderer.setSize(W(), H(), false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = true;
}

function makeComposer(t) {
  disposComposer();
  if (!t.grade) return;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  if (t.bloom) {
    bloomPass = new UnrealBloomPass(new THREE.Vector2(W(), H()), 0.34, 0.55, 0.86);
    composer.addPass(bloomPass);
  }
  gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(W(), H());
}
function disposComposer() {
  if (!composer) return;
  for (const p of composer.passes) if (p.dispose) p.dispose();
  if (composer.renderTarget1) composer.renderTarget1.dispose();
  if (composer.renderTarget2) composer.renderTarget2.dispose();
  composer = null; gradePass = null; bloomPass = null;
}

function buildTorch() { torch = buildTorchRig(camera, tier, tier.shadow); }
function updateTorchFx(level) { applyTorchFx(torch, tier, level); }
function updateLightning(dt, force = false) { if (weather) weather.update(dt, force); }

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
let state = 'boot';let gameTime = 0, runStats = { batteries: 0, hides: 0, chased: 0 };
let currentLevel = 0;
let levelTimer = 0;
let levelTarget = 1;
let litCandles = 0;
let collectedCount = 0;
let exitUnlocked = false;
let candles = [];
let objIndex = 0, inv = new Set();
let hiddenSpot = null, hideBlend = 0, hideKnown = false;
let holdT = 0, holdTarget = null, holdStart = 0, interactHeld = false;
let jsT = 0, winT = 0, currentInteract = null, pausedFrom = 'playing';
let monsterAwake = false, apparitionDone = false;
let seenRooms = new Set(), currentRoom = null;
let fear = 0, wasChasing = false, wasStunned = false, lowBattMsg = false;
const OBJ = [
  'از عمارت بیرون برو. اول فیوز جعبهٔ برق را پیدا کن؛ آشپزخانه را بگرد.',
  'فیوز را در جعبهٔ برق انتهای راهرو نصب کن.',
  'کلید کتابخانه را از اتاق غذاخوری بردار.',
  'درِ کتابخانه را باز کن و کلید اتاق خواب را پیدا کن.',
  'درِ اتاق خواب پدری را باز کن و کلید اصلی را بردار.',
  'با کلید اصلی خودت را به درِ اصلی برسان و فرار کن!',
];
const KEY_NAMES = { libraryKey: 'کلید کتابخانه', bedroomKey: 'کلید اتاق خواب', masterKey: 'کلید اصلی' };
const SECRETS = [
  { id: 's0', chapter: 0, x: 6.2, z: 6.4, reward: 'battery' },
  { id: 's1', chapter: 0, x: 40.2, z: 31.6, reward: 'key', rewardKey: 'bedroomKey' },
  { id: 's2', chapter: 1, x: 24.0, z: 4.6, reward: 'shortcut', rewardDoor: 'bedroomDoor' },
  { id: 's3', chapter: 2, x: 6.2, z: 31.6, reward: 'battery' },
  { id: 's4', chapter: 2, x: 40.2, z: 6.4, reward: 'key', rewardKey: 'libraryKey' },
  { id: 's5', chapter: 3, x: 24.0, z: 4.6, reward: 'battery' },
  { id: 's6', chapter: 3, x: 6.2, z: 31.6, reward: 'shortcut', rewardDoor: 'libraryDoor' },
  { id: 's7', chapter: 4, x: 40.2, z: 31.6, reward: 'battery' },
  { id: 's8', chapter: 4, x: 24.0, z: 28.5, reward: 'key', rewardKey: 'masterKey' },
];
for (const s of SECRETS) s.found = (progress.collectibles || []).includes(s.id);

function levelData() { return LEVELS[currentLevel] || LEVELS[0]; }
function chapterData() { const ld = levelData(); return CHAPTERS[ld.chapter] || CHAPTERS[0]; }
function diffMult() { const d = settings.difficulty; return d === 'easy' ? 0.75 : d === 'hard' ? 1.45 : 1.0; }
function objectiveText() {
  const ld = levelData();
  if (ld.type === 'find') return `کلیدها را پیدا کن: ${fa(collectedCount)}/${fa(levelTarget)}`;
  if (ld.type === 'collect') return `وسایل را جمع کن: ${fa(collectedCount)}/${fa(levelTarget)}`;
  if (ld.type === 'power') return world.fuseInstalled ? 'به سمت خروج برو' : 'فیوز را در جعبهٔ برق نصب کن';
  if (ld.type === 'candles') return `شمع‌ها را روشن کن: ${fa(litCandles)}/${fa(levelTarget)}`;
  if (ld.type === 'chase') return 'از سایه فرار کن و به خروج برس';
  if (ld.type === 'timer') return `قبل از پایان وقت به خروج برس: ${fa(Math.ceil(levelTimer))} ثانیه`;
  return 'به خروج برس';
}
function updateObjective(announce = false) {
  const txt = objectiveText();
  if (el.objectiveText.textContent === txt) return;
  el.objectiveText.textContent = txt;
  el.objective.classList.remove('flash'); void el.objective.offsetWidth; el.objective.classList.add('flash');
  if (announce) showMsg('هدف: ' + txt, 'good', 4200);
}

function vibrate(pattern) { if (settings.vibrate && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* ignore */ } } }

function showMsg(text, cls = '', dur = 4200) {
  const m = document.createElement('div');
  m.className = 'msg ' + cls; m.textContent = text;
  while (el.messages.children.length >= 3) el.messages.removeChild(el.messages.firstChild);
  el.messages.appendChild(m);
  setTimeout(() => { m.classList.add('out'); setTimeout(() => m.remove(), 650); }, dur);
}
function refreshObjective(announce = true) {
  updateObjective(announce);
}
function objectiveComplete() {
  const ld = levelData();
  if (ld.type === 'find' || ld.type === 'collect') return collectedCount >= levelTarget;
  if (ld.type === 'power') return world.fuseInstalled;
  if (ld.type === 'candles') return litCandles >= levelTarget;
  if (ld.type === 'chase' || ld.type === 'timer') return true;
  return false;
}
function tryUnlockExit() {
  if (exitUnlocked) return;
  if (!objectiveComplete()) return;
  exitUnlocked = true;
  const exitDoor = world.doors.find((d) => d.isExit);
  if (exitDoor) exitDoor.locked = false;
  showMsg('هدف کامل شد. به درِ خروج برو.', 'good', 4200);
  updateObjective();
}

function applyChapterTheme() {
  const ch = chapterData();
  if (!world._baseColors) {
    world._baseColors = {};
    for (const k in world.M) world._baseColors[k] = world.M[k].color.getHex();
    world._baseFog = scene.fog ? scene.fog.color.getHex() : 0x0a0c12;
    world._baseBg = scene.background ? scene.background.getHex() : 0x05060a;
  }
  const t = ch.tint || [1, 1, 1];
  for (const k in world.M) {
    const base = new THREE.Color(world._baseColors[k]);
    base.r *= t[0]; base.g *= t[1]; base.b *= t[2];
    world.M[k].color.copy(base);
  }
  if (scene.fog) scene.fog.color.setHex(ch.fog);
  if (scene.background) scene.background.setHex(ch.bg);
  const lf = (ch.light === undefined) ? 1 : ch.light;
  if (world.lights) for (const L of world.lights) {
    if (L._baseOrig === undefined) L._baseOrig = L.base;
    L.base = L._baseOrig * lf;
  }
}

function resetLevel() {

  const ld = levelData();
  gameTime = 0; runStats = { batteries: 0, hides: 0, chased: 0 };
  objIndex = 0; inv = new Set();
  hiddenSpot = null; hideBlend = 0; hideKnown = false; holdT = 0; holdTarget = null; holdStart = 0; interactHeld = false;
  monsterAwake = false; apparitionDone = false; seenRooms = new Set(); currentRoom = null; fear = 0; wasChasing = false; wasStunned = false;
  const diff = settings.difficulty;
  levelTarget = Math.max(1, ld.target + (diff === 'hard' ? 1 : diff === 'easy' ? -1 : 0));
  levelTimer = (ld.timeLimit || 0) * (diff === 'easy' ? 1.35 : diff === 'hard' ? 0.75 : 1);
  litCandles = 0; collectedCount = 0; exitUnlocked = false;
  const cpos = (ld.candles && ld.candles.length) ? ld.candles : [
    { x: 16.5, z: 14.2 }, { x: 31.5, z: 14.2 }, { x: 12.0, z: 20.0 },
    { x: 36.0, z: 20.0 }, { x: 24.0, z: 10.5 }, { x: 24.0, z: 28.5 },
  ];
  candles = cpos.map((c) => ({ x: c.x, z: c.z, r: 1.4, lit: false })).slice(0, Math.max(3, ld.target + 1));
  world.setFuse(false);
  const lockedSet = new Set(ld.lockedDoors || []);
  for (const d of world.doors) { d.target = 0; d.amount = 0; d.opened = false; d.locked = lockedSet.has(d.id); d.collider.active = true; for (const lf of d.leaves) lf.hinge.rotation.y = lf.baseAngle; }
  const exitDoorId = ld.exitDoor || 'frontDoor';
  const exitDoor = world.doors.find((d) => d.id === exitDoorId) || world.doors.find((d) => d.isExit);
  if (exitDoor) { exitDoor.locked = !(ld.type === 'chase' || ld.type === 'timer'); exitUnlocked = (ld.type === 'chase' || ld.type === 'timer'); }
  const activeSet = (ld.activePickups === null || ld.activePickups === undefined) ? null : new Set(ld.activePickups);
  for (const p of world.pickups) { const active = (activeSet === null) ? true : activeSet.has(p.id); p.taken = !active; if (p.mesh) p.mesh.visible = active; }
  monster.reset();
  if (monster.ghost) monster.ghost.visible = false;
  player.reset(ld.spawn || world.spawn);
  player.battery = diff === 'easy' ? 100 : diff === 'hard' ? 65 : 100; player.lightOn = true; player.lowWarned = false;
  player.stamina = 100;
  el.messages.innerHTML = '';
  el.hiddenOverlay.classList.add('hidden');
  el.hold.classList.add('hidden');
  fearEl.style.opacity = 0;
  flashEl.style.opacity = 0; flashEl.classList.remove('red');
  el.btnRun.classList.remove('on'); el.btnCrouch.classList.remove('on'); el.btnTorch.classList.add('on');
  applyChapterTheme();
  updateTorchFx(0);
  updateHud(0);

  updateObjective(false);
  showMsg(chapterData().title + ' — ' + ld.title, 'good', 4200);
  setTimeout(() => { if (state === 'playing' || state === 'menu') showMsg(ld.story, '', 5200); }, 900);
  if (ld.monsterStart) { const mp = ld.monsterPos || { x: 1.6 * CELL, z: 6.5 * CELL }; setTimeout(() => { if (state === 'playing') { monsterAwake = true; monster.awaken(mp.x, mp.z); monster.enrage(player.x, player.z); audio.stinger(0.8); } }, 1200); }
}

async function startGame(levelIndex) {
  if (levelIndex !== undefined) currentLevel = levelIndex;
  await audio.init();
  audio.startAmbience();
  audio.setVolume(settings.volume);
  resetLevel();
  state = 'playing';
  hideScreens(); hud.classList.remove('hidden');
  touchEl.classList.toggle('hidden', !isTouch);
  el.desktopHint.classList.toggle('hidden', isTouch);
  warmup = 2.2; fpsStrikes = 0;
  showMsg('نیمه‌شب است. درِ اصلی قفل است و بوی خاک کهنه می‌آید...', '', 5200);
  setTimeout(() => { if (state === 'playing' && objIndex === 0) showMsg('راهنما: با چراغ‌قوه راه را پیدا کن. در آشپزخانه را بگرد.', '', 5200); }, 3600);
}

function pauseGame() {
  if (state !== 'playing') return;
  pausedFrom = 'playing';
  state = 'paused';
  player.unlockPointer();
  audio.suspend();
  interactHeld = false; holdT = 0; holdTarget = null; holdStart = 0;
  showScreen('screen-pause');
}
function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  hideScreens();
  audio.resume();
  warmup = 1.2;
}
function toMenu() {
  state = 'menu';
  audio.resume();
  audio.stopAmbience();
  player.unlockPointer();
  resetLevel();
  hud.classList.add('hidden'); touchEl.classList.add('hidden');
  showScreen('screen-menu');
}
function die() {
  state = 'dead';
  audio.stopAmbience(); audio.death();
  player.unlockPointer();
  hud.classList.add('hidden'); touchEl.classList.add('hidden');
  el.deathStats.innerHTML = `زمان بازی: <b>${fa(Math.floor(gameTime / 60))}:${fa(String(Math.floor(gameTime % 60)).padStart(2, '0'))}</b><br>بار پنهان شدی: <b>${fa(runStats.hides)}</b> &nbsp;•&nbsp; باتری‌های برداشته‌شده: <b>${fa(runStats.batteries)}</b>`;
  showScreen('screen-death');
  flashEl.style.opacity = 1; flashEl.classList.remove('red');
  setTimeout(() => { flashEl.style.opacity = 0; }, 140);
}
function win() {
  state = 'won';
  audio.stopAmbience(); audio.victory();
  player.unlockPointer();
  hud.classList.add('hidden'); touchEl.classList.add('hidden');
  el.endingStats.innerHTML = `زمان فرار: <b>${fa(Math.floor(gameTime / 60))}:${fa(String(Math.floor(gameTime % 60)).padStart(2, '0'))}</b><br>بار پنهان شدی: <b>${fa(runStats.hides)}</b> &nbsp;•&nbsp; باتری‌های برداشته‌شده: <b>${fa(runStats.batteries)}</b>`;
  showScreen('screen-ending');
  flashEl.style.opacity = 0;
  if (!progress.unlocked.includes(currentLevel + 1) && currentLevel + 1 < LEVELS.length) progress.unlocked.push(currentLevel + 1);
  progress.best[currentLevel] = Math.min(progress.best[currentLevel] || Infinity, gameTime);
  progress.items = runStats ? (progress.items || []) : progress.items;
  saveProgress();
  const isFinal = currentLevel === LEVELS.length - 1;
  const endBtn = $('btn-levels-end');
  if (endBtn) endBtn.textContent = isFinal ? 'پایان' : 'مراحل';
  if (isFinal) {
    el.endingStats.innerHTML = 'از سایه‌های سرا جان سالم به در بردی. صبح نزدیک است...<br>زمان فرار: <b>' + fa(Math.floor(gameTime / 60)) + ':' + fa(String(Math.floor(gameTime % 60)).padStart(2, '0')) + '</b>';
    showMsg('پایان بازی. ممنون که بازی کردی.', 'good', 5200);
  } else {
    showMsg('مرحلهٔ بعدی باز شد!', 'good', 3200);
  }
}
function renderLevels() {
  const list = $('levels-list'); if (!list) return;
  list.innerHTML = '';
  const counter = document.createElement('div');
  counter.className = 'levels-counter';
  counter.textContent = `پیشرفت: ${fa(progress.unlocked.length)} از ${fa(LEVELS.length)} مرحله`;
  list.appendChild(counter);
  for (const ch of CHAPTERS) {
    const h = document.createElement('h3'); h.className = 'chapter-title'; h.textContent = ch.title; list.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'levels-grid'; list.appendChild(grid);
    for (const lv of LEVELS.filter((x) => x.chapter === ch.id)) {
      const unlocked = progress.unlocked.includes(lv.id);
      const card = document.createElement('div');
      card.className = 'level-card' + (unlocked ? '' : ' locked');
      const best = progress.best[lv.id] ? `بهترین: ${fa(Math.floor(progress.best[lv.id] / 60))}:${fa(String(Math.floor(progress.best[lv.id] % 60)).padStart(2, '0'))}` : 'بدون رکورد';
      const done = !!progress.best[lv.id];
      card.innerHTML = unlocked
        ? `<div class="lc-title">${done ? '✓ ' : ''}${lv.title}</div><div class="lc-type">${lv.type}</div><div class="lc-best">${best}</div><button class="btn small" data-i="${lv.id}">بازی</button>`
        : `<div class="lc-title">${lv.title}</div><div class="lc-lock">🔒</div>`;
      grid.appendChild(card);
      const btn = card.querySelector('button');
      if (btn) btn.addEventListener('click', () => { showScreen('screen-menu'); startGame(lv.id); });
    }
  }
}

function hasKey(id) { return inv.has(id); }
function emitNoise(x, z, radius) { if (monsterAwake) monster.hear(x, z, radius); }

function facing(dx, dz, dist) {
  if (dist < 0.9) return true;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  return (fx * dx + fz * dz) / dist > 0.2;
}

function findInteraction() {
  if (hiddenSpot) return { type: 'unhide', label: 'بیرون آمدن از ' + hiddenSpot.label, key: 'تعامل' };
  const px = player.x, pz = player.z;
  let best = null;
  const consider = (o, dist) => { if (!best || dist < best.dist) best = { ...o, dist }; };
  for (const p of world.pickups) {
    if (p.taken) continue;
    const dx = p.pos.x - px, dz = p.pos.z - pz, d = Math.hypot(dx, dz);
    if (d < p.radius && facing(dx, dz, d)) {
      consider({ type: 'pickup', obj: p, label: (p.kind === 'note' ? 'خواندن ' : 'برداشتن ') + p.name, key: 'تعامل' }, d + 0.2);
    }
  }
  for (const d of world.doors) {
    if (d.amount > 0.5) continue;
    const dx = d.wx - px, dz = d.wz - pz, dist = Math.hypot(dx, dz);
    if (dist > 2.3 || !facing(dx, dz, dist)) continue;
    if (d.isExit) {
      if (d.locked) consider({ type: 'door', obj: d, label: hasKey('masterKey') ? 'باز کردن درِ اصلی (نگه دار)' : 'درِ اصلی قفل است — کلید اصلی لازم است', key: hasKey('masterKey') ? 'نگه دار' : 'قفل' }, dist);
      else consider({ type: 'door', obj: d, label: 'باز کردن درِ اصلی (نگه دار)', key: 'نگه دار' }, dist);
    } else if (d.locked) {
      consider({ type: 'door', obj: d, label: hasKey(d.lock) ? 'باز کردن درِ ' + d.label + ' با ' + KEY_NAMES[d.lock] : 'درِ ' + d.label + ' قفل است — ' + KEY_NAMES[d.lock] + ' لازم است', key: hasKey(d.lock) ? 'تعامل' : 'قفل' }, dist);
    } else {
      consider({ type: 'door', obj: d, label: 'باز کردن درِ ' + d.label, key: 'تعامل' }, dist);
    }
  }
  {
    const f = world.fuseBox, dx = f.pos.x - px, dz = f.pos.z - pz, dist = Math.hypot(dx, dz);
    if (dist < f.radius && facing(dx, dz, dist) && !world.fuseInstalled && (objIndex <= 1 || hasKey('fuse'))) {
      consider({ type: 'fusebox', label: hasKey('fuse') ? 'نصب فیوز در جعبهٔ برق' : 'جعبهٔ برق — فیوز لازم است', key: hasKey('fuse') ? 'تعامل' : 'قفل' }, dist + 0.1);
    }
  }
  for (const c of candles) {
    if (c.lit) continue;
    const dx = c.x - px, dz = c.z - pz, dist = Math.hypot(dx, dz);
    if (dist < c.r && facing(dx, dz, dist)) consider({ type: 'candle', obj: c, label: 'روشن کردن شمع', key: 'تعامل' }, dist + 0.2);
  }
  for (const h of world.hideSpots) {
    const dx = h.pos.x - px, dz = h.pos.z - pz, dist = Math.hypot(dx, dz);
    if (dist < h.radius && facing(dx, dz, dist)) consider({ type: 'hide', obj: h, label: 'پنهان شدن (' + h.label + ')', key: 'تعامل' }, dist + 0.8);
  }
  return best;
}

function onInteract(down) {
  interactHeld = down;
  if (!down) { if (holdTarget && holdT < 2) { holdT = 0; holdTarget = null; holdStart = 0; el.hold.classList.add('hidden'); } return; }
  if (state !== 'playing') return;
  const it = currentInteract;
  if (!it) return;
  if (it.type === 'unhide') { exitHide(); return; }
  if (it.type === 'pickup') { takePickup(it.obj); return; }
  if (it.type === 'hide') { enterHide(it.obj); return; }
  if (it.type === 'candle') {
    it.obj.lit = true; litCandles++;
    audio.pickup('note'); vibrate(12);
    showMsg('شمع روشن شد.', 'good', 2200);
    updateObjective();
    tryUnlockExit();
    emitNoise(player.x, player.z, 4);
    return;
  }
  if (it.type === 'fusebox') {
    if (!hasKey('fuse')) { audio.doorCreak(world.fuseBox.pos, true, true); showMsg('جعبهٔ برق خالی است. فیوز لازم داری.', 'warn'); emitNoise(player.x, player.z, 5); return; }
    inv.delete('fuse');
    world.setFuse(true);
    audio.powerOn();
    vibrate(40);
    showMsg('برق وصل شد! چراغ‌های راهرو با تأخیر روشن شدند...', 'good', 5200);
    refreshObjective();
    tryUnlockExit();
    emitNoise(player.x, player.z, 16);
    return;
  }
  if (it.type === 'door') {
    const d = it.obj;
    if (d.locked) {
      if (!hasKey(d.lock)) {
        audio.doorCreak(new THREE.Vector3(d.wx, 1.3, d.wz), true, true);
        showMsg(d.isExit ? 'درِ اصلی با سه قفل بسته شده. کلید اصلی کجاست؟' : `درِ ${d.label} قفل است. ${KEY_NAMES[d.lock]} لازم داری.`, 'warn');
        emitNoise(player.x, player.z, 7.5);
        vibrate(30);
        return;
      }
      d.locked = false;
      showMsg(`درِ ${d.label} را با ${KEY_NAMES[d.lock]} باز کردی.`, 'good');
    }
    if (d.isExit) {
      holdTarget = d; holdT = 0.001; holdStart = performance.now(); el.hold.classList.remove('hidden');
      return;
    }    openDoor(d);
  }
}

function openDoor(d) {
  if (d.amount > 0.4) return;
  d.target = 1; d.opened = true;
  audio.doorCreak(new THREE.Vector3(d.wx, 1.3, d.wz), true);
  emitNoise(player.x, player.z, 6);
  refreshObjective();
}

function takePickup(p) {
  if (p.taken) return;
  if (p.kind === 'battery' && player.battery >= 98) { showMsg('باتری چراغ‌قوه هنوز پر است.', ''); return; }
  p.taken = true; if (p.mesh) p.mesh.visible = false;
  audio.pickup(p.kind);
  vibrate(18);
  if (!progress.items.includes(p.id || p.kind)) progress.items.push(p.id || p.kind);
  saveProgress();
  emitNoise(player.x, player.z, 3.5);
  if (p.kind === 'battery') {
    runStats.batteries++;
    player.battery = Math.min(100, player.battery + 45); player.lowWarned = false;
    showMsg('باتری را عوض کردی. چراغ‌قوه دوباره جان گرفت.', 'good');
    if (levelData().type === 'collect') { collectedCount++; updateObjective(); tryUnlockExit(); }
  } else if (p.kind === 'note') {
    showMsg(p.text, '', 9000);
  } else if (p.kind === 'fuse') {
    inv.add('fuse');
    showMsg('فیوز را برداشتی. جعبهٔ برق در انتهای راهرو، روی دیوار است.', 'good', 5200);
    refreshObjective();
  } else if (p.kind === 'key') {
    inv.add(p.id);
    if (levelData().type === 'find') { collectedCount++; updateObjective(); tryUnlockExit(); }
    if (p.id === 'libraryKey') showMsg('کلید کتابخانه را برداشتی. درِ کتابخانه در بخش غربی راهرو است.', 'good', 5200);
    if (p.id === 'bedroomKey') showMsg('کلید اتاق خواب را برداشتی. اتاق خواب پدری وسط راهروی شمالی است.', 'good', 5200);
    if (p.id === 'masterKey') { showMsg('کلید اصلی را برداشتی... چیزی در تاریکی بیدار شد!', 'warn', 6000); wakeMonster(); }
    refreshObjective();
  }
}

function wakeMonster() {
  if (monsterAwake) return;
  monsterAwake = true;
  monster.awaken(1.6 * CELL, 6.5 * CELL);
  audio.stinger(0.85); audio.thunder();
  vibrate([60, 50, 120]);
  for (const d of world.doors) { if (d.id === 'bedroomDoor' || d.id === 'kitchenDoor') { d.target = 0; d.opened = false; } }
  audio.doorCreak(new THREE.Vector3(world.R.bedroom.z2w, 1.3, 18), false);
  flashEl.classList.add('red'); flashEl.style.opacity = 0.5;
  setTimeout(() => { flashEl.style.opacity = 0; }, 160);
  monster.enrage(player.x, player.z);
  refreshObjective();
  setTimeout(() => { if (state === 'playing') showMsg('سایه بیدار شد. صدای قدم‌هایش را می‌شنوی؟ چراغ‌قوه را روی صورتش بگیر یا پنهان شو.', 'warn', 6500); }, 1800);
}

function enterHide(h) {
  if (hiddenSpot) return;
  hiddenSpot = h; hideBlend = 0;
  player.hidden = true; player.crouch = false;
  runStats.hides++;
  audio.creak(0.5, h.pos);
  showMsg('پنهان شدی. نفس نکش...', '', 3200);
  vibrate(20);
  hideKnown = monsterAwake && (monster.state === 'chase' || (monster.seesPlayer && monster.dist < 8.5));
  if (hideKnown) { monster._setTarget(h.pos.x, h.pos.z); if (monster.state === 'patrol' || monster.state === 'search') monster.state = 'investigate'; }
  el.btnRun.classList.remove('on'); el.btnCrouch.classList.remove('on'); el.btnUse.classList.add('on');
}
function exitHide() {
  if (!hiddenSpot) return;
  const h = hiddenSpot;
  player.hidden = false;
  player.x = h.exitX; player.z = h.exitZ; player.yaw = h.exitYaw; player.pitch = 0;
  hiddenSpot = null; hideKnown = false;
  el.hiddenOverlay.classList.add('hidden'); el.btnUse.classList.remove('on');
  audio.creak(0.35);
  showMsg('از مخفیگاه بیرون آمدی.', '', 2200);
  emitNoise(player.x, player.z, 3);
}

function triggerApparition() {
  if (apparitionDone || !monster.ghost) return;
  apparitionDone = true;
  const fromWest = player.x > 24;
  monster.ghost.position.set(fromWest ? 5.2 : 42.8, 1.55, 19.5);
  monster.ghost.visible = true; monster.ghostT = 1.35;
  audio.stinger(0.7); audio.whisper(1.5);
  vibrate([40, 60, 90]);
}

function updateCameraPlaying(dt) {
  if (hiddenSpot) {
    hideBlend = Math.min(1, hideBlend + dt * 3.4);
    const e = hideBlend * hideBlend * (3 - 2 * hideBlend);
    camera.position.set(
      player.x + (hiddenSpot.camPos.x - player.x) * e,
      player.eyeY + (hiddenSpot.camPos.y - player.eyeY) * e,
      player.z + (hiddenSpot.camPos.z - player.z) * e,
    );
    camera.rotation.y = player.yaw + angDiff(hiddenSpot.camYaw, player.yaw) * e;
    camera.rotation.x = player.pitch + (0.02 - player.pitch) * e;
  } else {
    camera.position.set(player.x, player.eyeY, player.z);
    camera.rotation.y = player.yaw; camera.rotation.x = player.pitch;
  }
  camera.rotation.z = player.hidden ? Math.sin(gameTime * 6) * 0.005 : Math.sin(player.bobT * 0.5) * 0.006 * player.bobAmp;
}

function stepGame(dt) {
  gameTime += dt;
  if (levelData().type === 'timer' && levelTimer > 0) {
    levelTimer -= dt;
    el.objectiveText.textContent = objectiveText();
    if (levelTimer <= 0) { levelTimer = 0; die(); return; }
  }
  world.update(dt);
  updateLightning(dt);
  if (!hiddenSpot) player.update(dt, world); else { player.hidden = true; player.update(dt, world); }
  updateCameraPlaying(dt);
  const cell = world.cellAt(player.x, player.z);
  const room = cell && cell.room;
  if (room && room !== currentRoom) {
    currentRoom = room;
    if (!seenRooms.has(room)) { seenRooms.add(room); showMsg(world.R[room].label, '', 2400); }
    if (room === 'corridor' && !apparitionDone && !monsterAwake) triggerApparition();
  }
  for (const s of SECRETS) {
    if (s.found || s.chapter !== levelData().chapter) continue;
    if (Math.hypot(player.x - s.x, player.z - s.z) < 1.35) {
      s.found = true;
      if (!progress.collectibles.includes(s.id)) progress.collectibles.push(s.id);
      saveProgress();
      if (s.reward === 'battery') {
        player.battery = Math.min(100, player.battery + 45); player.lowWarned = false;
        showMsg('راز پیدا شد! پاداش: باتری اضافی', 'good', 4200);
      } else if (s.reward === 'key') {
        inv.add(s.rewardKey);
        showMsg('راز پیدا شد! پاداش: ' + (KEY_NAMES[s.rewardKey] || s.rewardKey), 'good', 4200);
      } else if (s.reward === 'shortcut') {
        const d = world.doors.find((q) => q.id === s.rewardDoor);
        if (d) { d.locked = false; d.target = 1; d.amount = 1; d.opened = true; d.collider.active = false; }
        showMsg('راز پیدا شد! پاداش: میانبر باز شد', 'good', 4200);
      }
      vibrate(25);
    }
  }
  currentInteract = findInteraction();
  const promptVisible = !!currentInteract && !hiddenSpot;
  el.prompt.classList.toggle('hidden', !promptVisible);
  el.crosshair.classList.toggle('active', !!currentInteract);
  if (promptVisible) { el.promptKey.textContent = currentInteract.key; el.promptText.textContent = currentInteract.label; }
  el.hiddenOverlay.classList.toggle('hidden', !hiddenSpot);
  if (holdTarget && interactHeld && state === 'playing') {
    holdT = (performance.now() - holdStart) / 1000;
    el.holdFill.style.width = clamp(holdT / 2.0, 0, 1) * 100 + '%';
    el.promptKey.textContent = 'نگه دار'; el.promptText.textContent = 'در حال باز کردن درِ اصلی...';
    if (holdT >= 2.0) {
      const d = holdTarget; holdTarget = null; holdT = 0; el.hold.classList.add('hidden');
      d.target = 1; d.opened = true; audio.doorCreak(new THREE.Vector3(d.wx, 1.3, d.wz), true);
      state = 'winning'; winT = 0;
      flashEl.style.opacity = 1; flashEl.classList.remove('red');
      return;
    }
  } else if (!holdTarget) { el.hold.classList.add('hidden'); }
  let beamOn = false;
  if (monsterAwake && player.lightOn && player.battery > 0 && !player.hidden) {
    const dx = monster.x - player.x, dz = monster.z - player.z, d = Math.hypot(dx, dz);
    if (d > 0.1 && d < 12) {
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      const ang = Math.acos(clamp((fx * dx + fz * dz) / d, -1, 1));
      if (ang < 0.34 && world.losClear(player.x, player.z, monster.x, monster.z)) beamOn = true;
    }
  }
  player.beamOn = beamOn;
  if (monsterAwake) {
    monster.update(dt, { x: player.x, z: player.z }, {
      camYaw: player.yaw, eyeY: player.eyeY, hidden: player.hidden, crouch: player.crouch, beamOn, lightOn: player.lightOn, difficulty: settings.difficulty,
    });
    if (state !== 'playing') return;
    if (hiddenSpot && hideKnown && monster.dist < 1.9) {
      monster.state = 'attack'; monster.attackT = 0; monster.mouth.visible = true;
      audio.scream(); onMonsterAttack();
      return;
    }
    if (monster.state === 'chase' && !wasChasing) { runStats.chased++; wasChasing = true; vibrate(50); }
    if (monster.state !== 'chase' && monster.state !== 'search') wasChasing = false;
    if (monster.state === 'stun' && !wasStunned) { wasStunned = true; showMsg('نور او را عقب راند! حالا وقت فرار است.', 'good', 3600); }
    if (monster.state !== 'stun') wasStunned = false;
    }

  if (monster.ghost && monster.ghost.visible) {
    monster.ghostT -= dt;
    monster.ghost.position.y = 1.55 + Math.sin(gameTime * 2.2) * 0.06;
    if (monster.ghostT <= 0) monster.ghost.visible = false;
  }

  let targetFear = 0;
  if (monsterAwake) {
    const d = monster.dist;
    targetFear = clamp(1 - d / 17, 0, 1);
    if (monster.state === 'chase' || monster.state === 'attack') targetFear = clamp(targetFear * 1.15 + 0.25, 0, 1);
    else targetFear *= 0.75;
    if (monster.state === 'stun') targetFear *= 0.5;
  }
  if (monster.ghost && monster.ghost.visible) targetFear = Math.max(targetFear, 0.65);
  fear += (targetFear - fear) * Math.min(1, dt * 2.2);
  fearEl.style.opacity = (fear * 0.55).toFixed(3);

  const near = monsterAwake && monster.dist < 9 ? (1 - monster.dist / 9) : 0;
  const flick = 1 - near * 0.3 * (0.5 + 0.5 * Math.sin(gameTime * 43 + Math.sin(gameTime * 7) * 3));
  updateTorchFx(player.torchLevel * flick);

  audio.update(dt, { x: player.x, y: player.eyeY, z: player.z, yaw: player.yaw, fear: Math.max(fear, player.hidden && monsterAwake ? 0.4 : 0), chase: monsterAwake && monster.state === 'chase' ? 1 : 0 });
  updateHud(dt);
}
function onMonsterAttack() {
  if (state !== 'playing') return;
  state = 'jumpscare'; jsT = 0;
  player.unlockPointer();
  touchEl.classList.add('hidden'); hud.classList.add('hidden');
  flashEl.classList.add('red'); flashEl.style.opacity = 0.25;
  vibrate([120, 40, 200]);
}

function stepJumpscare(dt) {
  jsT += dt;
      monster.update(dt, { x: player.x, z: player.z }, { camYaw: player.yaw, eyeY: player.eyeY, hidden: false, crouch: false, beamOn: false, lightOn: false, difficulty: settings.difficulty });
  const s = Math.sin(jsT * 58) * 0.028 * Math.max(0, 1 - jsT);
  camera.position.x += s; camera.position.y += Math.cos(jsT * 47) * 0.02 * Math.max(0, 1 - jsT);
  camera.rotation.z = Math.sin(jsT * 51) * 0.05 * Math.max(0, 1 - jsT);
  updateTorchFx(0.75 + 0.25 * Math.sin(jsT * 50));
  camera.rotation.y = player.yaw + Math.sin(jsT * 23) * 0.03; camera.rotation.x = player.pitch * 0.3 + Math.sin(jsT * 17) * 0.03;
  flashEl.style.opacity = (0.16 + 0.14 * Math.sin(jsT * 30)).toFixed(2);
  fearEl.style.opacity = 0.75;
  if (jsT > 1.45) { flashEl.classList.remove('red'); fearEl.style.opacity = 0; die(); }
}

function stepWinning(dt) {
  winT += dt;
  world.update(dt);
  camera.position.set(player.x + Math.sin(player.yaw) * 0.3 * Math.min(1, winT), player.eyeY, player.z + Math.cos(player.yaw) * 0.3 * Math.min(1, winT));
  camera.rotation.y = player.yaw; camera.rotation.x = player.pitch;
  if (winT > 1.0) win();
}

function stepMenu(dt) {
  world.update(dt);
  updateLightning(dt);
  const t = performance.now() / 1000;
  // slow, uneasy camera in the foyer
  camera.position.set(24.3 + Math.sin(t * 0.11) * 0.9, 1.72 + Math.sin(t * 0.3) * 0.03, 29.6 + Math.cos(t * 0.09) * 0.5);
  camera.rotation.set(-0.03 + Math.sin(t * 0.17) * 0.025, 0.12 + Math.sin(t * 0.13) * 0.55, 0);
  updateTorchFx(0);
}

function updateHud() {
  el.battery.style.width = player.battery.toFixed(0) + '%';
  el.battery.classList.toggle('low', player.battery < 15);
  el.stamina.style.width = player.stamina.toFixed(0) + '%';
  el.stamina.classList.toggle('tired', player.stamina < 15);
  el.hold.classList.toggle('hidden', !holdTarget);
  el.btnTorch.classList.toggle('on', player.lightOn);
  el.btnRun.classList.toggle('on', player.runToggle);
  el.btnCrouch.classList.toggle('on', player.crouch);
  el.btnUse.classList.toggle('on', !!hiddenSpot);
  el.btnUse.textContent = hiddenSpot ? 'بیرون' : 'تعامل';
}

// ---------------------------------------------------------------------------
// Render & loop
// ---------------------------------------------------------------------------
let last = performance.now(), menuRenderAt = 0;
function render(dt) {
  if (gradePass) {
    gradePass.uniforms.uTime.value = performance.now() / 1000;
    gradePass.uniforms.uFear.value = state === 'jumpscare' ? 1 : fear;
  }
  if (composer) composer.render(dt); else renderer.render(scene, camera);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  let dt = (now - last) / 1000; last = now;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(dt, 0.05);

  if (state === 'playing') { stepGame(dt); }
  else if (state === 'jumpscare') { stepJumpscare(dt); }
  else if (state === 'winning') { stepWinning(dt); }
  else if (state === 'menu' || state === 'boot') {
    if (!world) return; // still booting
    if (now - menuRenderAt < 32) return; // menu backdrop at ~30 fps to save battery
    menuRenderAt = now; stepMenu(dt);
  }
  if (state === 'paused' || state === 'dead' || state === 'won') {
    // keep the last frame on screen; no rendering needed
    return;
  }
  render(state === 'playing' ? dt : dt);

  // adaptive quality: step down when the frame rate is too low for a while
  if (state === 'playing') {
    warmup -= dt;
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 1.6) {
      const fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0;
      if (warmup <= 0) {
        if (fps < 27) fpsStrikes += fps < 15 ? 2 : 1; else fpsStrikes = Math.max(0, fpsStrikes - 1);
        if (fpsStrikes >= 2 && tierName !== 'low') {
          const next = tierName === 'high' ? 'medium' : 'low';
          fpsStrikes = 0; warmup = 1.8;
          autoTier = next;
          if (settings.quality === 'auto' || next === 'low') { applyTier(next, true); showMsg('برای روان ماندن بازی، کیفیت گرافیک یک پله کاهش یافت.', '', 3200); }
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Quality tiers
// ---------------------------------------------------------------------------
function applyTier(name, isAuto = false) {
  tierName = name; tier = TIERS[name];
  const vw = W(), vh = H();
  const cap = Math.max(0.75, Math.sqrt(MAX_PIXELS / Math.max(1, vw * vh)));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.dpr, cap));
  renderer.setSize(vw, vh, false);
  if (torch.light) {
    torch.light.shadow.mapSize.set(tier.shadow, tier.shadow);
    if (torch.light.shadow.map) { torch.light.shadow.map.dispose(); torch.light.shadow.map = null; }
  }
  if (world) {
    world.lights.forEach((L) => { L.light.visible = L.tier <= tier.lights; });    if (scene.fog) scene.fog.density = tier.fog;
  }
  if (scene) scene.environment = tier.env ? envTex : null;
  // extra flashlight effects are hidden on the lowest tier (the light itself stays)
  for (const m of [torch.beam, torch.body, torch.lensGlow, torch.lens]) if (m) m.visible = !!tier.beam;
  grainEl.style.display = 'block';
  makeComposer(tier);
  document.querySelectorAll('#quality-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.q === (isAuto ? settings.quality : settings.quality === 'auto' ? 'auto' : name)));
}

// ---------------------------------------------------------------------------
// UI wiring
// ---------------------------------------------------------------------------
function bindUi() {
  const click = (id, fn) => $(id).addEventListener('click', (e) => { audio && audio.uiClick && audio.ready && audio.uiClick(); fn(e); });
  const pauseBtn = $('btn-pause');
  pauseBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pauseGame(); });
  pauseBtn.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); pauseGame(); }, { passive: false });
  click('btn-start', () => startGame());
  click('btn-howto', () => showScreen('screen-howto'));
  click('btn-settings-menu', () => { syncSettingsUi(); showScreen('screen-settings'); });
  click('btn-settings-p', () => { pausedFrom = 'pause'; syncSettingsUi(); showScreen('screen-settings'); });
  click('btn-settings-back', () => { if (state === 'paused' && pausedFrom === 'pause') showScreen('screen-pause'); else showScreen('screen-menu'); });
  click('btn-howto-back', () => showScreen('screen-menu'));
  click('btn-resume', () => resumeGame());
  click('btn-restart-p', () => { hiddenSpot = null; startGame(); });
  click('btn-menu-p', () => toMenu());
  click('btn-retry', () => startGame());
  click('btn-menu-d', () => toMenu());
  click('btn-again', () => startGame());
  click('btn-menu-e', () => toMenu());
  click('btn-levels', () => { renderLevels(); showScreen('screen-levels'); });
  click('btn-levels-end', () => { renderLevels(); showScreen('screen-levels'); });
  click('btn-levels-back', () => showScreen('screen-menu'));
  click('btn-portrait', () => { document.body.classList.toggle('portrait-fit'); settings.portraitFit = document.body.classList.contains('portrait-fit'); saveSettings(); });
  click('btn-portrait-game', () => { document.body.classList.toggle('portrait-fit'); settings.portraitFit = document.body.classList.contains('portrait-fit'); saveSettings(); });

  document.querySelectorAll('#quality-seg .seg-btn').forEach((b) => b.addEventListener('click', () => {
    settings.quality = b.dataset.q; saveSettings();
    if (settings.quality === 'auto') { autoTier = isTouch ? 'medium' : 'high'; applyTier(autoTier, true); } else { autoTier = settings.quality; applyTier(settings.quality); }
    warmup = 1.5; fpsStrikes = 0;
  }));
  document.querySelectorAll('#difficulty-seg .seg-btn').forEach((b) => b.addEventListener('click', () => {
    settings.difficulty = b.dataset.d; if (player) player.difficulty = settings.difficulty; saveProgress(); saveSettings(); syncSettingsUi();
  }));
  $('set-sens').addEventListener('input', (e) => { settings.sens = +e.target.value; player.sens = settings.sens; $('sens-val').textContent = fa(settings.sens.toFixed(2)); saveSettings(); });
  $('set-vol').addEventListener('input', (e) => { settings.volume = +e.target.value; audio.setVolume(settings.volume); $('vol-val').textContent = fa(Math.round(settings.volume * 100)) + '٪'; saveSettings(); });
  $('set-vib').addEventListener('change', (e) => { settings.vibrate = e.target.checked; saveSettings(); });
  $('set-invert').addEventListener('change', (e) => { settings.invert = e.target.checked; player.invert = settings.invert; saveSettings(); });
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', (e) => { if ((e.code === 'Escape' || e.code === 'KeyP') && state === 'paused') resumeGame(); });
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (state === 'playing') pauseGame(); audio.suspend(); }
    else { if (state === 'playing') audio.resume(); last = performance.now(); }
  });
  // block pinch-zoom / double-tap zoom everywhere
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
}
function syncSettingsUi() {
  document.querySelectorAll('#quality-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.q === settings.quality));
  document.querySelectorAll('#difficulty-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.d === settings.difficulty));
  $('set-sens').value = settings.sens; $('sens-val').textContent = fa(settings.sens.toFixed(2));
  $('set-vol').value = settings.volume; $('vol-val').textContent = fa(Math.round(settings.volume * 100)) + '٪';
  $('set-vib').checked = settings.vibrate; $('set-invert').checked = settings.invert;
}
function onResize() {
  const w = W(), h = H();
  if (!renderer) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function boot() {
  showScreen('screen-boot');
  const setLoad = (p, t) => { el.loadFill.style.width = p + '%'; if (t) el.loadText.textContent = t; };
  try {
    setLoad(6, 'در حال روشن کردن موتور گرافیکی...');
    initRenderer();
    setMaxAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(72, W() / H(), 0.05, 90);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    audio = new AudioEngine(); audio.setVolume(settings.volume);
    weather = createWeather(() => world, () => audio);
    setLoad(12, 'در حال خواندن بافت‌های سنگی و چوبی...');
    await preloadTextures('', (d, t) => setLoad(12 + Math.round(22 * d / Math.max(1, t)), `در حال خواندن بافت‌ها... (${fa(d)} از ${fa(t)})`));
    setLoad(36, 'در حال بافت دیوارها و کف اتاق‌ها...');
    await new Promise((r) => setTimeout(r, 20));
    envTex = createEnvironment(renderer);
    world = buildWorld(scene, 'high');
    setLoad(45, 'در حال چیدن مبلمان و قاب‌های قدیمی...');
    await new Promise((r) => setTimeout(r, 20));
    buildTorch();
    player = new Player(camera, torch, {
      onStep: (run, crouch) => {
        audio.footstep(run, crouch);
        emitNoise(player.x, player.z, run ? 9.5 : crouch ? 1.3 : 3.8);
        if (run) vibrate(8);
      },
      onTorch: (on) => { audio.flashlightClick(); },
      onCrouch: (c) => { el.btnCrouch.classList.toggle('on', c); },
      onRun: (r) => { el.btnRun.classList.toggle('on', r); },
      onInteract: (down) => onInteract(down),
      onPause: () => { if (state === 'playing') pauseGame(); },
      onMessage: (t, c) => showMsg(t, c || ''),
    });
    player.sens = settings.sens; player.invert = settings.invert; player.difficulty = settings.difficulty;
    player.bind(app, touchEl, { stickBase: el.stickBase, stickKnob: el.stickKnob, use: el.btnUse, torch: el.btnTorch, run: el.btnRun, crouch: el.btnCrouch }, () => state === 'playing');
    monster = new Monster(scene, world, audio, onMonsterAttack);
    // the ghostly apparition that vanishes when you enter the corridor
    {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0x010103 });
      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.9, 10), mat); robe.position.y = 0.95; g.add(robe);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat); head.position.y = 2.08; g.add(head);
      const eyeM = new THREE.MeshBasicMaterial({ color: 0xbfd0ff });
      for (const sx of [-0.07, 0.07]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), eyeM); e.position.set(sx, 2.1, 0.18); g.add(e); }
      g.visible = false; g.rotation.y = Math.PI;
      scene.add(g); monster.ghost = g; monster.ghostT = 0;
    }
    setLoad(88, 'در حال بیدار کردن سایه‌ها...');
    resetLevel();
    applyTier(settings.quality === 'auto' ? autoTier : settings.quality, settings.quality === 'auto');
    syncSettingsUi();
    if (settings.portraitFit) document.body.classList.add('portrait-fit');
    // first render (compiles shaders while the boot screen is still up)
    renderer.compile(scene, camera);
    camera.position.set(24.3, 1.72, 29.6); camera.rotation.set(-0.03, 0.12, 0);
    render(0.016);
    setLoad(100, 'آماده است.');
    await new Promise((r) => setTimeout(r, 250));
    state = 'menu';
    showScreen('screen-menu');
    // expose a small read-only debug handle for automated checks
    window.__SOM = {
      get state() { return state; }, get tier() { return tierName; }, get objIndex() { return objIndex; },
      get fps() { return fpsFrames; }, get textures() { return texStatus(); },
      player, monster, world, camera, renderer, settings,
      get inv() { return [...inv]; }, get prompt() { return currentInteract ? currentInteract.label : null; }, get hidden() { return !!hiddenSpot; },
      teleport(x, z, yaw) { player.x = x; player.z = z; if (yaw !== undefined) { player.yaw = yaw; player.pitch = 0; } },
      give(id) { inv.add(id); },
      debugOpen(id) { const d = world.doors.find((q) => q.id === id); if (d) { d.locked = false; openDoor(d); } },
      debugWake() { if (!monsterAwake) { inv.add('masterKey'); wakeMonster(); } },
      debugInteract() { if (currentInteract) onInteract(true); },
      forceLightning() { updateLightning(0, true); },
      setQuality(q) { settings.quality = q; autoTier = q === 'auto' ? autoTier : q; applyTier(q === 'auto' ? autoTier : q, q === 'auto'); },
      get lightning() { return weather ? weather.value : 0; },
      get env() { return !!scene.environment; },
      get torchFx() { return !!(torch.beam && torch.beam.visible); },
    };
    if (window.__SOM_CLEAR_ERR) window.__SOM_CLEAR_ERR();
  } catch (err) {
    console.error('[SOM] boot failed', err);
    showBootError(err && err.code === 'NOWEBGL'
      ? 'مرورگر این گوشی از گرافیک WebGL2 پشتیبانی نمی‌کند. بازی را با Chrome به‌روز باز کن.'
      : 'خطا در راه‌اندازی بازی: ' + (err && err.message ? err.message : err));
    return;
  }
}

bindUi();
requestAnimationFrame((t) => { last = t; frame(t); });
boot();
