import { chance, randInt, rand, clamp, pick } from './rng.js';
import { effectiveStat, overall, physicalModifiers } from './physical.js';
import { age, addHistory, applyEffects, fullName } from './state.js';
import { NFL_TEAMS, teamFullName } from '../data/teams.js';
import { COLLEGES } from '../data/colleges.js';
import { getCity } from '../data/cities.js';
import { playerPositionIds, getPositionTrack, positionLabel } from '../data/positions.js';

const OFF_SKILL = ['QB', 'RB', 'WR', 'TE'];
const OFF_POSITIONS = ['QB', 'RB', 'WR', 'TE', 'OL'];
const DEF_POSITIONS = ['DL', 'LB', 'CB', 'S'];

function hasPosition(player, ...ids) {
  const current = playerPositionIds(player);
  return ids.some((id) => current.includes(id));
}

const OFFENSE_CHOICES = {
  QB: [
    { id: 'short', label: 'Passe courte', hint: 'QI Foot · lecture rapide de la défense' },
    { id: 'deep', label: 'Passe profonde', hint: 'Sang-froid · gros gain ou interception' },
    { id: 'playaction', label: 'Play-action', hint: 'Sang-froid · déséquilibrer la défense' },
  ],
  RB: [
    { id: 'run', label: 'Course intérieure', hint: 'Force et vitesse · gains après contact' },
    { id: 'short', label: 'Option de check-down', hint: 'Agilité · solution de passe sûre' },
    { id: 'deep', label: 'Route profonde', hint: 'Vitesse · gros gain ou interception' },
  ],
  WR: [
    { id: 'short', label: 'Route courte', hint: 'Agilité · réception sûre' },
    { id: 'deep', label: 'Route profonde', hint: 'Vitesse · gros gain ou interception' },
    { id: 'run', label: 'End-around', hint: 'Vitesse · course après la réception' },
  ],
  TE: [
    { id: 'run', label: 'Blocage et course', hint: 'Force · ouvrir la brèche' },
    { id: 'short', label: 'Route courte', hint: 'Agilité · option de passe' },
    { id: 'playaction', label: 'Play-action', hint: 'Force · fixer les défenseurs' },
  ],
  OL: [
    { id: 'run', label: 'Ouvrir la brèche', hint: 'Force · protéger la course' },
    { id: 'short', label: 'Protection de passe', hint: 'Endurance · protéger le quarterback' },
  ],
};

const DEFENSE_CHOICES = {
  DL: [
    { id: 'blitz', label: 'Pass rush', hint: 'Force · sack ou pression sur le QB' },
    { id: 'runstop', label: 'Stopper la course', hint: 'Endurance · plaquages dans la brèche' },
  ],
  LB: [
    { id: 'blitz', label: 'Blitz', hint: 'Force · sack ou gros gain adverse' },
    { id: 'coverage', label: 'Zone de couverture', hint: 'QI Foot · défendre la passe' },
    { id: 'runstop', label: 'Stopper la course', hint: 'Endurance · plaquages' },
  ],
  CB: [
    { id: 'coverage', label: 'Couverture serrée', hint: 'Agilité · interception possible' },
    { id: 'blitz', label: 'Blitz de corner', hint: 'Vitesse · surprendre le quarterback' },
  ],
  S: [
    { id: 'coverage', label: 'Lecture de la passe', hint: 'QI Foot · interception possible' },
    { id: 'runstop', label: 'Dernier rempart', hint: 'Vitesse · plaquage derrière la ligne' },
    { id: 'blitz', label: 'Blitz de safety', hint: 'Sang-froid · pression surprise' },
  ],
};

export function playerMatchUnits(player) {
  const ids = playerPositionIds(player);
  const units = new Set();
  if (ids.some((id) => OFF_POSITIONS.includes(id))) units.add('offense');
  if (ids.some((id) => DEF_POSITIONS.includes(id))) units.add('defense');
  if (ids.includes('K')) units.add('special');
  if (!units.size) {
    const side = getPositionTrack(player.positionTrack)?.side;
    if (side === 'twoWay') { units.add('offense'); units.add('defense'); }
    else if (side) units.add(side);
  }
  return units;
}

