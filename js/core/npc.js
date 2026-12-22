import { PORTRAIT_FOLDERS, PORTRAIT_META } from '../data/portraits.generated.js';
import { ORIGINS, FEMALE_FIRST, SKIN_TONES, getOrigin } from '../data/names.js';
import { hashString, pick, randInt, shuffle, chance } from './rng.js';

export const NPC_ROLES = ['coach', 'agent', 'partner', 'rival', 'parents', 'doctor', 'media', 'sponsor', 'friend'];
export const MAX_FRIENDS_PER_GAME = 7;

export const ROLE_LABEL = {
  coach: 'Coach', agent: 'Agent', partner: 'Partenaire', rival: 'Rival', parents: 'Parent',
  doctor: 'Médecin', media: 'Journaliste', sponsor: 'Sponsor', friend: 'Ami',
};

export function originFromEthnie(ethnie = '') {
  const e = ethnie.toLowerCase();
  if (/antil/.test(e) && /asiat/.test(e)) return 'antillaise-asiatique';
  if (/amérind|amerind|native american|natif/.test(e)) return 'amerindienne';
  if (/afro/.test(e) && /latin/.test(e)) return 'afro-latine';
  if (/porto rico|puerto rico/.test(e)) return 'porto-ricaine';
  if (/afro/.test(e) && /asiat/.test(e)) return 'afro-asiatique';
  if (/métis|metis|mixte/.test(e)) return 'mixte';
  if (/antil|carib|creole|créole/.test(e)) return 'antillaise';
  if (/afro|africain|ébène|ebene|black|noir/.test(e)) return /afro/.test(e) ? 'africain-americain' : 'africain';
  if (/caucas|blanc|europe|white/.test(e)) return 'caucasien';
  if (/hispan|latino|latina|mexicain|espagnol/.test(e)) return 'hispanique';
  if (/asiat|chinois|japon|indiens?|coréen/.test(e)) return 'asiatique';
  if (/africain-americain/.test(e)) return 'africain-americain';
  return 'mixte';
}

export function skinFromCarnation(carnation = '') {
  const c = carnation.toLowerCase();
  if (/ébène|ebene|foncée|foncee|noire|dark/.test(c)) return 'foncee';
  if (/brune|mate|mat\b/.test(c)) return 'brune';
  if (/hâlée|halee|medium/.test(c)) return 'halee';
  if (/porcelaine|pâle|pale/.test(c)) return 'porcelaine';
  if (/claire|blanche|fair/.test(c)) return 'claire';
  return 'medium';
}

export function roleEntries(role) {
  const files = PORTRAIT_FOLDERS[role] || [];
  const meta = PORTRAIT_META[role] || {};
  const entries = files.map((url) => {
    const file = url.split('/').pop();
    const jsonName = file.replace(/\.[^.]+$/, '') + '.json';
    return { file, url, meta: meta[jsonName] || {} };
  });
  const imageBases = new Set(files.map((f) => f.split('/').pop().replace(/\.[^.]+$/, '')));
  for (const [jsonName, m] of Object.entries(meta)) {
    const base = jsonName.replace(/\.json$/, '');
    if (!imageBases.has(base)) entries.push({ file: null, url: null, meta: m, fiche: jsonName });
  }
  return entries;
}

const ORIGIN_SKIN = {
  'africain-americain': ['foncee', 'brune'],
  africain: ['foncee', 'brune'],
  antillaise: ['foncee', 'brune', 'halee'],
  caucasien: ['porcelaine', 'claire'],
  hispanique: ['halee', 'medium', 'brune'],
  asiatique: ['medium', 'claire', 'halee'],
  mixte: ['medium', 'halee', 'brune', 'claire'],
  'afro-asiatique': ['brune', 'halee', 'medium', 'foncee'],
  'afro-latine': ['brune', 'foncee', 'halee', 'medium'],
  amerindienne: ['halee', 'brune', 'medium', 'foncee'],
  'antillaise-asiatique': ['brune', 'halee', 'medium', 'foncee'],
  'porto-ricaine': ['halee', 'brune', 'medium', 'claire'],
};

