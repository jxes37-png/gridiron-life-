import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, applyEffects, saveGame, loadGame, SAVE_KEY, updateDerived } from '../js/core/state.js';
import { heightForAge, bmi, physicalModifiers, overall, healthyWeight } from '../js/core/physical.js';
import { startMatch, simulateMatchAuto, teamRating } from '../js/core/match.js';
import * as engine from '../js/core/engine.js';
import { computeLegacy, computeStars } from '../js/core/career.js';
import { eligiblePositions, getPositionTrack } from '../js/data/positions.js';
import { NFL_TEAMS } from '../js/data/teams.js';
import { COLLEGES } from '../js/data/colleges.js';
import { runCareer, checkInvariants } from './sim.mjs';

const creation = (seed = 1) => ({
  firstName: 'Test', lastName: 'Joueur', origin: 'mixte', skinTone: 'medium',
  birthCityId: 'houston', targetHeightCm: 188, birthYear: 2000, seed,
});

test('données réelles complètes', () => {
  assert.equal(NFL_TEAMS.length, 32);
  assert.ok(COLLEGES.length >= 40);
  assert.ok(new Set(NFL_TEAMS.map((t) => t.id)).size === 32);
});

test('croissance : la taille monte et atteint la taille visée', () => {
  let previous = 0;
  for (let a = 0; a <= 18; a++) {
    const h = heightForAge(188, a);
    assert.ok(h > previous, `taille non croissante à ${a} ans`);
    previous = h;
  }
  assert.equal(heightForAge(188, 19), 188);
  assert.equal(heightForAge(188, 30), 188);
});

test('postes éligibles même pour un très petit gabarit', () => {
  assert.ok(eligiblePositions(140).length > 0);
  assert.ok(eligiblePositions(215).length > 0);
  assert.ok(eligiblePositions(188).length >= 4);
});

test('poids : un surplus dégrade la vitesse et augmente le risque de blessure', () => {
  const state = createInitialState(creation());
  const p = state.player;
  p.age = 25;
  p.position = 'WR';
  p.heightCm = 188;
  p.weightKg = healthyWeight(188, 23);
  const lean = physicalModifiers(p);
  p.weightKg = healthyWeight(188, 34);
  const heavy = physicalModifiers(p);
  assert.ok(heavy.speed < lean.speed);
  assert.ok(heavy.agility < lean.agility);
  assert.ok(heavy.injuryRisk > lean.injuryRisk);
  assert.ok(bmi(p) > 30);
});

test('effets : stats bornées et résumé produit', () => {
  const state = createInitialState(creation());
  const summary = applyEffects(state, { stats: { speed: 500 }, cash: 1000, weight: 2 });
  assert.equal(state.player.stats.speed, 100);
  assert.ok(summary.length >= 3);
  applyEffects(state, { stats: { speed: -500 } });
  assert.equal(state.player.stats.speed, 0);
});

test('sauvegarde / chargement avec un storage factice', () => {
  const memory = new Map();
  const storage = {
    getItem: (k) => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  };
  const state = createInitialState(creation(7));
  state.player.finances.cash = 12345;
  saveGame(state, storage);
  assert.ok(memory.has(SAVE_KEY));
  const loaded = loadGame(storage);
  assert.equal(loaded.player.finances.cash, 12345);
  assert.equal(loaded.player.firstName, 'Test');
  assert.deepEqual(loaded.player.npcs.parents, state.player.npcs.parents);
  assert.deepEqual(loaded.player.npcs.familyStatus, state.player.npcs.familyStatus);
});

test('match complet : simulation automatique jusqu’au résultat', () => {
  const state = createInitialState(creation(11));
  const p = state.player;
  p.stage = 'high';
  p.position = 'WR';
  p.age = 16;
  state.time.year = p.birthYear + 16;
  state.time.week = 1;
  p.team = { kind: 'high', id: 'high', name: 'Houston Tigers', colors: ['#000000', '#ffffff'], prestige: 2 };
  updateDerived(state);
  assert.ok(teamRating(state) > 0);
  startMatch(state);
  assert.equal(state.phase, 'match');
  simulateMatchAuto(state);
  assert.equal(state.phase, 'result');
  assert.equal(p.career.games, 1);
  assert.ok(p.career.perfGames === 1);
  assert.ok(Number.isFinite(p.career.lastRating));
});

test('étoiles de recrutement bornées de 1 à 5', () => {
  const state = createInitialState(creation(3));
  state.player.position = 'QB';
  for (const k of Object.keys(state.player.stats)) state.player.stats[k] = 95;
  assert.ok(computeStars(state) <= 5 && computeStars(state) >= 4);
  for (const k of Object.keys(state.player.stats)) state.player.stats[k] = 2;
  assert.equal(computeStars(state), 1);
});

test('héritage : rang et points produits', () => {
  const state = createInitialState(creation(5));
  const legacy = computeLegacy(state);
  assert.ok(['S', 'A', 'B', 'C', 'D', 'E'].includes(legacy.grade));
  assert.ok(legacy.points > 0);
  assert.equal(state.phase, 'end');
});

test('12 carrières complètes aléatoires sans erreur', () => {
  for (let i = 1; i <= 12; i++) {
    const { state } = runCareer(i * 104729);
    const p = state.player;
    assert.equal(state.phase, 'end', `carrière ${i} non terminée`);
    assert.ok(p.legacy, `carrière ${i} sans héritage`);
    assert.ok(p.age >= 18, `carrière ${i} terminée trop tôt (${p.age} ans)`);
    assert.ok(p.position, `carrière ${i} sans poste`);
    if (p.flags.twoWayConfirmed) {
      assert.ok(p.positionOptions.length > 1, `carrière ${i} avec double rôle incomplet`);
      assert.equal(getPositionTrack(p.positionTrack)?.specialization, 'nflOptional');
    } else {
      assert.equal(p.positionOptions.length, 0, `carrière ${i} avec hybride non spécialisé`);
      assert.equal(p.flags.positionSpecialized, true, `carrière ${i} sans poste définitif`);
    }
    checkInvariants(state);
  }
});

test('une carrière serioe atteint au moins l’université', () => {
  const state = createInitialState(creation(2024));
  const p = state.player;
  p.potential = 95;
  engine.beginLife(state);
  let steps = 0;
  let reachedCollege = false;
  while (state.phase !== 'end' && steps++ < 60000) {
    if (state.phase === 'action') {
      const actions = engine.currentActions(state).filter((a) => !a.disabled);
      const preferred = actions.find((a) => a.id === (p.injury ? 'rest' : state.time.week % 3 === 0 ? 'film' : state.time.week % 3 === 1 ? 'strength' : 'speed'));
      engine.applyAction(state, (preferred || actions[0]).id);
    } else if (state.phase === 'event') {
      const view = engine.getEvent(state);
      assert.ok(view && view.options.length > 0, `événement ${state.pendingEvent?.id} sans options`);
      engine.resolveEvent(state, 0);
    } else if (state.phase === 'result') {
      engine.continueAfterResult(state);
    } else if (state.phase === 'match') {
      simulateMatchAuto(state);
    }
    if (p.stage === 'college' || p.stage === 'nfl') reachedCollege = true;
    checkInvariants(state);
  }
  assert.ok(reachedCollege, 'le joueur sérieux ne dépasse pas le lycée');
  assert.equal(state.phase, 'end');
});