function positionIdsForUnit(player, unit) {
  const allowed = unit === 'offense' ? OFF_POSITIONS : DEF_POSITIONS;
  const current = playerPositionIds(player).filter((id) => allowed.includes(id));
  if (current.length) return current;
  return (getPositionTrack(player.positionTrack)?.options || []).filter((id) => allowed.includes(id));
}

function optionsForUnit(player, unit) {
  const map = unit === 'offense' ? OFFENSE_CHOICES : DEFENSE_CHOICES;
  const seen = new Set();
  const options = [];
  for (const position of positionIdsForUnit(player, unit)) {
    for (const option of map[position] || []) {
      if (seen.has(option.id)) continue;
      seen.add(option.id);
      options.push(option);
    }
  }
  return options;
}

const KEY_MOMENTS = [3, 6, 9];
const TOTAL_MOMENTS = 12;

export function teamRating(state) {
  const p = state.player;
  const ov = overall(p);
  const prestige = p.team?.prestige ?? 2;
  let base = 30;
  if (p.stage === 'junior' || p.stage === 'middle') base = 28 + (ov - 20) * 0.25;
  else if (p.stage === 'high') base = 32 + (p.flags.stars || 2) * 3 + (ov - 40) * 0.3;
  else if (p.stage === 'college') base = 38 + prestige * 4 + (ov - 50) * 0.3;
  else if (p.stage === 'nfl') base = 52 + prestige * 2 + (ov - 60) * 0.35;
  return base + p.relations.coach / 25 + (p.morale - 50) / 40;
}

export function generateOpponent(state) {
  const p = state.player;
  if (p.stage === 'nfl') {
    const t = pick(state, NFL_TEAMS.filter((x) => x.id !== p.team?.id));
    return { name: teamFullName(t), rating: 52 + t.prestige * 3 + rand(state, -8, 8), colors: t.colors };
  }
  if (p.stage === 'college') {
    const c = pick(state, COLLEGES);
    return { name: c.short, rating: 38 + c.prestige * 5 + rand(state, -6, 6), colors: c.colors };
  }
  const city = getCity(p.birthCityId);
  const rivals = ['North', 'East', 'West', 'Central', 'Riverside', 'Oakdale', 'Jefferson', 'Lincoln'];
  const base = p.stage === 'high' ? 32 : 26;
  return {
    name: `${pick(state, rivals)} High (${city.city})`,
    rating: base + rand(state, 0, p.stage === 'high' ? 26 : 20),
    colors: ['#555555', '#999999'],
  };
}

export function startMatch(state) {
  const p = state.player;
  const opp = generateOpponent(state);
  state.match = {
    opp,
    teamRating: teamRating(state),
    oppRating: opp.rating,
    teamName: p.team?.name ?? 'Équipe locale',
    scoreUs: 0,
    scoreThem: 0,
    moment: 0,
    totalMoments: TOTAL_MOMENTS,
    possession: chance(state, 0.5) ? 'us' : 'them',
    log: [`🏈 ${p.team?.name ?? 'Ton équipe'} vs ${opp.name} — coup d'envoi !`],
    awaitChoice: null,
    lastChoiceMoment: 0,
    done: false,
    edgeMod: 0,
    turnoverMod: 0,
    stats: { yards: 0, tds: 0, tackles: 0, sacks: 0, ints: 0, fg: 0 },
  };
  state.phase = 'match';
  simulateUntilChoice(state);
}

const log = (m, text) => { m.log.push(text); if (m.log.length > 60) m.log.shift(); };

function playerShare(state) {
  const p = state.player;
  const ov = overall(p);
  return clamp(ov / Math.max(40, state.match.teamRating) * 0.35, 0.08, 0.55);
}

