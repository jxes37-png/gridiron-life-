import { COLLEGES, getCollege } from '../data/colleges.js';
import { NFL_TEAMS, getTeam, teamFullName } from '../data/teams.js';
import { overall } from './physical.js';
import { clamp, randInt, rand, chance, pick, pickWeighted, shuffle } from './rng.js';
import { age, addHistory, applyEffects, WEEKS_PER_YEAR } from './state.js';

export const teamFromNfl = (t) => ({ kind: 'nfl', id: t.id, name: teamFullName(t), colors: t.colors, prestige: t.prestige });
export const teamFromCollege = (c) => ({ kind: 'college', id: c.id, name: c.short, colors: c.colors, prestige: c.prestige });

export function computeStars(state) {
  const p = state.player;
  const score = overall(p) + (p.potential - 50) / 6 + (p.flags.lastRating ? (p.flags.lastRating - 50) / 10 : 0);
  return clamp(Math.round((score - 32) / 9), 1, 5);
}

export function generateCollegeOffers(state) {
  const p = state.player;
  const stars = computeStars(state);
  p.flags.stars = stars;
  const count = clamp(stars + randInt(state, -1, 1), 0, 5);
  const maxPrestige = clamp(stars + 1, 1, 5);
  const pool = COLLEGES.filter((c) => c.prestige <= maxPrestige && c.prestige >= maxPrestige - 2);
  const chosen = shuffle(state, pool).slice(0, count);
  const offers = chosen.map((c) => ({ collegeId: c.id, scholarship: stars >= 2 || chance(state, 0.3) }));
  const map = new Map(p.offers.map((o) => [o.collegeId, o]));
  for (const o of offers) map.set(o.collegeId, o);
  p.offers = [...map.values()];
  return p.offers;
}

export function commitToCollege(state, collegeId, scholarship) {
  const p = state.player;
  const c = getCollege(collegeId);
  p.scholarship = {
    collegeId,
    nilPerWeek: scholarship ? 120 * c.prestige + Math.round(p.stats.reputation * 4) : 0,
    scholarship,
  };
  p.team = teamFromCollege(c);
  p.offers = [];
  addHistory(state, `Engagement avec ${c.name} (${c.conf}) — ${scholarship ? 'bourse complète' : 'walk-on sans bourse'}.`);
  applyEffects(state, { rel: { coach: 10, parents: 5 }, morale: 8, stats: { reputation: 2 } });
}

export function avgRating(player) {
  return player.career.perfGames ? player.career.perfSum / player.career.perfGames : 50;
}

export function draftScore(state) {
  const p = state.player;
  const c = p.career;
  const production = Math.min(20, c.yards / 400 + c.tds * 0.8 + c.ints * 2 + c.sacks * 1.5 + c.tackles * 0.15)
    + Math.min(10, avgRating(p) / 10);
  const combine = p.flags.combineScore ?? 8;
  return overall(p) * 0.85 + production * 0.4 + combine * 0.5 + (p.potential - 50) * 0.1 + rand(state, -5, 5);
}

export function runDraft(state) {
  const p = state.player;
  const score = draftScore(state);
  const thresholds = [[80, 1], [74, 2], [68, 3], [62, 4], [56, 5], [50, 6], [44, 7]];
  let round = null;
  for (const [min, r] of thresholds) { if (score >= min) { round = r; break; } }
  if (!round) {
    p.career.draft = { round: null, score: Math.round(score) };
    addHistory(state, `Non drafté (score ${Math.round(score)}).`);
    return p.career.draft;
  }
  const expectedPrestige = clamp(Math.round(score / 19), 1, 5);
  const team = pickWeighted(state, NFL_TEAMS, (t) => 1 + Math.max(0, 3 - Math.abs(t.prestige - expectedPrestige)));
  const pickNumber = round === 1 ? randInt(state, 1, 32) : randInt(state, 1, 24) + (round - 1) * 32;
  const salaryByRound = { 1: randInt(state, 4, 11) * 1000000, 2: 2000000, 3: 1300000, 4: 1000000, 5: 850000, 6: 780000, 7: 720000 };
  const salary = Math.round(salaryByRound[round] * (1 - (pickNumber % 32) * 0.008));
  p.career.draft = { round, pick: pickNumber, teamId: team.id, score: Math.round(score), salary };
  signNflContract(state, team, salary, 4, true);
  addHistory(state, `Draft ${state.time.year} : choisi au tour ${round}, pick n°${pickNumber} par ${teamFullName(team)} !`);
  applyEffects(state, { morale: 15, stats: { reputation: 8 }, rel: { parents: 10 } });
  return p.career.draft;
}

