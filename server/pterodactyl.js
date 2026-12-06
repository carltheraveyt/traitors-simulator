import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function pterodactylOptions(env = process.env, directory = projectRoot) {
  // Wings' allocation takes precedence over a generic image's PORT default.
  const value = String(env.SERVER_PORT || env.PORT || '3000').trim();
  const port = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SERVER_PORT (or PORT outside Pterodactyl) must be a port from 1 to 65535.');
  }
  let publicOrigin = env.PUBLIC_ORIGIN?.trim() || undefined;
  if (publicOrigin) {
    let parsed;
    try { parsed = new URL(publicOrigin); } catch { /* Checked below. */ }
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== publicOrigin) {
      throw new Error('PUBLIC_ORIGIN must be the full http(s) origin with no path or trailing slash.');
    }
  }
  return { port, host: '0.0.0.0', dataDir: resolve(directory, env.DATA_DIR || 'data'), publicOrigin };
}

export function startPterodactyl() {
  const options = pterodactylOptions();
  const server = createApp({ dataDir: options.dataDir, publicOrigin: options.publicOrigin });
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
      ? 'The Quiet Table could not start: the allocated port is already in use.'
      : 'The Quiet Table could not start: check the port allocation and server permissions.');
    process.exitCode = 1;
  });
  server.listen(options.port, options.host, () => {
    console.log(`The Quiet Table is ready at http://${options.host}:${options.port}`);
    console.log('Open the server allocation address or your configured HTTPS domain in a browser.');
  });
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close(() => process.exit(0)));
  return server;
}