function simulateMoment(state) {
  const m = state.match;
  const p = state.player;
  m.moment += 1;
  const offense = m.possession;
  const offRating = (offense === 'us' ? m.teamRating : m.oppRating) + (offense === 'us' ? m.edgeMod : -m.edgeMod);
  const defRating = offense === 'us' ? m.oppRating : m.teamRating;
  const edge = offRating - defRating + rand(state, -8, 8);
  const tdProb = clamp(0.2 + edge * 0.004, 0.06, 0.5);
  const fgProb = clamp(0.12 + edge * 0.002, 0.04, 0.22);
  const turnoverProb = clamp(0.09 - edge * 0.002 + m.turnoverMod, 0.03, 0.2);
  const share = playerShare(state);
  const offName = offense === 'us' ? m.teamName : m.opp.name;

  if (chance(state, tdProb)) {
    const points = chance(state, 0.95) ? 7 : 6;
    if (offense === 'us') m.scoreUs += points; else m.scoreThem += points;
    const yards = randInt(state, 15, 55);
    let who = '';
    if (offense === 'us' && hasPosition(p, ...OFF_SKILL) && chance(state, share * 1.6)) {
      m.stats.yards += yards; m.stats.tds += 1;
      who = ` — ${fullName(p)} ${hasPosition(p, 'QB') ? 'trouve une passe de' : 'marche sur'} ${yards} yards, TOUCHDOWN !`;
    }
    log(m, `🎯 Touchdown ${offName} (${yards} yards)${who} [${m.scoreUs}-${m.scoreThem}]`);
    m.possession = offense === 'us' ? 'them' : 'us';
    return;
  }
  if (chance(state, fgProb)) {
    if (offense === 'us') {
      m.scoreUs += 3;
      if (hasPosition(p, 'K')) m.stats.fg += 1;
    } else m.scoreThem += 3;
    log(m, `🥅 Field goal ${offName} [${m.scoreUs}-${m.scoreThem}]`);
    m.possession = offense === 'us' ? 'them' : 'us';
    return;
  }
  if (chance(state, turnoverProb)) {
    const isInt = chance(state, 0.55);
    log(m, isInt ? `⚠️ Interception de ${offense === 'us' ? m.opp.name : m.teamName} !` : `⚠️ Fumble récupéré par ${offense === 'us' ? m.opp.name : m.teamName} !`);
    if (offense === 'them' && hasPosition(p, ...DEF_POSITIONS)) {
      if (isInt && (hasPosition(p, 'CB', 'S')) && chance(state, 0.35)) { m.stats.ints += 1; log(m, `   → Interception de ${fullName(p)} !`); }
      else if (chance(state, 0.3)) m.stats.tackles += 1;
    }
    m.possession = offense === 'us' ? 'them' : 'us';
    return;
  }
  const yards = randInt(state, 2, 18);
  if (offense === 'us' && hasPosition(p, ...OFF_SKILL) && chance(state, share)) {
    m.stats.yards += Math.round(yards * (hasPosition(p, 'QB') ? 1.4 : 1));
  }
  if (offense === 'them' && hasPosition(p, ...DEF_POSITIONS) && chance(state, 0.3)) {
    m.stats.tackles += 1;
    if ((hasPosition(p, 'DL', 'LB')) && chance(state, 0.06)) { m.stats.sacks += 1; log(m, `💥 Sack de ${fullName(p)} !`); }
  }
  if (chance(state, 0.5)) log(m, `${offName} gagne ${yards} yards.`);
  if (chance(state, 0.7)) m.possession = offense === 'us' ? 'them' : 'us';
}

