import fs from 'node:fs';
import path from 'node:path';

// Minimal .env loader for scripts: values already in the environment win.
export function loadEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(import.meta.dirname, '..', name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}
