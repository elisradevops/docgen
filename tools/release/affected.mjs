// Prints, as JSON, the services changed since their last release tag (or since --base <ref>).
// A library change also marks the services that depend on it. Run from the repository root.
import { services, git, lastTag } from './lib.mjs';

const at = process.argv.indexOf('--base');
const base = at > -1 ? process.argv[at + 1] : null;

function changed(service) {
  const from = base ?? lastTag(service);
  if (!from) return true;
  const exclude = (service.exclude ?? []).map((path) => `:(exclude)${path}`);
  return git('diff', '--name-only', from, 'HEAD', '--', service.path, ...exclude, `:(exclude)${service.path}/**/*.md`) !== '';
}

const direct = new Set(services.filter(changed).map((s) => s.name));
const result = services.filter((s) => direct.has(s.name) || (s.dependsOn ?? []).some((d) => direct.has(d)));
console.log(JSON.stringify(result.map((s) => s.name)));
