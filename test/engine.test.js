import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeason, updateSetup, act, project } from '../server/engine.js';

const roster = (n = 12) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i}`, series: 'Original cast', bio: '' }));
const season = (config = {}, n = 12) => createSeason({ name: 'Test Season', config, players: roster(n) });
function reach(s, phase, day = null) {
  let steps = 0;
  while (s.phase !== phase || (day !== null && s.day !== day)) {
    if (++steps > 1500 || s.status === 'finished') throw new Error(`Could not reach ${phase}, day ${day}; at ${s.phase} day ${s.day}`);
    act(s, { type: 'advance' });
  }
  return s;
}
function finalMission() {
  const s = season({ recruitment: false, shieldQuantity: 2, shieldDuration: 3, finaleAt: 5 }, 10);
  let steps = 0;
  while (!(s.finalDay && s.phase === 'mission')) {
    assert.ok(++steps < 1000);
    act(s, { type: 'advance' });
  }
  return s;
}
function firepit() {
  const s = finalMission();
  reach(s, 'firepit');
  return s;
}

test('secure selection assigns configured role count and locks setup', () => {
  const s = season({ traitorCount: 3 });
  assert.equal(s.players.filter(p => p.role).length, 0);
  act(s, { type: 'advance' });
  assert.equal(s.players.filter(p => p.role === 'traitor').length, 3);
  assert.throws(() => updateSetup(s, { players: roster(), config: { mode: 'spectator' } }), /locked/);
});

test('mystery projection allowlists all fields and does not reveal the night target', () => {
  const s = season({ shieldQuantity: 0, recruitment: false });
  reach(s, 'night');
  // Force an unresolved private murder so this is reliable even if the table caught the last Traitor.
  const target = s.players.find(p => p.status === 'active' && p.role === 'faithful');
  s.pendingMurder = { targetId: target.id, method: 'letter' };
  s.privateEvents.push({ id: 'SECRET-EVENT', day: 1, phase: 'night', title: 'SECRET TITLE', text: 'SECRET MURDER', kind: 'private' });
  s.ballots = [{ role: 'SECRET' }];
  s.arbitrarySecret = 'DO NOT RETURN';
  const p = project(s);
  assert.equal(p.players.find(p => p.id === target.id).status, 'active');
  for (const player of p.players.filter(p => p.status === 'active')) assert.ok(!('role' in player));
  const json = JSON.stringify(p);
  for (const word of ['SECRET-EVENT', 'SECRET TITLE', 'SECRET MURDER', 'DO NOT RETURN', 'pendingMurder', 'ballots']) assert.ok(!json.includes(word), word);
  act(s, { type: 'advance' });
  assert.equal(project(s).players.find(p => p.id === target.id).status, 'active');
  while (!s.breakfast.complete) act(s, { type: 'advance' });
  assert.equal(project(s).players.find(p => p.id === target.id).status, 'murdered');
  assert.equal(project(s).players.find(p => p.id === target.id).role, 'faithful');
  assert.ok(project(s).players.filter(p => p.status === 'active').every(p => !Object.hasOwn(p, 'role')));
  assert.equal(project(s).players.find(p => p.id === target.id).portraitState, 'removed');
  reach(s, 'debate');
  assert.equal(project(s).players.find(p => p.id === target.id).portraitState, 'crossed');
  assert.equal(s.players.find(p => p.id === target.id).status, 'murdered');
  reach(s, 'votes');
  assert.ok(!s.roundTable.seated.includes(target.id));
  assert.ok(s.ballots.every(v => v.voterId !== target.id && v.targetId !== target.id));
});

test('existing murdered players are publicly Faithful without exposing final banishments or pending victims', () => {
  const s = season(); reach(s, 'selection');
  const victim = s.players.find(p => p.role === 'faithful');
  const banished = s.players.find(p => p.role === 'traitor');
  const pending = s.players.find(p => p.role === 'faithful' && p.id !== victim.id);
  victim.status = 'murdered'; victim.portraitState = 'crossed';
  banished.status = 'banished'; banished.roleRevealed = false;
  s.pendingMurder = { targetId: pending.id, method: 'letter' };
  s.status = 'paused';
  for (const legacyFlag of [false, undefined]) {
    if (legacyFlag === undefined) delete victim.roleRevealed;
    else victim.roleRevealed = legacyFlag;
    const saved = JSON.stringify(s);
    const view = project(s);
    assert.equal(view.players.find(p => p.id === victim.id).role, 'faithful');
    assert.ok(!Object.hasOwn(view.players.find(p => p.id === banished.id), 'role'));
    assert.ok(view.players.filter(p => p.status === 'active').every(p => !Object.hasOwn(p, 'role')));
    assert.equal(view.players.find(p => p.id === pending.id).status, 'active');
    assert.equal(JSON.stringify(s), saved, 'Reading an existing save must not mutate it');
  }
  act(s, { type: 'resume' });
  assert.equal(victim.roleRevealed, true, 'A normal mutation persists the new public revelation flag');
  assert.equal(banished.roleRevealed, false);
});

test('spectator mode includes roles and private scenes', () => {
  const s = season({ mode: 'spectator' });
  reach(s, 'selection');
  const view = project(s);
  assert.equal(view.players.filter(p => p.role === 'traitor').length, 3);
  assert.ok(view.events.some(e => e.kind === 'private'));
});

test('pause preserves phase and no game progress happens until resume', () => {
  const s = season(); reach(s, 'mission');
  const before = JSON.stringify(project(s));
  act(s, { type: 'pause' });
  assert.equal(s.phase, 'mission');
  assert.throws(() => act(s, { type: 'advance' }), /Resume/);
  act(s, { type: 'resume' });
  assert.equal(JSON.stringify(project(s)), before);
});

test('four-round shield mission awards its £13k objective once and respects cap', () => {
  const s = season({ prizeCap: 13000, schedule: [{ day: 1, title: 'Shields of Deception', kind: 'shields', reward: 13000, shields: 2 }] });
  reach(s, 'mission');
  assert.equal(s.mission.rounds, 4);
  for (let i = 0; i < 4; i++) act(s, { type: 'advance' });
  assert.equal(s.mission.complete, true);
  assert.ok(s.pot === 0 || s.pot === 13000);
  assert.ok(s.players.filter(p => p.shieldUntil === 1).length <= 2);
  assert.ok(s.mission.result.shields.every(id => s.missionPrivate.personalProgress[id] >= s.missionPrivate.personalGoal));
  assert.equal(s.events.filter(e => /^Bell \d/.test(e.title)).length, 4);
  const pot = s.pot;
  act(s, { type: 'advance' });
  assert.equal(s.pot, pot);
  assert.deepEqual(s.completedMissionDays, [1]);
});

test('votes reveal individually, with reasons, before a public banishment', () => {
  const s = season(); reach(s, 'votes');
  assert.equal(project(s).roundTable.revealedVotes.length, 0);
  assert.ok(!JSON.stringify(project(s)).includes('ballots'));
  const n = s.roundTable.totalVotes;
  for (let i = 1; i <= n; i++) {
    act(s, { type: 'advance' });
    assert.equal(s.roundTable.revealedVotes.length, i);
    assert.equal(s.phase, 'votes');
  }
  assert.ok(s.roundTable.revealedVotes.every(v => v.reason && v.voterId !== v.targetId));
  act(s, { type: 'advance' });
  assert.equal(s.phase, 'banishment');
  const banished = project(s).players.find(p => p.status === 'banished');
  assert.ok(['traitor', 'faithful'].includes(banished.role));
  assert.equal(banished.portraitState, 'crossed');
});

test('shields prevent night murder, but never prevent banishment', () => {
  const s = season({ recruitment: false }); reach(s, 'midnight');
  for (const p of s.players.filter(p => p.status === 'active')) p.shieldUntil = s.day;
  s.pendingMurder = null;
  act(s, { type: 'advance' });
  assert.equal(s.pendingMurder, null);
  const b = season(); reach(b, 'votes');
  for (const p of b.players) p.shieldUntil = 99;
  while (b.phase === 'votes') act(b, { type: 'advance' });
  assert.equal(b.players.filter(p => p.status === 'banished').length, 1);
});

test('recruitment and last-Traitor ultimatum replace the regular murder', () => {
  const s = season({ recruitment: true }); reach(s, 'midnight');
  const active = s.players.filter(p => p.status === 'active');
  for (const p of active) p.role = 'faithful';
  active[0].role = 'traitor';
  s.lastBanishedTraitor = false; // A single starting/surviving Traitor still gets the ultimatum.
  const initial = s.privateEvents.length;
  act(s, { type: 'advance' });
  const events = s.privateEvents.slice(initial);
  assert.equal(events.length, 1);
  assert.equal(events[0].title, 'The face-to-face ultimatum');
  assert.ok(s.players.filter(p => p.role === 'traitor' && p.status === 'active').length <= 2);
  if (s.pendingMurder) assert.equal(s.players.find(p => p.id === s.pendingMurder.targetId).role, 'faithful');
});

test('workshop outcomes depend on actual construction and damage, with no private progress in projection', () => {
  const s = season({ schedule: [{ day: 1, title: 'Workshop', kind: 'shields', reward: 13000, shields: 2 }] });
  reach(s, 'mission');
  for (let i = 0; i < 3; i++) {
    act(s, { type: 'advance' });
    assert.equal(s.pot, 0, 'The single objective is settled only after round four');
  }
  assert.ok(s.missionPrivate.sabotage.every(x => x.damage >= 1 && x.damage <= 3 && x.round >= 1 && x.round <= 3));
  // A valid unresolved construction state: nobody has finished and there are no Traitors to work on the special statue.
  for (const p of s.players) { p.role = 'faithful'; s.missionPrivate.personalProgress[p.id] = 0; }
  s.missionPrivate.specialProgress = 0;
  act(s, { type: 'advance' });
  assert.equal(s.mission.specialComplete, false);
  assert.equal(s.mission.result.earned, 0);
  assert.equal(s.mission.result.shields.length, 0, 'Unfinished statues cannot win protection');
  const publicJson = JSON.stringify(project(s));
  for (const field of ['personalProgress', 'specialProgress', 'sabotage', 'specialGoal']) assert.ok(!publicJson.includes(field));

  const completed = season({ schedule: [{ day: 1, kind: 'shields', reward: 13000, shields: 2 }] });
  reach(completed, 'mission');
  for (let i = 0; i < 3; i++) act(completed, { type: 'advance' });
  // Already-completed special construction remains complete; no extra prizes per round.
  completed.missionPrivate.specialProgress = 10;
  act(completed, { type: 'advance' });
  assert.equal(completed.pot, 13000);
  assert.equal(completed.mission.specialComplete, true);
});

test('special murder methods defer past protected nights and each happens at most once', () => {
  const s = season({ recruitment: false, plainSightDay: 2, faceToFaceDay: 2, finaleAt: 3 }, 16);
  reach(s, 'midnight', 2);
  for (const p of s.players.filter(p => p.status === 'active' && p.role === 'faithful')) p.shieldUntil = 2;
  act(s, { type: 'advance' });
  assert.equal(s.pendingMurder, null);
  assert.deepEqual(s.usedMurderMethods, []);
  // Preserve an eligible hidden team above endgame so the deferred scene can be tested independently of random banishments.
  reach(s, 'midnight', 3);
  const active = s.players.filter(p => p.status === 'active');
  active[0].role = 'traitor';
  for (const p of active.slice(1)) { p.role = 'faithful'; p.shieldUntil = 0; }
  act(s, { type: 'advance' });
  assert.equal(s.pendingMurder.method, 'plain sight');
  assert.equal(s.players.find(p => p.id === s.pendingMurder.targetId).role, 'faithful');
  assert.deepEqual(s.usedMurderMethods, ['plain sight']);
  reach(s, 'midnight', 4);
  const next = s.players.filter(p => p.status === 'active');
  next[0].role = 'traitor';
  for (const p of next.slice(1)) { p.role = 'faithful'; p.shieldUntil = 0; }
  act(s, { type: 'advance' });
  assert.equal(s.pendingMurder.method, 'face to face');
  assert.equal(s.players.find(p => p.id === s.pendingMurder.targetId).role, 'faithful');
  assert.deepEqual(s.usedMurderMethods, ['plain sight', 'face to face']);
});

test('dagger is delayed and spent on a single weighted vote', () => {
  const s = season({ daggerDay: 2 }); reach(s, 'votes', 1);
  assert.ok(s.ballots.every(v => v.weight === 1));
  reach(s, 'votes', 2);
  assert.equal(s.ballots.filter(v => v.weight === 2).length, 1);
  while (s.phase === 'votes') act(s, { type: 'advance' });
  assert.ok(s.players.every(p => !p.dagger));
  assert.equal(s.daggerAwarded, true);
  reach(s, 'votes', 3);
  assert.ok(s.ballots.every(v => v.weight === 1), 'A consumed dagger is never awarded again');
});

test('dagger is awarded at most once across every later mission and fire-pit vote', () => {
  const s = season({ daggerDay: 2, recruitment: false, shieldQuantity: 0 }, 16);
  let steps = 0;
  while (s.status !== 'finished') {
    assert.ok(++steps < 2000);
    act(s, { type: 'advance' });
    if (s.day > 2 && s.phase === 'votes') assert.ok(s.ballots.every(v => v.weight === 1));
  }
  assert.equal(s.events.filter(e => /wins the dagger/i.test(e.text)).length, 1);
  assert.equal(s.daggerAwarded, true);
  assert.ok(!('daggerAwarded' in project(s)), 'The persistence marker is internal');
});

test('legacy saves infer an already-awarded dagger from current possession, history, result, or completed eligible missions', () => {
  const base = season({ daggerDay: 2, recruitment: false, shieldQuantity: 0 }, 16);
  reach(base, 'mission', 2);
  while (!base.mission.complete) act(base, { type: 'advance' });
  for (const evidence of ['holder', 'event', 'result', 'completed']) {
    const s = structuredClone(base);
    delete s.daggerAwarded;
    if (evidence !== 'holder') for (const p of s.players) p.dagger = false;
    if (evidence !== 'event') s.events = [];
    if (evidence !== 'result') s.mission.result.dagger = null;
    if (evidence !== 'completed') s.completedMissionDays = [1];
    act(s, { type: 'pause' });
    assert.equal(s.daggerAwarded, true, `Legacy evidence: ${evidence}`);
    act(s, { type: 'resume' });
    reach(s, 'mission', 3);
    while (!s.mission.complete) act(s, { type: 'advance' });
    assert.equal(s.mission.result.dagger, null, `No replacement from ${evidence} save`);
  }
  const missingFlag = structuredClone(base);
  delete missingFlag.daggerAwarded;
  act(missingFlag, { type: 'pause' });
  assert.equal(missingFlag.daggerAwarded, true);
});

test('custom narration cannot consume a modern seasons one-time dagger', () => {
  const s = season({ daggerDay: 2, narration: {
    arrival: 'The gates open. Someone wins the dagger in a story, but no award is made.',
    breakfast: 'A rumour says the dagger makes this vote count twice. It is only narration.'
  } }, 16);
  reach(s, 'votes', 1);
  assert.equal(s.daggerAwarded, false);
  assert.ok(s.ballots.every(v => v.weight === 1));
  reach(s, 'votes', 2);
  assert.equal(s.daggerAwarded, true);
  assert.equal(s.ballots.filter(v => v.weight === 2).length, 1);
  assert.equal(s.events.filter(e => e.kind === 'money' && /wins the dagger/.test(e.text)).length, 1);
});

test('the host drops only the first murdered portrait, then picks it up on the next advance after reload', () => {
  const s = season({ recruitment: false, shieldQuantity: 0 }, 12);
  reach(s, 'night', 1);
  const target = s.players.find(p => p.status === 'active' && p.role === 'faithful');
  s.pendingMurder = { targetId: target.id, method: 'letter' };
  act(s, { type: 'advance' });
  while (s.breakfast.arrived.length < s.breakfast.order.length) act(s, { type: 'advance' });
  assert.equal(target.status, 'active', 'The target remains hidden until all survivors arrive');
  assert.ok(!Object.hasOwn(project(s).players.find(p => p.id === target.id), 'role'));
  act(s, { type: 'advance' });
  assert.equal(target.status, 'murdered');
  assert.equal(target.portraitState, 'removed');
  assert.equal(target.roleRevealed, true);
  assert.equal(project(s).players.find(p => p.id === target.id).role, 'faithful');
  assert.match(s.scene.text, /was Faithful/);
  assert.equal(s.pendingMurder, null, 'The murder is now public');
  assert.equal(s.breakfast.complete, false);
  assert.equal(s.breakfast.firstPortrait.stage, 'dropped');
  assert.match(s.scene.title, /first murdered portrait falls/);
  assert.match(s.scene.text, /drops it onto the floor/);
  assert.ok(!('firstMurderPortraitHandled' in project(s)));
  assert.ok(!('breakfast' in project(s)));
  const loaded = JSON.parse(JSON.stringify(s));
  act(loaded, { type: 'pause' });
  act(loaded, { type: 'resume' });
  act(loaded, { type: 'advance' });
  assert.equal(loaded.breakfast.complete, true);
  assert.equal(loaded.breakfast.firstPortrait.stage, 'picked-up');
  assert.match(loaded.scene.title, /picks up the portrait/);
  assert.match(loaded.scene.text, /draws a black X/);
  assert.equal(loaded.players.find(p => p.id === target.id).portraitState, 'removed');
  assert.equal(project(loaded).players.find(p => p.id === target.id).role, 'faithful');
  reach(loaded, 'votes', 2);
  assert.equal(loaded.players.find(p => p.id === target.id).portraitState, 'crossed');
  assert.ok(!loaded.roundTable.seated.includes(target.id));
  reach(loaded, 'night', 2);
  const second = loaded.players.find(p => p.status === 'active' && p.role === 'faithful');
  loaded.pendingMurder = { targetId: second.id, method: 'letter' };
  // An old save without the new flag already has a murdered player: do not replay the first ceremony.
  delete loaded.firstMurderPortraitHandled;
  act(loaded, { type: 'advance' });
  while (loaded.breakfast.arrived.length < loaded.breakfast.order.length) act(loaded, { type: 'advance' });
  act(loaded, { type: 'advance' });
  assert.equal(loaded.breakfast.complete, true);
  assert.equal(loaded.players.find(p => p.id === second.id).status, 'murdered');
  assert.equal(project(loaded).players.find(p => p.id === second.id).role, 'faithful');
  assert.match(loaded.scene.text, /was Faithful/);
  assert.equal(loaded.breakfast.firstPortrait, undefined);
  const projectedEvents = project(loaded).events;
  assert.equal(projectedEvents.filter(e => /first murdered portrait falls/.test(e.title)).length, 1);
  assert.equal(projectedEvents.filter(e => /picks up the portrait/.test(e.title)).length, 1);
  const dropIndex = projectedEvents.findIndex(e => /first murdered portrait falls/.test(e.title));
  assert.match(projectedEvents[dropIndex + 1].title, /picks up the portrait/);
});

test('dagger and special murders can be disabled explicitly with day zero', () => {
  const s = season({ daggerDay: 0, plainSightDay: 0, faceToFaceDay: 0, recruitment: false });
  reach(s, 'night', 2);
  assert.ok(s.players.every(p => !p.dagger));
  assert.ok(s.ballots.every(v => v.weight === 1));
  assert.deepEqual(s.usedMurderMethods, []);
  if (s.pendingMurder) assert.equal(s.pendingMurder.method, 'letter');
});

test('one final murder is before final-day breakfast; existing shields protect and recruitment is closed', () => {
  const s = season({ recruitment: true, finaleAt: 5 }, 8);
  reach(s, 'midnight');
  const active = s.players.filter(p => p.status === 'active');
  // Six enter the final night: a murder can bring five to the final breakfast.
  active.at(-1).status = 'banished'; active.at(-1).roleRevealed = true;
  const six = s.players.filter(p => p.status === 'active');
  six.forEach((p, i) => { p.role = i ? 'faithful' : 'traitor'; p.shieldUntil = 0; });
  six[1].shieldUntil = s.day + 2;
  s.lastBanishedTraitor = true;
  const beforePrivate = s.privateEvents.length;
  act(s, { type: 'advance' });
  assert.ok(s.pendingMurder, 'Final murder is permitted');
  assert.notEqual(s.pendingMurder.targetId, six[1].id, 'The existing shield still protects tonight');
  assert.equal(six[1].shieldUntil, s.day + 2, 'Shield clears at breakfast, not prematurely at night');
  assert.equal(s.players.filter(p => p.status === 'active' && p.role === 'traitor').length, 1);
  assert.ok(s.privateEvents.slice(beforePrivate).every(e => !/recruit|ultimatum/i.test(e.title)));
  act(s, { type: 'advance' });
  assert.equal(project(s).finalDay, false, 'Final-day announcement cannot expose a pending murder before the ceremony');
  while (!s.breakfast.complete) act(s, { type: 'advance' });
  assert.equal(project(s).finalDay, true);
  assert.equal(s.players.filter(p => p.status === 'active').length, 5);
  assert.ok(s.players.every(p => p.shieldUntil === 0));
});

test('final-day mission awards no shields and banishment conceals the role until outcome', () => {
  const s = finalMission();
  assert.equal(s.mission.shields, 0);
  assert.ok(s.players.every(p => p.shieldUntil === 0));
  while (!s.mission.complete) act(s, { type: 'advance' });
  assert.deepEqual(s.mission.result.shields, []);
  reach(s, 'votes');
  const previouslyBanished = new Set(s.players.filter(p => p.status === 'banished').map(p => p.id));
  reach(s, 'banishment');
  const out = s.players.find(p => p.status === 'banished' && !previouslyBanished.has(p.id));
  assert.equal(out.roleRevealed, false);
  assert.ok(!('role' in project(s).players.find(p => p.id === out.id)));
  assert.ok(!/I am (a Traitor|Faithful)/.test(s.scene.text));
  for (const id of previouslyBanished) assert.ok(project(s).players.find(p => p.id === id).role);
  const day = s.day;
  act(s, { type: 'advance' });
  assert.equal(s.phase, 'midnight');
  assert.match(s.scene.text, /leave the Round Table room/);
  act(s, { type: 'advance' });
  assert.equal(s.phase, 'firepit');
  assert.equal(s.day, day);
  assert.equal(s.pendingMurder, null);
  assert.match(s.scene.text, /table of gold coins/);
  assert.match(s.scene.text, /fire pit at the centre/);
});

test('satchel choices are committed privately and reveal individually with reasons', () => {
  const s = firepit();
  const n = s.endgame.totalChoices;
  act(s, { type: 'advance' });
  assert.equal(s.phase, 'endgameChoices');
  assert.equal(s.endgameChoices.length, n);
  assert.deepEqual(project(s).endgame.revealedChoices, []);
  const view = project(s);
  assert.ok(!('endgameChoices' in view));
  assert.ok(!('eventSequence' in view));
  assert.ok(view.events.every(e => !('sequence' in e)));
  act(s, { type: 'pause' });
  assert.throws(() => act(s, { type: 'advance' }), /Resume/);
  act(s, { type: 'resume' });
  for (let i = 1; i <= n; i++) {
    act(s, { type: 'advance' });
    assert.equal(project(s).endgame.revealedChoices.length, i);
    assert.ok(project(s).endgame.revealedChoices.at(-1).reason);
    assert.equal(s.phase, 'endgameChoices', 'All individual reveals finish before collective decision');
  }
});

test('unanimous green can finish above two and a surviving Traitor takes the pot', () => {
  const s = firepit();
  const survivors = s.players.filter(p => p.status === 'active');
  assert.ok(survivors.length > 2);
  survivors.forEach((p, i) => { p.role = i ? 'faithful' : 'traitor'; });
  act(s, { type: 'advance' });
  s.endgameChoices = s.endgameChoices.map(c => ({ ...c, choice: 'end', reason: 'I am ready to end.' }));
  for (let i = 0; i <= survivors.length; i++) act(s, { type: 'advance' });
  assert.equal(s.phase, 'finale');
  act(s, { type: 'advance' });
  assert.equal(s.status, 'finished');
  assert.equal(s.outcome.winner, 'traitors');
  assert.deepEqual(s.outcome.winners, [survivors[0].id]);
  assert.ok(project(s).players.every(p => p.role));
});

test('any red causes another seated banishment without role reveal and repeats the fire pit', () => {
  const s = firepit();
  const initialCount = s.players.filter(p => p.status === 'active').length;
  act(s, { type: 'advance' });
  s.endgameChoices = s.endgameChoices.map((c, i) => ({ ...c, choice: i === 0 ? 'banish' : 'end', reason: 'A public reason.' }));
  for (let i = 0; i <= initialCount; i++) act(s, { type: 'advance' });
  assert.equal(s.phase, 'votes');
  assert.equal(s.roundTable.totalVotes, initialCount);
  assert.equal(s.roundTable.revealedVotes.length, 0);
  reach(s, 'banishment');
  assert.equal(s.players.filter(p => p.status === 'active').length, initialCount - 1);
  assert.match(s.scene.text, /without revealing a role/);
  act(s, { type: 'advance' });
  if (initialCount - 1 === 2) assert.equal(s.phase, 'finale');
  else {
    assert.equal(s.phase, 'firepit');
    assert.equal(s.endgame.round, 2);
    assert.deepEqual(s.endgame.revealedChoices, []);
  }
});

test('last two automatically reveal with no additional satchels or night', () => {
  const s = firepit();
  while (s.players.filter(p => p.status === 'active').length > 2) {
    act(s, { type: 'advance' });
    s.endgameChoices = s.endgameChoices.map(c => ({ ...c, choice: 'banish' }));
    reach(s, 'banishment');
    act(s, { type: 'advance' });
    assert.ok(['firepit', 'finale'].includes(s.phase));
  }
  assert.equal(s.phase, 'finale');
  act(s, { type: 'advance' });
  assert.equal(s.status, 'finished');
  assert.equal(s.players.filter(p => p.status === 'active').length, 2);
});

test('full seasons terminate at unanimous end or last two with bounded pot and one mission per played day', () => {
  for (let run = 0; run < 24; run++) {
    const s = season({ mode: run % 2 ? 'mystery' : 'spectator', traitorCount: run % 3 + 1, recruitment: run % 2 === 0, shieldQuantity: run % 3, daggerDay: 3 }, 6 + run % 15);
    let steps = 0;
    while (s.status !== 'finished') {
      assert.ok(++steps < 2000, 'Engine must terminate');
      act(s, { type: 'advance' });
      assert.ok(s.pot >= 0 && s.pot <= s.config.prizeCap);
      if (s.pendingMurder) assert.equal(s.players.find(p => p.id === s.pendingMurder.targetId).role, 'faithful');
      assert.ok(s.players.filter(p => p.status === 'murdered').every(p => p.role === 'faithful' && p.roleRevealed));
      assert.equal(new Set(s.completedMissionDays).size, s.completedMissionDays.length);
    }
    const remaining = s.players.filter(p => p.status === 'active');
    assert.ok(remaining.length >= 2 && remaining.length < s.config.finaleAt);
    assert.equal(s.outcome.winner, remaining.some(p => p.role === 'traitor') ? 'traitors' : 'faithful');
    assert.ok(s.completedMissionDays.length === s.day || (remaining.length === 2 && s.completedMissionDays.length === s.day - 1));
    assert.ok(project(s).players.every(p => p.role));
    assert.throws(() => act(s, { type: 'advance' }), /finished/);
  }
});

test('constraints reject invalid setups and injected role fields are discarded', () => {
  assert.throws(() => season({ traitorCount: 6 }), /Traitors/);
  assert.throws(() => season({ shieldDuration: 9 }), /duration/);
  assert.throws(() => season({ daggerDay: 1 }), /dagger/);
  assert.throws(() => season({ schedule: [{ day: 1 }, { day: 1 }] }), /one mission/);
  assert.throws(() => season({ schedule: [null] }), /mission must be an object/);
  assert.throws(() => season({ arrivalVehicles: 'false' }), /enabled or disabled/);
  assert.throws(() => season({ recruitment: 'true' }), /enabled or disabled/);
  assert.throws(() => season({ narration: 'not templates' }), /Narration must be an object/);
  assert.throws(() => season({ narration: { arrival: '{secretRoles}' } }), /Narration/);
  assert.throws(() => createSeason({ players: roster(5) }), /6–30/);
  const players = roster(); players[0].role = 'traitor'; players[0].secret = 'injected';
  const s = createSeason({ players });
  assert.equal(s.players[0].role, null);
  assert.ok(!('secret' in s.players[0]));
});
