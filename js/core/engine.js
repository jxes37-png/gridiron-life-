import { chance, randInt, rand, pick, clamp } from './rng.js';
import { overall, physicalModifiers, healthyWeight, bmi, round1, PHYSICAL_STATS, idealBMIRange } from './physical.js';
import {
  age, addHistory, applyEffects, updateDerived, WEEKS_PER_YEAR, SEASON_WEEKS,
} from './state.js';
import {
  computeStars, generateCollegeOffers, honorsCheck, applyRetirement, computeLegacy,
} from './career.js';
import { startMatch } from './match.js';
import { drawEvent, drawChildhoodEvent, resolveEventOption, getEventView } from '../data/events.js';
import { getCity } from '../data/cities.js';
import { positionSpecializationDue } from '../data/positions.js';

const MASCOTS = ['Tigers', 'Eagles', 'Wolves', 'Bears', 'Sharks', 'Bulldogs', 'Panthers', 'Falcons', 'Hawks', 'Bison', 'Comets', 'Giants'];

function localTeam(state, kind) {
  const city = getCity(state.player.birthCityId);
  return { kind, id: kind, name: `${city.city} ${pick(state, MASCOTS)}`, colors: ['#2f81f7', '#f0b429'], prestige: 2 };
}

export const ACTIONS = [
  { id: 'strength', icon: '🏋️', label: 'Musculation', desc: 'Force en hausse, prise de muscle (poids +).', physical: true, stats: { strength: 1 }, effects: { weight: 0.25, health: -1 } },
  { id: 'bulk', icon: '🍗', label: 'Prise de masse', desc: 'Gros gain de poids et de force (dès 16 ans, 50 $/semaine).', physical: true, minAge: 16, stats: { strength: 1.2 }, effects: { weight: 0.55, health: -1, cash: -50 } },
  { id: 'speed', icon: '💨', label: 'Sprint & explosivité', desc: 'Vitesse et agilité, poids qui baisse.', physical: true, stats: { speed: 1, agility: 0.6 }, effects: { weight: -0.12, health: -1 } },
  { id: 'endurance', icon: '🏃', label: 'Endurance', desc: 'Tenir tout le match, poids qui baisse.', physical: true, stats: { endurance: 1 }, effects: { weight: -0.1, health: -1 } },
  { id: 'film', icon: '🧠', label: 'Étude vidéo', desc: 'QI Foot et sang-froid.', physical: false, stats: { footballIQ: 1, composure: 0.4 }, effects: {} },
  { id: 'social', icon: '😄', label: 'Vie sociale', desc: 'Charisme, moral et relations.', physical: false, stats: { charisma: 0.8 }, effects: { morale: 4, rel: { friends: 2, partner: 2 } } },
  { id: 'rest', icon: '😴', label: 'Repos & récupération', desc: 'Santé et moral. Accélère la guérison.', physical: false, stats: {}, effects: { health: 6, morale: 3, weight: 0.05 } },
  { id: 'media', icon: '📸', label: 'Médias & sponsors', desc: 'Réputation et petits revenus (dès 16 ans).', physical: false, minAge: 16, stats: { reputation: 0.8, charisma: 0.4 }, effects: {} },
  { id: 'diet', icon: '🥗', label: 'Diète & nutrition', desc: 'Fait baisser le poids, santé + (dès 14 ans).', physical: false, minAge: 14, stats: {}, effects: { weight: -0.35, health: 2 } },
];

export function currentActions(state) {
  const p = state.player;
  return ACTIONS.filter((a) => !a.minAge || p.age >= a.minAge).map((a) => {
    let disabled = null;
    if (p.injury && a.physical) disabled = 'Blessé : entraînement physique impossible';
    if (p.stage === 'childhood') disabled = 'Trop jeune';
    return { ...a, disabled };
  });
}

const baseGain = (a) => (a < 12 ? 2 : a < 18 ? 4.5 : a < 25 ? 4 : a < 29 ? 2 : 0.5);

const INJURIES = [
  { label: 'Entorse de cheville', min: 2, max: 5 },
  { label: 'Déchirure musculaire', min: 3, max: 8 },
  { label: 'Commotion cérébrale', min: 3, max: 6 },
  { label: 'Épaule blessée', min: 4, max: 10 },
  { label: 'Genou touché', min: 8, max: 20 },
];

