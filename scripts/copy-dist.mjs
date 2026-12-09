import fs from 'node:fs';

const src = 'client/dist';
const dest = 'dist';

if (!fs.existsSync(src)) {
  console.error(`[copy-dist] Build output not found at ${src}`);
  process.exit(1);
}

fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
console.log(`[copy-dist] Copied ${src} -> ${dest}`);