export function originDefaultSkin(origin, tmp) {
  return pick(tmp, ORIGIN_SKIN[origin] || ['medium', 'halee']);
}

function generateName(originId, gender, tmp) {
  const origin = getOrigin(originId);
  const pool = gender === 'femme' ? (FEMALE_FIRST[originId] || origin.first) : origin.first;
  return `${pick(tmp, pool).trim()} ${pick(tmp, origin.last).trim()}`;
}

const TRAITS = ['quelqu’un de souriant', 'quelqu’un de réservé', 'une personne ambitieuse', 'quelqu’un de drôle', 'quelqu’un de fidèle', 'une personnalité indépendante', 'quelqu’un de calme', 'quelqu’un d’énergique', 'quelqu’un de loyal', 'quelqu’un de curieux'];
const BACKGROUNDS = ['qui adore la musique', 'qui rêve de devenir designer', 'qui étudie la médecine', 'qui vient d’une famille de sportifs', 'qui s’investit dans une association', 'qui écrit de la poésie', 'qui adore cuisiner', 'qui suit la NFL depuis l’enfance', 'qui rêve de voyager', 'qui est très proche de sa famille'];

function defaultDescription(role, gender, ageText, originId, tmp, backgroundFix = '') {
  const genre = gender === 'femme' ? 'Une femme' : 'Un homme';
  const origin = getOrigin(originId).label.toLowerCase();
  const job = { coach: 'Entraîneur de métier.', agent: 'Agent de joueurs de métier.', doctor: 'Médecin du staff.', media: 'Journaliste sportif.', sponsor: 'Représentant de marque.' }[role] || '';
  const base = `${genre} ${ageText}, d’origine ${origin}. C’est ${pick(tmp, TRAITS)} ${pick(tmp, BACKGROUNDS)}.${job ? ` ${job}` : ''}`;
  if (!backgroundFix) return base;
  const fix = backgroundFix.trim().replace(/\.*$/, '');
  return `${base} ${fix}.`;
}

export function buildIdentity(role, seed, existingName = null, entriesOverride = null) {
  const tmp = { rng: { s: hashString(`${role}:${seed}`) } };
  const entries = entriesOverride || roleEntries(role);
  const entry = entries.length ? entries[hashString(`${role}:${seed}`) % entries.length] : null;
  const meta = entry?.meta || {};
  const gender = meta.genre === 'femme' ? 'femme' : meta.genre === 'homme' ? 'homme' : pick(tmp, ['homme', 'femme']);
  const origin = meta.ethnie ? originFromEthnie(meta.ethnie) : pick(tmp, ORIGINS).id;
  const ageMode = meta.ageMode || (typeof meta.age === 'string' && /joueur/i.test(meta.age) ? 'joueur' : null);
  const age = ageMode === 'joueur' ? null : (meta.age || (role === 'parents' ? randInt(tmp, 45, 65) : role === 'coach' ? randInt(tmp, 40, 63) : randInt(tmp, 24, 50)));
  const ageText = ageMode === 'joueur' ? 'du même âge que le joueur' : `de ${age} ans`;
  const skinTone = meta.carnation ? skinFromCarnation(meta.carnation) : originDefaultSkin(origin, tmp);
  return {
    role,
    name: existingName || meta.nom || generateName(origin, gender, tmp),
    gender,
    age,
    ageMode,
    origin,
    skinTone,
    description: meta.description
      ? `${meta.description.trim()}${meta.background ? ` ${meta.background.trim()}` : ''}`
      : defaultDescription(role, gender, ageText, origin, tmp, meta.background || ''),
    photoFile: entry?.url ? entry.file : null,
    minPlayerAge: meta.minPlayerAge || 0,
    hasCustomMeta: Boolean(entry && Object.keys(meta).length),
  };
}

export function buildIdentities(seed, existing = {}) {
  const out = {};
  for (const role of NPC_ROLES) out[role] = buildIdentity(role, seed, existing[role] || null);
  return out;
}