export function randomInjury(state, severity = 1) {
  const inj = pick(state, INJURIES);
  const weeks = Math.max(1, Math.round(randInt(state, inj.min, inj.max) * severity));
  applyEffects(state, { injury: { label: inj.label, weeks }, morale: -6 });
  addHistory(state, `Blessure : ${inj.label} (${weeks} semaines d’arrêt).`);
  return inj;
}

export function beginLife(state) {
  const ev = drawChildhoodEvent(state);
  if (ev) { state.pendingEvent = ev; state.phase = 'event'; }
  else beginJunior(state);
}

function beginJunior(state) {
  const p = state.player;
  p.stage = 'junior';
  state.time.year = p.birthYear + 8;
  state.time.week = 1;
  updateDerived(state);
  p.weightKg = healthyWeight(p.heightCm, 17);
  p.team = localTeam(state, 'junior');
  p.relations.coach = 40;
  addHistory(state, `Premiers matchs en junior avec ${p.team.name} (${p.heightCm} cm, ${p.weightKg} kg).`);
  state.pendingEvent = null;
  state.pendingResult = null;
  state.phase = 'action';
  if (!maybeNpcIntro(state, 'action')) maybePositionChoice(state, 'action');
}

export function applyAction(state, actionId) {
  const p = state.player;
  const action = ACTIONS.find((a) => a.id === actionId);
  if (!action || state.phase !== 'action') return;
  if (maybePositionChoice(state, 'action')) return;
  if (maybePositionSpecialization(state, 'action')) return;
  if (p.injury && action.physical) return;
  if (action.minAge && p.age < action.minAge) return;

  for (const [k, intensity] of Object.entries(action.stats)) {
    if (PHYSICAL_STATS.includes(k) && p.injury) continue;
    const current = p.stats[k];
    const gain = intensity * baseGain(p.age) * Math.max(0, 1 - current / (p.potential + 15))
      * rand(state, 0.7, 1.3) * (0.5 + p.health / 150);
    p.stats[k] = clamp(round1(current + Math.max(0, gain)), 0, 100);
  }
  const effects = { ...action.effects };
  if (action.id === 'media') effects.cash = Math.round(p.stats.reputation * 12);
  applyEffects(state, effects);
  if (action.id === 'rest' && p.injury) p.injury.weeksLeft -= 1;

  if (action.physical) {
    p.flags.trainLoad = (p.flags.trainLoad || 0) + 1;
    if (p.flags.trainLoad >= 6) {
      p.flags.trainLoad = 0;
      if (chance(state, 0.35)) {
        applyEffects(state, { health: -10 });
        randomInjury(state, 0.6);
      }
    }
  } else p.flags.trainLoad = 0;

  const ev = drawEvent(state);
  if (ev) { state.pendingEvent = ev; state.phase = 'event'; }
  else proceedToMatchOrEndWeek(state);
}

export const getEvent = (state) => getEventView(state);
export const resolveEvent = (state, optionIndex) => resolveEventOption(state, optionIndex);

export function maybeNpcIntro(state, returnNext = 'action') {
  const p = state.player;
  const f = p.flags;
  if (p.legacy || returnNext === 'end') return false;
  const sportStages = ['junior', 'middle', 'high', 'college', 'nfl'];
  let role = null;
  if (!f.intro_coach && sportStages.includes(p.stage)) role = 'coach';
  else if (!f.intro_rival && ['middle', 'high', 'college', 'nfl'].includes(p.stage)) role = 'rival';
  else if (!f.intro_agent && (f.hasAgent || f.declaredDraft || p.stage === 'nfl')) role = 'agent';
  else if (!f.intro_partner && p.npcs.partnerName) role = 'partner';
  if (!role) return false;
  f[`intro_${role}`] = true;
  state.introReturnNext = returnNext;
  state.pendingEvent = { id: 'npc_intro', data: { role } };
  state.phase = 'event';
  return true;
}

