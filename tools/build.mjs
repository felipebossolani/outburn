// Builds the WASM module and assembles the static site in dist/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist`;
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
execFileSync('blood', ['build', 'outburn', '--target', 'wasm32-unknown-unknown',
  '--emit', 'cdylib', '--release', '-o', `${dist}/game.wasm`], { cwd: root, stdio: 'inherit' });
cpSync(`${root}web`, dist, { recursive: true });
const english = JSON.parse(readFileSync(`${root}i18n/en.json`, 'utf8'));
const page = readFileSync(`${root}web/index.html`, 'utf8').replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
  if (!(key in english)) throw new Error(`missing i18n key: ${key}`);
  return english[key].replaceAll('&', '&amp;').replaceAll('"', '&quot;');
});
writeFileSync(`${dist}/index.html`, page);
cpSync(`${root}i18n`, `${dist}/i18n`, { recursive: true });

const wasm = readFileSync(`${dist}/game.wasm`);
console.log(`game.wasm: ${wasm.length} bytes, ${gzipSync(wasm, { level: 9 }).length} gzipped`);
