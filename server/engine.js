import { randomInt, randomUUID } from 'node:crypto';

export const DEFAULT_CONFIG = Object.freeze({
  mode: 'mystery', traitorCount: 3, prizeCap: 100000, arrivalVehicles: true,
  shieldQuantity: 1, shieldDuration: 1, daggerDay: 6, finaleAt: 5,
  recruitment: true, plainSightDay: 4, faceToFaceDay: 6,
  schedule: [], narration: {
    arrival: 'The gates open for {season}. Behind every welcome, a question waits.',
    breakfast: 'Day {day}. The breakfast room fills, one arrival at a time.',
    debate: 'Everyone takes a seat at the table. The host remains standing. Suspicion is not proof.',
    midnight: 'Midnight. The players return to their lodges. The house falls silent.'
  }
});

const pick = (items) => items.length ? items[randomInt(items.length)] : null;
const shuffle = (items) => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const alive = (s) => s.players.filter(p => p.status === 'active');
const traitors = (s) => alive(s).filter(p => p.role === 'traitor');
const faithful = (s) => alive(s).filter(p => p.role === 'faithful');
const money = (n) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(n);
const clone = (x) => structuredClone(x);
const text = (v, fallback, max = 160) => {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'string') throw new Error('Text fields must contain text.');
  if (v.length > max) throw new Error(`Text must be ${max} characters or fewer.`);
  return v.trim();
};
const integer = (v, fallback, min, max, label) => {
  v ??= fallback;
  if (!Number.isInteger(v) || v < min || v > max) throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return v;
};
const boolean = (v, fallback, label) => {
  if (v === undefined) return fallback;
  if (typeof v !== 'boolean') throw new Error(`${label} must be enabled or disabled.`);
  return v;
};
const optionalDay = (v, fallback, label) => {
  const day = integer(v, fallback, 0, 30, label);
  if (day === 1) throw new Error(`${label} must be 0 (disabled) or a day from 2 to 30.`);
  return day;
};

function validate(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Season setup must be an object.');
  if (!Array.isArray(input.players) || input.players.length < 6 || input.players.length > 30) throw new Error('A season needs 6–30 players.');
  const ids = new Set();
  const players = input.players.map((p, i) => {
    if (!p || typeof p !== 'object') throw new Error('Each player needs a name.');
    const id = typeof p.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(p.id) ? p.id : randomUUID();
    if (ids.has(id)) throw new Error('Player identifiers must be unique.');
    ids.add(id);
    const name = text(p.name, '', 60);
    if (!name) throw new Error(`Player ${i + 1} needs a name.`);
    const portrait = p.portrait || null;
    if (portrait !== null && (typeof portrait !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(portrait) || portrait.length > 1400000)) throw new Error('Portraits must be cropped JPEG, PNG or WebP images under 1 MB.');
    return { id, name, series: text(p.series, '', 120), bio: text(p.bio, '', 800), portrait, portraitState: 'hanging', status: 'active', role: null, roleRevealed: false, shieldUntil: 0, dagger: false };
  });
  const c = input.config ?? {};
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error('Rules must be an object.');
  const mode = c.mode ?? DEFAULT_CONFIG.mode;
  if (!['mystery', 'spectator'].includes(mode)) throw new Error('Choose mystery or spectator mode.');
  const maxTraitors = Math.min(5, Math.floor((players.length - 1) / 2));
  const config = {
    mode, traitorCount: integer(c.traitorCount, Math.min(3, maxTraitors), 1, maxTraitors, 'Starting Traitors'),
    prizeCap: integer(c.prizeCap, 100000, 0, 10000000, 'Prize cap'),
    arrivalVehicles: boolean(c.arrivalVehicles, true, 'Arrival vehicles'),
    shieldQuantity: integer(c.shieldQuantity, 1, 0, Math.min(10, players.length - 1), 'Shield quantity'),
    shieldDuration: integer(c.shieldDuration, 1, 1, 3, 'Shield duration'),
    daggerDay: optionalDay(c.daggerDay, 6, 'First dagger day'),
    finaleAt: integer(c.finaleAt, 5, 3, Math.min(6, players.length - 1), 'Endgame threshold'),
    recruitment: boolean(c.recruitment, true, 'Recruitment'),
    plainSightDay: optionalDay(c.plainSightDay, 4, 'Plain-sight murder day'),
    faceToFaceDay: optionalDay(c.faceToFaceDay, 6, 'Face-to-face murder day'),
    schedule: [], narration: {}
  };
  if (!Array.isArray(c.schedule ?? []) || (c.schedule?.length ?? 0) > 30) throw new Error('Schedule supports up to 30 days.');
  const days = new Set();
  for (const m of c.schedule ?? []) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('Each scheduled mission must be an object.');
    const day = integer(m.day, 1, 1, 30, 'Mission day');
    if (days.has(day)) throw new Error('Exactly one mission may be scheduled for each day.');
    days.add(day);
    const kind = m.kind ?? 'standard';
    if (!['standard', 'shields'].includes(kind)) throw new Error('Choose a standard or shield-building mission.');
    config.schedule.push({ day, title: text(m.title, kind === 'shields' ? 'Shields of Deception' : 'The Hidden Fortune', 100) || 'The Hidden Fortune', kind,
      reward: integer(m.reward, kind === 'shields' ? 13000 : 10000, 0, 10000000, 'Mission reward'),
      shields: integer(m.shields, config.shieldQuantity, 0, Math.min(10, players.length - 1), 'Mission shields') });
  }
  config.schedule.sort((a, b) => a.day - b.day);
  if (c.narration !== undefined && (!c.narration || typeof c.narration !== 'object' || Array.isArray(c.narration))) throw new Error('Narration must be an object of scene templates.');
  for (const key of ['arrival', 'breakfast', 'debate', 'midnight']) {
    config.narration[key] = text(c.narration?.[key], DEFAULT_CONFIG.narration[key], 1200);
    const tokens = config.narration[key].match(/\{[^}]*\}/g) ?? [];
    if (tokens.some(t => !['{day}', '{season}', '{pot}'].includes(t))) throw new Error('Narration supports only {day}, {season} and {pot}.');
  }
  return { name: text(input.name, 'A Season of Secrets', 100) || 'A Season of Secrets', players, config };
}