export function buildChoice(state) {
  const m = state.match;
  const p = state.player;
  const diff = m.scoreUs - m.scoreThem;
  const units = playerMatchUnits(p);
  const unit = m.possession === 'us' ? 'offense' : 'defense';
  const role = positionLabel(p) || 'ton poste';
  if (m.moment >= m.totalMoments - 1 && Math.abs(diff) <= 8) {
    if (m.possession === 'us' && units.has('special')) {
      return {
        type: 'final', title: 'Field goal décisif', text: `Score serré (${m.scoreUs}-${m.scoreThem}). Le coach compte sur ton pied.`,
        options: [
          { id: 'fg', label: 'Tenter le field goal', hint: 'Sang-froid · 3 points' },
          { id: 'coach', label: 'Suivre le plan du coach', hint: 'Laisser l’attaque gérer la possession' },
        ],
      };
    }
    if (!units.has(unit)) return null;
    if (unit === 'defense') {
      return {
        type: 'final', title: 'Dernière défense décisive', text: `Score serré (${m.scoreUs}-${m.scoreThem}). Ton ajustement de ${role} change le match.`,
        options: [
          { id: 'press', label: 'Pressing agressif', hint: 'Force · turnover possible, gros gain adverse aussi' },
          { id: 'prevent', label: 'Défense de prévention', hint: 'Discipline · limiter les gros gains' },
        ],
      };
    }
    const options = [
      { id: 'hurry', label: 'No-huddle : accélérer', hint: 'Plus de yards, plus de risque de turnover' },
      { id: 'safe', label: 'Jeu prudent', hint: 'Gérer le match sans risque inutile' },
    ];
    if (diff > 0 && hasPosition(p, 'QB')) options.push({ id: 'kneel', label: 'Genou au sol', hint: 'Geler l’horloge et préserver la victoire' });
    return { type: 'final', title: 'Dernière possession décisive', text: `Score serré (${m.scoreUs}-${m.scoreThem}). Ton appel de ${role} change le match.`, options };
  }
  if (m.possession === 'us' && m.moment === 6 && (units.has('offense') || units.has('special')) && chance(state, 0.4)) {
    if (units.has('special')) {
      return {
        type: 'fourth', title: '4e down · équipes spéciales', text: 'Le coach te regarde : ton pied peut changer le match.',
        options: [
          { id: 'fg', label: 'Tenter le field goal', hint: 'Sang-froid · 3 points presque assurés' },
          { id: 'coach', label: 'Suivre le plan du coach', hint: 'Laisser le staff choisir' },
        ],
      };
    }
    const goLabel = hasPosition(p, 'OL') ? 'Gagner la bataille des lignes' : hasPosition(p, 'QB') ? 'Tenter le 4e down' : 'Être l’option du 4e down';
    return {
      type: 'fourth', title: '4e down !', text: `Le coach attend ta réponse de ${role} : que fait-on ?`,
      options: [
        { id: 'go', label: goLabel, hint: 'QI Foot et sang-froid' },
        { id: 'coach', label: 'Suivre le plan du coach', hint: 'Laisser le staff choisir' },
      ],
    };
  }
  if (m.possession === 'us') {
    if (!units.has('offense')) return null;
    const options = optionsForUnit(p, 'offense');
    if (!options.length) return null;
    return {
      type: 'offense', title: `À toi de jouer (attaque) · ${role}`, text: 'Choisis ton action : tes stats décident de la réussite.',
      options,
    };
  }
  if (!units.has('defense')) return null;
  const options = optionsForUnit(p, 'defense');
  if (!options.length) return null;
  return {
    type: 'defense', title: `À toi de jouer (défense) · ${role}`, text: 'L’adversaire prépare son action. Ton ajustement :',
    options,
  };
}

function simulateUntilChoice(state) {
  const m = state.match;
  let guard = 0;
  while (m && !m.done && !m.awaitChoice && guard++ < 50) {
    const isKey = KEY_MOMENTS.includes(m.moment + 1) || (m.moment + 1 >= m.totalMoments - 1 && Math.abs(m.scoreUs - m.scoreThem) <= 8);
    if (isKey && m.moment + 1 <= m.totalMoments && m.lastChoiceMoment !== m.moment + 1) {
      m.lastChoiceMoment = m.moment + 1;
      const choice = buildChoice(state);
      if (choice) { m.awaitChoice = choice; return; }
    }
    if (m.moment >= m.totalMoments) { finishMatch(state); return; }
    simulateMoment(state);
  }
  if (m && m.moment >= m.totalMoments && !m.done) finishMatch(state);
}

export const getMatchChoice = (state) => (state.match && !state.match.done ? state.match.awaitChoice : null);

function successProbability(state, skill) {
  const m = state.match;
  const p = state.player;
  const edge = m.teamRating - m.oppRating;
  return clamp(
    0.5 + (effectiveStat(p, skill) - 50) * 0.007 + edge * 0.004 + (p.stats.footballIQ - 50) * 0.002,
    0.15, 0.9
  );
}

