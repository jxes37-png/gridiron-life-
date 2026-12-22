import { PORTRAIT_FOLDERS, PORTRAIT_META } from '../data/portraits.generated.js';
import { ORIGINS, FEMALE_FIRST, SKIN_TONES, getOrigin } from '../data/names.js';
import { hashString, pick, randInt } from './rng.js';

export const NPC_ROLES = ['coach', 'agent', 'partner', 'rival', 'parents', 'doctor', 'media', 'sponsor', 'friend'];

export const ROLE_LABEL = {
  coach: 'Coach', agent: 'Agent', partner: 'Partenaire', rival: 'Rival', parents: 'Parent',
  doctor: 'Médecin', media: 'Journaliste', sponsor: 'Sponsor', friend: 'Ami',
};

export function originFromEthnie(ethnie = '') {
  const e = ethnie.toLowerCase();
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
};

export function originDefaultSkin(origin, tmp) {
  return pick(tmp, ORIGIN_SKIN[origin] || ['medium', 'halee']);
}

function generateName(originId, gender, tmp) {
  const origin = getOrigin(originId);
  const pool = gender === 'femme' ? (FEMALE_FIRST[originId] || origin.first) : origin.first;
  return `${pick(tmp, pool).trim()} ${pick(tmp, origin.last).trim()}`;
}

function defaultDescription(role, gender, age, originId) {
  const genre = gender === 'femme' ? 'Une femme' : 'Un homme';
  const origin = getOrigin(originId).label.toLowerCase();
  const job = { coach: 'entraîneur', agent: 'agent de joueurs', partner: 'partenaire', rival: 'rival sur les terrains', parents: 'parent', doctor: 'médecin du staff', media: 'journaliste', sponsor: 'représentant de marque', friend: 'ami de longue date' }[role] || role;
  return `${genre} de ${age} ans, d’origine ${origin}, ${job}.`;
}

export function buildIdentity(role, seed, existingName = null, entriesOverride = null) {
  const tmp = { rng: { s: hashString(`${role}:${seed}`) } };
  const entries = entriesOverride || roleEntries(role);
  const entry = entries.length ? entries[hashString(`${role}:${seed}`) % entries.length] : null;
  const meta = entry?.meta || {};
  const gender = meta.genre === 'femme' ? 'femme' : meta.genre === 'homme' ? 'homme' : pick(tmp, ['homme', 'femme']);
  const origin = meta.ethnie ? originFromEthnie(meta.ethnie) : pick(tmp, ORIGINS).id;
  const age = meta.age || (role === 'parents' ? randInt(tmp, 45, 65) : role === 'coach' ? randInt(tmp, 40, 63) : randInt(tmp, 24, 50));
  const skinTone = meta.carnation ? skinFromCarnation(meta.carnation) : originDefaultSkin(origin, tmp);
  return {
    role,
    name: existingName || generateName(origin, gender, tmp),
    gender,
    age,
    origin,
    skinTone,
    description: meta.description || defaultDescription(role, gender, age, origin),
    photoFile: entry?.url ? entry.file : null,
    hasCustomMeta: Boolean(entry && Object.keys(meta).length),
  };
}

export function buildIdentities(seed, existing = {}) {
  const out = {};
  for (const role of NPC_ROLES) out[role] = buildIdentity(role, seed, existing[role] || null);
  return out;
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
}
