// Texture library: original artwork textures embedded as base64 data URIs,
// with hand-written procedural fallbacks so the game always works, even offline / from file://.
import * as THREE from 'three';
import { TEXDATA } from '../tex/texdata.js';

const S = 512;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

function toTexture(canvas, { linear = false, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function grain(g, w, h, n, r, alpha, dark = true) {
  for (let i = 0; i < n; i++) {
    const v = dark ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${r() * alpha})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
}

function blotches(g, w, h, n, r, col, aMax, rad) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad2 = rad * (0.4 + r());
    const gr = g.createRadialGradient(x, y, 0, x, y, rad2);
    gr.addColorStop(0, `rgba(${col},${r() * aMax})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.fillRect(x - rad2, y - rad2, rad2 * 2, rad2 * 2);
  }
}

// ---------------------------------------------------------------------------
// Procedural painters
// ---------------------------------------------------------------------------
const PAINTERS = {
  wood(g, w, h) {
    const r = rng(11);
    g.fillStyle = '#5d3c22'; g.fillRect(0, 0, w, h);
    const rows = 4, ph = h / rows;
    for (let i = 0; i < rows; i++) {
      const tone = 78 + r() * 34;
      g.fillStyle = `rgb(${tone + 12},${tone - 18},${tone - 46})`;
      g.fillRect(0, i * ph, w, ph);
      for (let k = 0; k < 46; k++) {
        g.strokeStyle = `rgba(28,14,4,${0.04 + r() * 0.2})`;
        g.lineWidth = 0.6 + r() * 1.6;
        const y = i * ph + r() * ph;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + k) * 3 + (r() - 0.5) * 4);
        g.stroke();
      }
      g.fillStyle = 'rgba(12,7,3,.75)'; g.fillRect(0, i * ph, w, 3);
      const jx = ((i * 173) % w);
      g.fillRect(jx, i * ph, 2, ph);
    }
    blotches(g, w, h, 10, r, '15,8,2', 0.35, 90);
  },
  parquet(g, w, h) {
    const r = rng(23);
    const b = 64;
    for (let j = 0; j < h / b; j++) {
      for (let i = 0; i < w / b; i++) {
        const t = 70 + r() * 40;
        g.fillStyle = `rgb(${t + 34},${t - 2},${t - 34})`;
        g.fillRect(i * b, j * b, b, b);
        g.save();
        g.beginPath(); g.rect(i * b, j * b, b, b); g.clip();
        const vertical = (i + j) % 2 === 0;
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(30,15,5,${0.06 + r() * 0.16})`;
          g.lineWidth = 1;
          g.beginPath();
          if (vertical) { const x = i * b + r() * b; g.moveTo(x, j * b); g.lineTo(x + (r() - 0.5) * 8, j * b + b); }
          else { const y = j * b + r() * b; g.moveTo(i * b, y); g.lineTo(i * b + b, y + (r() - 0.5) * 8); }
          g.stroke();
        }
        g.restore();
        g.strokeStyle = 'rgba(15,8,3,.8)'; g.lineWidth = 2; g.strokeRect(i * b + 1, j * b + 1, b - 2, b - 2);
      }
    }
    blotches(g, w, h, 12, r, '12,6,2', 0.32, 110);
  },
  wallpaper(g, w, h) {
    const r = rng(37);
    g.fillStyle = '#2c3833'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) { g.fillStyle = x % 128 === 0 ? 'rgba(0,0,0,.10)' : 'rgba(255,235,190,.035)'; g.fillRect(x, 0, 32, h); }
    const motif = (cx, cy, s2) => {
      g.save(); g.translate(cx, cy); g.scale(s2, s2);
      g.strokeStyle = 'rgba(196,172,116,.22)'; g.fillStyle = 'rgba(196,172,116,.11)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(20, -14, 20, 10, 0, 30); g.bezierCurveTo(-20, 10, -20, -14, 0, -30); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(9, -8, 9, 6, 0, 18); g.bezierCurveTo(-9, 6, -9, -8, 0, -18); g.stroke();
      g.beginPath(); g.arc(0, -2, 4, 0, 7); g.fill();
      g.beginPath(); g.moveTo(-14, 30); g.quadraticCurveTo(0, 40, 14, 30); g.stroke();
      g.restore();
    };
    for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) motif(i * 64 + (j % 2 ? 32 : 0) + 16, j * 94 + 40, 1);
    blotches(g, w, h, 26, r, '18,12,4', 0.34, 100);
    for (let i = 0; i < 4; i++) { // peeled patches showing plaster
      const x = r() * w, y = r() * h, ww = 30 + r() * 70, hh = 40 + r() * 90;
      g.fillStyle = 'rgba(110,102,88,.8)'; g.beginPath(); g.moveTo(x, y);
      g.lineTo(x + ww, y + r() * 14); g.lineTo(x + ww - r() * 18, y + hh); g.lineTo(x + r() * 14, y + hh - r() * 12); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(10,8,4,.6)'; g.lineWidth = 2; g.stroke();
    }
    grain(g, w, h, 1400, r, 0.09);
  },
  plaster(g, w, h) {
    const r = rng(41);
    g.fillStyle = '#87806f'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 34, r, '40,36,28', 0.22, 120);
    blotches(g, w, h, 20, r, '225,215,195', 0.14, 110);
    grain(g, w, h, 3200, r, 0.09);
    grain(g, w, h, 1400, r, 0.07, false);
    for (let i = 0; i < 7; i++) {
      g.strokeStyle = 'rgba(26,20,14,.4)'; g.lineWidth = 1 + r();
      g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 56; y += r() * 44; g.lineTo(x, y); }
      g.stroke();
    }
  },
  tiles(g, w, h) {
    const r = rng(53);
    const n = 4, s = w / n;
    g.fillStyle = '#17181a'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const light = (i + j) % 2 === 0;
      const x = i * s + 3, y = j * s + 3, d = s - 6;
      const gr = g.createLinearGradient(x, y, x + d, y + d);
      if (light) { gr.addColorStop(0, '#8e887c'); gr.addColorStop(1, '#6f6a60'); } else { gr.addColorStop(0, '#2c3033'); gr.addColorStop(1, '#1c1f22'); }
      g.fillStyle = gr; g.fillRect(x, y, d, d);
      for (let k = 0; k < 5; k++) { // veins
        g.strokeStyle = light ? 'rgba(50,46,40,.3)' : 'rgba(160,165,170,.16)'; g.lineWidth = 1 + r();
        g.beginPath(); let vx = x + r() * d, vy = y; g.moveTo(vx, vy);
        for (let q = 0; q < 5; q++) { vx += (r() - 0.5) * 30; vy += d / 5; g.lineTo(vx, vy); }
        g.stroke();
      }
      blotches(g, 1, 1, 0, r, '0,0,0', 0, 1);
    }
    blotches(g, w, h, 16, r, '20,14,6', 0.3, 90);
  },
  carpet(g, w, h) {
    const r = rng(61);
    g.fillStyle = '#4b1d1b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12000; i++) {
      const v = r();
      g.fillStyle = v > 0.5 ? `rgba(120,54,36,${0.05 + r() * 0.16})` : `rgba(20,6,6,${0.05 + r() * 0.22})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
    g.strokeStyle = 'rgba(206,166,104,.13)'; g.lineWidth = 2;
    for (let k = -h; k < w; k += 64) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke();
      g.beginPath(); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke();
    }
    blotches(g, w, h, 18, r, '8,4,2', 0.42, 100);
  },
  woodfloor(g, w, h) { PAINTERS.wood(g, w, h); },
  books(g, w, h) {
    const r = rng(77);
    g.fillStyle = '#1b110a'; g.fillRect(0, 0, w, h);
    const rows = 5, rh = h / rows;
    const palette = ['#5a1f1c', '#243a2c', '#1f2d44', '#5a4520', '#3a2440', '#6b3320', '#233c3c', '#4a3a2a', '#2b2b2b', '#6a5a3a'];
    for (let row = 0; row < rows; row++) {
      const y0 = row * rh;
      g.fillStyle = '#2d1c10'; g.fillRect(0, y0 + rh - 12, w, 12); g.fillRect(0, y0, w, 5);
      let x = 4;
      while (x < w - 8) {
        const bw = 8 + r() * 15, bh = rh - 22 - r() * 22;
        if (r() < 0.08) { x += bw + 6; continue; }
        const col = palette[Math.floor(r() * palette.length)];
        g.fillStyle = col; g.fillRect(x, y0 + rh - 12 - bh, bw, bh);
        g.fillStyle = 'rgba(255,230,170,.16)'; g.fillRect(x + 1, y0 + rh - 12 - bh, 2, bh);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + bw - 2, y0 + rh - 12 - bh, 2, bh);
        if (r() < 0.7) { g.fillStyle = 'rgba(220,190,120,.45)'; g.fillRect(x + 2, y0 + rh - 12 - bh * 0.72, bw - 4, 3); }
        x += bw + 1.5;
      }
    }
    blotches(g, w, h, 10, r, '0,0,0', 0.45, 120);
  },
  metal(g, w, h) {
    const r = rng(83);
    g.fillStyle = '#2a2c30'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? 200 : 0},${r() > 0.5 ? 200 : 0},${r() > 0.5 ? 205 : 0},${r() * 0.07})`;
      g.fillRect(r() * w, r() * h, 1, 20 + r() * 60);
    }
    blotches(g, w, h, 12, r, '92,52,20', 0.3, 70);
  },
  fabric(g, w, h) {
    const r = rng(89);
    g.fillStyle = '#4c1216'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = r() > 0.5 ? `rgba(150,40,40,${r() * 0.14})` : `rgba(10,0,0,${r() * 0.22})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
  },
  paper(g, w, h) {
    const r = rng(97);
    g.fillStyle = '#d9ccae'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 14, r, '110,80,40', 0.25, 90);
    g.strokeStyle = 'rgba(60,40,20,.35)'; g.lineWidth = 2;
    for (let y = 90; y < h - 40; y += 46) { g.beginPath(); g.moveTo(40, y); g.lineTo(w - 40 - r() * 120, y); g.stroke(); }
    grain(g, w, h, 900, r, 0.1);
  },
  glass(g, w, h) {
    const r = rng(101);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#c6d6f6'); gr.addColorStop(0.45, '#5d75a8'); gr.addColorStop(1, '#1a2540');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const mg = g.createRadialGradient(w * 0.62, h * 0.24, 0, w * 0.62, h * 0.24, w * 0.36);
    mg.addColorStop(0, 'rgba(235,242,255,.95)'); mg.addColorStop(0.25, 'rgba(190,210,250,.5)'); mg.addColorStop(1, 'rgba(120,150,210,0)');
    g.fillStyle = mg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(210,225,255,${0.05 + r() * 0.12})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 160, y + 80 + r() * 160); g.stroke(); }
  },
};

// Creepy oil portraits for the walls (procedural, 4 variants).
export function makePaintingTexture(seed = 1) {
  const W = 256, H = 320;
  return toTexture(makeCanvas(W, H, (g) => {
    const r = rng(seed * 7919 + 13);
    const bg = g.createRadialGradient(W * 0.5, H * 0.42, 20, W * 0.5, H * 0.5, H * 0.75);
    const bgs = [['#241d14', '#0c0906'], ['#1a2020', '#070909'], ['#2a1a18', '#0d0605'], ['#1e1a26', '#08060c']][seed % 4];
    bg.addColorStop(0, bgs[0]); bg.addColorStop(1, bgs[1]);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // shoulders and dress
    g.fillStyle = ['#141210', '#1b1512', '#2a1418', '#12141c'][seed % 4];
    g.beginPath(); g.ellipse(W / 2, H * 0.98, W * 0.42, H * 0.36, 0, 0, Math.PI * 2); g.fill();
    // neck + face
    const cx = W / 2 + (r() - 0.5) * 10, cy = H * 0.38;
    g.fillStyle = '#8d7861'; g.fillRect(cx - 16, cy + 44, 32, 46);
    const fg = g.createRadialGradient(cx - 12, cy - 16, 6, cx, cy, 62);
    fg.addColorStop(0, '#c3ad90'); fg.addColorStop(0.7, '#8a7359'); fg.addColorStop(1, '#3a2c20');
    g.fillStyle = fg; g.beginPath(); g.ellipse(cx, cy, 46, 58, 0, 0, Math.PI * 2); g.fill();
    // hair
    g.fillStyle = '#0b0807'; g.beginPath(); g.ellipse(cx, cy - 30, 54, 40, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillRect(cx - 54, cy - 32, 16, 78); g.fillRect(cx + 38, cy - 32, 16, 78);
    // hollow eyes (one variant has pale glowing eyes)
    const eyeGlow = seed % 3 === 0;
    for (const sx of [-19, 19]) {
      g.fillStyle = '#0a0706'; g.beginPath(); g.ellipse(cx + sx, cy - 6, 11, 8, 0, 0, Math.PI * 2); g.fill();
      if (eyeGlow) { g.fillStyle = 'rgba(255,236,200,.9)'; g.beginPath(); g.arc(cx + sx + 1, cy - 6, 3, 0, 7); g.fill(); }
      else { g.fillStyle = 'rgba(190,170,140,.35)'; g.beginPath(); g.arc(cx + sx, cy - 6, 2.2, 0, 7); g.fill(); }
    }
    // nose + mouth
    g.strokeStyle = 'rgba(30,20,14,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - 2); g.lineTo(cx - 4, cy + 18); g.lineTo(cx + 4, cy + 20); g.stroke();
    g.strokeStyle = 'rgba(24,10,8,.8)'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 16, cy + 34); g.quadraticCurveTo(cx, cy + (seed % 2 ? 42 : 28), cx + 16, cy + 34); g.stroke();
    // craquelure + grime
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(0,0,0,${0.12 + r() * 0.2})`; g.lineWidth = 1;
      g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
    blotches(g, W, H, 8, r, '0,0,0', 0.5, 70);
    const v = g.createLinearGradient(0, 0, W, H); v.addColorStop(0, 'rgba(0,0,0,.55)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
  }), { repeat: false });
}