export function signNflContract(state, team, salary, years, rookie = false) {
  const p = state.player;
  const signingBonus = Math.round(salary * (rookie ? 0.4 : 0.25));
  p.contract = { teamId: team.id, salary, yearsLeft: years, signingBonus, rookie };
  p.team = teamFromNfl(team);
  p.finances.cash += signingBonus;
  addHistory(state, `Contrat avec ${teamFullName(team)} : ${salary.toLocaleString('fr-FR')} $/an sur ${years} ans (prime à la signature ${signingBonus.toLocaleString('fr-FR')} $).`);
}

export function signUndrafted(state) {
  const p = state.player;
  const team = pickWeighted(state, NFL_TEAMS, (t) => 6 - t.prestige);
  signNflContract(state, team, 750000, 2, true);
  p.career.draft = { ...(p.career.draft || {}), undraftedSigned: team.id };
  applyEffects(state, { morale: -5, stats: { reputation: 1 } });
  addHistory(state, `Signé comme agent libre non drafté avec ${teamFullName(team)}.`);
}

export function extensionOffer(state) {
  const p = state.player;
  const ov = overall(p);
  const base = 900000 * ((ov / 70) ** 3) * (1 + p.stats.reputation / 200) * (p.stats.charisma / 100 + 0.6);
  const salary = Math.round(clamp(base, 800000, 45000000) / 50000) * 50000;
  const years = ov >= 85 ? randInt(state, 4, 5) : randInt(state, 2, 4);
  return { salary, years, teamId: p.team?.id };
}

export function marketOffer(state) {
  const p = state.player;
  const ov = overall(p);
  const expectedPrestige = clamp(Math.round(ov / 20), 1, 5);
  const team = pickWeighted(state, NFL_TEAMS.filter((t) => t.id !== p.team?.id), (t) => 1 + Math.max(0, 3 - Math.abs(t.prestige - expectedPrestige)));
  const offer = extensionOffer(state);
  return { ...offer, teamId: team.id, salary: Math.round(offer.salary * rand(state, 0.85, 1.1)) };
}

export function honorsCheck(state) {
  const p = state.player;
  const ov = overall(p);
  if (ov >= 77 && p.stats.reputation >= 50 && chance(state, 0.5)) {
    p.career.probowls += 1;
    addHistory(state, `Sélection au Pro Bowl ${state.time.year} !`);
    applyEffects(state, { stats: { reputation: 4 }, morale: 8, cash: 50000 });
  }
  if (ov >= 84 && p.stats.reputation >= 65 && chance(state, 0.35)) {
    p.career.allpros += 1;
    addHistory(state, `Élu All-Pro ${state.time.year} !`);
    applyEffects(state, { stats: { reputation: 5 }, morale: 10 });
  }
  const teamPrestige = p.team?.prestige ?? 2;
  const titleChance = p.stage === 'nfl'
    ? 0.008 + teamPrestige * 0.008 + Math.max(0, ov - 70) * 0.004
    : 0.01 + teamPrestige * 0.01 + Math.max(0, ov - 65) * 0.003;
  if ((p.stage === 'nfl' || p.stage === 'college') && chance(state, titleChance)) {
    p.career.championships += 1;
    addHistory(state, p.stage === 'nfl' ? '🏆 Vainqueur du Super Bowl !' : '🏆 Vainqueur du bowl universitaire !');
    applyEffects(state, { stats: { reputation: 6 }, morale: 15, cash: p.stage === 'nfl' ? 150000 : 10000 });
  }
}

