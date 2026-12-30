// Used by pipelines/release.yml: publish.mjs <service> <registry> <dryRun>
// Refuses to reuse a version tag, and never pushes `latest`.
import { execFileSync } from 'node:child_process';
import { services, version, git } from './lib.mjs';

const [name, registry, dryRun = 'true'] = process.argv.slice(2);
const service = services.find((s) => s.name === name);
if (!service?.images.length || !registry) {
  console.error('usage: publish.mjs <service with an image> <registry> <dryRun>');
  process.exit(1);
}

const release = version(service);
const tag = `${service.name}-v${release}`;
if (git('tag', '--list', tag)) {
  console.error(`${tag} already exists. Raise the version first.`);
  process.exit(1);
}

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
for (const image of service.images) {
  const full = `${registry}/${image.name}:${release}`;
  run('docker', ['build', '-f', image.dockerfile, '--build-arg', `VERSION=${release}`, '--build-arg', `APP_VERSION=${release}`, '-t', full, image.context]);
  if (dryRun.toLowerCase() === 'false') run('docker', ['push', full]);
}
if (dryRun.toLowerCase() === 'false') {
  git('tag', tag);
  run('git', ['push', 'origin', tag]);
} else {
  console.log(`dry run: would push the image(s) and tag ${tag}`);
}