export function maybePositionChoice(state, returnNext = 'action') {
  const p = state.player;
  const sportStages = ['junior', 'middle', 'high', 'college', 'nfl'];
  if (p.legacy || p.position || !sportStages.includes(p.stage) || returnNext === 'end') return false;
  state.positionReturnNext = returnNext;
  state.pendingEvent = { id: 'position_choice' };
  state.phase = 'event';
  return true;
}

export function maybePositionSpecialization(state, returnNext = 'action') {
  const p = state.player;
  const sportStages = ['junior', 'middle', 'high', 'college', 'nfl'];
  if (p.legacy || !sportStages.includes(p.stage) || !positionSpecializationDue(p, p.stage, p.age) || returnNext === 'end') return false;
  state.positionReturnNext = returnNext;
  state.pendingEvent = { id: 'position_specialization' };
  state.phase = 'event';
  return true;
}

export function continueAfterResult(state) {
  const next = state.pendingResult?.next;
  const returnNext = next || 'action';
  state.pendingResult = null;
  if (maybeNpcIntro(state, returnNext)) return;
  if (maybePositionChoice(state, returnNext)) return;
  if (maybePositionSpecialization(state, returnNext)) return;
  switch (next) {
    case 'childhood': {
      state.childhoodStep += 1;
      if (state.childhoodStep < 3) {
        const ev = drawChildhoodEvent(state);
        if (ev) { state.pendingEvent = ev; state.phase = 'event'; return; }
      }
      beginJunior(state);
      break;
    }
    case 'match': proceedToMatchOrEndWeek(state); break;
    case 'endWeek': endWeek(state); break;
    case 'offseason': advanceOffseason(state); break;
    case 'end': state.phase = 'end'; break;
    default: state.phase = 'action';
  }
}

export function shouldPlayMatch(state) {
  const p = state.player;
  return ['junior', 'middle', 'high', 'college', 'nfl'].includes(p.stage)
    && state.time.week <= SEASON_WEEKS && !!p.team && !p.injury;
}

function proceedToMatchOrEndWeek(state) {
  if (shouldPlayMatch(state)) startMatch(state);
  else endWeek(state);
}

function naturalDevelopment(state) {
  const p = state.player;
  for (const k of PHYSICAL_STATS) {
    if (p.age < 26 && p.stats[k] < p.potential + 15) {
      p.stats[k] = clamp(round1(p.stats[k] + 0.04 * (1 - p.stats[k] / (p.potential + 15))), 0, 100);
    }
    if (p.age > 29) {
      const decline = 0.05 * (p.age - 29) * (1.2 - p.health / 150);
      p.stats[k] = clamp(round1(p.stats[k] - decline), 0, 100);
    }
  }
  for (const k of ['footballIQ', 'composure']) {
    if (p.age < 35) p.stats[k] = clamp(round1(p.stats[k] + 0.03 * (1 - p.stats[k] / 100)), 0, 100);
  }
}

function financesTick(state) {
  const p = state.player;
  const f = p.finances;
  const cost = p.stage === 'nfl' ? 1.2 : p.stage === 'college' ? 1.05 : getCity(p.birthCityId).costIndex;
  const lifestyleMult = { simple: 0.6, standard: 1, luxueuse: 2.2 }[f.lifestyle] || 1;
  let income = 0;
  if (p.contract && p.contract.yearsLeft > 0) income += p.contract.salary / WEEKS_PER_YEAR;
  if (p.scholarship) income += p.scholarship.nilPerWeek || 0;
  for (const s of p.sponsors) income += s.perWeek;
  if (p.retirement) income += (p.retirement.pensionPerYear || 0) / WEEKS_PER_YEAR;
  const kids = ['childhood', 'junior', 'middle', 'high'].includes(p.stage) && !p.contract;
  if (kids) income += 60;
  const baseExpense = kids ? 40 : p.stage === 'college' ? 250 : p.stage === 'nfl' ? 6000 : 3000;
  let expenses = baseExpense * cost * lifestyleMult;
  if (p.scholarship?.scholarship) expenses *= 0.5;
  if (p.flags.married) expenses *= 1.3;
  f.cash = round1(f.cash + income - expenses);
  if (f.cash < 0) { f.debt = round1(f.debt - f.cash); f.cash = 0; }
  if (f.debt > 0) f.debt = round1(f.debt * 1.005);
  if (f.debt > 100000 && !p.flags.bankruptcy) {
    p.flags.bankruptcy = true;
    addHistory(state, 'Faillite personnelle : plus de 100 000 $ de dettes.');
  }
  p.flags.lastIncome = Math.round(income);
  p.flags.lastExpenses = Math.round(expenses);
}

