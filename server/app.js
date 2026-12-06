import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SeasonStore } from './store.js';
import { createSeason, updateSetup, act, project } from './engine.js';

const here = dirname(fileURLToPath(import.meta.url));
const publicDirectory = resolve(here, '../public');
const BODY_LIMIT = 18 * 1024 * 1024;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const hash = token => createHash('sha256').update(token).digest('hex');
const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

function headers(response, api = true) {
  response.setHeader('Cache-Control', api ? 'no-store' : 'no-cache');
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}
function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}
function checkOrigin(request, configuredOrigin) {
  if (!request.headers.origin) return; // Bearer-authenticated CLI clients do not send Origin.
  const origin = request.headers.origin;
  const allowed = configuredOrigin ? [configuredOrigin] : [`http://${request.headers.host}`, `https://${request.headers.host}`];
  if (!allowed.includes(origin)) throw httpError(403, 'Requests must come from this application.');
}
async function readBody(request) {
  if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
    throw httpError(415, 'Send JSON with Content-Type: application/json.');
  }
  if (Number(request.headers['content-length']) > BODY_LIMIT) throw httpError(413, 'Upload is too large (18 MB maximum).');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > BODY_LIMIT) throw httpError(413, 'Upload is too large (18 MB maximum).');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw httpError(400, 'The request must contain a JSON object.'); }
}
function portrait(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string') throw httpError(400, 'Portraits must be cropped image uploads.');
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) throw httpError(400, 'Portraits must be JPEG, PNG or WebP image uploads.');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > 1024 * 1024) throw httpError(400, 'Each cropped portrait must be smaller than 1 MB.');
  const valid = match[1] === 'jpeg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : match[1] === 'png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw httpError(400, 'The portrait file does not match its image type.');
  return `data:image/${match[1]};base64,${bytes.toString('base64')}`;
}
function setupInput(body) {
  if (!Array.isArray(body.players)) throw httpError(400, 'Add a player roster.');
  if (body.players.length < 6 || body.players.length > 30) throw httpError(400, 'Use between 6 and 30 players.');
  return {
    name: body.name,
    config: body.config,
    // Never allow caller-supplied roles, status, shields, votes, or engine state.
    players: body.players.map(player => {
      if (!player || typeof player !== 'object' || Array.isArray(player)) throw httpError(400, 'Each player needs a name.');
      return { id: player.id, name: player.name, series: player.series, bio: player.bio, portrait: portrait(player.portrait) };
    }),
  };
}
function accessFor(request, saved) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization ?? '');
  if (!match) throw httpError(401, 'Open this season with its private access link.');
  const supplied = Buffer.from(hash(match[1]), 'hex');
  for (const [access, key] of [['admin', 'adminHash'], ['viewer', 'viewerHash']]) {
    const expected = Buffer.from(saved[key] ?? '', 'hex');
    if (expected.length === supplied.length && timingSafeEqual(expected, supplied)) return access;
  }
  throw httpError(401, 'This access link is invalid.');
}
function assertAdmin(request, saved) {
  if (accessFor(request, saved) !== 'admin') throw httpError(403, 'Only the season administrator can make changes.');
}
function assertRevision(body, state) {
  if (!Number.isSafeInteger(body.revision) || body.revision !== state.revision) {
    throw httpError(409, 'The season changed in another window. Refresh before continuing.');
  }
}

