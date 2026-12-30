// Fails if content-control's lock file points at a registry copy of one of the libraries.
// Without this check the image silently ships the published library instead of the code in libs/.
import { readFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync('services/content-control/package-lock.json', 'utf8'));
let failed = false;
for (const name of ['docgen-data-provider', 'docgen-skins']) {
  const entry = lock.packages[`node_modules/@elisra-devops/${name}`];
  const ok = entry?.resolved?.startsWith('file:../../libs/');
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${entry?.resolved ?? 'missing'}`);
  failed ||= !ok;
}
process.exit(failed ? 1 : 0);