function weeklyTick(state) {
  const p = state.player;
  if (p.injury) {
    p.injury.weeksLeft -= 1;
    p.health = clamp(round1(p.health - 1), 0, 100);
    if (p.injury.weeksLeft <= 0) {
      p.injury = null;
      addHistory(state, 'Retour de blessure : tu es de nouveau disponible !');
      applyEffects(state, { morale: 6 });
    }
  } else {
    p.health = clamp(round1(p.health + (p.stage === 'nfl' ? 0.2 : 0.5)), 0, 100);
  }
  if (p.age < 18) {
    const minW = healthyWeight(p.heightCm, 16.5);
    if (p.weightKg < minW) p.weightKg = round1(p.weightKg + 0.2);
  }
  if ((p.stage === 'retired' || p.stage === 'reconversion') && !p.flags.trainingRetired) {
    p.weightKg = round1(p.weightKg + 0.1);
  }
  if (p.flags.junkfoodKid && chance(state, 0.08)) p.weightKg = round1(p.weightKg + 0.2);
  if (!p.injury && chance(state, physicalModifiers(p).injuryRisk * 0.25)) randomInjury(state, 0.7);

  naturalDevelopment(state);
  financesTick(state);
  p.sponsors = p.sponsors.filter((s) => { s.weeksLeft -= 1; return s.weeksLeft > 0; });
  p.morale = clamp(round1(p.morale + (50 - p.morale) * 0.02), 0, 100);
}

export function endWeek(state) {
  weeklyTick(state);
  if (state.time.week < WEEKS_PER_YEAR) {
    state.time.week += 1;
    state.phase = 'action';
  } else {
    processOffseason(state);
  }
}

export function processOffseason(state) {
  const p = state.player;
  const nextAge = age(state) + 1;
  const q = [];
  p.finances.investments = round1(p.finances.investments * 1.05);

  switch (p.stage) {
    case 'middle':
      if (nextAge >= 14 && !p.position) q.push('position_choice');
      break;
    case 'high':
      if (nextAge >= 18) {
        if (positionSpecializationDue(p, 'high', nextAge)) q.push('position_specialization');
        if (!p.scholarship) {
          if (p.offers.length === 0) generateCollegeOffers(state);
          if (p.offers.length > 0) q.push('college_choice');
          else q.push('walkon_choice');
        }
      } else {
        generateCollegeOffers(state);
        if (p.offers.length) {
          addHistory(state, `${p.offers.length} offre(s) d’université (${computeStars(state)} étoiles de recrutement).`);
        }
      }
      break;
    case 'college':
      p.career.seasonsCollege += 1;
      honorsCheck(state);
      if (!p.flags.draftDone) {
        if (p.flags.declaredDraft) {
          if (!p.flags.combineDone) q.push('combine');
          q.push('draft_day');
        } else if (nextAge >= 21) q.push('declare_draft');
      }
      break;
    case 'nfl':
      if (positionSpecializationDue(p, 'nfl', nextAge)) q.push('position_specialization');
      p.career.seasonsPro += 1;
      honorsCheck(state);
      if (nextAge >= 36) q.push('forced_retirement');
      else if (p.contract) {
        p.contract.yearsLeft -= 1;
        if (p.contract.yearsLeft <= 0) q.push('contract_end');
        else if (nextAge >= 30) q.push('retirement_choice');
      } else if (nextAge >= 30) q.push('retirement_choice');
      break;
    case 'retired':
    case 'reconversion':
      if (p.retirement) {
        if (!p.retirement.path) q.push('reconversion_path');
        else q.push('reconversion_year');
        if (state.time.year >= p.retirement.hofVoteYear && p.retirement.hallOfFame === null) q.push('hof_vote');
        if (nextAge >= 50) q.push('life_end');
      }
      break;
    default:
      break;
  }
  state.offseasonQueue = q;
  advanceOffseason(state);
}

