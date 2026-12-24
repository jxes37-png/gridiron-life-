import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../js/core/state.js';
import { buildChoice, playerMatchUnits, startMatch, simulateMatchAuto, resolveMatchChoice } from '../js/core/match.js';

const TRACKS = { QB: 'QB', RB: 'RB', WR: 'WR', TE: 'TE_WR', OL: 'OL', DL: 'DL', LB: 'LB', CB: 'CB', S: 'S', K: 'K' };

function makeState(position, options = [], seed = 1) {
  const state = createInitialState({ firstName: 'Test', lastName: 'Match', seed, birthYear: 2000 });
  const p = state.player;
  p.stage = 'nfl';
  p.age = 24;
  state.time.year = 2024;
  p.position = position;
  p.positionOptions = options;
  p.positionTrack = options.length > 1 ? 'WR_CB' : TRACKS[position];
  p.flags.twoWayConfirmed = options.length > 1;
  p.flags.positionSpecialized = options.length === 0;
  p.team = { kind: 'nfl', id: 'mia', name: 'Miami Dolphins', colors: ['#008E97', '#FC4C02'], prestige: 3 };
  state.match = {
    moment: 3, totalMoments: 12, possession: 'us', scoreUs: 0, scoreThem: 0,
    teamRating: 70, oppRating: 65, edgeMod: 0, turnoverMod: 0,
  };
  state.rng.s = seed;
  return state;
}

function fourthChoice(state) {
  state.match.moment = 6;
  for (let seed = 1; seed <= 50; seed++) {
    state.rng.s = seed;
    const choice = buildChoice(state);
    if (choice?.type === 'fourth') return choice;
  }
  return null;
}

test('unités de jeu déduites du poste et des doubles rôles', () => {
  assert.deepEqual([...playerMatchUnits(makeState('DL').player)], ['defense']);
  assert.deepEqual([...playerMatchUnits(makeState('QB').player)], ['offense']);
  assert.deepEqual([...playerMatchUnits(makeState('K').player)], ['special']);
  assert.deepEqual([...playerMatchUnits(makeState('WR', ['WR', 'CB']).player)].sort(), ['defense', 'offense']);
});

test('les défenseurs ne reçoivent jamais de défi offensif', () => {
  const expected = { DL: ['blitz', 'runstop'], LB: ['blitz', 'coverage', 'runstop'], CB: ['coverage', 'blitz'], S: ['coverage', 'runstop', 'blitz'] };
  for (const [position, ids] of Object.entries(expected)) {
    const state = makeState(position);
    assert.equal(buildChoice(state), null, `${position} ne doit rien choisir quand son équipe attaque`);
    state.match.possession = 'them';
    const choice = buildChoice(state);
    assert.equal(choice.type, 'defense');
    assert.deepEqual(choice.options.map((option) => option.id), ids);
  }
});

test('les attaquants reçoivent des options adaptées à leur poste', () => {
  const expected = { QB: ['short', 'deep', 'playaction'], RB: ['run', 'short', 'deep'], WR: ['short', 'deep', 'run'], TE: ['run', 'short', 'playaction'], OL: ['run', 'short'] };
  for (const [position, ids] of Object.entries(expected)) {
    const state = makeState(position);
    state.match.possession = 'them';
    assert.equal(buildChoice(state), null, `${position} ne doit pas défendre`);
    state.match.possession = 'us';
    const choice = buildChoice(state);
    assert.equal(choice.type, 'offense');
    assert.deepEqual(choice.options.map((option) => option.id), ids);
  }
});

test('un double rôle suit la possession et le poste actif', () => {
  const state = makeState('WR', ['WR', 'CB']);
  const offense = buildChoice(state);
  assert.equal(offense.type, 'offense');
  assert.deepEqual(offense.options.map((option) => option.id), ['short', 'deep', 'run']);
  state.match.possession = 'them';
  const defense = buildChoice(state);
  assert.equal(defense.type, 'defense');
  assert.deepEqual(defense.options.map((option) => option.id), ['coverage', 'blitz']);
});

test('4e down et field goals réservés aux postes concernés', () => {
  const defense = makeState('DL');
  assert.equal(fourthChoice(defense), null);
  const quarterback = makeState('QB');
  const qbChoice = fourthChoice(quarterback);
  assert.ok(qbChoice);
  assert.deepEqual(qbChoice.options.map((option) => option.id), ['go', 'coach']);
  const kicker = makeState('K');
  const kickChoice = fourthChoice(kicker);
  assert.ok(kickChoice);
  assert.deepEqual(kickChoice.options.map((option) => option.id), ['fg', 'coach']);
});

test('dernière possession adaptée à l’attaque, à la défense et au kicker', () => {
  const defense = makeState('DL');
  defense.match.moment = 11;
  assert.equal(buildChoice(defense), null);
  defense.match.possession = 'them';
  const defenseChoice = buildChoice(defense);
  assert.deepEqual(defenseChoice.options.map((option) => option.id), ['press', 'prevent']);
  const kicker = makeState('K');
  kicker.match.moment = 11;
  const kickChoice = buildChoice(kicker);
  assert.deepEqual(kickChoice.options.map((option) => option.id), ['fg', 'coach']);
  kicker.match.possession = 'them';
  assert.equal(buildChoice(kicker), null);
  const quarterback = makeState('QB');
  quarterback.match.moment = 11;
  quarterback.match.scoreUs = 7;
  const offenseChoice = buildChoice(quarterback);
  assert.deepEqual(offenseChoice.options.map((option) => option.id), ['hurry', 'safe', 'kneel']);
  const line = makeState('OL');
  line.match.moment = 11;
  line.match.scoreUs = 7;
  assert.deepEqual(buildChoice(line).options.map((option) => option.id), ['hurry', 'safe']);
});

test('une option absente du défi ne peut pas être résolue', () => {
  const state = makeState('CB');
  state.match.awaitChoice = { type: 'defense', options: [{ id: 'coverage', label: 'Couverture', hint: '' }] };
  const pending = state.match.awaitChoice;
  resolveMatchChoice(state, 'run');
  assert.equal(state.match.awaitChoice, pending);
});

test('chaque poste termine une simulation de match sans blocage', () => {
  for (const position of Object.keys(TRACKS)) {
    const state = makeState(position, [], 17);
    startMatch(state);
    simulateMatchAuto(state);
    assert.equal(state.phase, 'result', `match bloqué pour ${position}`);
    assert.equal(state.player.career.games, 1);
  }
});
