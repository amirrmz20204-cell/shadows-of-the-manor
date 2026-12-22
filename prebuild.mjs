#!/usr/bin/env node
// Pre-build: strip the '!' marker that keeps pure-base64 texture chunks
// from being auto-decoded by the GitHub upload API. Safe to run repeatedly.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const texDir = path.join(root, 'src', 'tex');

if (fs.existsSync(texDir)) {
  for (const f of fs.readdirSync(texDir)) {
    if (!/^texdata\.part\d+\.js$/.test(f)) continue;
    const p = path.join(texDir, f);
    let s = fs.readFileSync(p, 'utf8');
    if (s.startsWith('!')) {
      fs.writeFileSync(p, s.slice(1), 'utf8');
      console.log('[prebuild] stripped marker from', f);
    }
  }
}
