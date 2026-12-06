import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, dirname, join, sep } from 'node:path';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { pterodactylOptions } from '../server/pterodactyl.js';
import { randomPlayerId } from '../public/ids.js';

test('Pterodactyl uses the allocated port, all container interfaces and persistent project data', () => {
  const base = resolve('test-container');
  const config = pterodactylOptions({ SERVER_PORT: '25580', PORT: '8080', HOST: '127.0.0.1' }, base);
  assert.equal(config.port, 25580);
  assert.equal(config.host, '0.0.0.0');
  assert.equal(config.dataDir, resolve(base, 'data'));
  assert.equal(pterodactylOptions({ PORT: '3090' }, base).port, 3090);
  assert.equal(pterodactylOptions({}, base).port, 3000);
  assert.equal(pterodactylOptions({ DATA_DIR: 'private-saves' }, base).dataDir, resolve(base, 'private-saves'));
});

test('invalid allocation and public origins fail before opening a socket', () => {
  for (const port of ['0', '65536', '-1', '3000x', '3.5']) {
    assert.throws(() => pterodactylOptions({ SERVER_PORT: port, PORT: '3000' }), /port from 1 to 65535/);
  }
  assert.equal(pterodactylOptions({ PUBLIC_ORIGIN: 'https://game.example.com' }).publicOrigin, 'https://game.example.com');
  for (const origin of ['https://game.example.com/', 'https://game.example.com/play', 'https://user:pass@game.example.com', 'file:///data']) {
    assert.throws(() => pterodactylOptions({ PUBLIC_ORIGIN: origin }), /PUBLIC_ORIGIN/);
  }
});

test('roster creation works on HTTP origins without crypto.randomUUID and never uses weak randomness', () => {
  const source = { getRandomValues: bytes => webcrypto.getRandomValues(bytes) };
  const ids = Array.from({ length: 100 }, () => randomPlayerId(source));
  assert.equal(new Set(ids).size, 100);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.throws(() => randomPlayerId({}), /secure guest identifiers/);
});

test('root entry point starts on SERVER_PORT and saves into the configured private directory', async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'quiet-table-launch-'));
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolveClosed => reservation.close(resolveClosed));
  const entry = resolve(dirname(fileURLToPath(import.meta.url)), '../index.js');
  const child = spawn(process.execPath, [entry], {
    cwd: temporary,
    env: { ...process.env, SERVER_PORT: String(port), PORT: '1', HOST: '127.0.0.1', DATA_DIR: join(temporary, 'private'), PUBLIC_ORIGIN: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'close');
      child.kill('SIGTERM');
      await closed;
    }
    assert.ok(resolve(temporary).startsWith(`${resolve(tmpdir())}${sep}quiet-table-launch-`));
    await rm(temporary, { recursive: true, force: true });
  });
  await new Promise((ready, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Pterodactyl entry point did not become ready.')), 10000);
    child.stdout.on('data', chunk => {
      output += chunk.toString();
      if (output.includes(`The Quiet Table is ready at http://0.0.0.0:${port}`)) { clearTimeout(timer); ready(); }
    });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('Pterodactyl entry point exited before readiness.')); });
  });
  const origin = `http://127.0.0.1:${port}`;
  assert.deepEqual(await (await fetch(`${origin}/api/health`)).json(), { ok: true });
  const response = await fetch(`${origin}/api/seasons`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Launcher smoke test', players: Array.from({ length: 6 }, (_, i) => ({ name: `Guest ${i}` })) }),
  });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.season.status, 'draft');
  assert.deepEqual(await readdir(join(temporary, 'private')), [`${result.season.id}.json`]);
});