export function buildFriendIdentities(seed, count = MAX_FRIENDS_PER_GAME) {
  const entries = roleEntries('friend');
  const tmp = { rng: { s: hashString(`friends:${seed}`) } };
  return shuffle(tmp, entries)
    .slice(0, Math.min(count, entries.length))
    .map((entry, index) => buildIdentity('friend', hashString(`${seed}:${entry.file || entry.fiche}:${index}`), null, [entry]));
}

export function buildParentPool(seed) {
  return roleEntries('parents').map((entry) => buildIdentity('parents', hashString(`${seed}:${entry.file || entry.fiche}`), null, [entry]));
}

function hasFamilyName(parent, familyName) {
  return Boolean(familyName && (parent.name === familyName || parent.name.endsWith(` ${familyName}`)));
}

function withFamilyName(parent, familyName) {
  if (!familyName || hasFamilyName(parent, familyName)) return parent;
  const parts = parent.name.trim().split(/\s+/);
  const firstName = parts.slice(0, -1).join(' ') || parent.name;
  return { ...parent, name: `${firstName} ${familyName}`.trim() };
}

export function buildFamily(seed, lastName = '') {
  const tmp = { rng: { s: hashString(`family:${seed}`) } };
  const familyName = String(lastName || '').trim();
  const pool = shuffle(tmp, buildParentPool(seed));
  let father = pool.find((parent) => parent.gender === 'homme');
  let mother = pool.find((parent) => parent.gender === 'femme');
  if (!father || !mother) {
    const parent = pool[0] || buildIdentity('parents', seed, null, []);
    return { parents: [parent], familyStatus: { type: 'monoparental', reason: 'divorce', absentParent: null } };
  }
  if (chance(tmp, 0.2)) {
    const fatherPresent = chance(tmp, 0.5);
    const present = fatherPresent ? father : mother;
    const absent = fatherPresent ? mother : father;
    const reason = chance(tmp, 0.5) ? 'divorce' : 'deces';
    return {
      parents: [present],
      familyStatus: { type: 'monoparental', reason, absentParent: { name: absent.name, gender: absent.gender } },
    };
  }
  if (familyName) {
    if (chance(tmp, 0.5)) father = withFamilyName(father, familyName);
    else mother = withFamilyName(mother, familyName);
  }
  return { parents: [father, mother], familyStatus: { type: 'couple', reason: null, absentParent: null } };
}

function ensureFamily(state) {
  const npcs = state.player.npcs;
  const seed = state.familySeed ?? state.rng.s;
  if (!Array.isArray(npcs.parents) || !npcs.parents.length || !npcs.familyStatus) {
    const existing = npcs.identities?.parents;
    const generated = buildFamily(seed, state.player.lastName);
    if (existing && (!Array.isArray(npcs.parents) || !npcs.parents.length)) {
      const complement = buildParentPool(seed).find((parent) => parent.gender !== existing.gender);
      npcs.parents = complement ? [existing, complement] : [existing];
      npcs.familyStatus = complement ? { type: 'couple', reason: null, absentParent: null } : generated.familyStatus;
    } else {
      npcs.parents = generated.parents;
      npcs.familyStatus = generated.familyStatus;
    }
  }
  npcs.parents = npcs.parents.slice(0, 2);
  const familyName = String(state.player.lastName || '').trim();
  if (npcs.parents.length === 2 && npcs.familyStatus?.type === 'couple' && !npcs.parents.some((parent) => hasFamilyName(parent, familyName))) {
    npcs.parents[1] = withFamilyName(npcs.parents[1], familyName);
  }
  npcs.identities.parents = npcs.parents[0];
}

export function ensureIdentities(state) {
  const p = state.player;
  if (!p.npcs.identities) {
    p.npcs.identities = buildIdentities(state.rng.s, {
      coach: p.npcs.coachName, agent: p.npcs.agentName, partner: p.npcs.partnerName, rival: p.npcs.rivalName,
    });
  }
  for (const role of NPC_ROLES) {
    if (!p.npcs.identities[role]) p.npcs.identities[role] = buildIdentity(role, state.rng.s, null);
  }
  p.npcs.coachName = p.npcs.identities.coach.name;
  p.npcs.agentName = p.npcs.identities.agent.name;
  p.npcs.rivalName = p.npcs.identities.rival.name;
  if (p.npcs.partnerName) p.npcs.identities.partner.name = p.npcs.partnerName;
  if (!Array.isArray(p.npcs.friends) || !p.npcs.friends.length) p.npcs.friends = buildFriendIdentities(state.familySeed ?? state.rng.s);
  p.npcs.friends = p.npcs.friends.slice(0, MAX_FRIENDS_PER_GAME);
  if (p.npcs.friends.length) p.npcs.identities.friend = p.npcs.friends[0];
  ensureFamily(state);
}

