// Builds the WASM module and assembles the static site in dist/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist`;
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
execFileSync('blood', ['build', 'outburn', '--target', 'wasm32-unknown-unknown',
  '--emit', 'cdylib', '--release', '-o', `${dist}/game.wasm`], { cwd: root, stdio: 'inherit' });
cpSync(`${root}web`, dist, { recursive: true });
cpSync(`${root}i18n`, `${dist}/i18n`, { recursive: true });

const wasm = readFileSync(`${dist}/game.wasm`);
console.log(`game.wasm: ${wasm.length} bytes, ${gzipSync(wasm, { level: 9 }).length} gzipped`);
