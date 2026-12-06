import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server/app.js';

const roster = () => Array.from({ length: 10 }, (_, i) => ({ name: `Contestant ${i + 1}`, series: 'Original cast', bio: 'A fictional contestant.' }));
const setup = () => ({ name: 'Integration season', config: { mode: 'mystery', traitorCount: 3 }, players: roster() });
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'quiet-table-test-'));
  let server;
  async function start() {
    server = createApp({ dataDir: directory });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return `http://127.0.0.1:${server.address().port}`;
  }
  async function stop() {
    if (!server?.listening) return;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
  const origin = await start();
  t.after(async () => { await stop(); await rm(directory, { recursive: true, force: true }); });
  return { origin, directory, stop, start };
}
async function request(origin, path, { method = 'GET', token, body, headers = {} } = {}) {
  const response = await fetch(`${origin}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  return { response, data };
}
async function create(origin, body = setup()) {
  const result = await request(origin, '/api/seasons', { method: 'POST', body });
  assert.equal(result.response.status, 201, JSON.stringify(result.data));
  return result.data;
}

test('HTTP capability boundaries, security headers and secret-free setup export', async t => {
  const { origin, directory } = await fixture(t);
  const created = await create(origin);
  const id = created.season.id;
  const endpoint = `/api/seasons/${id}`;
  assert.equal(created.adminToken.length, 43);
  assert.equal(created.viewerToken.length, 43);
  assert.notEqual(created.adminToken, created.viewerToken);
  assert.equal((await request(origin, endpoint)).response.status, 401);
  assert.equal((await request(origin, endpoint, { token: 'a'.repeat(43) })).response.status, 401);
  const read = await request(origin, endpoint, { token: created.viewerToken });
  assert.equal(read.data.access, 'viewer');
  assert.equal(read.response.headers.get('cache-control'), 'no-store');
  assert.equal(read.response.headers.get('referrer-policy'), 'no-referrer');
  assert.match(read.response.headers.get('content-security-policy'), /script-src 'self'/);
  assert.ok(!read.response.headers.has('access-control-allow-origin'));
  assert.equal((await request(origin, `${endpoint}/actions`, { method: 'POST', token: created.viewerToken, body: { revision: 0, type: 'advance' } })).response.status, 403);
  assert.equal((await request(origin, `${endpoint}/setup-export`, { token: created.viewerToken })).response.status, 403);
  assert.equal((await request(origin, `${endpoint}/roles`, { token: created.adminToken })).response.status, 404);
  assert.equal((await request(origin, `/data/${id}.json`)).response.status, 404);
  assert.equal((await request(origin, '/server/engine.js')).response.status, 404);
  assert.equal((await request(origin, `${endpoint}?token=${created.adminToken}`)).response.status, 400);
  assert.equal((await request(origin, '/api/seasons')).response.status, 404);
  const advance = await request(origin, `${endpoint}/actions`, { method: 'POST', token: created.adminToken, body: { revision: 0, type: 'advance' } });
  assert.equal(advance.response.status, 200, JSON.stringify(advance.data));
  assert.equal(advance.data.season.revision, 1);
  for (const player of advance.data.season.players) assert.ok(!Object.hasOwn(player, 'role'));
  const exported = await request(origin, `${endpoint}/setup-export`, { token: created.adminToken });
  assert.deepEqual(Object.keys(exported.data).sort(), ['config', 'name', 'players']);
  assert.ok(exported.data.players.every(player => !('role' in player) && !('status' in player)));
  const files = await readdir(directory);
  assert.equal(files.length, 1);
  const saveText = await readFile(join(directory, files[0]), 'utf8');
  assert.ok(!saveText.includes(created.adminToken));
  assert.ok(!saveText.includes(created.viewerToken));
  const exposed = JSON.stringify(advance.data);
  assert.ok(!exposed.includes('adminHash'));
  assert.ok(!exposed.includes('viewerHash'));
});

test('invalid actions and stale edits never mutate the saved season or expose internal state', async t => {
  const { origin } = await fixture(t);
  const created = await create(origin);
  const endpoint = `/api/seasons/${created.season.id}`;
  const invalid = await request(origin, `${endpoint}/actions`, {
    method: 'POST', token: created.adminToken, body: { revision: 0, type: 'reveal', role: 'traitor' },
  });
  assert.equal(invalid.response.status, 400);
  assert.deepEqual(invalid.data, { error: 'Choose a supported season action.' });
  const stale = await request(origin, `${endpoint}/setup`, {
    method: 'PUT', token: created.adminToken, body: { ...setup(), revision: -1 },
  });
  assert.equal(stale.response.status, 409);
  assert.deepEqual(Object.keys(stale.data), ['error']);
  const after = await request(origin, endpoint, { token: created.adminToken });
  assert.deepEqual(after.data.season, created.season);
  assert.equal((await request(origin, `${endpoint}/setup`, {
    method: 'PUT', token: created.viewerToken, body: { ...setup(), revision: 0 },
  })).response.status, 403);
});

test('atomic persistence survives restart and concurrent advancement has one winner', async t => {
  const environment = await fixture(t);
  const created = await create(environment.origin);
  const endpoint = `/api/seasons/${created.season.id}`;
  const calls = await Promise.all(Array.from({ length: 3 }, () => request(environment.origin, `${endpoint}/actions`, {
    method: 'POST', token: created.adminToken, body: { revision: 0, type: 'advance' },
  })));
  assert.deepEqual(calls.map(call => call.response.status).sort(), [200, 409, 409]);
  const before = (await request(environment.origin, endpoint, { token: created.adminToken })).data.season;
  await environment.stop();
  const newOrigin = await environment.start();
  const after = (await request(newOrigin, endpoint, { token: created.adminToken })).data.season;
  assert.deepEqual(after, before);
  assert.equal(after.revision, 1);
  assert.equal((await readdir(environment.directory)).length, 1);
});

test('cross-origin writes and invalid portraits are rejected; supplied roles are discarded', async t => {
  const { origin } = await fixture(t);
  const forbidden = await request(origin, '/api/seasons', { method: 'POST', body: setup(), headers: { Origin: 'https://elsewhere.example' } });
  assert.equal(forbidden.response.status, 403);
  const invalid = setup();
  invalid.players[0].portrait = 'data:image/svg+xml;base64,PHN2Zy8+';
  assert.equal((await request(origin, '/api/seasons', { method: 'POST', body: invalid })).response.status, 400);
  invalid.players[0].portrait = 'data:image/png;base64,aGVsbG8=';
  assert.equal((await request(origin, '/api/seasons', { method: 'POST', body: invalid })).response.status, 400);
  const malformed = setup();
  malformed.config.schedule = [null];
  const malformedResult = await request(origin, '/api/seasons', { method: 'POST', body: malformed });
  assert.equal(malformedResult.response.status, 400);
  assert.deepEqual(Object.keys(malformedResult.data), ['error']);
  const malicious = setup();
  malicious.players[0] = { ...malicious.players[0], role: 'traitor', status: 'murdered', shieldUntil: 100, dagger: true };
  const created = await create(origin, malicious);
  const first = created.season.players[0];
  assert.equal(first.status, 'active');
  assert.ok(!Object.hasOwn(first, 'role'));
  assert.ok(!first.dagger);
  assert.ok(!first.shieldUntil);
  const edited = await request(origin, `/api/seasons/${created.season.id}/setup`, {
    method: 'PUT', token: created.adminToken, body: { ...setup(), name: 'Edited season', revision: 0 },
  });
  assert.equal(edited.response.status, 200, JSON.stringify(edited.data));
  assert.equal(edited.data.season.name, 'Edited season');
  assert.equal(edited.data.season.revision, 1);
});

test('mystery API keeps roles server-side through a whole season', async t => {
  const { origin, directory } = await fixture(t);
  const created = await create(origin);
  let season = created.season;
  const endpoint = `/api/seasons/${season.id}`;
  let steps = 0;
  while (season.status !== 'finished' && steps++ < 500) {
    const result = await request(origin, `${endpoint}/actions`, {
      method: 'POST', token: created.adminToken, body: { revision: season.revision, type: 'advance' },
    });
    assert.equal(result.response.status, 200, JSON.stringify(result.data));
    season = result.data.season;
    const internal = JSON.parse(await readFile(join(directory, `${season.id}.json`), 'utf8')).state;
    if (internal.pendingMurder) {
      assert.equal(season.players.find(player => player.id === internal.pendingMurder.targetId).status, 'active');
      assert.equal(season.players.filter(player => player.status === 'active').length, internal.players.filter(player => player.status === 'active').length);
      const publicEventIds = new Set(season.events.map(event => event.id));
      for (const hidden of internal.privateEvents) assert.ok(!publicEventIds.has(hidden.id), 'Private night event leaked');
    }
    for (const hiddenKey of ['pendingMurder', 'privateEvents', 'ballots', 'missionPrivate', 'breakfast', 'lastBanishedTraitor', 'endgameChoices', 'eventSequence']) {
      assert.ok(!Object.hasOwn(season, hiddenKey), `${hiddenKey} leaked through HTTP`);
    }
    if (season.status !== 'finished') for (const player of season.players) {
      const secretPlayer = internal.players.find(p => p.id === player.id);
      if (player.status === 'murdered') assert.equal(player.role, 'faithful', 'Public murder victims must be revealed as Faithful');
      else if (!secretPlayer.roleRevealed) assert.ok(!Object.hasOwn(player, 'role'), `Role leak at ${season.phase}: ${player.name}`);
    }
    const watch = await request(origin, endpoint, { token: created.viewerToken });
    assert.deepEqual(watch.data.season, season);
  }
  assert.equal(season.status, 'finished');
  assert.ok(steps < 500);
  assert.ok(season.players.filter(player => player.status === 'active').length >= 2);
  assert.ok(['traitors', 'faithful'].includes(season.outcome.winner));
});

test('murder victims reveal Faithful only at breakfast, including both first-portrait steps and older saves', async t => {
  const { origin, directory } = await fixture(t);
  const input = setup();
  input.config = { ...input.config, recruitment: false, shieldQuantity: 0 };
  const created = await create(origin, input);
  let season = created.season;
  const endpoint = `/api/seasons/${season.id}`;
  const savePath = join(directory, `${season.id}.json`);
  const advance = async () => {
    const result = await request(origin, `${endpoint}/actions`, {
      method: 'POST', token: created.adminToken, body: { revision: season.revision, type: 'advance' },
    });
    assert.equal(result.response.status, 200, JSON.stringify(result.data));
    season = result.data.season;
  };
  const assertLivingRolesHidden = view => {
    for (const player of view.players.filter(player => player.status === 'active')) {
      assert.ok(!Object.hasOwn(player, 'role'), `Living role leaked for ${player.name}`);
    }
  };
  let pendingId;
  for (let steps = 0; !pendingId && steps < 100; steps++) {
    await advance();
    const internal = JSON.parse(await readFile(savePath, 'utf8')).state;
    pendingId = internal.pendingMurder?.targetId;
    if (pendingId) assert.equal(internal.players.find(player => player.id === pendingId).role, 'faithful');
  }
  assert.ok(pendingId, 'An unprotected Faithful must be selected for the first murder');
  assert.equal(season.phase, 'night');
  assert.equal(season.players.find(player => player.id === pendingId).status, 'active');
  assertLivingRolesHidden(season);
  const nightView = await request(origin, endpoint, { token: created.viewerToken });
  assertLivingRolesHidden(nightView.data.season);
  assert.ok(!Object.hasOwn(nightView.data.season.players.find(player => player.id === pendingId), 'role'));
  // Morning arrivals must still not identify the pending victim through role fields or public counts.
  await advance();
  assert.equal(season.phase, 'breakfast');
  assert.equal(season.players.find(player => player.id === pendingId).status, 'active');
  assertLivingRolesHidden(season);
  for (let steps = 0; season.players.find(player => player.id === pendingId).status === 'active' && steps < 15; steps++) {
    assertLivingRolesHidden(season);
    await advance();
  }
  const dropped = season.players.find(player => player.id === pendingId);
  assert.equal(dropped.status, 'murdered');
  assert.equal(dropped.role, 'faithful');
  assert.equal(dropped.portraitState, 'removed');
  assert.match(season.scene.title, /first murdered portrait/i);
  assertLivingRolesHidden(season);
  const firstReveal = await request(origin, endpoint, { token: created.viewerToken });
  assert.equal(firstReveal.data.season.players.find(player => player.id === pendingId).role, 'faithful');
  assertLivingRolesHidden(firstReveal.data.season);
  await advance();
  assert.match(season.scene.title, /picks up the portrait/i);
  assert.equal(season.players.find(player => player.id === pendingId).role, 'faithful');
  assertLivingRolesHidden(season);
  // Before this rule, older saves persisted murdered players without a revealed flag.
  // A read alone must now reveal these already-public victims, without advancing or saving the season.
  const legacy = JSON.parse(await readFile(savePath, 'utf8'));
  legacy.state.players.find(player => player.id === pendingId).roleRevealed = false;
  await writeFile(savePath, JSON.stringify(legacy));
  const beforeRead = await readFile(savePath, 'utf8');
  const legacyView = await request(origin, endpoint, { token: created.viewerToken });
  assert.equal(legacyView.data.season.players.find(player => player.id === pendingId).role, 'faithful');
  assertLivingRolesHidden(legacyView.data.season);
  assert.equal(await readFile(savePath, 'utf8'), beforeRead, 'Reading a legacy public reveal must not mutate its save');
});

test('final banishments and locked satchels stay secret over HTTP until public reveal', async t => {
  const { origin, directory } = await fixture(t);
  const created = await create(origin);
  let season = created.season;
  const endpoint = `/api/seasons/${season.id}`;
  const advance = async () => {
    const result = await request(origin, `${endpoint}/actions`, {
      method: 'POST', token: created.adminToken, body: { revision: season.revision, type: 'advance' },
    });
    assert.equal(result.response.status, 200, JSON.stringify(result.data));
    season = result.data.season;
  };
  for (let i = 0; !(season.finalDay && season.phase === 'votes') && i < 500; i++) await advance();
  assert.equal(season.phase, 'votes');
  const before = new Set(season.players.filter(p => p.status === 'banished').map(p => p.id));
  while (season.phase === 'votes') await advance();
  const banished = season.players.find(p => p.status === 'banished' && !before.has(p.id));
  assert.ok(banished);
  assert.ok(!('role' in banished));
  assert.match(season.scene.text, /without revealing a role/);
  assert.ok(!/I am (a Traitor|Faithful)/.test(season.scene.text));
  for (let i = 0; season.phase !== 'endgameChoices' && i < 5; i++) await advance();
  assert.equal(season.phase, 'endgameChoices');
  assert.deepEqual(season.endgame.revealedChoices, []);
  assert.ok(!('endgameChoices' in season));

  // Seed a known valid ballot in the private test store to exercise unanimous green deterministically.
  // This is not an application endpoint and gives browsers no state-edit capability.
  const path = join(directory, `${season.id}.json`);
  const saved = JSON.parse(await readFile(path, 'utf8'));
  saved.state.endgameChoices = saved.state.endgameChoices.map(c => ({ ...c, choice: 'end', reason: 'PRIVATE_SATCHEL_REASON' }));
  const active = saved.state.players.filter(p => p.status === 'active');
  active.forEach((p, i) => { p.role = i === 0 ? 'traitor' : 'faithful'; });
  await writeFile(path, JSON.stringify(saved));
  const read = await request(origin, endpoint, { token: created.viewerToken });
  assert.ok(!JSON.stringify(read.data).includes('PRIVATE_SATCHEL_REASON'));
  const n = active.length;
  assert.ok(n > 2);
  for (let i = 1; i <= n; i++) {
    await advance();
    assert.equal(season.endgame.revealedChoices.length, i);
    assert.equal(season.endgame.revealedChoices.at(-1).reason, 'PRIVATE_SATCHEL_REASON');
    assert.ok(!('role' in season.players.find(p => p.id === active[0].id)));
  }
  await advance();
  assert.equal(season.phase, 'finale');
  await advance();
  assert.equal(season.status, 'finished');
  assert.equal(season.outcome.winner, 'traitors');
  assert.deepEqual(season.outcome.winners, [active[0].id]);
  assert.ok(season.players.every(p => p.role));
});

test('starting again preserves the whole cast and portraits in a fresh private draft without changing the old season', async t => {
  const { origin, directory } = await fixture(t);
  const fixturePortrait = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jz1cAAAAASUVORK5CYII=';
  const originalSetup = setup();
  originalSetup.config = { ...originalSetup.config, daggerDay: 2, shieldDuration: 2, prizeCap: 50000 };
  originalSetup.players = originalSetup.players.map((player, index) => ({ ...player, bio: `Biography for guest ${index + 1}.`, portrait: fixturePortrait }));
  const original = await create(origin, originalSetup);
  const sourceEndpoint = `/api/seasons/${original.season.id}`;
  let source = original.season;
  // Reach a meaningful save: a player has left, shields exist and the delayed dagger has been awarded.
  for (let steps = 0; !(source.day === 2 && source.phase === 'mission' && source.mission.complete) && steps < 150; steps++) {
    const next = await request(origin, `${sourceEndpoint}/actions`, {
      method: 'POST', token: original.adminToken, body: { revision: source.revision, type: 'advance' },
    });
    assert.equal(next.response.status, 200, JSON.stringify(next.data));
    source = next.data.season;
  }
  assert.equal(source.day, 2);
  assert.equal(source.mission?.complete, true);
  assert.ok(source.players.some(player => player.status === 'banished'));
  assert.ok(source.players.some(player => player.dagger));
  const pause = await request(origin, `${sourceEndpoint}/actions`, {
    method: 'POST', token: original.adminToken, body: { revision: source.revision, type: 'pause' },
  });
  assert.equal(pause.response.status, 200);
  source = pause.data.season;
  const oldSaveText = await readFile(join(directory, `${source.id}.json`), 'utf8');
  const sourceViewerExport = await request(origin, `${sourceEndpoint}/setup-export`, { token: original.viewerToken });
  assert.equal(sourceViewerExport.response.status, 403);
  const exported = await request(origin, `${sourceEndpoint}/setup-export`, { token: original.adminToken });
  assert.equal(exported.response.status, 200);
  assert.equal(exported.data.players.length, originalSetup.players.length);
  assert.ok(exported.data.players.every(player => !('role' in player) && !('status' in player) && !('dagger' in player)));
  // The UI prepares a new setup. It cannot submit the old running state or hidden roles.
  const freshInput = { ...exported.data, players: exported.data.players.map(({ id, ...player }) => player) };
  const restarted = await create(origin, freshInput);
  const fresh = restarted.season;
  assert.notEqual(fresh.id, source.id);
  assert.notEqual(restarted.adminToken, original.adminToken);
  assert.notEqual(restarted.viewerToken, original.viewerToken);
  assert.notEqual(restarted.adminToken, restarted.viewerToken);
  assert.equal(fresh.status, 'draft');
  assert.equal(fresh.phase, 'setup');
  assert.equal(fresh.revision, 0);
  assert.equal(fresh.day, 0);
  assert.equal(fresh.pot, 0);
  assert.deepEqual(fresh.config, source.config);
  assert.deepEqual(fresh.players.map(({ name, series, bio, portrait }) => ({ name, series, bio, portrait })), originalSetup.players);
  for (const player of fresh.players) {
    assert.equal(player.status, 'active');
    assert.equal(player.portraitState, 'hanging');
    assert.equal(player.shieldUntil, 0);
    assert.equal(player.dagger, false);
    assert.ok(!('role' in player));
  }
  assert.deepEqual(fresh.events, []);
  assert.equal(fresh.mission, null);
  assert.equal(fresh.roundTable, null);
  assert.equal(fresh.endgame, null);
  assert.equal(fresh.outcome, null);
  assert.equal(fresh.finalDay, false);
  assert.equal(fresh.endgameStarted, false);
  const freshInternal = JSON.parse(await readFile(join(directory, `${fresh.id}.json`), 'utf8')).state;
  assert.equal(freshInternal.daggerAwarded, false);
  assert.equal(freshInternal.firstMurderPortraitHandled, false);
  assert.equal(freshInternal.pendingMurder, null);
  assert.equal(freshInternal.endgameChoices, null);
  assert.deepEqual(freshInternal.completedMissionDays, []);
  assert.deepEqual(freshInternal.privateEvents, []);
  assert.ok(freshInternal.players.every(player => player.role === null && player.roleRevealed === false));
  const oldAfter = await request(origin, sourceEndpoint, { token: original.adminToken });
  assert.deepEqual(oldAfter.data.season, source);
  assert.equal(await readFile(join(directory, `${source.id}.json`), 'utf8'), oldSaveText);
  assert.equal((await request(origin, `/api/seasons/${fresh.id}`, { token: original.adminToken })).response.status, 401);
  assert.equal((await request(origin, sourceEndpoint, { token: restarted.viewerToken })).response.status, 401);
  assert.equal((await readdir(directory)).length, 2);
});
