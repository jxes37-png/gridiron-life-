import { createInitialState } from '../js/core/state.js';
import * as engine from '../js/core/engine.js';
import { getMatchChoice, resolveMatchChoice } from '../js/core/match.js';
import { overall, bmi, idealBMIRange, effectiveStat } from '../js/core/physical.js';
import { getCollege } from '../js/data/colleges.js';
import { checkInvariants } from './sim.mjs';

const seed = Number(process.argv[2] || 42);
const state = createInitialState({
  firstName: 'Alex', lastName: 'Rival', origin: 'mixte', skinTone: 'medium',
  birthCityId: 'houston', targetHeightCm: 188, birthYear: 2000, seed,
});

function chooseAction() {
  const p = state.player;
  if (p.injury) return 'rest';
  if (p.health < 45) return 'rest';
  const [min, max] = idealBMIRange(p);
  const b = bmi(p);
  if (p.age >= 14 && b > max + 1) return 'diet';
  if (p.age >= 16 && b < min - 1) return 'bulk';
  if (p.age >= 16 && p.stats.reputation < 60 && state.time.week % 5 === 0) return 'media';
  const cycle = ['strength', 'speed', 'film', 'endurance', 'strength', 'film', 'speed', 'social'];
  return cycle[state.time.week % cycle.length];
}

function chooseEventOption(view) {
  const p = state.player;
  const id = view.id;
  if (id === 'college_choice') {
    let best = 0; let bestPrestige = -1;
    view.options.forEach((o, i) => {
      const offer = p.offers[i];
      if (!offer) return;
      const c = getCollege(offer.collegeId);
      const score = c.prestige * 10 + (offer.scholarship ? 5 : 0);
      if (score > bestPrestige) { bestPrestige = score; best = i; }
    });
    return best;
  }
  if (id === 'position_choice' || id === 'position_specialization') {
    let best = 0; let bestScore = -1;
    view.options.forEach((o, i) => {
      const posId = (o.id || '').split('_')[0];
      const keyScore = { QB: p.stats.footballIQ, RB: p.stats.speed, WR: p.stats.speed, TE: p.stats.strength, OL: p.stats.strength, DL: p.stats.strength, LB: p.stats.agility, CB: p.stats.speed, DB: p.stats.speed, S: p.stats.footballIQ, K: p.stats.composure }[posId] || 0;
      if (keyScore > bestScore) { bestScore = keyScore; best = i; }
    });
    return best;
  }
  if (id === 'combine') {
    const best = [['speed', effectiveStat(p, 'speed')], ['strength', effectiveStat(p, 'strength')], ['charisma', p.stats.charisma]]
      .sort((a, b) => b[1] - a[1])[0][0];
    return best === 'speed' ? 0 : best === 'strength' ? 1 : 2;
  }
  if (id === 'contract_end') return p.age >= 33 ? view.options.length - 1 : 0;
  if (id === 'retirement_choice') return p.age >= 34 ? 1 : 0;
  if (id === 'hs_party' || id === 'college_scandal' || id === 'nfl_scandal') return view.options.length - 1;
  return 0;
}

function chooseMatchOption(choice) {
  const p = state.player;
  const ids = choice.options.map((option) => option.id);
  const valid = (...preferred) => preferred.find((id) => ids.includes(id)) || ids[0];
  if (choice.type === 'fourth') return valid(p.position === 'K' ? 'fg' : 'go', 'coach');
  if (choice.type === 'final') {
    if (ids.includes('press') || ids.includes('prevent')) return valid(state.match.scoreUs < state.match.scoreThem ? 'press' : 'prevent');
    if (ids.includes('fg')) return valid('fg', 'coach');
    return valid(state.match.scoreUs > state.match.scoreThem ? 'kneel' : 'hurry', 'safe', 'coach');
  }
  if (choice.type === 'offense') return valid(effectiveStat(p, 'strength') > effectiveStat(p, 'footballIQ') ? 'run' : 'short');
  return valid('coverage', 'runstop', 'blitz');
}

engine.beginLife(state);
let steps = 0;
let lastYear = state.time.year;
let peakOVR = 0;
while (state.phase !== 'end' && steps++ < 60000) {
  switch (state.phase) {
    case 'action': engine.applyAction(state, chooseAction()); break;
    case 'event': {
      const view = engine.getEvent(state);
      if (!view) throw new Error(`Event introuvable ${JSON.stringify(state.pendingEvent)}`);
      engine.resolveEvent(state, chooseEventOption(view));
      break;
    }
    case 'result': engine.continueAfterResult(state); break;
    case 'match': {
      let guard = 0;
      while (state.phase === 'match' && guard++ < 100) {
        const choice = getMatchChoice(state);
        if (choice) resolveMatchChoice(state, chooseMatchOption(choice));
        else break;
      }
      break;
    }
    default: throw new Error(`Phase ${state.phase}`);
  }
  checkInvariants(state);
  peakOVR = Math.max(peakOVR, overall(state.player));
  if (state.time.year !== lastYear && state.phase === 'action') {
    lastYear = state.time.year;
    const p = state.player;
    console.log(`${p.age} ans · ${p.stage.padEnd(12)} · OVR ${overall(p)} · ${p.heightCm}cm ${p.weightKg}kg (IMC ${bmi(p).toFixed(1)}) · ${p.team?.name || 'sans équipe'} · ${Math.round(p.finances.cash).toLocaleString('fr-FR')} $`);
  }
}
const p = state.player;
console.log('\n=== BILAN ===');
console.log(`Rang ${p.legacy?.grade} — ${p.legacy?.title} (score ${p.legacy?.score})`);
console.log(`Potentiel ${p.potential} · OVR max ${peakOVR} · poste ${p.position}`);
console.log(`Draft : ${JSON.stringify(p.career.draft)}`);
console.log(`Saisons pro ${p.career.seasonsPro}, matchs ${p.career.games}, victoires ${p.career.wins}, yards ${p.career.yards}, TD ${p.career.tds}`);
console.log(`Pro Bowls ${p.career.probowls}, All-Pro ${p.career.allpros}, titres ${p.career.championships}, HOF ${p.retirement?.hallOfFame}`);
console.log(`Patrimoine final : ${p.legacy?.money} $ · poids ${p.weightKg} kg · steps ${steps}`);