function matchChoiceSkill(player, optionId, offense) {
  if (offense) {
    if (optionId === 'run') return hasPosition(player, 'WR') && !hasPosition(player, 'RB', 'QB', 'TE') ? 'speed' : 'strength';
    if (optionId === 'short') {
      if (hasPosition(player, 'OL') && !hasPosition(player, ...OFF_SKILL)) return 'endurance';
      return hasPosition(player, 'QB') ? 'footballIQ' : 'agility';
    }
    if (optionId === 'deep') return hasPosition(player, 'QB') ? 'composure' : 'speed';
    return 'composure';
  }
  if (optionId === 'blitz') {
    if (hasPosition(player, 'CB')) return 'speed';
    if (hasPosition(player, 'S')) return 'composure';
    return 'strength';
  }
  if (optionId === 'coverage') return hasPosition(player, 'CB') ? 'agility' : 'footballIQ';
  return 'endurance';
}

export function resolveMatchChoice(state, optionId) {
  const m = state.match;
  const p = state.player;
  const choice = m.awaitChoice;
  if (!choice || !choice.options.some((option) => option.id === optionId)) return;
  m.awaitChoice = null;
  const name = fullName(p);

  if (choice.type === 'final') {
    if (optionId === 'kneel') {
      log(m, `😤 ${name} prend un genou. L’horloge s écoule, la victoire est préservée !`);
      m.moment = m.totalMoments;
      finishMatch(state);
      return;
    }
    if (optionId === 'fg') {
      if (chance(state, clamp(0.75 + p.stats.composure * 0.002, 0.5, 0.95))) {
        m.scoreUs += 3;
        if (hasPosition(p, 'K')) m.stats.fg += 1;
        log(m, `🥅 Field goal décisif réussi ! [${m.scoreUs}-${m.scoreThem}]`);
      } else log(m, '❌ Field goal décisif manqué !');
      m.possession = 'them';
      simulateUntilChoice(state);
      return;
    }
    if (optionId === 'press') {
      m.edgeMod += 6;
      m.turnoverMod += 0.04;
      log(m, '🛡️ Pressing agressif : la défense attaque la ligne de scrimmage !');
    } else if (optionId === 'prevent') {
      m.edgeMod += 3;
      m.turnoverMod = Math.max(-0.04, m.turnoverMod - 0.03);
      log(m, '🧱 Défense de prévention : on protège les zones profondes.');
    } else if (optionId === 'hurry') {
      m.edgeMod += 8;
      m.turnoverMod += 0.05;
      log(m, '⚡ No-huddle : le tempo s accélère !');
    } else if (optionId === 'coach') {
      log(m, '📋 Tu suis le plan du staff pour cette possession.');
    } else {
      m.edgeMod += 2;
      log(m, '🧱 Jeu prudent, on garde le contrôle.');
    }
    simulateUntilChoice(state);
    return;
  }

  if (choice.type === 'fourth') {
    if (optionId === 'coach') {
      log(m, '📋 Tu laisses le staff choisir sur ce 4e down.');
      simulateUntilChoice(state);
      return;
    }
    if (optionId === 'punt') {
      log(m, '🦵 Punt : on rend la balle.');
      m.possession = 'them';
    } else if (optionId === 'fg') {
      if (chance(state, clamp(0.75 + p.stats.composure * 0.002, 0.5, 0.95))) {
        m.scoreUs += 3;
        if (hasPosition(p, 'K')) m.stats.fg += 1;
        log(m, `🥅 Field goal réussi ! [${m.scoreUs}-${m.scoreThem}]`);
      } else log(m, '❌ Field goal manqué !');
      m.possession = 'them';
    } else {
      const prob = successProbability(state, 'footballIQ');
      if (chance(state, prob)) {
        const yards = randInt(state, 4, 14);
        log(m, `✅ 4e down converti ! ${yards} yards gagnés.`);
        if (hasPosition(p, ...OFF_SKILL)) m.stats.yards += yards;
      } else {
        log(m, '❌ 4e down échoué, turnover on downs !');
        m.possession = 'them';
      }
    }
    simulateUntilChoice(state);
    return;
  }

  const offense = choice.type === 'offense';
  const skill = matchChoiceSkill(p, optionId, offense);
  const prob = successProbability(state, skill);
  const success = chance(state, prob);
  const offensiveLine = offense && hasPosition(p, 'OL') && !hasPosition(p, ...OFF_SKILL);

  if (offense) {
    if (optionId === 'run') {
      if (success) {
        const yards = randInt(state, 8, 26);
        if (offensiveLine) log(m, `✅ Blocage offensif réussi : la course gagne ${yards} yards.`);
        else log(m, `✅ Course réussie : ${yards} yards${hasPosition(p, ...OFF_SKILL) ? ` pour ${name}` : ''}.`);
        if (hasPosition(p, ...OFF_SKILL)) m.stats.yards += yards;
        if (chance(state, 0.22)) { m.scoreUs += 7; if (hasPosition(p, ...OFF_SKILL)) { m.stats.tds += 1; } log(m, `🎯 TOUCHDOWN ! [${m.scoreUs}-${m.scoreThem}]`); m.possession = 'them'; }
      } else log(m, offensiveLine ? '❌ Blocage dominé, course stoppée pour un petit gain.' : '❌ Course stoppée pour un petit gain.');
    } else if (optionId === 'short') {
      if (success) {
        const yards = randInt(state, 6, 19);
        log(m, offensiveLine ? `✅ Protection solide : passe courte complétée de ${yards} yards.` : `✅ Passe courte complétée, ${yards} yards.`);
        if (hasPosition(p, ...OFF_SKILL)) m.stats.yards += yards;
        if (chance(state, 0.12)) { m.scoreUs += 7; if (hasPosition(p, ...OFF_SKILL)) m.stats.tds += 1; log(m, `🎯 TOUCHDOWN ! [${m.scoreUs}-${m.scoreThem}]`); m.possession = 'them'; }
      } else log(m, offensiveLine ? '❌ Protection percée, passe précipitée.' : '❌ Passe incomplète.');
    } else if (optionId === 'deep') {
      if (success) {
        const yards = randInt(state, 25, 55);
        log(m, `🚀 Bombe réussie : ${yards} yards !`);
        if (hasPosition(p, ...OFF_SKILL)) m.stats.yards += yards;
        if (chance(state, 0.45)) { m.scoreUs += 7; if (hasPosition(p, ...OFF_SKILL)) m.stats.tds += 1; log(m, `🎯 TOUCHDOWN ! [${m.scoreUs}-${m.scoreThem}]`); m.possession = 'them'; }
      } else if (chance(state, 0.35)) {
        log(m, '🚨 INTERCEPTION sur la passe profonde !');
        m.possession = 'them';
      } else log(m, '❌ Passe profonde incomplète.');
    } else {
      if (success) {
        const yards = randInt(state, 15, 40);
        log(m, `🎭 Play-action payante : ${yards} yards.`);
        if (hasPosition(p, ...OFF_SKILL)) m.stats.yards += yards;
        if (chance(state, 0.3)) { m.scoreUs += 7; if (hasPosition(p, ...OFF_SKILL)) m.stats.tds += 1; log(m, `🎯 TOUCHDOWN ! [${m.scoreUs}-${m.scoreThem}]`); m.possession = 'them'; }
      } else if (chance(state, 0.25)) {
        log(m, '💥 Sack sur la play-action !');
        m.possession = chance(state, 0.3) ? 'them' : 'us';
      } else log(m, '❌ Play-action sans suite.');
    }
  } else {
    if (optionId === 'blitz') {
      if (success) {
        log(m, `💥 Blitz payant : sack dans le backfield${hasPosition(p, ...DEF_POSITIONS) ? ` de ${name}` : ''} !`);
        if (hasPosition(p, ...DEF_POSITIONS)) m.stats.sacks += 1;
        if (chance(state, 0.15)) { log(m, '   → Fumble récupéré !'); m.possession = 'us'; }
      } else {
        const yards = randInt(state, 15, 35);
        log(m, `❌ Blitz anticipé, gros gain adverse de ${yards} yards.`);
        if (chance(state, 0.25)) { m.scoreThem += 7; log(m, `🎯 Touchdown adverse [${m.scoreUs}-${m.scoreThem}]`); }
      }
    } else if (optionId === 'coverage') {
      if (success) {
        if (chance(state, 0.3)) {
          log(m, `🙌 Interception${(hasPosition(p, 'LB', 'CB', 'S')) ? ` de ${name}` : ''} !`);
          if (hasPosition(p, 'LB', 'CB', 'S')) m.stats.ints += 1;
          m.possession = 'us';
        } else log(m, '✅ Couverture parfaite, passe incomplète.');
      } else log(m, '❌ Réception adverse sur ta couverture.');
    } else {
      if (success) {
        log(m, `🛡️ Course stoppée${hasPosition(p, ...DEF_POSITIONS) ? `, plaquage de ${name}` : ''} pour perte de yards.`);
        if (hasPosition(p, ...DEF_POSITIONS)) m.stats.tackles += 1;
      } else log(m, '❌ Grosse course adverse entre les tackles.');
    }
  }
  simulateUntilChoice(state);
}