export function partnerForPlayer(state) {
  const p = state.player;
  const all = roleEntries('partner');
  const parents = p.npcs.parents?.length ? p.npcs.parents : (p.npcs.identities?.parents ? [p.npcs.identities.parents] : []);
  const taliaRelated = parents.some((parent) => (parent.photoFile || '').startsWith('parent_4'));
  const eligible = all.filter((entry) => {
    const base = entry.file || entry.fiche || '';
    return (entry.meta?.minPlayerAge || 0) <= p.age && !(taliaRelated && base.startsWith('partner_1'));
  });
  const pool = eligible.length ? eligible : [{ file: null, url: null, meta: { ageMode: 'joueur' } }];
  const identity = buildIdentity('partner', state.rng.s, null, pool);
  p.npcs.identities.partner = identity;
  return identity;
}

export function ficheName(state, role, base) {
  const entries = roleEntries(role).filter((e) => (e.file || e.fiche || '').startsWith(base));
  if (!entries.length) return base;
  const seed = state.familySeed ?? state.rng.s;
  return buildIdentity(role, seed, null, entries).name;
}

export function resolveTokens(state, text) {
  if (!text) return text;
  return text
    .replaceAll('{agent1}', ficheName(state, 'agent', 'agent_1'))
    .replaceAll('{partner1}', ficheName(state, 'partner', 'partner_1'));
}

export function resolveParents(state) {
  const npcs = state.player.npcs;
  const parents = npcs.parents?.length ? npcs.parents : (npcs.identities?.parents ? [npcs.identities.parents] : []);
  return parents.map((parent) => resolveIdentityData(state, parent));
}

function parentLabel(gender) {
  return gender === 'femme' ? 'ta mère' : 'ton père';
}

export function familyStatusText(state) {
  const npcs = state.player.npcs;
  const parents = npcs.parents?.length ? npcs.parents : (npcs.identities?.parents ? [npcs.identities.parents] : []);
  const status = npcs.familyStatus;
  if (status?.type === 'monoparental') {
    const present = parents[0];
    if (!present) return 'Foyer monoparental.';
    const absent = status.absentParent;
    const absentLabel = absent ? parentLabel(absent.gender) : 'ton autre parent';
    const absentName = absent ? ` ${absent.name}` : '';
    if (status.reason === 'deces') {
      const deceased = absent?.gender === 'femme' ? 'décédée' : 'décédé';
      return `Foyer monoparental : ${absentLabel}${absentName} est ${deceased}. Tu vis avec ${parentLabel(present.gender)} ${present.name}.`;
    }
    return `Foyer monoparental après le divorce de tes parents. Tu vis avec ${parentLabel(present.gender)} ${present.name} ; ${absentLabel}${absentName} ne vit plus au foyer.`;
  }
  if (parents.length > 1) {
    const father = parents.find((parent) => parent.gender === 'homme');
    const mother = parents.find((parent) => parent.gender === 'femme');
    return `Tu vis avec tes deux parents : ${father ? `${father.name} (père)` : 'un père'} et ${mother ? `${mother.name} (mère)` : 'une mère'}.`;
  }
  if (parents.length === 1) return `Tu vis avec ${parentLabel(parents[0].gender)} ${parents[0].name}.`;
  return 'Ta situation familiale est encore incertaine.';
}

export function resolveIdentityData(state, id) {
  if (!id) return null;
  const out = id.ageMode === 'joueur' ? { ...id, age: state.player.age } : { ...id };
  out.description = resolveTokens(state, out.description);
  return out;
}

export function resolveIdentity(state, role) {
  return resolveIdentityData(state, state.player.npcs.identities?.[role]);
}
