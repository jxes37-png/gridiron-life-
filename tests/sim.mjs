import { createInitialState } from '../js/core/state.js';
import * as engine from '../js/core/engine.js';
import { simulateMatchAuto, playerMatchUnits } from '../js/core/match.js';
import { randInt, pick } from '../js/core/rng.js';
import { overall, bmi } from '../js/core/physical.js';
import { CITIES } from '../js/data/cities.js';
import { ORIGINS } from '../js/data/names.js';
import { getPositionTrack } from '../js/data/positions.js';

export function runCareer(seed, maxSteps = 60000, verbose = false) {
  const state = createInitialState({
    firstName: 'Test', lastName: `Seed${seed}`,
    origin: pick({ rng: { s: seed } }, ORIGINS).id,
    skinTone: 'medium',
    birthCityId: CITIES[seed % CITIES.length].id,
    targetHeightCm: 165 + (seed % 9) * 5,
    birthYear: 2000,
    seed,
  });
  engine.beginLife(state);
  let steps = 0;
  const phases = {};
  while (state.phase !== 'end' && steps++ < maxSteps) {
    phases[state.phase] = (phases[state.phase] || 0) + 1;
    switch (state.phase) {
      case 'action': {
        const actions = engine.currentActions(state).filter((a) => !a.disabled);
        if (!actions.length) throw new Error(`Aucune action disponible (stage ${state.player.stage})`);
        engine.applyAction(state, pick(state, actions).id);
        break;
      }
      case 'event': {
        const view = engine.getEvent(state);
        if (!view) throw new Error(`Événement introuvable : ${JSON.stringify(state.pendingEvent)} (stage ${state.player.stage})`);
        if (!view.options.length) throw new Error(`Événement sans option : ${view.id}`);
        engine.resolveEvent(state, randInt(state, 0, view.options.length - 1));
        break;
      }
      case 'result':
        engine.continueAfterResult(state);
        break;
      case 'match':
        simulateMatchAuto(state);
        break;
      default:
        throw new Error(`Phase inconnue : ${state.phase}`);
    }
    checkInvariants(state);
    if (verbose && steps % 500 === 0) {
      console.log(`  step ${steps} — ${state.player.stage}, ${state.player.age} ans, overall ${overall(state.player)}, ${state.player.finances.cash} $`);
    }
  }
  if (state.phase !== 'end') throw new Error(`Carrière seed ${seed} non terminée après ${maxSteps} steps (phase ${state.phase}, stage ${state.player.stage}, âge ${state.player.age})`);
  return { state, steps, phases };
}

