// Local development: rebuild both libraries and refresh the copies installed in content-control.
import { execSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';

for (const [dir, name] of [['data-provider', 'docgen-data-provider'], ['skins', 'docgen-skins']]) {
  execSync('npm run build', { cwd: `libs/${dir}`, stdio: 'inherit' });
  const target = `services/content-control/node_modules/@elisra-devops/${name}/bin`;
  rmSync(target, { recursive: true, force: true });
  cpSync(`libs/${dir}/bin`, target, { recursive: true });
}
