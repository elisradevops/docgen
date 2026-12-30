import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const services = JSON.parse(readFileSync(new URL('../services.json', import.meta.url), 'utf8'));
export const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function version(service) {
  const text = readFileSync(service.versionFile, 'utf8');
  if (service.kind === 'dotnet') return text.match(/<Version[^>]*>([^<]+)<\/Version>/)[1];
  if (service.kind === 'helper') return text.trim();
  return JSON.parse(text).version;
}

/** Highest x.y.z tag of the service that is reachable from HEAD. */
export function lastTag(service) {
  const pattern = new RegExp(`^${service.name}-v\\d+\\.\\d+\\.\\d+$`);
  return git('tag', '--merged', 'HEAD', '--sort=-v:refname', '--list', `${service.name}-v*`)
    .split('\n')
    .find((tag) => pattern.test(tag));
}
