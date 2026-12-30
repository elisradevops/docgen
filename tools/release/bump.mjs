// Raises one service's version in its version file: node tools/release/bump.mjs <service> [patch|minor|major]
// It changes files only; committing and tagging are left to you or the pipeline.
import { readFileSync, writeFileSync } from 'node:fs';
import { services, version } from './lib.mjs';

const [name, level = 'patch'] = process.argv.slice(2);
const service = services.find((s) => s.name === name);
const index = ['major', 'minor', 'patch'].indexOf(level);
if (!service || index < 0) {
  console.error(`usage: bump.mjs <${services.map((s) => s.name).join('|')}> [patch|minor|major]`);
  process.exit(1);
}

const parts = version(service).split('.').map(Number);
parts[index] += 1;
parts.fill(0, index + 1);
const next = parts.join('.');

const edit = (file, change) => writeFileSync(file, change(readFileSync(file, 'utf8')));
const editJson = (file, change) =>
  edit(file, (text) => {
    const json = JSON.parse(text);
    change(json);
    return JSON.stringify(json, null, 2) + '\n';
  });

if (service.kind === 'dotnet') edit(service.versionFile, (t) => t.replace(/(<Version[^>]*>)[^<]+(<\/Version>)/, `$1${next}$2`));
else if (service.kind === 'helper') writeFileSync(service.versionFile, next + '\n');
else {
  editJson(service.versionFile, (json) => (json.version = next));
  editJson(service.versionFile.replace('package.json', 'package-lock.json'), (lock) => {
    lock.version = next;
    if (lock.packages?.['']) lock.packages[''].version = next;
  });
}
console.log(next);
