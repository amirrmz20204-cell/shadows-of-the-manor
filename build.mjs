#!/usr/bin/env node
// Build script for «سایه‌های سرا» (Shadows of the Manor)
// 1. Fetches CC0 textures from Poly Haven with curl and optimises them with sharp.
// 2. Copies the Vazirmatn font (SIL OFL 1.1) from node_modules into dist/fonts.
// 3. Bundles the game (Three.js + game code) into one classic script: dist/js/game.js
// Everything ends up in dist/ so the game runs offline and from file:// inside the Android WebView.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import esbuild from 'esbuild';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const SRC = path.join(root, 'src');
const log = (...a) => console.log('[build]', ...a);

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'tex'), { recursive: true });
fs.mkdirSync(path.join(dist, 'fonts'), { recursive: true });
fs.mkdirSync(path.join(dist, 'js'), { recursive: true });

// ---------------------------------------------------------------------------
// 1. CC0 textures (Poly Haven, https://polyhaven.com/license — CC0)
// ---------------------------------------------------------------------------
const TEXTURES = [
  ['wallpaper', 'decrepit_wallpaper', true],
  ['woodfloor', 'old_wood_floor', true],
  ['parquet', 'herringbone_parquet', true],
  ['carpet', 'dirty_carpet', false],
  ['plaster', 'damaged_plaster', true],
  ['wood', 'oak_wood_planks', true],
  ['tiles', 'stone_tiles_02', true],
];

async function fetchTextures() {
  const out = path.join(dist, 'tex');
  const manifest = [];
  const skip = !!process.env.SKIP_TEXTURES;
  for (const [name, id, withNormal] of TEXTURES) {
    if (skip) {
      log('SKIP_TEXTURES set, procedural textures will be used');
      break;
    }
    try {
      const meta = JSON.parse(
        execFileSync('curl', ['-sSL', '--fail', '--max-time', '45', `https://api.polyhaven.com/files/${id}`], {
          encoding: 'utf8',
          maxBuffer: 64 * 1024 * 1024,
        }),
      );
      const jobs = [['Diffuse', `${name}.jpg`, 78]];
      if (withNormal) jobs.push(['nor_gl', `${name}_n.jpg`, 68]);
      for (const [slot, file, quality] of jobs) {
        const url = meta[slot]?.['1k']?.jpg?.url;
        if (!url) throw new Error(`no 1k jpg url for ${slot}`);
        const tmp = path.join(out, `tmp_${file}`);
        execFileSync('curl', ['-sSL', '--fail', '--max-time', '150', '-o', tmp, url]);
        await sharp(tmp).resize(512, 512, { fit: 'fill' }).jpeg({ quality, mozjpeg: true }).toFile(path.join(out, file));
        fs.rmSync(tmp, { force: true });
        log('downloaded', id, '→', file, Math.round(fs.statSync(path.join(out, file)).size / 1024) + 'kB');
      }
      manifest.push({ name, normal: withNormal });
    } catch (err) {
      console.warn('[build] texture failed:', name, id, '-', String(err.message || err).slice(0, 160));
    }
  }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
  return manifest;
}

// ---------------------------------------------------------------------------
// 2. Vazirmatn font (SIL Open Font License 1.1) from @fontsource/vazirmatn
// ---------------------------------------------------------------------------
function copyFonts() {
  const fontDir = path.join(root, 'node_modules', '@fontsource', 'vazirmatn', 'files');
  const ranges = {
    arabic:
      'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0898-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FEFF',
    latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  };
  let css = '/* Vazirmatn — SIL Open Font License 1.1 — https://github.com/rastikerdar/vazirmatn */\n';
  for (const weight of [400, 700]) {
    for (const subset of ['arabic', 'latin']) {
      const file = `vazirmatn-${subset}-${weight}-normal.woff2`;
      const from = path.join(fontDir, file);
      if (!fs.existsSync(from)) continue;
      fs.copyFileSync(from, path.join(dist, 'fonts', file));
      css += `@font-face{font-family:'Vazirmatn';font-style:normal;font-weight:${weight};font-display:swap;src:url('fonts/${file}') format('woff2');unicode-range:${ranges[subset]};}\n`;
    }
  }
  fs.writeFileSync(path.join(dist, 'fonts.css'), css);
  log('fonts copied');
}

// ---------------------------------------------------------------------------
// 3. Static files + bundle
// ---------------------------------------------------------------------------
function copyStatic() {
  fs.copyFileSync(path.join(SRC, 'index.html'), path.join(dist, 'index.html'));
  fs.copyFileSync(path.join(SRC, 'style.css'), path.join(dist, 'style.css'));
  fs.writeFileSync(path.join(dist, '.nojekyll'), '');
  log('static files copied');
}

async function bundle() {
  await esbuild.build({
    entryPoints: [path.join(SRC, 'js', 'main.js')],
    bundle: true,
    format: 'iife',
    target: ['es2020'],
    minify: true,
    legalComments: 'none',
    outfile: path.join(dist, 'js', 'game.js'),
    banner: { js: '/* سایه‌های سرا — Shadows of the Manor. Three.js (MIT) © three.js authors. */' },
    logLevel: 'warning',
  });
  const size = fs.statSync(path.join(dist, 'js', 'game.js')).size;
  log('bundle', (size / 1024).toFixed(0) + 'kB');
}

const t0 = Date.now();
const manifest = await fetchTextures();
copyFonts();
copyStatic();
await bundle();
const total = execFileSync('du', ['-sh', dist], { encoding: 'utf8' }).split('\t')[0];
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s — textures: [${manifest.map((m) => m.name).join(', ')}] — dist ${total}`);
