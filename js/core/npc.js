import { PORTRAIT_META } from '../data/portraits.generated.js';
import { ORIGINS, FEMALE_FIRST, SKIN_TONES, getOrigin } from '../data/names.js';
import { CITIES } from '../data/cities.js';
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
  const meta = PORTRAIT_META[role] || {};
  return Object.entries(meta).map(([fiche, identity]) => ({ file: null, url: null, fiche, meta: identity }));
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
  const name = existingName || meta.nom || generateName(origin, gender, tmp);
  return {
    role,
    name,
    avatarSeed: hashString(`${role}:${seed}:${name}`),
    gender,
    age,
    ageMode,
    origin,
    skinTone,
    birthCityId: meta.birthCityId || null,
    descriptionAge: meta.description ? null : ageMode === 'joueur' ? null : age,
    description: meta.description
      ? `${meta.description.trim()}${meta.background ? ` ${meta.background.trim()}` : ''}`
      : defaultDescription(role, gender, ageText, origin, tmp, meta.background || ''),
    photoFile: entry?.url ? entry.file : null,
    sourceId: entry ? (entry.file || entry.fiche || '').replace(/\.[^.]+$/, '') : null,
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
  let preservedParent = null;
  if (!Array.isArray(npcs.parents) || !npcs.parents.length || !npcs.familyStatus) {
    const existing = npcs.identities?.parents;
    const generated = buildFamily(seed, state.player.lastName);
    if (existing && (!Array.isArray(npcs.parents) || !npcs.parents.length)) {
      preservedParent = existing;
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
    let index = -1;
    for (let i = npcs.parents.length - 1; i >= 0; i--) {
      if (!npcs.parents[i].nameEdited && npcs.parents[i] !== preservedParent) { index = i; break; }
    }
    if (index < 0) index = npcs.parents.findIndex((parent) => !parent.nameEdited);
    if (index >= 0) npcs.parents[index] = withFamilyName(npcs.parents[index], familyName);
  }
  npcs.identities.parents = npcs.parents[0];
}

function harmonizeParents(state) {
  const p = state.player;
  for (const parent of p.npcs.parents || []) {
    if (!parent.ageEdited) {
      if (parent.ageOffset === undefined || parent.ageOffset === null) {
        const seed = hashString(`${parent.avatarSeed ?? state.familySeed}:parentAge`);
        parent.ageOffset = 28 + (seed % 18);
      }
      parent.ageMode = null;
      parent.age = p.age + parent.ageOffset;
    }
    if (!parent.skinToneEdited) parent.skinTone = p.skinTone;
    if (!parent.birthCityIdEdited) parent.birthCityId = p.birthCityId;
    if (!parent.appearanceEdited) {
      parent.appearance = { ...(parent.appearance || {}), hairColor: p.appearance?.hairColor || 'noir' };
    }
  }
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
  if (!p.npcs.partnerEdits) p.npcs.partnerEdits = {};
  p.npcs.coachName = p.npcs.identities.coach.name;
  p.npcs.agentName = p.npcs.identities.agent.name;
  p.npcs.rivalName = p.npcs.identities.rival.name;
  if (p.npcs.partnerName) {
    if (p.npcs.identities.partner.nameEdited) p.npcs.partnerName = p.npcs.identities.partner.name;
    else p.npcs.identities.partner.name = p.npcs.partnerName;
  }
  if (!Array.isArray(p.npcs.friends) || !p.npcs.friends.length) p.npcs.friends = buildFriendIdentities(state.familySeed ?? state.rng.s);
  p.npcs.friends = p.npcs.friends.slice(0, MAX_FRIENDS_PER_GAME);
  if (p.npcs.friends.length) p.npcs.identities.friend = p.npcs.friends[0];
  ensureFamily(state);
  for (const entry of editableNpcs(state)) {
    const identity = entry.identity;
    if (identity.sourceId === undefined) {
      if (identity.photoFile) identity.sourceId = identity.photoFile.replace(/\.[^.]+$/, '');
      else {
        const match = roleEntries(entry.role).find((candidate) => candidate.meta?.nom && candidate.meta.nom === identity.name);
        identity.sourceId = match ? (match.file || match.fiche || '').replace(/\.[^.]+$/, '') : null;
      }
    }
    if (identity.photoFile) identity.photoFile = null;
    if (identity.avatarSeed === undefined) identity.avatarSeed = hashString(`${state.familySeed ?? state.rng.s}:${entry.role}:${identity.sourceId || identity.name}`);
  }
  harmonizeParents(state);
}

export function editableNpcs(state) {
  const npcs = state.player.npcs;
  const out = [];
  for (const role of ['coach', 'agent', 'partner', 'rival']) {
    if (npcs.identities?.[role]) out.push({ key: role, role, identity: npcs.identities[role] });
  }
  (npcs.parents || []).forEach((identity, index) => out.push({ key: `parents:${index}`, role: 'parents', identity }));
  (npcs.friends || []).forEach((identity, index) => out.push({ key: `friend:${index}`, role: 'friend', identity }));
  for (const role of ['doctor', 'media', 'sponsor']) {
    if (npcs.identities?.[role]) out.push({ key: role, role, identity: npcs.identities[role] });
  }
  return out;
}

export function findEditableNpc(state, key) {
  return editableNpcs(state).find((entry) => entry.key === key) || null;
}

export function partnerIdentityEligible(state, identity) {
  const p = state.player;
  if ((identity.minPlayerAge || 0) > p.age) return false;
  if (identity.ageMode === 'joueur') return true;
  const npcAge = identity.ageOffset !== undefined && identity.ageOffset !== null ? p.age + identity.ageOffset : identity.age;
  return p.age >= 18 && Number.isFinite(npcAge) && npcAge >= 18;
}

function partnerEditSnapshot(identity) {
  return {
    name: identity.name,
    avatarSeed: identity.avatarSeed,
    nameEdited: identity.nameEdited,
    age: identity.age,
    ageMode: identity.ageMode,
    ageOffset: identity.ageOffset,
    ageEdited: identity.ageEdited,
    description: identity.description,
    descriptionAge: identity.descriptionAge,
    descriptionEdited: identity.descriptionEdited,
    skinTone: identity.skinTone,
    skinToneEdited: identity.skinToneEdited,
    birthCityId: identity.birthCityId,
    birthCityIdEdited: identity.birthCityIdEdited,
    appearance: identity.appearance ? { ...identity.appearance } : undefined,
    appearanceEdited: identity.appearanceEdited,
    portrait: identity.portrait ? { ...identity.portrait } : undefined,
    edited: true,
  };
}

function applyPartnerEdit(state, identity) {
  const edit = state.player.npcs.partnerEdits?.[identity.sourceId || 'partner'];
  if (edit) Object.assign(identity, edit);
  return identity;
}

export function partnerForPlayer(state) {
  const p = state.player;
  const all = roleEntries('partner');
  const parents = p.npcs.parents?.length ? p.npcs.parents : (p.npcs.identities?.parents ? [p.npcs.identities.parents] : []);
  const taliaRelated = parents.some((parent) => parent.sourceId === 'parent_4' || (parent.photoFile || '').startsWith('parent_4'));
  const current = p.npcs.identities.partner;
  if (current?.edited && !(taliaRelated && current.sourceId === 'partner_1') && partnerIdentityEligible(state, current)) return current;
  const eligible = all.filter((entry) => {
    const base = entry.file || entry.fiche || '';
    if ((entry.meta?.minPlayerAge || 0) > p.age || (taliaRelated && base.startsWith('partner_1'))) return false;
    const candidate = applyPartnerEdit(state, buildIdentity('partner', state.rng.s, null, [entry]));
    return partnerIdentityEligible(state, candidate);
  });
  if (!eligible.length) {
    const fallback = buildIdentity('partner', state.rng.s, null, [{ file: null, url: null, meta: { ageMode: 'joueur' } }]);
    p.npcs.identities.partner = fallback;
    return fallback;
  }
  const identity = applyPartnerEdit(state, buildIdentity('partner', state.rng.s, null, eligible));
  p.npcs.identities.partner = identity;
  return identity;
}

export function updateNpcIdentity(state, key, changes = {}) {
  const found = findEditableNpc(state, key);
  if (!found) return { ok: false, error: 'Personnage introuvable.' };
  const current = found.identity;
  const candidate = { ...current };
  if (changes.name !== undefined) {
    const name = String(changes.name).trim().replace(/\s+/g, ' ');
    if (!name) return { ok: false, error: 'Le prénom et le nom ne peuvent pas être vides.' };
    if (name.length > 120) return { ok: false, error: 'Le nom est trop long (120 caractères maximum).' };
    candidate.name = name;
    if (name !== current.name) candidate.nameEdited = true;
  }
  if (changes.description !== undefined) {
    const description = String(changes.description).trim();
    if (description.length > 2000) return { ok: false, error: 'Le background est trop long (2000 caractères maximum).' };
    candidate.description = description;
    if (description !== current.description) candidate.descriptionEdited = true;
  }
  if (changes.age !== undefined || changes.ageMode === 'joueur') {
    if (found.role === 'partner' && changes.ageMode === 'joueur') {
      candidate.ageMode = 'joueur';
      candidate.age = null;
      candidate.ageOffset = null;
      candidate.ageEdited = true;
    } else {
      const value = Number(changes.age);
      if (!Number.isInteger(value) || value < 0 || value > 120) return { ok: false, error: 'Âge invalide : utilise un nombre entier entre 0 et 120.' };
      candidate.ageMode = null;
      candidate.age = value;
      candidate.ageOffset = value - state.player.age;
      candidate.ageEdited = true;
    }
  }
  if (changes.skinTone !== undefined) {
    if (!SKIN_TONES.some((tone) => tone.id === changes.skinTone)) return { ok: false, error: 'Carnation invalide.' };
    candidate.skinTone = changes.skinTone;
    if (changes.skinTone !== current.skinTone) candidate.skinToneEdited = true;
  }
  if (changes.birthCityId !== undefined) {
    if (!CITIES.some((city) => city.id === changes.birthCityId)) return { ok: false, error: 'Lieu de naissance invalide.' };
    candidate.birthCityId = changes.birthCityId;
    if (changes.birthCityId !== current.birthCityId) candidate.birthCityIdEdited = true;
  }
  if (changes.appearance) {
    const appearance = { ...(current.appearance || {}) };
    for (const field of ['hairStyle', 'hairColor', 'beard', 'outfit', 'accessory']) {
      if (typeof changes.appearance[field] === 'string') appearance[field] = changes.appearance[field].slice(0, 50);
    }
    if (Object.hasOwn(changes.appearance, 'tattoo')) {
      const tattoo = changes.appearance.tattoo;
      appearance.tattoo = tattoo ? { motif: String(tattoo.motif || 'aucun').slice(0, 50), zone: String(tattoo.zone || 'bras-droit').slice(0, 50) } : null;
    }
    candidate.appearance = appearance;
    candidate.appearanceEdited = true;
  }
  if (changes.portrait !== undefined) {
    const portrait = changes.portrait;
    if (!portrait || portrait.type === 'original') candidate.portrait = null;
    else if (portrait.type === 'avatar') candidate.portrait = { type: 'avatar', photoDataUrl: null };
    else if (portrait.type === 'photo') {
      const dataUrl = String(portrait.photoDataUrl || '');
      if (!/^data:image\/(jpeg|png);base64,/.test(dataUrl) || dataUrl.length > 400000) return { ok: false, error: 'Photo invalide ou trop lourde.' };
      candidate.portrait = { type: 'photo', photoDataUrl: dataUrl };
    } else return { ok: false, error: 'Type de portrait invalide.' };
  }
  if (found.role === 'partner') {
    const npcAge = candidate.ageMode === 'joueur' ? state.player.age : candidate.ageOffset !== undefined && candidate.ageOffset !== null ? state.player.age + candidate.ageOffset : candidate.age;
    if (candidate.ageMode !== 'joueur' && (!Number.isFinite(npcAge) || npcAge < 18)) return { ok: false, error: 'Un partenaire avec un âge fixe doit avoir au moins 18 ans.' };
    if (state.player.npcs.partnerName && !partnerIdentityEligible(state, candidate)) return { ok: false, error: 'Cet âge est incompatible avec les règles de la relation actuelle.' };
  }
  candidate.edited = true;
  Object.assign(current, candidate);
  if (found.role === 'partner') {
    if (!state.player.npcs.partnerEdits) state.player.npcs.partnerEdits = {};
    state.player.npcs.partnerEdits[current.sourceId || 'partner'] = partnerEditSnapshot(current);
  }
  ensureIdentities(state);
  const saved = findEditableNpc(state, key)?.identity || current;
  const parents = state.player.npcs.parents || [];
  const warning = found.role === 'parents' && state.player.npcs.familyStatus?.type === 'couple' && !parents.some((parent) => hasFamilyName(parent, state.player.lastName))
    ? 'Attention : aucun parent ne porte plus le nom de famille du joueur.'
    : '';
  return { ok: true, identity: saved, warning };
}

export function ficheName(state, role, base) {
  const edited = editableNpcs(state).find((entry) => entry.role === role && entry.identity.sourceId === base && entry.identity.nameEdited);
  if (edited) return edited.identity.name;
  if (role === 'partner' && state.player.npcs.partnerEdits?.[base]?.nameEdited) return state.player.npcs.partnerEdits[base].name;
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
  const out = { ...id };
  if (id.ageOffset !== undefined && id.ageOffset !== null) out.age = Math.max(0, state.player.age + id.ageOffset);
  else if (id.ageMode === 'joueur') out.age = state.player.age;
  if (id.descriptionAge !== undefined && id.descriptionAge !== null && !id.descriptionEdited && out.age !== id.descriptionAge) {
    out.description = out.description.replace(`de ${id.descriptionAge} ans`, `de ${out.age} ans`);
  }
  out.description = resolveTokens(state, out.description);
  return out;
}

export function resolveIdentity(state, role) {
  return resolveIdentityData(state, state.player.npcs.identities?.[role]);
}