export function createSeason(input) {
  const setup = validate(input);
  return { id: randomUUID(), revision: 0, ...setup, status: 'draft', phase: 'setup', day: 0, pot: 0,
    events: [], privateEvents: [], scene: { title: 'Your season, your rules', text: 'Finish the roster and rules, then open the gates. No roles have been assigned.' },
    mission: null, roundTable: null, outcome: null, completedMissionDays: [], pendingMurder: null, lastBanishedTraitor: false, breakfast: null, usedMurderMethods: [],
    finalDay: false, endgameStarted: false, endgame: null, endgameChoices: null, eventSequence: 0,
    daggerAwarded: false, firstMurderPortraitHandled: false };
}

export function updateSetup(s, input) {
  if (s.status !== 'draft') throw new Error('Roles and rules are locked once the season starts. Create a new season to change them.');
  Object.assign(s, validate(input));
  return s;
}

function narrate(s, key) {
  return s.config.narration[key].replace(/\{(day|season|pot)\}/g, (_, k) => ({ day: s.day, season: s.name, pot: money(s.pot) })[k]);
}
function event(s, title, message, kind = 'story', secret = false) {
  const e = { id: randomUUID(), day: s.day, phase: s.phase, title, text: message, kind, sequence: s.eventSequence = (s.eventSequence ?? 0) + 1 };
  (secret ? s.privateEvents : s.events).push(e);
  if (!secret) s.scene = { title, text: message };
  return e;
}
function clearShields(s) {
  for (const player of s.players) player.shieldUntil = 0;
}
function startFinale(s) {
  s.phase = 'finale';
  event(s, 'The last two', 'Two players remain. There will be no more votes or murders. Both must reveal their roles.', 'finale');
}
function declareFinalDay(s) {
  s.finalDay = true;
  clearShields(s);
  event(s, 'The final day', `${s.scene.text}\n\nThe final day has begun. Every shield is removed and no more shields can be won. There will be no further recruitment or murders. After today’s mission and Round Table, the surviving players will decide whether to end the game.`, 'finale');
}
function beginBreakfast(s) {
  s.phase = 'breakfast';
  s.mission = null;
  s.roundTable = null;
  const order = shuffle(alive(s).filter(p => p.id !== s.pendingMurder?.targetId).map(p => p.id));
  s.breakfast = { order, arrived: [], complete: false };
  // A pending murder must not announce the final-day threshold before its public reveal.
  if (!s.pendingMurder && alive(s).length <= s.config.finaleAt) {
    s.finalDay = true;
    clearShields(s);
  }
  event(s, 'The breakfast room', narrate(s, 'breakfast'));
}
function advanceBreakfast(s) {
  const b = s.breakfast;
  if (b.arrived.length < b.order.length) {
    const group = b.order.slice(b.arrived.length, b.arrived.length + 3);
    b.arrived.push(...group);
    event(s, 'Another arrival', `${group.map(id => s.players.find(p => p.id === id).name).join(', ')} ${group.length === 1 ? 'enters' : 'enter'} the breakfast room and ${group.length === 1 ? 'takes a seat' : 'take their seats'}.`);
    return;
  }
  if (b.firstPortrait?.stage === 'dropped') {
    const p = s.players.find(p => p.id === b.firstPortrait.targetId);
    b.firstPortrait.stage = 'picked-up';
    b.complete = true;
    event(s, 'The host picks up the portrait', `The host bends down and picks up ${p.name}’s portrait, draws a black X across it, then carries it away. The portrait will return to the wall before the Round Table; ${p.name} remains murdered and cannot vote.`, 'portrait');
    if (alive(s).length <= s.config.finaleAt) declareFinalDay(s);
    return;
  }
  if (!b.complete) {
    if (s.pendingMurder) {
      const p = s.players.find(p => p.id === s.pendingMurder.targetId);
      p.status = 'murdered'; p.roleRevealed = true; p.dagger = false; p.portraitState = 'removed';
      s.pendingMurder = null;
      if (!s.firstMurderPortraitHandled) {
        s.firstMurderPortraitHandled = true;
        b.firstPortrait = { targetId: p.id, stage: 'dropped' };
        event(s, 'The first murdered portrait falls', `All surviving players are seated. ${p.name} was murdered and will not be joining them. The host confirms that ${p.name} was Faithful; only Faithful players can be murdered. The host takes the first murdered player’s portrait down from the wall and drops it onto the floor. The room falls silent.`, 'murder');
        return;
      }
      event(s, 'The missing portrait', `All surviving players are seated. ${p.name} will not be joining them. The host crosses the portrait, then removes it from the wall. ${p.name} was murdered and was Faithful; only Faithful players can be murdered.`, 'murder');
    } else event(s, 'Every chair is filled', 'All surviving players have arrived. No portrait is removed. The host does not explain what happened overnight.', 'breakfast');
    b.complete = true;
    if (alive(s).length <= s.config.finaleAt) declareFinalDay(s);
    return;
  }
  if (alive(s).length <= 2) { startFinale(s); return; }
  beginMission(s);
}
function beginMission(s) {
  if (s.completedMissionDays.includes(s.day)) throw new Error('Today’s mission has already taken place.');
  const scheduled = s.config.schedule.find(m => m.day === s.day);
  const m = scheduled ?? { day: s.day, title: ['The Bell Tower', 'The Locked Garden', 'A River of Gold', 'The Hidden Fortune'][(s.day - 1) % 4], kind: 'standard', reward: 10000, shields: s.config.shieldQuantity };
  s.phase = 'mission';
  s.mission = { title: m.title, kind: m.kind, round: 0, rounds: m.kind === 'shields' ? 4 : 3, reward: m.reward, shields: s.finalDay ? 0 : m.shields, complete: false, result: null };
  s.missionPrivate = { successes: 0, sabotage: [],
    personalProgress: Object.fromEntries(alive(s).map(p => [p.id, 0])),
    personalGoal: 10, specialProgress: 0, specialGoal: 10 };
  event(s, m.title, m.kind === 'shields'
    ? `One mission, four rounds. Players build shield statues from their troughs. At every bell, everyone wears a blindfold for one minute. A special shield beside the host is worth a single ${money(m.reward)} prize. ${s.finalDay ? 'On the final day, statues earn money but cannot award murder protection.' : 'Completed personal statues award protection, subject to the configured shield limit.'}`
    : `Today's only mission has three stages and up to ${money(m.reward)} available. ${s.mission.shields} shield${s.mission.shields === 1 ? '' : 's'} can be won.${s.finalDay ? ' Shields are unavailable on the final day.' : ''} The outcome is simulated.`, 'mission');
}
function advanceMission(s) {
  const m = s.mission;
  if (m.complete) {
    s.phase = 'debate';
    const returning = s.players.filter(p => p.portraitState === 'removed');
    for (const p of returning) p.portraitState = 'crossed';
    if (returning.length) event(s, 'The crossed portrait returns', `Before the Round Table, ${returning.map(p => p.name).join(', ')}${returning.length === 1 ? '’s portrait returns' : '’s portraits return'} to the wall with a black X. The murdered players remain eliminated and will not take a seat or vote.`, 'portrait');
    event(s, 'The Round Table', narrate(s, 'debate'), 'debate');
    return;
  }
  m.round++;
  const stageSucceeded = randomInt(100) < 72;
  if (stageSucceeded) s.missionPrivate.successes++;
  if (m.kind === 'shields') {
    for (const p of alive(s)) s.missionPrivate.personalProgress[p.id] += randomInt(2, 5);
    event(s, `Bell ${m.round} of four`, 'The bell rings once. Every player puts on a blindfold. One minute passes; construction then resumes. The players inspect their statues for damage.', 'mission');
    for (const saboteur of traitors(s)) {
      if (randomInt(100) < 55) {
        const constructed = randomInt(2, 5);
        s.missionPrivate.specialProgress += constructed;
        event(s, 'Behind the blindfolds', `${saboteur.name} spends the minute constructing the special statue. Its hidden progress is now ${s.missionPrivate.specialProgress}/${s.missionPrivate.specialGoal}.`, 'private', true);
      } else {
        const target = pick(alive(s));
        const damage = randomInt(1, 4);
        s.missionPrivate.personalProgress[target.id] = Math.max(0, s.missionPrivate.personalProgress[target.id] - damage);
        s.missionPrivate.sabotage.push({ round: m.round, saboteur: saboteur.id, target: target.id, damage });
        event(s, 'Behind the blindfolds', `${saboteur.name} quietly removes ${damage} construction piece${damage === 1 ? '' : 's'} from ${target.name === saboteur.name ? 'their own' : `${target.name}’s`} statue. The damage reduces its completion progress.`, 'private', true);
      }
    }
  } else event(s, `Stage ${m.round} of ${m.rounds}`, stageSucceeded ? 'The team completes the stage before the bell.' : 'The bell ends another stage. Some opportunities have been lost.', 'mission');
  if (m.round !== m.rounds) return;
  let earned;
  if (m.kind === 'shields') {
    // Team objective is a single award, never one award per round.
    const complete = s.missionPrivate.specialProgress >= s.missionPrivate.specialGoal;
    earned = complete ? m.reward : 0;
    m.specialComplete = complete;
  } else earned = Math.floor(m.reward * s.missionPrivate.successes / m.rounds);
  earned = Math.min(earned, Math.max(0, s.config.prizeCap - s.pot));
  s.pot += earned;
  const eligible = m.kind === 'shields' ? alive(s).filter(p => s.missionPrivate.personalProgress[p.id] >= s.missionPrivate.personalGoal) : alive(s);
  const winners = shuffle(eligible).slice(0, Math.min(m.shields, eligible.length));
  for (const p of winners) p.shieldUntil = s.day + s.config.shieldDuration - 1;
  let dagger = null;
  if (s.config.daggerDay > 0 && s.day >= s.config.daggerDay && !s.daggerAwarded) {
    dagger = pick(alive(s)); dagger.dagger = true;
    s.daggerAwarded = true;
  }
  m.complete = true;
  m.result = { earned, shields: winners.map(p => p.id), dagger: dagger?.id ?? null };
  s.completedMissionDays.push(s.day);
  event(s, 'The mission result', `${money(earned)} is banked. The pot stands at ${money(s.pot)}. ${winners.length ? `${winners.map(p => p.name).join(', ')} ${winners.length === 1 ? 'wins a shield' : 'win shields'} through Night ${s.day + s.config.shieldDuration - 1}.` : 'No shields were awarded.'}${dagger ? ` ${dagger.name} wins the dagger: one extra vote at this evening’s table.` : ''}`, 'money');
}
const reasons = [
  'Your explanation of yesterday’s conversations did not convince me.',
  'You were very quick to redirect the discussion when your name came up.',
  'I am voting on the pattern of public votes, not on certainty.',
  'I have heard different versions of the same conversation.',
  'Your reaction at breakfast left me with questions.',
  'This is the strongest suspicion I have, even though I could be wrong.'
];
function startVotes(s) {
  const seated = shuffle(alive(s));
  const focus = pick(seated);
  s.ballots = seated.map(voter => {
    const targets = seated.filter(p => p.id !== voter.id);
    // Faithful bots have no access to role information when selecting a target.
    const publicTarget = focus.id !== voter.id && randomInt(100) < 45 ? focus : pick(targets);
    const target = voter.role === 'traitor' && randomInt(100) < 70 ? (pick(targets.filter(p => p.role === 'faithful')) ?? publicTarget) : publicTarget;
    return { voterId: voter.id, targetId: target.id, reason: pick(reasons), weight: voter.dagger ? 2 : 1 };
  });
  s.roundTable = { seated: seated.map(p => p.id), revealedVotes: [], totalVotes: seated.length };
  s.phase = 'votes';
  event(s, 'Votes are locked', `${seated.length} players remain seated. The host stands. Each player will reveal their slate and explain their vote, one at a time.`, 'vote');
}
function advanceVotes(s) {
  const index = s.roundTable.revealedVotes.length;
  if (index < s.ballots.length) {
    const vote = clone(s.ballots[index]);
    s.roundTable.revealedVotes.push(vote);
    const voter = s.players.find(p => p.id === vote.voterId);
    const target = s.players.find(p => p.id === vote.targetId);
    event(s, `${voter.name} reveals a vote`, `Still seated, ${voter.name} turns the slate: ${target.name}. “${vote.reason}”${vote.weight === 2 ? ' The dagger makes this vote count twice.' : ''}`, 'vote');
    return;
  }
  const counts = new Map();
  for (const v of s.ballots) counts.set(v.targetId, (counts.get(v.targetId) ?? 0) + v.weight);
  const max = Math.max(...counts.values());
  const tied = [...counts].filter(([, n]) => n === max).map(([id]) => id);
  const id = pick(tied);
  const p = s.players.find(p => p.id === id);
  p.status = 'banished'; p.dagger = false; p.portraitState = 'crossed';
  p.roleRevealed = !s.finalDay;
  s.lastBanishedTraitor = p.role === 'traitor';
  for (const player of alive(s)) player.dagger = false;
  s.phase = 'banishment';
  event(s, `${p.name} is banished`, `${tied.length > 1 ? `The vote is tied at ${max}. A public random draw between ${tied.map(id => s.players.find(p => p.id === id).name).join(', ')} breaks the tie. ` : ''}${s.finalDay ? `${p.name} stands and leaves without revealing a role. On the final day, banished players keep their identity secret.` : `${p.name} stands for the reveal: “I am ${p.role === 'traitor' ? 'a Traitor' : 'Faithful'}.”`} The portrait stays on the wall with a black X.`, 'banishment');
}
function resolveNight(s) {
  const t = traitors(s), f = faithful(s);
  if (s.finalDay || s.endgameStarted || !t.length || !f.length) {
    event(s, 'A quiet night', 'The night passes behind closed doors. Tomorrow, the table will meet again.', 'night', true);
    return;
  }
  const finalNight = alive(s).length <= s.config.finaleAt + 1;
  if (!finalNight && s.config.recruitment && (s.lastBanishedTraitor || t.length === 1) && f.length) {
    const target = pick(f);
    if (t.length === 1) {
      const accepted = randomInt(100) < 75;
      if (accepted) target.role = 'traitor';
      else if (target.shieldUntil < s.day) s.pendingMurder = { targetId: target.id, method: 'ultimatum' };
      event(s, 'The face-to-face ultimatum', `${t[0].name} meets ${target.name}: join the Traitors or be murdered. ${target.name} ${accepted ? 'accepts and becomes a Traitor' : target.shieldUntil >= s.day ? 'refuses; their shield prevents murder' : 'refuses and receives a murder letter'}. There is no additional murder tonight.`, 'private', true);
    } else {
      const accepted = randomInt(100) < 70;
      if (accepted) target.role = 'traitor';
      event(s, 'A letter of recruitment', `${target.name} receives an invitation and ${accepted ? 'accepts, becoming a Traitor' : 'refuses'}. Recruitment replaces murder tonight.`, 'private', true);
    }
    return;
  }
  const targets = f.filter(p => p.shieldUntil < s.day);
  const target = pick(targets);
  if (!target) { event(s, 'No unprotected target', 'Every eligible Faithful is protected. No murder can take place.', 'private', true); return; }
  // Scheduled special murders defer until a real unprotected murder is possible.
  s.usedMurderMethods ??= [];
  const pendingMethods = [
    { method: 'plain sight', day: s.config.plainSightDay },
    { method: 'face to face', day: s.config.faceToFaceDay }
  ].filter(m => m.day > 0 && m.day <= s.day && !s.usedMurderMethods.includes(m.method)).sort((a, b) => a.day - b.day);
  const method = pendingMethods[0]?.method ?? 'letter';
  if (method !== 'letter') s.usedMurderMethods.push(method);
  s.pendingMurder = { targetId: target.id, method };
  event(s, method === 'letter' ? 'The murder letter' : method === 'plain sight' ? 'Murder in plain sight' : 'A face-to-face murder',
    method === 'letter' ? `${target.name} enters an isolated room. On a single chair lies an envelope: “By order of the Traitors, you have been murdered.” The public will learn at breakfast.`
      : method === 'plain sight' ? `${pick(t).name} completes a covert token exchange with ${target.name} in a public room. The murder is committed in plain sight; its consequence is revealed at breakfast.`
        : `${pick(t).name} meets ${target.name} in a private room and delivers the murder verdict face to face. The public will learn at breakfast.`, 'private', true);
}
function beginFirepit(s) {
  if (alive(s).length <= 2) { startFinale(s); return; }
  s.phase = 'firepit';
  s.endgameStarted = true;
  s.roundTable = null;
  s.endgame = { seated: shuffle(alive(s)).map(p => p.id), revealedChoices: [], totalChoices: alive(s).length, round: (s.endgame?.round ?? 0) + 1 };
  s.endgameChoices = null;
  event(s, 'The fire pit', 'The finalists return to the Round Table. A table of gold coins stands on the reveal spot, with a fire pit at the centre. Each player has a chest containing an “End Game” satchel that burns green and a “Banish Again” satchel that burns red. Everyone secretly hands one satchel to the host, who puts them into a bag. The host will draw and burn each chosen satchel individually, asking its owner for a reason. Any red means another banishment; only unanimous green ends the game.', 'finale');
}
function commitEndgameChoices(s) {
  s.endgameChoices = s.endgame.seated.map(id => {
    const p = s.players.find(p => p.id === id);
    // Faithful decide from uncertainty, without inspecting anyone's secret role.
    const end = randomInt(100) < (p.role === 'traitor' ? 80 : 45);
    return { playerId: id, choice: end ? 'end' : 'banish', reason: end
      ? pick(['I trust the people standing beside me and I am ready to end the game.', 'I have followed the public votes and I am prepared to take the risk.'])
      : pick(['I still have doubts, and I need one more banishment before I can end the game.', 'The last vote left unanswered questions. I cannot end the game yet.']) };
  });
  s.phase = 'endgameChoices';
  event(s, 'The satchels are chosen', 'Every choice is locked in secret. The host begins opening the selected satchels one at a time.', 'finale');
}
function advanceEndgameChoices(s) {
  const index = s.endgame.revealedChoices.length;
  if (index < s.endgameChoices.length) {
    const choice = clone(s.endgameChoices[index]);
    s.endgame.revealedChoices.push(choice);
    const p = s.players.find(p => p.id === choice.playerId);
    event(s, `${p.name}’s satchel`, `The host draws ${p.name}’s satchel from the bag and drops it into the fire. It burns ${choice.choice === 'end' ? 'green — End Game' : 'red — Banish Again'}. Asked for a reason, ${p.name} says: “${choice.reason}”`, 'finale');
    return;
  }
  if (s.endgame.revealedChoices.some(c => c.choice === 'banish')) {
    event(s, 'Banish again', 'At least one red satchel has been revealed. The game continues with another seated vote. The banished player will leave without revealing a role.', 'finale');
    startVotes(s);
  } else {
    s.phase = 'finale';
    event(s, 'Unanimous green', 'Every satchel is green. The remaining players have unanimously chosen to end the game. It is time to reveal their identities.', 'finale');
  }
}
function finish(s) {
  const survivors = alive(s);
  const ts = survivors.filter(p => p.role === 'traitor');
  const winners = ts.length ? ts : survivors;
  s.outcome = { winner: ts.length ? 'traitors' : 'faithful', winners: winners.map(p => p.id), pot: s.pot };
  s.status = 'finished'; s.phase = 'finished';
  event(s, 'The final reveal', `${survivors.map(p => `${p.name}: ${p.role === 'traitor' ? 'Traitor' : 'Faithful'}`).join('. ')}. ${winners.map(p => p.name).join(' and ')} ${winners.length === 1 ? 'takes' : 'share'} ${money(s.pot)}. ${ts.length ? 'A Traitor survived, so the Traitors take the pot.' : 'Only Faithful remain, so they share the pot.'}`, 'finale');
}