export function createApp({ dataDir = process.env.DATA_DIR || resolve(here, '../data'), publicOrigin = process.env.PUBLIC_ORIGIN } = {}) {
  const store = new SeasonStore(dataDir);
  const creates = new Map();
  const server = createServer(async (request, response) => {
    const isApi = request.url?.startsWith('/api/');
    headers(response, isApi);
    try {
      const url = new URL(request.url, 'http://localhost');
      if (url.search) throw httpError(400, 'Query parameters are not supported. Use private links without query strings.');
      const path = decodeURIComponent(url.pathname);
      if (request.method === 'GET' && path === '/api/health') return json(response, 200, { ok: true });
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) checkOrigin(request, publicOrigin);

      if (request.method === 'POST' && path === '/api/seasons') {
        const key = request.socket.remoteAddress;
        const now = Date.now();
        const record = creates.get(key);
        const current = !record || now - record.since > 3600000 ? { since: now, count: 0 } : record;
        if (++current.count > 50) throw httpError(429, 'Too many new seasons. Try again later.');
        creates.set(key, current);
        // Bound rate-limit bookkeeping on a public host.
        if (creates.size > 10000) for (const [ip, entry] of creates) if (now - entry.since > 3600000) creates.delete(ip);
        const state = createSeason(setupInput(await readBody(request)));
        const adminToken = randomBytes(32).toString('base64url');
        const viewerToken = randomBytes(32).toString('base64url');
        await store.put({ schemaVersion: 1, adminHash: hash(adminToken), viewerHash: hash(viewerToken), state });
        return json(response, 201, { season: project(state), adminToken, viewerToken });
      }

      const match = /^\/api\/seasons\/([0-9a-f-]{36})(?:\/(setup|actions|setup-export))?$/.exec(path);
      if (match) {
        const [, id, operation] = match;
        // Authenticate even unsupported operations, without returning any state directly.
        const saved = await store.get(id);
        const access = accessFor(request, saved);
        if (request.method === 'GET' && !operation) return json(response, 200, { season: project(saved.state), access });
        if (request.method === 'GET' && operation === 'setup-export') {
          assertAdmin(request, saved);
          const view = project(saved.state);
          return json(response, 200, {
            name: view.name, config: view.config,
            players: view.players.map(({ id: playerId, name, series, bio, portrait: image }) => ({ id: playerId, name, series, bio, portrait: image })),
          });
        }
        if ((request.method === 'PUT' && operation === 'setup') || (request.method === 'POST' && operation === 'actions')) {
          assertAdmin(request, saved);
          const body = await readBody(request);
          const result = await store.update(id, async current => {
            assertAdmin(request, current);
            assertRevision(body, current.state);
            if (operation === 'setup') current.state = updateSetup(current.state, setupInput(body));
            else {
              if (!['advance', 'pause', 'resume'].includes(body.type)) throw httpError(400, 'Choose a supported season action.');
              current.state = act(current.state, { type: body.type });
            }
            current.state.revision++;
            return project(current.state);
          });
          return json(response, 200, { season: result });
        }
        throw httpError(404, 'This endpoint does not exist.');
      }
      if (path.startsWith('/api/')) throw httpError(404, 'This endpoint does not exist.');
      if (!['GET', 'HEAD'].includes(request.method)) throw httpError(405, 'This page supports GET only.');
      const isAppRoute = path === '/' || /^\/(season|watch)\/[0-9a-f-]{36}\/?$/.test(path);
      const file = isAppRoute ? resolve(publicDirectory, 'index.html') : resolve(publicDirectory, `.${path}`);
      if (!file.startsWith(`${publicDirectory}${sep}`) || !MIME[extname(file)]) throw httpError(404, 'Page not found.');
      let content;
      try { content = await readFile(file); }
      catch (error) { if (error.code === 'ENOENT' || error.code === 'EISDIR') throw httpError(404, 'Page not found.'); throw error; }
      response.writeHead(200, { 'Content-Type': MIME[extname(file)], 'Content-Length': content.length });
      response.end(request.method === 'HEAD' ? undefined : content);
    } catch (error) {
      const status = error.statusCode ?? (error instanceof URIError ? 400 : 500);
      // Engine validation failures are ordinary Error objects. Distinguish from I/O/programming errors.
      const publicStatus = status === 500 && error.constructor === Error && !error.code ? 400 : status;
      if (publicStatus === 500) process.stderr.write('A request failed while reading or saving season data.\n');
      if (!response.headersSent) json(response, publicStatus, { error: publicStatus === 500 ? 'Unable to read or save this season. Check the server and data directory.' : error.message });
      else response.end();
    }
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;
  server.keepAliveTimeout = 5000;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const server = createApp();
  server.listen(port, host, () => console.log(`The Quiet Table is ready at http://${host}:${server.address().port}`));
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)));
}