export function checkInvariants(state) {
  const p = state.player;
  const assert = (cond, msg) => { if (!cond) throw new Error(`Invariant cassé (seed, âge ${p.age}, stage ${p.stage}) : ${msg}`); };
  for (const [k, v] of Object.entries(p.stats)) {
    assert(Number.isFinite(v) && v >= 0 && v <= 100, `stat ${k}=${v}`);
  }
  assert(Number.isFinite(p.weightKg) && p.weightKg > 2 && p.weightKg < 400, `poids ${p.weightKg}`);
  assert(Number.isFinite(p.heightCm) && p.heightCm >= p.targetHeightCm * 0.25 && p.heightCm <= p.targetHeightCm * 1.01, `taille ${p.heightCm}`);
  const b = bmi(p);
  assert(Number.isFinite(b) && b > 10 && b < 70, `IMC ${b}`);
  assert(Number.isFinite(p.finances.cash) && Number.isFinite(p.finances.debt), 'finances non finies');
  assert(p.age >= 0 && p.age <= 60, `âge ${p.age}`);
  assert(Number.isFinite(p.morale) && p.morale >= 0 && p.morale <= 100, `moral ${p.morale}`);
  assert(Number.isFinite(p.health) && p.health >= 0 && p.health <= 100, `santé ${p.health}`);
  assert(p.history.length <= 400, 'historique trop long');
  if (p.positionOptions?.length) assert(p.positionOptions.includes(p.position), 'poste principal absent des options hybrides');
  if (p.flags.twoWayConfirmed) {
    assert(p.positionOptions?.length > 1, 'double rôle confirmé sans deux postes');
    assert(getPositionTrack(p.positionTrack)?.specialization === 'nflOptional', 'double rôle confirmé sur une filière non autorisée');
  } else if (p.flags.positionSpecialized) assert(!p.positionOptions?.length, 'poste définitif avec options hybrides restantes');
  if (state.match?.awaitChoice) {
    const choice = state.match.awaitChoice;
    const units = playerMatchUnits(p);
    const ids = choice.options.map((option) => option.id);
    if (choice.type === 'offense') assert(units.has('offense') && state.match.possession === 'us', `défi offensif incompatible avec ${p.position}`);
    if (choice.type === 'defense') assert(units.has('defense') && state.match.possession === 'them', `défi défensif incompatible avec ${p.position}`);
    if (choice.type === 'fourth') {
      if (ids.includes('fg')) assert(units.has('special') && state.match.possession === 'us', 'field goal proposé à un non-botteur');
      else assert(units.has('offense') && state.match.possession === 'us', '4e down incompatible avec le poste');
    }
    if (choice.type === 'final') {
      if (ids.includes('press') || ids.includes('prevent')) assert(units.has('defense') && state.match.possession === 'them', 'dernière défense incompatible avec le poste');
      else if (ids.includes('fg')) assert(units.has('special') && state.match.possession === 'us', 'field goal final incompatible avec le poste');
      else assert(units.has('offense') && state.match.possession === 'us', 'dernière attaque incompatible avec le poste');
    }
  }
  const parents = p.npcs.parents || [];
  for (const parent of parents) {
    assert(!parent.photoFile, 'ancienne image PNJ intégrée encore active');
    if (!parent.ageEdited) assert(parent.ageOffset >= 28 && parent.ageOffset <= 45, `écart d’âge parental incohérent : ${parent.ageOffset}`);
    if (!parent.skinToneEdited) assert(parent.skinTone === p.skinTone, 'carnation parentale non harmonisée');
  }
  assert(parents.length >= 1 && parents.length <= 2, `nombre de parents invalide : ${parents.length}`);
  if (p.npcs.familyStatus?.type === 'monoparental') {
    assert(parents.length === 1, 'foyer monoparental avec plusieurs parents actifs');
    assert(['divorce', 'deces'].includes(p.npcs.familyStatus.reason), 'raison du foyer monoparental manquante');
    assert(p.npcs.familyStatus.absentParent?.name, 'parent absent non identifié');
  } else {
    assert(parents.length === 2, 'foyer avec deux parents incomplet');
    assert(new Set(parents.map((parent) => parent.gender)).size === 2, 'couple parental sans homme et femme');
    assert(parents.some((parent) => parent.name === p.lastName || parent.name.endsWith(` ${p.lastName}`)) || parents.every((parent) => parent.nameEdited), 'aucun parent ne porte le nom de famille du joueur sans modification volontaire');
  }
  const friends = p.npcs.friends || [];
  assert(friends.length <= 7, `trop d’amis dans la partie : ${friends.length}`);
  assert(new Set(friends.map((friend) => friend.name)).size === friends.length, 'amis en double dans la partie');
  const partner = p.npcs.identities?.partner;
  if (partner && p.npcs.partnerName) {
    assert((partner.minPlayerAge || 0) <= p.age, `partenaire ${partner.name} inadaptée à l’âge ${p.age}`);
    assert(partner.ageMode === 'joueur' || partner.age === null || partner.age >= 18, `partenaire mineure : ${partner.name}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2] || 20);
  const results = [];
  for (let i = 1; i <= n; i++) {
    try {
      const { state, steps } = runCareer(i * 7919);
      const p = state.player;
      results.push({
        seed: i * 7919, steps, grade: p.legacy?.grade, score: p.legacy?.score,
        stage: p.stage, draft: p.career.draft?.round ?? null, proSeasons: p.career.seasonsPro,
        probowls: p.career.probowls, hof: p.retirement?.hallOfFame ?? null,
        cash: Math.round(p.finances.cash), weight: p.weightKg, age: p.age,
      });
      console.log(`#${i} seed ${i * 7919}: rang ${p.legacy?.grade} (${p.legacy?.score}), draft ${p.career.draft?.round ?? '—'}, saisons pro ${p.career.seasonsPro}, Pro Bowls ${p.career.probowls}, HOF ${p.retirement?.hallOfFame}, ${Math.round(p.finances.cash)} $, ${p.weightKg} kg, fin à ${p.age} ans (${steps} steps)`);
    } catch (e) {
      console.error(`#${i} seed ${i * 7919} ÉCHEC : ${e.message}`);
      process.exitCode = 1;
      break;
    }
  }
  const grades = results.reduce((acc, r) => { acc[r.grade] = (acc[r.grade] || 0) + 1; return acc; }, {});
  console.log('\nRépartition des rangs :', grades);
}