// ---------------------------------------------------------------------------
// Light helpers (cookie for the flashlight, volumetric shaft, soft glow)
// ---------------------------------------------------------------------------
function radialCanvas(size, stops) {
  return makeCanvas(size, size, (g) => {
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [p, c] of stops) gr.addColorStop(p, c);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
  });
}

/** Round flashlight cookie: a soft white pool with a bright hot spot and no hard edges. */
export function makeFlashlightCookie() {
  const S2 = 256;
  const c = radialCanvas(S2, [
    [0, 'rgba(255,255,255,0.72)'], [0.1, 'rgba(255,253,246,0.9)'], [0.24, 'rgba(255,246,226,0.95)'],
    [0.4, 'rgba(255,240,214,0.7)'], [0.56, 'rgba(255,235,205,0.34)'], [0.72, 'rgba(255,232,200,0.12)'],
    [0.88, 'rgba(255,230,200,0.03)'], [1, 'rgba(255,230,200,0)'],
  ]);
  // faint lens dust and a reflector ring so the pool of light looks like a real torch
  const g = c.getContext('2d'), r = rng(303);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = (0.18 + r() * 0.58) * S2 / 2;
    g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`;
    g.beginPath(); g.arc(S2 / 2 + Math.cos(a) * d, S2 / 2 + Math.sin(a) * d, 1 + r() * 3.2, 0, 7); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(255,246,228,0.10)'; g.lineWidth = 3; g.beginPath(); g.arc(S2 / 2, S2 / 2, S2 * 0.33, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Soft radial sprite used for lens halos, window haze and glowing bulbs. */
export function makeGlowTexture() {
  const c = radialCanvas(128, [
    [0, 'rgba(255,255,255,0.95)'], [0.22, 'rgba(255,255,255,0.5)'], [0.5, 'rgba(255,255,255,0.16)'], [0.8, 'rgba(255,255,255,0.03)'], [1, 'rgba(255,255,255,0)'],
  ]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Alpha gradient for the volumetric light shaft: bright at the torch, fades out, soft silhouette. */
export function makeBeamTexture() {
  const W = 64, H = 256;
  const c = makeCanvas(W, H, (g) => {
    const img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);                 // 0 = top (cone apex, at the torch)
      const along = Math.pow(1 - v, 2.1) * (1 - Math.pow(v, 6) * 0.25) + 0.06 * Math.pow(1 - v, 0.6);
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        const edge = Math.pow(Math.sin(u * Math.PI), 1.5);
        const a = Math.max(0, Math.min(1, along * edge));
        const i = (y * W + x) * 4;
        d[i] = 255; d[i + 1] = 244; d[i + 2] = 222; d[i + 3] = Math.round(a * 255);
      }
    }
    g.putImageData(img, 0, 0);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
const cache = {};
const available = new Set();
const texLoader = new THREE.TextureLoader();
let maxAniso = 4;

/** Raise texture filtering to what the GPU supports (called once the renderer exists). */
export function setMaxAniso(n) { maxAniso = Math.max(1, Math.min(16, n | 0 || 4)); }
export function texStatus() { return [...available]; }

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout: ' + label)), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** Load the embedded original artwork textures (base64 data URIs). No network, no files. */
export async function preloadTextures(base = '', onProgress = null) {
  const names = Object.keys(TEXDATA || {});
  let done = 0, total = names.length;
  await Promise.all(names.map(async (name) => {
    try {
      // load every embedded texture; procedural painter is only a fallback
      const map = await texLoader.loadAsync(TEXDATA[name]);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = maxAniso;
      cache[name] = { map, normal: null, source: 'original artwork' };
      available.add(name);
    } catch (e) { /* keep procedural fallback */ }
    finally { done++; if (onProgress) { try { onProgress(done, total); } catch (e) { /* ignore */ } } }
  }));
  return { loaded: available.size, total };
}

/** Get a texture (original artwork if loaded, otherwise procedural). */
export function tex(name) {
  if (cache[name]) return cache[name].map;
  if (!cache['proc:' + name]) {
    const painter = PAINTERS[name] || PAINTERS.plaster;
    cache['proc:' + name] = { map: toTexture(makeCanvas(S, S, painter)), normal: null, source: 'procedural' };
  }
  return cache['proc:' + name].map;
}
export function normalOf(name) {
  return (cache[name] && cache[name].normal) || null;
}
export function textureInfo(name) {
  return (cache[name] && cache[name].source) || 'procedural';
}

/** Small tileable noise image used as the CSS film grain. */
export function noiseDataURL() {
  const c = makeCanvas(128, 128, (g, w, h) => {
    const r = rng(5), img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(r() * 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  return c.toDataURL('image/png');
}