export function advanceOffseason(state) {
  const p = state.player;
  if (p.stage === 'college' && p.flags.declaredDraft && !p.flags.draftDone
    && !state.offseasonQueue.includes('draft_day')) {
    state.offseasonQueue.unshift('draft_day');
    if (!p.flags.combineDone) state.offseasonQueue.unshift('combine');
  }
  if (p.stage === 'college' && p.flags.draftDone && !p.flags.undraftedHandled
    && p.career.draft && !p.career.draft.round) {
    p.flags.undraftedHandled = true;
    state.offseasonQueue.unshift('undrafted');
  }
  if (p.flags.forceWalkon && !p.flags.walkonDone) {
    p.flags.forceWalkon = false;
    state.offseasonQueue.unshift('walkon_choice');
  }
  if (state.offseasonQueue.length > 0) {
    state.pendingEvent = { id: state.offseasonQueue.shift() };
    state.phase = 'event';
    return;
  }
  finalizeNewYear(state);
}

function finalizeNewYear(state) {
  const p = state.player;
  state.time.year += 1;
  state.time.week = 1;
  updateDerived(state);

  if (p.stage === 'junior' && p.age >= 11) {
    p.stage = 'middle';
    p.team = localTeam(state, 'middle');
    addHistory(state, `Entrée au collège : ${p.team.name}. Les plaquages deviennent sérieux.`);
  } else if (p.stage === 'middle' && p.age >= 14) {
    p.stage = 'high';
    p.team = localTeam(state, 'high');
    addHistory(state, `Entrée au lycée : ${p.team.name}. Les recruteurs ouvrent leurs carnets.`);
  } else if (p.stage === 'high' && p.age >= 18) {
    if (p.scholarship) {
      p.stage = 'college';
      addHistory(state, `Bienvenue à l’université : ${p.team.name}.`);
    } else {
      p.flags.prepYears = (p.flags.prepYears || 0) + 1;
      addHistory(state, 'Année de plus sans université. Il faut rebondir.');
    }
  } else if (p.stage === 'college') {
    if (p.contract) {
      p.stage = 'nfl';
      addHistory(state, `Bienvenue en NFL avec ${p.team.name} !`);
    } else if (p.age >= 24) {
      applyRetirement(state, 'fin de cursus sans contrat');
    }
  } else if (p.stage === 'retired' && p.retirement?.path) {
    p.stage = 'reconversion';
  }

  if (p.age < 18) {
    const minW = healthyWeight(p.heightCm, 16.5);
    if (p.weightKg < minW) p.weightKg = minW;
  }
  state.pendingEvent = null;
  state.pendingResult = null;
  state.match = null;
  state.phase = 'action';
  if (!maybeNpcIntro(state, 'action') && !maybePositionChoice(state, 'action')) maybePositionSpecialization(state, 'action');
}

export function invest(state, amount) {
  const f = state.player.finances;
  const val = Math.min(amount, f.cash);
  if (val <= 0) return 0;
  f.cash = round1(f.cash - val);
  f.investments = round1(f.investments + val);
  return val;
}

export function divest(state, amount) {
  const f = state.player.finances;
  const val = Math.min(amount, f.investments);
  if (val <= 0) return 0;
  f.investments = round1(f.investments - val);
  f.cash = round1(f.cash + val);
  return val;
}

export function setLifestyle(state, lifestyle) {
  if (['simple', 'standard', 'luxueuse'].includes(lifestyle)) state.player.finances.lifestyle = lifestyle;
}

export function endStory(state) {
  if (!state.player.legacy) computeLegacy(state);
  state.pendingResult = null;
  state.pendingEvent = null;
  state.phase = 'end';
}

export const weekLabel = (state) => `Semaine ${state.time.week}/${WEEKS_PER_YEAR} · ${state.time.year}`;
export const isOffseasonWeek = (state) => state.time.week > SEASON_WEEKS;
export { overall, bmi, idealBMIRange, age };
