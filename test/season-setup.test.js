import test from 'node:test';
import assert from 'node:assert/strict';
import { freshSeasonSetup } from '../public/season-setup.js';
import { createSeason } from '../server/engine.js';

test('Start again retains the whole cast and portraits but copies no roles or progress', () => {
  const old = createSeason({
    name: 'Our custom cast', config: { daggerDay: 2 },
    players: Array.from({ length: 8 }, (_, i) => ({ id: `old-${i}`, name: `Guest ${i}`, series: 'Our series', bio: 'Our biography' })),
  });
  old.players[0].portrait = 'data:image/png;base64,iVBORw0KGgo=';
  old.players.forEach((p, i) => { p.role = i < 3 ? 'traitor' : 'faithful'; p.shieldUntil = 9; });
  old.players[0].status = 'murdered'; old.players[0].portraitState = 'removed';
  old.players[1].status = 'banished'; old.players[1].portraitState = 'crossed';
  old.players[2].dagger = true;
  old.pot = 39000; old.day = 5; old.status = 'paused'; old.daggerAwarded = true;
  old.privateEvents = [{ text: 'SECRET_GAME_STATE' }];
  const original = structuredClone(old);
  const draft = freshSeasonSetup(old);
  assert.equal(draft.editing, false);
  assert.equal(draft.restartFrom, old.name);
  assert.deepEqual(draft.config, old.config);
  assert.notEqual(draft.config, old.config);
  assert.equal(draft.players.length, old.players.length);
  assert.equal(new Set(draft.players.map(p => p.id)).size, old.players.length);
  for (let i = 0; i < old.players.length; i++) {
    assert.notEqual(draft.players[i].id, old.players[i].id);
    assert.deepEqual(Object.keys(draft.players[i]).sort(), ['bio', 'id', 'name', 'portrait', 'series']);
    for (const field of ['name', 'series', 'bio', 'portrait']) assert.equal(draft.players[i][field], old.players[i][field]);
  }
  assert.ok(!JSON.stringify(draft).includes('SECRET_GAME_STATE'));
  const fresh = createSeason(draft);
  assert.notEqual(fresh.id, old.id);
  assert.equal(fresh.status, 'draft');
  assert.equal(fresh.day, 0); assert.equal(fresh.pot, 0);
  assert.equal(fresh.daggerAwarded, false);
  assert.ok(fresh.players.every(p => p.status === 'active' && p.portraitState === 'hanging' && p.role === null && !p.dagger && !p.shieldUntil));
  assert.deepEqual(old, original);
  draft.config.narration.arrival = 'An edited fresh-start template';
  assert.equal(old.config.narration.arrival, original.config.narration.arrival);
});
