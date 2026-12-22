import test from 'node:test';
import assert from 'node:assert/strict';
import { POSITION_TRACKS, POSITIONS, getPositionTrack, hasHybridPosition, playerPositions, positionLabel, positionSpecializationDue } from '../js/data/positions.js';
import { createInitialState, updateDerived } from '../js/core/state.js';
import { idealBMIRange, overall } from '../js/core/physical.js';
import { startMatch, simulateMatchAuto } from '../js/core/match.js';
import * as engine from '../js/core/engine.js';

function juniorState(seed = 42) {
  const state = createInitialState({ firstName: 'Test', lastName: 'Poste', seed });
  state.player.stage = 'junior';
  state.player.age = 8;
  state.time.year = state.player.birthYear + 8;
  state.player.flags.intro_coach = true;
  state.phase = 'action';
  return state;
}

function chooseTrack(state, trackId) {
  assert.equal(engine.maybePositionChoice(state, 'action'), true);
  const view = engine.getEvent(state);
  const index = view.options.findIndex((option) => option.id === trackId);
  assert.ok(index >= 0, `filière absente : ${trackId}`);
  engine.resolveEvent(state, index);
  engine.continueAfterResult(state);
}

test('filières complètes : attaque, défense et équipes spéciales avec postes valides', () => {
  const ids = POSITION_TRACKS.map((track) => track.id);
  for (const id of ['OL', 'TE_WR', 'WR', 'RB_WR', 'RB', 'QB_RB', 'QB', 'DL', 'DL_LB', 'LB', 'LB_DB', 'DB', 'CB', 'S', 'TE_LB', 'RB_LB', 'RB_CB', 'WR_CB', 'WR_S', 'K']) {
    assert.ok(ids.includes(id), `filière manquante : ${id}`);
  }
  assert.equal(POSITION_TRACKS.length, 20);
  for (const track of POSITION_TRACKS) {
    assert.ok(['offense', 'defense', 'twoWay', 'special'].includes(track.side));
    assert.ok(track.options.length >= 1);
    for (const id of track.options) assert.ok(POSITIONS.some((pos) => pos.id === id), `poste invalide ${id}`);
  }
});

test('choix précoce explicite et filière hybride TE/WR', () => {
  const state = juniorState();
  assert.equal(engine.maybePositionChoice(state, 'action'), true);
  const view = engine.getEvent(state);
  assert.equal(view.options.length, POSITION_TRACKS.length);
  assert.ok(view.text.includes('université'));
  assert.ok(view.text.includes('NFL'));
  assert.ok(view.options.some((option) => option.label.includes('Attaque')));
  assert.ok(view.options.some((option) => option.label.includes('Défense')));
  engine.resolveEvent(state, view.options.findIndex((option) => option.id === 'TE_WR'));
  const p = state.player;
  assert.equal(p.position, 'TE');
  assert.deepEqual(p.positionOptions, ['TE', 'WR']);
  assert.equal(p.positionTrack, 'TE_WR');
  assert.equal(p.flags.positionSpecialized, false);
  assert.equal(state.pendingResult.next, 'action');
  assert.ok(positionLabel(p).includes('à préciser'));
  assert.deepEqual(playerPositions(p).map((pos) => pos.id), ['TE', 'WR']);
  assert.deepEqual(idealBMIRange(p), [22, 28]);
  assert.ok(Number.isFinite(overall(p)));
  engine.continueAfterResult(state);
  assert.equal(state.phase, 'action');
});

test('spécialisation à 18 ans : le poste hybride devient définitif', () => {
  const state = juniorState();
  engine.maybePositionChoice(state, 'action');
  let view = engine.getEvent(state);
  engine.resolveEvent(state, view.options.findIndex((option) => option.id === 'TE_WR'));
  engine.continueAfterResult(state);
  state.player.age = 18;
  state.time.year = state.player.birthYear + 18;
  state.player.stage = 'high';
  assert.equal(engine.maybePositionSpecialization(state, 'action'), true);
  view = engine.getEvent(state);
  assert.deepEqual(view.options.map((option) => option.id), ['TE', 'WR']);
  engine.resolveEvent(state, view.options.findIndex((option) => option.id === 'WR'));
  assert.equal(state.player.position, 'WR');
  assert.deepEqual(state.player.positionOptions, []);
  assert.equal(state.player.flags.positionSpecialized, true);
  assert.equal(hasHybridPosition(state.player), false);
  assert.equal(positionLabel(state.player), 'Wide Receiver');
  assert.ok(state.player.history.some((entry) => entry.text.includes('Poste définitif choisi à 18 ans : Wide Receiver')));
});

test('poste pur et migration : aucune spécialisation inutile', () => {
  const state = juniorState();
  engine.maybePositionChoice(state, 'action');
  const view = engine.getEvent(state);
  engine.resolveEvent(state, view.options.findIndex((option) => option.id === 'RB'));
  assert.deepEqual(state.player.positionOptions, []);
  assert.equal(state.player.flags.positionSpecialized, true);
  state.player.age = 18;
  state.player.stage = 'high';
  assert.equal(engine.maybePositionSpecialization(state, 'action'), false);
  delete state.player.positionOptions;
  delete state.player.positionTrack;
  delete state.player.flags.positionSpecialized;
  updateDerived(state);
  assert.deepEqual(state.player.positionOptions, []);
  assert.equal(state.player.positionTrack, null);
  assert.equal(state.player.flags.positionSpecialized, true);
});

