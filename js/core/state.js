import { getCity, cityLabel } from '../data/cities.js';
import { getOrigin } from '../data/names.js';
import { buildIdentities, buildFriendIdentities, buildFamily, ensureIdentities, familyStatusText } from './npc.js';
import { hashString, randInt, pick, clamp } from './rng.js';
import { heightForAge, STAT_KEYS, STAT_LABELS, round1 } from './physical.js';

export const SAVE_KEY = 'gridiron_save_v1';
export const META_KEY = 'gridiron_meta_v1';
export const WEEKS_PER_YEAR = 12;
export const SEASON_WEEKS = 10;

export const STAGES = {
  childhood: { label: 'Enfance', min: 0, max: 7 },
  junior: { label: 'Junior (Pop Warner)', min: 8, max: 10 },
  middle: { label: 'Collège', min: 11, max: 13 },
  high: { label: 'Lycée', min: 14, max: 17 },
  college: { label: 'Université', min: 18, max: 22 },
  nfl: { label: 'NFL', min: 23, max: 99 },
  retired: { label: 'Retraite', min: 0, max: 999 },
  reconversion: { label: 'Reconversion', min: 0, max: 999 },
};

export const age = (state) => state.time.year - state.player.birthYear;
export const stageLabel = (state) => STAGES[state.player.stage]?.label ?? state.player.stage;
export const fullName = (p) => `${p.firstName} ${p.lastName}`.trim();

export function addHistory(state, text) {
  state.player.history.push({ year: state.time.year, age: age(state), text });
  if (state.player.history.length > 400) state.player.history.shift();
}

export function createInitialState(creation, meta = null) {
  const seed = (creation.seed ?? hashString(JSON.stringify(creation) + Date.now())) >>> 0;
  const tmp = { rng: { s: seed } };
  const city = getCity(creation.birthCityId);
  const origin = getOrigin(creation.origin);
  const targetHeight = clamp(Math.round(creation.targetHeightCm || 185), 160, 210);
  const birthYear = creation.birthYear ?? 2000;
  const metaBonus = meta ? Math.min(10, Math.floor((meta.totalPoints || 0) / 50) * 2) : 0;

  const stats = {};
  for (const k of STAT_KEYS) stats[k] = randInt(tmp, 3, 8);
  const birthHeight = heightForAge(targetHeight, 0);
  const birthWeight = Math.round(14 * ((birthHeight / 100) ** 2) * 10) / 10;
  const identities = buildIdentities(tmp.rng.s, {});
  const familySeed = tmp.rng.s;
  const family = buildFamily(familySeed, creation.lastName || 'Durand');
  identities.parents = family.parents[0];
  const friends = buildFriendIdentities(familySeed);
  if (friends.length) identities.friend = friends[0];

  const state = {
    version: 1,
    rng: { s: tmp.rng.s },
    familySeed,
    time: { year: birthYear, week: 1 },
    phase: 'event',
    childhoodStep: 0,
    player: {
      firstName: creation.firstName || 'Alex',
      lastName: creation.lastName || 'Durand',
      origin: origin.id,
      skinTone: creation.skinTone || 'medium',
      birthCityId: city.id,
      birthYear,
      age: 0,
      targetHeightCm: targetHeight,
      heightCm: birthHeight,
      weightKg: birthWeight,
      stage: 'childhood',
      position: null,
      positionOptions: [],
      positionTrack: null,
      stats,
      potential: clamp(randInt(tmp, 62, 92) + metaBonus, 20, 99),
      morale: 70,
      health: 90,
      injury: null,
      appearance: {
        hairStyle: creation.hairStyle || 'court',
        hairColor: creation.hairColor || 'noir',
        beard: 'aucune',
        tattoo: null,
        outfit: 'streetwear',
        accessory: 'aucun',
      },
      portrait: creation.portrait || { type: 'avatar', photoDataUrl: null },
      team: null,
      scholarship: null,
      contract: null,
      finances: { cash: 100, debt: 0, investments: 0, lifestyle: 'standard' },
      relations: { parents: 60, coach: 0, agent: 0, partner: 0, rival: 0, friends: 50 },
      npcs: {
        coachName: identities.coach.name,
        agentName: identities.agent.name,
        partnerName: null,
        rivalName: identities.rival.name,
        identities,
        partnerEdits: {},
        parents: family.parents,
        familyStatus: family.familyStatus,
        friends,
      },
      sponsors: [],
      offers: [],
      flags: {},
      history: [],
      career: {
        games: 0, wins: 0, yards: 0, tds: 0, tackles: 0, sacks: 0, ints: 0, fg: 0,
        probowls: 0, allpros: 0, championships: 0, seasonsPro: 0, seasonsCollege: 0,
        draft: null, lastRating: null, perfSum: 0, perfGames: 0,
      },
      retirement: null,
      legacy: null,
    },
    pendingEvent: null,
    pendingResult: null,
    introReturnNext: null,
    positionReturnNext: null,
    match: null,
    offseasonQueue: [],
  };
  ensureIdentities(state);
  addHistory(state, `Naissance à ${cityLabel(city)}. Taille adulte visée : ${targetHeight} cm.`);
  addHistory(state, familyStatusText(state));
  return state;
}

