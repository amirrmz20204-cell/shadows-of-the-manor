#!/usr/bin/env node
// Build script for «سایه‌های سرا» (Shadows of the Manor)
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

// Copy original artwork textures bundled in src/tex (webp/jpg). No network fetch.
function copyTextures() {
  const srcTex = path.join(SRC, 'tex');
  const out = path.join(dist, 'tex');
  const manifest = [];
  if (fs.existsSync(srcTex)) {
    for (const f of fs.readdirSync(srcTex)) {
      if (!/\.(webp|jpg|jpeg|png)$/i.test(f)) continue;
      fs.copyFileSync(path.join(srcTex, f), path.join(out, f));
      const name = f.replace(/\.[^.]+$/, '');
      const isNormal = /_n$/i.test(name);
      const base = name.replace(/_n$/i, '');
      let entry = manifest.find((m) => m.name === base);
      if (!entry) { entry = { name: base, normal: false }; manifest.push(entry); }
      if (isNormal) entry.normal = true;
      log('copied texture', f, Math.round(fs.statSync(path.join(out, f)).size / 1024) + 'kB');
    }
  }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
  log('textures: embedded in src/tex/texdata.js (binaries not shipped); procedural fallbacks available');
  return manifest;
}

function copyFonts() {
  const fontDir = path.join(root, 'node_modules', '@fontsource', 'vazirmatn', 'files');
  const ranges = {
    arabic: 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0898-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FEFF',
    latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  };
  let css = '/* Vazirmatn — SIL Open Font License 1.1 */\n';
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

function copyStatic() {
  fs.copyFileSync(path.join(SRC, 'index.html'), path.join(dist, 'index.html'));
  fs.copyFileSync(path.join(SRC, 'style.css'), path.join(dist, 'style.css'));
  fs.writeFileSync(path.join(dist, '.nojekyll'), '');
  log('static files copied');
}

async function bundle() {
  // Reconstruct main.js from committed chunks if present (workaround for large-file upload limits).
  const jsDir = path.join(SRC, 'js');
  const partFiles = fs.readdirSync(jsDir)
    .filter((f) => /^main\.js\.part\d+$/.test(f))
    .sort();
  if (partFiles.length) {
    const code = partFiles.map((f) => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('');
    fs.writeFileSync(path.join(jsDir, 'main.js'), code, 'utf8');
    log('reconstructed main.js from', partFiles.length, 'chunks');
  }
  // Reconstruct texdata.js from committed chunks if present.
  const texDir = path.join(SRC, 'tex');
  const texPartFiles = fs.readdirSync(texDir)
    .filter((f) => /^texdata\.part(0[1-9]|1[0-8])\.js$/.test(f))
    .sort();
  if (texPartFiles.length) {
    const code = texPartFiles.map((f) => {
      let c = fs.readFileSync(path.join(texDir, f)).toString('latin1');
      const n = f.match(/texdata\.part(\d+)\.js/)[1];
      // Repair transport defects present in some committed parts.
      if (n === '07') c = c.replace('Avamfwt', 'Avavfwt');
      if (n === '08') {
        c = c.replace('pymzoz07', 'pymzOz07');
        c = c.replace('toWoWH2j', 'doWoWH2j');
        c = c.replace('\xbe', 'v');
        c = c.replace('\xae', 'r');
      }
      if (n === '16' || n === '17' || n === '18') {
        try {
          const cNoNl = c.replace(/\n/g, '');
          const dec = Buffer.from(cNoNl, 'base64').toString('utf8');
          const expected = (n === '18') ? 9475 : 15000;
          if (dec.length === expected) c = dec;
        } catch (e) {}
      }
      return c;
    }).join('');
    fs.writeFileSync(path.join(texDir, 'texdata.js'), code, 'utf8');
    log('reconstructed texdata.js from', texPartFiles.length, 'chunks');
  }
  await esbuild.build({
    entryPoints: [path.join(SRC, 'js', 'main.js')],
    bundle: true,
    format: 'iife',
    target: ['es2020'],
    minify: true,
    legalComments: 'none',
    outfile: path.join(dist, 'js', 'game.js'),
    banner: { js: '/* سایه‌های سرا — Shadows of the Manor. Three.js (MIT). */' },
    logLevel: 'warning',
  });
  const size = fs.statSync(path.join(dist, 'js', 'game.js')).size;
  log('bundle', (size / 1024).toFixed(0) + 'kB');
}

const t0 = Date.now();
const manifest = copyTextures();
copyFonts();
copyStatic();
await bundle();
const total = execFileSync('du', ['-sh', dist], { encoding: 'utf8' }).split('\t')[0];
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s — dist ${total}`);