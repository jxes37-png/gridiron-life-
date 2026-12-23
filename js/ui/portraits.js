import { PORTRAIT_FOLDERS } from '../data/portraits.generated.js';
import { hashString, pick, randInt, chance } from '../core/rng.js';
import { SKIN_TONES, HAIR_COLORS, BEARDS, OUTFITS, ACCESSORIES, TATTOOS } from '../data/names.js';
import { healthyWeight } from '../core/physical.js';
import { resolveIdentity, resolveIdentityData, resolveParents, editableNpcs } from '../core/npc.js';
import { drawAvatar } from './avatar.js';

const DATA = typeof PORTRAIT_DATA !== 'undefined' ? PORTRAIT_DATA : {};

const escAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function npcIdentity(state, role, identityOverride = null) {
  const resolved = identityOverride ? resolveIdentityData(state, identityOverride) : resolveIdentity(state, role);
  if (resolved) return resolved;
  const fallbackName = {
    coach: state.player.npcs.coachName,
    agent: state.player.npcs.agentName,
    partner: state.player.npcs.partnerName || 'Ta partenaire',
    rival: state.player.npcs.rivalName,
  }[role] || role;
  return { role, name: fallbackName, age: 40, gender: 'homme', origin: 'mixte', skinTone: 'medium', description: '', photoFile: null };
}

export function photoFor(identity) {
  if (identity?.portrait?.type === 'photo') return identity.portrait.photoDataUrl || null;
  if (identity?.portrait?.type === 'avatar') return null;
  if (!identity?.photoFile) return null;
  const files = PORTRAIT_FOLDERS[identity.role] || [];
  const idx = files.findIndex((f) => f.split('/').pop() === identity.photoFile);
  if (idx < 0) return null;
  const data = DATA[identity.role] || [];
  return data[idx] || files[idx];
}

export function photoUrl(role, name) {
  if (!role || role === 'narrator' || role === 'self') return null;
  const data = DATA[role] || [];
  const urls = PORTRAIT_FOLDERS[role] || [];
  const list = data.length ? data : urls;
  if (!list.length) return null;
  return list[hashString(`${role}:${name}`) % list.length];
}

export function npcFakePlayer(identity) {
  const id = typeof identity === 'string' ? { name: identity, role: 'friend' } : identity;
  const tmp = { rng: { s: hashString(`${id.role}:${id.name}`) } };
  const parts = String(id.name || 'Inconnu PNJ').trim().split(/\s+/);
  const female = id.gender === 'femme';
  const hairPool = female
    ? ['long', 'tresses', 'afro', 'locks', 'court', 'buzz']
    : ['court', 'buzz', 'afro', 'tresses', 'locks', 'mohawk', 'chauve'];
  const heightCm = randInt(tmp, female ? 162 : 172, female ? 182 : 200);
  const player = {
    firstName: parts[0] || 'Inconnu',
    lastName: parts.slice(1).join(' ') || 'PNJ',
    age: id.age ?? 35,
    heightCm,
    weightKg: healthyWeight(heightCm, randInt(tmp, 20, 31)),
    skinTone: id.skinTone || pick(tmp, SKIN_TONES).id,
    morale: 65,
    birthCityId: 'houston',
    position: null,
    team: null,
    injury: null,
    appearance: {
      hairStyle: pick(tmp, hairPool),
      hairColor: pick(tmp, HAIR_COLORS.slice(0, 5)).id,
      beard: female ? 'aucune' : pick(tmp, BEARDS).id,
      tattoo: chance(tmp, 0.25) ? { motif: pick(tmp, TATTOOS.slice(1)).id, zone: 'bras-droit' } : null,
      outfit: id.role === 'coach' ? 'sport' : id.role === 'agent' ? 'luxe' : pick(tmp, OUTFITS).id,
      accessory: pick(tmp, ACCESSORIES).id,
    },
  };
  if (id.appearance) player.appearance = { ...player.appearance, ...id.appearance };
  return player;
}

export function portraitHTML({ player, size = 44, act = null, arg = '', jersey = false }) {
  const attrs = act ? ` data-act="${escAttr(act)}" data-arg="${escAttr(arg)}"` : '';
  const photo = player.portrait?.type === 'photo' ? player.portrait.photoDataUrl : null;
  const inner = photo
    ? `<img src="${photo}" alt="${escAttr(player.firstName)}" />`
    : `<canvas data-portrait="player" data-jersey="${jersey ? 1 : 0}"></canvas>`;
  return `<span class="portrait" style="width:${size}px;height:${size}px"${attrs}>${inner}</span>`;
}

export function npcPortraitHTML(state, role, size = 44, identityOverride = null) {
  const identity = npcIdentity(state, role, identityOverride);
  const photo = photoFor(identity);
  const inner = photo
    ? `<img src="${escAttr(photo)}" alt="${escAttr(identity.name)}" />`
    : `<canvas data-portrait="npc" data-role="${escAttr(role)}" data-name="${escAttr(identity.name)}" data-source="${escAttr(identity.sourceId || '')}"></canvas>`;
  return `<span class="portrait" style="width:${size}px;height:${size}px">${inner}</span>`;
}

export function npcFamilyPortraitHTML(state, size = 52) {
  return `<div class="row" style="gap:4px">${resolveParents(state).map((parent) => npcPortraitHTML(state, 'parents', size, parent)).join('')}</div>`;
}

export function drawPortraitCanvas(canvas, state) {
  if (canvas.dataset.portrait === 'player') {
    drawAvatar(canvas, state.player, { jersey: canvas.dataset.jersey === '1' });
  } else {
    const role = canvas.dataset.role;
    const source = canvas.dataset.source || '';
    const override = editableNpcs(state).find((entry) => entry.role === role && (source ? entry.identity.sourceId === source : entry.identity.name === canvas.dataset.name))?.identity || null;
    drawAvatar(canvas, npcFakePlayer(npcIdentity(state, role, override)));
  }
}