function finishMatch(state) {
  const m = state.match;
  const p = state.player;
  if (!m || m.done) return;
  m.done = true;
  const win = m.scoreUs > m.scoreThem;
  const tie = m.scoreUs === m.scoreThem;
  const s = m.stats;
  const rating = clamp(Math.round(50 + s.yards / 12 + s.tds * 8 + s.tackles * 2 + s.sacks * 6 + s.ints * 10 + s.fg * 3 + (win ? 6 : tie ? 0 : -6)), 0, 100);

  p.career.games += 1;
  if (win) p.career.wins += 1;
  p.career.yards += s.yards;
  p.career.tds += s.tds;
  p.career.tackles += s.tackles;
  p.career.sacks += s.sacks;
  p.career.ints += s.ints;
  p.career.fg = (p.career.fg || 0) + s.fg;
  p.career.lastRating = rating;
  p.career.perfSum = (p.career.perfSum || 0) + rating;
  p.career.perfGames = (p.career.perfGames || 0) + 1;
  p.flags.lastRating = rating;

  applyEffects(state, {
    morale: win ? 6 : tie ? 0 : -5,
    stats: { reputation: clamp(Math.round(rating / 30), 0, 3) + (win ? 1 : 0) },
    rel: { coach: win ? 3 : -2, friends: 1 },
  });

  const stageRisk = p.stage === 'nfl' ? 0.05 : p.stage === 'college' ? 0.035 : 0.02;
  const risk = stageRisk + physicalModifiers(p).injuryRisk + (100 - p.health) * 0.0008;
  let injuryText = '';
  if (chance(state, risk)) {
    const injuries = [
      { label: 'Entorse de cheville', weeks: randInt(state, 2, 5) },
      { label: 'Déchirure musculaire', weeks: randInt(state, 3, 8) },
      { label: 'Commotion cérébrale', weeks: randInt(state, 3, 6) },
      { label: 'Épaule blessée', weeks: randInt(state, 4, 10) },
      { label: 'Genou touché', weeks: randInt(state, 8, 20) },
    ];
    const inj = pick(state, injuries);
    applyEffects(state, { injury: inj, morale: -8 });
    injuryText = `\n🤕 Blessure : ${inj.label} (${inj.weeks} semaines d’arrêt).`;
    addHistory(state, `Blessure contre ${m.opp.name} : ${inj.label} (${inj.weeks} semaines).`);
  }

  const resultTxt = win ? 'Victoire' : tie ? 'Match nul' : 'Défaite';
  const summary = [
    `${resultTxt} ${m.scoreUs}-${m.scoreThem} contre ${m.opp.name}.`,
    `Tes stats : ${s.yards} yards, ${s.tds} TD, ${s.tackles} plaquages, ${s.sacks} sacks, ${s.ints} interceptions.`,
    `Note de performance : ${rating}/100.`,
  ].join('\n') + injuryText;

  addHistory(state, `${resultTxt} ${m.scoreUs}-${m.scoreThem} vs ${m.opp.name} (note ${rating}).`);
  state.match = null;
  state.pendingResult = { text: summary, summary: [], next: 'endWeek', title: 'Fin du match' };
  state.phase = 'result';
}

export function simulateMatchAuto(state) {
  let guard = 0;
  while (state.phase === 'match' && state.match && guard++ < 200) {
    const choice = getMatchChoice(state);
    if (choice) {
      const opt = pick(state, choice.options);
      resolveMatchChoice(state, opt.id);
    } else if (state.match && !state.match.done) {
      simulateUntilChoice(state);
    } else break;
  }
}
