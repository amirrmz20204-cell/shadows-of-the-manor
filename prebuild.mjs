#!/usr/bin/env node
// Pre-build: strip the marker(s) that keep pure-base64 texture chunks
// from being auto-decoded by the GitHub upload API. Safe to run repeatedly.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const texDir = path.join(root, 'src', 'tex');

if (fs.existsSync(texDir)) {
  for (const f of fs.readdirSync(texDir)) {
    if (!/^texdata\\.part\\d+\\.js$/.test(f)) continue;
    const p = path.join(texDir, f);
    let s = fs.readFileSync(p, 'utf8');
    // Strip leading '!' markers (one or more).
    while (s.startsWith('!')) {
      s = s.slice(1);
    }
    // Convert '-' back to '+' (transport workaround).
    s = s.replace(/-/g, '+');
    // Un-escape quotes that were escaped for transport.
    if (s.includes('\\"')) {
      s = s.replace(/\\"/g, '"');
    }
    // Un-escape newlines that were escaped for transport.
    if (s.includes('\\n')) {
      s = s.replace(/\\n/g, '\n');
    }
    fs.writeFileSync(p, s, 'utf8');
    console.log('[prebuild] processed', f);
  }
}
