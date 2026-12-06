import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

async function files(dir) {
  return (await Promise.all((await readdir(dir, { withFileTypes: true })).map(e => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))).flat();
}
const sources = ['index.js', ...(await Promise.all(['server', 'public', 'test', 'scripts'].map(files))).flat()];
for (const file of sources.filter(p => /\.(m?js)$/.test(p))) {
    const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
    if (result.status !== 0) process.exit(result.status || 1);
}
console.log('All JavaScript syntax checks passed.');
