import { PORTRAIT_FOLDERS } from '../data/portraits.generated.js';
import { hashString, pick, randInt, chance } from '../core/rng.js';
import { SKIN_TONES, HAIR_STYLES, HAIR_COLORS, BEARDS, OUTFITS, ACCESSORIES, TATTOOS } from '../data/names.js';
import { healthyWeight } from '../core/physical.js';
import { drawAvatar } from './avatar.js';

const DATA = typeof PORTRAIT_DATA !== 'undefined' ? PORTRAIT_DATA : {};

const escAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function photoUrl(role, name) {
  if (!role || role === 'narrator' || role === 'self') return null;
  const data = DATA[role] || [];
  const urls = PORTRAIT_FOLDERS[role] || [];
  const list = data.length ? data : urls;
  if (!list.length) return null;
  return list[hashString(`${role}:${name}`) % list.length];
}

export function npcFakePlayer(name, role) {
  const tmp = { rng: { s: hashString(`${role}:${name || 'inconnu'}`) } };
  const parts = String(name || 'Inconnu PNJ').trim().split(/\s+/);
  const heightCm = randInt(tmp, 166, 198);
  const age = role === 'parents' ? randInt(tmp, 48, 62) : role === 'coach' ? randInt(tmp, 42, 63) : randInt(tmp, 22, 45);
  return {
    firstName: parts[0] || 'Inconnu',
    lastName: parts.slice(1).join(' ') || 'PNJ',
    age,
    heightCm,
    weightKg: healthyWeight(heightCm, randInt(tmp, 20, 31)),
    skinTone: pick(tmp, SKIN_TONES).id,
    morale: 65,
    birthCityId: 'houston',
    position: null,
    team: null,
    injury: null,
    appearance: {
      hairStyle: pick(tmp, HAIR_STYLES).id,
      hairColor: pick(tmp, HAIR_COLORS.slice(0, 5)).id,
      beard: pick(tmp, BEARDS).id,
      tattoo: chance(tmp, 0.25) ? { motif: pick(tmp, TATTOOS.slice(1)).id, zone: 'bras-droit' } : null,
      outfit: role === 'coach' ? 'sport' : role === 'agent' ? 'luxe' : pick(tmp, OUTFITS).id,
      accessory: pick(tmp, ACCESSORIES).id,
    },
  };
}

export function portraitHTML({ player = null, name = '', role = '', size = 44, act = null, arg = '', jersey = false }) {
  const attrs = act ? ` data-act="${escAttr(act)}" data-arg="${escAttr(arg)}"` : '';
  const style = `width:${size}px;height:${size}px`;
  let inner;
  if (player) {
    const photo = player.portrait?.type === 'photo' ? player.portrait.photoDataUrl : null;
    inner = photo
      ? `<img src="${photo}" alt="${escAttr(player.firstName)}" />`
      : `<canvas data-portrait="player" data-jersey="${jersey ? 1 : 0}"></canvas>`;
  } else {
    const photo = photoUrl(role, name);
    inner = photo
      ? `<img src="${photo}" alt="${escAttr(name)}" />`
      : `<canvas data-portrait="npc" data-name="${escAttr(name)}" data-role="${escAttr(role)}"></canvas>`;
  }
  return `<span class="portrait" style="${style}"${attrs}>${inner}</span>`;
}

export function drawPortraitCanvas(canvas, state) {
  if (canvas.dataset.portrait === 'player') {
    drawAvatar(canvas, state.player, { jersey: canvas.dataset.jersey === '1' });
  } else {
    drawAvatar(canvas, npcFakePlayer(canvas.dataset.name, canvas.dataset.role));
  }
}