export function applyRetirement(state, reason) {
  const p = state.player;
  const years = p.career.seasonsPro;
  p.stage = 'retired';
  p.team = null;
  p.contract = null;
  p.scholarship = null;
  p.sponsors = p.sponsors.slice(0, 1);
  p.retirement = {
    age: age(state),
    reason,
    pensionPerYear: years >= 3 ? Math.min(years, 10) * 10000 : 0,
    hofVoteYear: state.time.year + 5,
    hallOfFame: null,
    path: null,
  };
  addHistory(state, `Retraite sportive à ${age(state)} ans (${reason}).${years >= 3 ? ` Pension : ${p.retirement.pensionPerYear.toLocaleString('fr-FR')} $/an.` : ''}`);
}

export function computeHOF(state) {
  const p = state.player;
  const c = p.career;
  const score = c.probowls * 8 + c.allpros * 12 + c.championships * 8 + Math.min(15, c.seasonsPro)
    + Math.min(15, c.yards / 2000) + Math.min(8, c.tds / 15)
    + Math.min(8, c.tackles / 250 + c.sacks / 15 + c.ints * 0.5) + avgRating(p) * 0.08 + p.stats.reputation * 0.1;
  const inducted = score >= 50;
  if (p.retirement) p.retirement.hallOfFame = inducted;
  addHistory(state, inducted ? '🏛️ Élu au Pro Football Hall of Fame !' : `Hall of Fame : non élu (score ${Math.round(score)}).`);
  return { inducted, score: Math.round(score) };
}

export function computeLegacy(state) {
  const p = state.player;
  const c = p.career;
  const money = p.finances.cash + p.finances.investments - p.finances.debt;
  const hof = p.retirement?.hallOfFame ? 20 : 0;
  const score = Math.round(
    c.probowls * 6 + c.allpros * 9 + c.championships * 6 + hof
    + Math.min(12, c.seasonsPro * 0.8) + Math.min(8, c.yards / 3000) + Math.min(6, c.tds / 20)
    + Math.min(8, c.tackles / 250 + c.sacks / 15 + c.ints * 0.5) + Math.min(8, Math.max(0, (avgRating(p) - 55) * 0.25))
    + p.stats.reputation * 0.08 + (p.stats.charisma - 50) * 0.04
    + clamp(money / 8000000, -8, 8) + (p.flags.bankruptcy ? -12 : 0)
    + (p.relations.partner >= 60 ? 4 : 0) + (p.relations.parents >= 60 ? 3 : 0)
  );
  let grade, title;
  if (score >= 80) { grade = 'S'; title = 'Légende immortelle'; }
  else if (score >= 60) { grade = 'A'; title = 'Star accomplie'; }
  else if (score >= 40) { grade = 'B'; title = 'Professionnel respecté'; }
  else if (score >= 24) { grade = 'C'; title = 'Carrière honnête'; }
  else if (score >= 10) { grade = 'D'; title = 'Rêve inachevé'; }
  else { grade = 'E'; title = 'Histoire discrète'; }
  const points = Math.max(5, Math.round(score / 2));
  p.legacy = { score, grade, title, points, money: Math.round(money) };
  state.phase = 'end';
  addHistory(state, `Héritage : ${title} (note ${score}, rang ${grade}).`);
  return p.legacy;
}

export const salaryPerWeek = (state) => (state.player.contract && state.player.contract.yearsLeft > 0
  ? state.player.contract.salary / WEEKS_PER_YEAR : 0);