export function updateDerived(state) {
  const p = state.player;
  if (!p.portrait) p.portrait = { type: 'avatar', photoDataUrl: null };
  if (!Array.isArray(p.positionOptions)) p.positionOptions = [];
  if (p.positionTrack === undefined) p.positionTrack = null;
  if (p.position && p.flags.positionSpecialized === undefined) p.flags.positionSpecialized = !p.positionOptions.length;
  if (p.position && p.flags.twoWayConfirmed === undefined) p.flags.twoWayConfirmed = false;
  if (state.familySeed === undefined) state.familySeed = hashString(`${p.firstName}:${p.lastName}:${p.birthYear}`);
  p.age = age(state);
  ensureIdentities(state);
  if (p.age < 25) p.heightCm = heightForAge(p.targetHeightCm, p.age);
}

export function applyEffects(state, effects = {}) {
  const p = state.player;
  const summary = [];
  if (effects.stats) {
    for (const [k, v] of Object.entries(effects.stats)) {
      if (!(k in p.stats)) continue;
      p.stats[k] = clamp(round1(p.stats[k] + v), 0, 100);
      summary.push(`${STAT_LABELS[k]} ${v >= 0 ? '+' : ''}${v}`);
    }
  }
  if (effects.potential) { p.potential = clamp(p.potential + effects.potential, 20, 99); summary.push(`Potentiel ${effects.potential >= 0 ? '+' : ''}${effects.potential}`); }
  if (effects.morale) { p.morale = clamp(round1(p.morale + effects.morale), 0, 100); summary.push(`Moral ${effects.morale >= 0 ? '+' : ''}${effects.morale}`); }
  if (effects.health) { p.health = clamp(round1(p.health + effects.health), 0, 100); summary.push(`Santé ${effects.health >= 0 ? '+' : ''}${effects.health}`); }
  if (effects.cash) {
    p.finances.cash = round1(p.finances.cash + effects.cash);
    summary.push(`${effects.cash >= 0 ? '+' : ''}${Math.round(effects.cash).toLocaleString('fr-FR')} $`);
  }
  if (effects.debt) p.finances.debt = Math.max(0, round1(p.finances.debt + effects.debt));
  if (effects.weight) { p.weightKg = round1(Math.max(2, p.weightKg + effects.weight)); summary.push(`Poids ${effects.weight >= 0 ? '+' : ''}${effects.weight} kg`); }
  if (effects.rel) {
    for (const [k, v] of Object.entries(effects.rel)) {
      if (!(k in p.relations)) continue;
      p.relations[k] = clamp(p.relations[k] + v, -100, 100);
      summary.push(`Relation ${k} ${v >= 0 ? '+' : ''}${v}`);
    }
  }
  if (effects.injury) {
    p.injury = { label: effects.injury.label, weeksLeft: effects.injury.weeks };
    summary.push(`Blessure : ${effects.injury.label} (${effects.injury.weeks} semaines)`);
  }
  if (effects.flag) p.flags[effects.flag] = true;
  if (effects.flags) Object.assign(p.flags, effects.flags);
  if (effects.unflag) delete p.flags[effects.unflag];
  if (effects.lifestyle) p.finances.lifestyle = effects.lifestyle;
  if (effects.position) {
    p.position = effects.position;
    p.positionOptions = [];
    p.flags.positionSpecialized = true;
    p.flags.twoWayConfirmed = false;
  }
  if (effects.sponsor) p.sponsors.push(effects.sponsor);
  if (effects.partnerName) p.npcs.partnerName = effects.partnerName;
  return summary;
}

export function saveGame(state, storage) {
  storage.setItem(SAVE_KEY, JSON.stringify(state));
}

export function loadGame(storage) {
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw);
    if (state.version !== 1 || !state.player) return null;
    updateDerived(state);
    return state;
  } catch {
    return null;
  }
}

export function clearSave(storage) {
  storage.removeItem(SAVE_KEY);
}

export function loadMeta(storage) {
  try {
    return JSON.parse(storage.getItem(META_KEY)) || { lives: 0, totalPoints: 0, bestGrade: null };
  } catch {
    return { lives: 0, totalPoints: 0, bestGrade: null };
  }
}

export function saveMeta(meta, storage) {
  storage.setItem(META_KEY, JSON.stringify(meta));
}