export function act(s, action = {}) {
  // Murdered roles are public, including older saves. Preserve prior public
  // banishments without revealing final-day banishments that explicitly stay secret.
  for (const p of s.players) {
    if (p.status === 'murdered') p.roleRevealed = true;
    else if (p.roleRevealed === undefined) p.roleRevealed = p.status === 'banished';
  }
  // Pre-0.1.2 saves have no durable award marker. Infer it once, then trust the
  // explicit boolean; authored narration must never consume a modern season's dagger.
  if (typeof s.daggerAwarded !== 'boolean') {
    s.daggerAwarded = Boolean(s.players.some(p => p.dagger) || s.mission?.result?.dagger
      || s.roundTable?.revealedVotes?.some(v => v.weight === 2) || s.ballots?.some(v => v.weight === 2)
      || s.events.some(e => (e.kind === 'money' && e.phase === 'mission' && /wins the dagger/i.test(e.text))
        || (e.kind === 'vote' && /dagger makes this vote count twice/i.test(e.text)))
      || (s.config.daggerDay > 0 && s.completedMissionDays.some(day => day >= s.config.daggerDay)));
  }
  // Existing murders must not replay the new first-portrait ceremony when loading an older season.
  s.firstMurderPortraitHandled = Boolean(s.firstMurderPortraitHandled || s.players.some(p => p.status === 'murdered'));
  if (action.type === 'pause') {
    if (s.status !== 'running') throw new Error('Only a running season can be paused.');
    s.status = 'paused'; return s;
  }
  if (action.type === 'resume') {
    if (s.status !== 'paused') throw new Error('This season is not paused.');
    s.status = 'running'; return s;
  }
  if (action.type !== 'advance') throw new Error('Unknown action.');
  if (s.status === 'paused') throw new Error('Resume the season before continuing.');
  if (s.status === 'finished') throw new Error('The season has finished.');
  if (s.status === 'draft') {
    const chosen = new Set(shuffle(s.players).slice(0, s.config.traitorCount).map(p => p.id));
    for (const p of s.players) p.role = chosen.has(p.id) ? 'traitor' : 'faithful';
    s.status = 'running'; s.day = 1; s.phase = 'arrival';
    event(s, 'The gates open', `${s.config.arrivalVehicles ? 'Black arrival vehicles carry the cast through the gates. ' : ''}${narrate(s, 'arrival')}`);
    return s;
  }
  switch (s.phase) {
    case 'arrival':
      s.phase = 'selection';
      event(s, 'The blindfold selection', `All ${s.players.length} players sit blindfolded. ${s.config.traitorCount} Traitor${s.config.traitorCount === 1 ? ' is' : 's are'} selected by a secure random draw. The host's signal is silent. The blindfolds come off.`, 'selection');
      event(s, 'The hidden circle', `${traitors(s).map(p => p.name).join(', ')} ${traitors(s).length === 1 ? 'is' : 'are'} the starting Traitor${traitors(s).length === 1 ? '' : 's'}.`, 'private', true);
      break;
    case 'selection': beginBreakfast(s); break;
    case 'breakfast': advanceBreakfast(s); break;
    case 'mission': advanceMission(s); break;
    case 'debate': {
      const speakers = shuffle(alive(s)).slice(0, 3);
      event(s, 'The debate', speakers.map((p, i) => `${p.name}, seated: “${['We need to look at what people have actually said in public.', 'A confident accusation can still be wrong.', 'I want everyone to explain their own vote.'][i]}”`).join('\n'), 'debate');
      startVotes(s); break;
    }
    case 'votes': advanceVotes(s); break;
    case 'banishment':
      if (alive(s).length <= 2) startFinale(s);
      else if (s.finalDay) {
        if (s.endgameStarted) beginFirepit(s);
        else { s.phase = 'midnight'; event(s, 'Leave the Round Table', 'The host asks everyone to leave the Round Table room. The finalists will return to the transformed Round Table together; there are no more lodges, murders or recruitment.', 'finale'); }
      } else { s.phase = 'midnight'; event(s, 'The midnight departure', `${narrate(s, 'midnight')}${alive(s).length <= s.config.finaleAt + 1 ? ' Recruitment is now closed. One final murder may take place before the final day’s breakfast; existing shields still protect their holders tonight.' : ''}`, 'midnight'); }
      break;
    case 'midnight':
      if (s.finalDay) { beginFirepit(s); break; }
      s.phase = 'night';
      event(s, 'Behind closed doors', 'The night is resolved out of public view. Continue to the next morning.', 'night');
      resolveNight(s); break;
    case 'night':
      s.day++;
      s.lastBanishedTraitor = false;
      beginBreakfast(s); break;
    case 'firepit': commitEndgameChoices(s); break;
    case 'endgameChoices': advanceEndgameChoices(s); break;
    case 'finale': finish(s); break;
    default: throw new Error('This phase cannot be advanced.');
  }
  return s;
}