test('match avec un poste hybride : simulation complète sans erreur', () => {
  const state = createInitialState({ firstName: 'Test', lastName: 'Hybride', seed: 84 });
  const p = state.player;
  p.stage = 'high';
  p.age = 16;
  state.time.year = p.birthYear + 16;
  p.position = 'TE';
  p.positionOptions = ['TE', 'WR'];
  p.positionTrack = 'TE_WR';
  p.heightCm = 190;
  p.weightKg = 90;
  p.team = { kind: 'high', id: 'high', name: 'Houston Tigers', colors: ['#000000', '#ffffff'], prestige: 2 };
  updateDerived(state);
  startMatch(state);
  simulateMatchAuto(state);
  assert.equal(state.phase, 'result');
  assert.equal(p.career.games, 1);
  assert.ok(Number.isFinite(p.career.lastRating));
});

test('RB/LB et RB/CB imposent un choix dès l’université', () => {
  for (const [trackId, other] of [['RB_LB', 'LB'], ['RB_CB', 'CB']]) {
    const state = juniorState();
    chooseTrack(state, trackId);
    state.player.age = 18;
    state.time.year = state.player.birthYear + 18;
    state.player.stage = 'high';
    assert.equal(positionSpecializationDue(state.player, 'high', 18), true);
    assert.equal(engine.maybePositionSpecialization(state, 'action'), true);
    const view = engine.getEvent(state);
    assert.deepEqual(view.options.map((option) => option.id), ['RB', other]);
    assert.ok(!view.options.some((option) => option.id === 'BOTH'));
    engine.resolveEvent(state, view.options.findIndex((option) => option.id === other));
    assert.equal(state.player.position, other);
    assert.deepEqual(state.player.positionOptions, []);
    assert.equal(state.player.flags.positionSpecialized, true);
  }
});

test('TE/LB reste hybride à l’université et impose un choix pour la NFL', () => {
  const state = juniorState();
  chooseTrack(state, 'TE_LB');
  state.player.age = 18;
  state.time.year = state.player.birthYear + 18;
  state.player.stage = 'high';
  assert.equal(engine.maybePositionSpecialization(state, 'action'), false);
  state.player.age = 20;
  state.player.stage = 'college';
  assert.equal(engine.maybePositionSpecialization(state, 'action'), false);
  state.player.age = 22;
  state.player.stage = 'nfl';
  assert.equal(engine.maybePositionSpecialization(state, 'action'), true);
  const view = engine.getEvent(state);
  assert.deepEqual(view.options.map((option) => option.id), ['TE', 'LB']);
  assert.ok(!view.options.some((option) => option.id === 'BOTH'));
  engine.resolveEvent(state, view.options.findIndex((option) => option.id === 'LB'));
  assert.equal(state.player.position, 'LB');
  assert.deepEqual(state.player.positionOptions, []);
});

test('WR/CB et WR/safety permettent de confirmer le double rôle en NFL', () => {
  for (const [trackId, other] of [['WR_CB', 'CB'], ['WR_S', 'S']]) {
    const state = juniorState();
    chooseTrack(state, trackId);
    state.player.age = 18;
    state.player.stage = 'high';
    assert.equal(engine.maybePositionSpecialization(state, 'action'), false);
    state.player.age = 22;
    state.player.stage = 'nfl';
    assert.equal(engine.maybePositionSpecialization(state, 'action'), true);
    const view = engine.getEvent(state);
    assert.deepEqual(view.options.map((option) => option.id), ['BOTH', 'WR', other]);
    engine.resolveEvent(state, 0);
    assert.deepEqual(state.player.positionOptions, ['WR', other]);
    assert.equal(state.player.flags.twoWayConfirmed, true);
    assert.equal(state.player.flags.positionSpecialized, false);
    assert.ok(positionLabel(state.player).includes('double rôle'));
    assert.equal(engine.maybePositionSpecialization(state, 'action'), false);
    assert.ok(state.player.history.some((entry) => entry.text.includes('Double rôle confirmé en NFL')));
  }
});

test('WR/CB peut aussi choisir un seul poste en NFL', () => {
  const state = juniorState();
  chooseTrack(state, 'WR_CB');
  state.player.age = 22;
  state.player.stage = 'nfl';
  assert.equal(engine.maybePositionSpecialization(state, 'action'), true);
  const view = engine.getEvent(state);
  engine.resolveEvent(state, view.options.findIndex((option) => option.id === 'CB'));
  assert.equal(state.player.position, 'CB');
  assert.deepEqual(state.player.positionOptions, []);
  assert.equal(state.player.flags.twoWayConfirmed, false);
  assert.equal(state.player.flags.positionSpecialized, true);
});

test('match en double rôle attaque/défense WR/CB', () => {
  const state = createInitialState({ firstName: 'Test', lastName: 'Hunter', seed: 93 });
  const p = state.player;
  p.stage = 'nfl';
  p.age = 24;
  state.time.year = p.birthYear + 24;
  p.position = 'WR';
  p.positionOptions = ['WR', 'CB'];
  p.positionTrack = 'WR_CB';
  p.flags.twoWayConfirmed = true;
  p.team = { kind: 'nfl', id: 'mia', name: 'Miami Dolphins', colors: ['#008E97', '#FC4C02'], prestige: 3 };
  updateDerived(state);
  startMatch(state);
  simulateMatchAuto(state);
  assert.equal(state.phase, 'result');
  assert.equal(p.career.games, 1);
  assert.equal(getPositionTrack(p.positionTrack).specialization, 'nflOptional');
});