export function project(s) {
  const show = s.config.mode === 'spectator' || s.status === 'finished';
  const events = show ? [...s.events, ...s.privateEvents] : s.events;
  // Internal sequence restores chronology across repeated fire-pit votes. It is never projected:
  // gaps could reveal the existence or number of private scenes to a mystery viewer.
  const phaseOrder = ['setup', 'arrival', 'selection', 'breakfast', 'mission', 'debate', 'votes', 'banishment', 'midnight', 'night', 'firepit', 'endgameChoices', 'finale', 'finished'];
  const ordered = [...events].sort((a, b) => Number.isInteger(a.sequence) && Number.isInteger(b.sequence) ? a.sequence - b.sequence : a.day - b.day || phaseOrder.indexOf(a.phase) - phaseOrder.indexOf(b.phase));
  return {
    id: s.id, name: s.name, revision: s.revision, status: s.status, phase: s.phase, day: s.day, pot: s.pot,
    config: clone(s.config), players: s.players.map(p => ({ id: p.id, name: p.name, series: p.series, bio: p.bio, portrait: p.portrait,
      status: p.status, portraitState: p.portraitState ?? (p.status === 'active' ? 'hanging' : 'crossed'), shieldUntil: p.shieldUntil, dagger: p.dagger,
      ...((show || p.status === 'murdered' || p.roleRevealed || (p.roleRevealed === undefined && p.status === 'banished')) && p.role ? { role: p.role } : {}) })),
    events: ordered.map(e => ({ id: e.id, day: e.day, phase: e.phase, title: e.title, text: e.text, kind: e.kind })), scene: clone(s.scene), mission: s.mission ? clone(s.mission) : null,
    roundTable: s.roundTable ? clone(s.roundTable) : null, outcome: s.outcome ? clone(s.outcome) : null,
    finalDay: Boolean(s.finalDay), endgameStarted: Boolean(s.endgameStarted), endgame: s.endgame ? clone(s.endgame) : null
  };
}
