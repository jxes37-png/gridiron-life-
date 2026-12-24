import {
  createInitialState, loadGame, saveGame, clearSave, loadMeta, saveMeta,
  age, stageLabel, fullName, updateDerived, addHistory, SEASON_WEEKS,
} from '../core/state.js';
import { currentActions, applyAction, getEvent, resolveEvent, continueAfterResult, invest, divest, setLifestyle, endStory, beginLife } from '../core/engine.js';
import { getMatchChoice, resolveMatchChoice } from '../core/match.js';
import { overall, bmi, idealBMIRange, bmiLabel, STAT_LABELS, STAT_KEYS, effectiveStat, heightForAge, healthyWeight } from '../core/physical.js';
import { computeStars, avgRating } from '../core/career.js';
import { CITIES, getCity, cityLabel } from '../data/cities.js';
import {
  ORIGINS, SKIN_TONES, HAIR_STYLES, HAIR_COLORS, BEARDS, TATTOOS, TATTOO_ZONES,
  OUTFITS, ACCESSORIES, getOrigin,
} from '../data/names.js';
import { positionLabel } from '../data/positions.js';
import { getTeam } from '../data/teams.js';
import { drawAvatar, drawField } from './avatar.js';
import { portraitHTML, drawPortraitCanvas, npcPortraitHTML, npcIdentity, npcFamilyPortraitHTML, npcFakePlayer } from './portraits.js';
import { pick, randInt, clamp } from '../core/rng.js';
import { MAX_FRIENDS_PER_GAME, ROLE_LABEL, familyStatusText, resolveParents, resolveIdentityData, editableNpcs, findEditableNpc, updateNpcIdentity } from '../core/npc.js';

const storage = window.localStorage;
let state = null;
let mode = 'title';
let tab = 'hub';
let draft = null;
let meta = loadMeta(storage);
let editingNpcKey = null;
let npcError = '';
let npcWarning = '';
let npcOverlay = false;
let npcReturnTab = 'hub';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
const fmt = (n) => `${Math.round(n).toLocaleString('fr-FR')} $`;
const bar = (value, max = 100, cls = '') => `<div class="bar ${cls}"><div style="width:${clamp(value / max * 100, 0, 100)}%"></div></div>`;
const relBar = (v) => bar((v + 100) / 2, 100, v >= 0 ? 'good' : 'bad');

function defaultDraft() {
  return {
    firstName: '', lastName: '', origin: 'mixte', skinTone: 'medium',
    birthCityId: 'houston', targetHeightCm: 185, hairStyle: 'court', hairColor: 'noir',
    portraitType: 'avatar', photoDataUrl: null,
  };
}

function fakePreviewPlayer() {
  const h = Number(draft.targetHeightCm) || 185;
  return {
    age: 25, heightCm: h, weightKg: healthyWeight(h, 24), skinTone: draft.skinTone,
    morale: 70, birthCityId: draft.birthCityId,
    firstName: draft.firstName || 'Alex', lastName: draft.lastName || 'Durand',
    appearance: { hairStyle: draft.hairStyle, hairColor: draft.hairColor, beard: 'aucune', tattoo: null, outfit: 'streetwear', accessory: 'aucun' },
    team: null, position: null, injury: null,
  };
}

function commit() {
  saveGame(state, storage);
  render();
}

function registerMeta() {
  if (!state?.player.legacy || state.player.flags.metaRegistered) return;
  const order = { E: 0, D: 1, C: 2, B: 3, A: 4, S: 5 };
  meta.lives = (meta.lives || 0) + 1;
  meta.totalPoints = (meta.totalPoints || 0) + state.player.legacy.points;
  if (!meta.bestGrade || order[state.player.legacy.grade] > order[meta.bestGrade]) meta.bestGrade = state.player.legacy.grade;
  saveMeta(meta, storage);
  state.player.flags.metaRegistered = true;
  saveGame(state, storage);
}

export function boot() {
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  render();
}

function handlePhotoFile(file, cb) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      cb(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function onChange(e) {
  const file = e.target.files?.[0];
  if (e.target.id === 'photo-input') {
    handlePhotoFile(file, (dataUrl) => { draft.photoDataUrl = dataUrl; draft.portraitType = 'photo'; render(); });
  } else if (e.target.id === 'look-photo-input' && state) {
    handlePhotoFile(file, (dataUrl) => {
      state.player.portrait = { type: 'photo', photoDataUrl: dataUrl };
      addHistory(state, 'Nouvelle photo de profil.');
      commit();
    });
  } else if (e.target.id === 'npc-photo-input' && state) {
    const key = e.target.dataset.key;
    handlePhotoFile(file, (dataUrl) => {
      const formResult = applyNpcForm(key);
      if (!formResult.ok) { npcError = formResult.error; render(); return; }
      const result = updateNpcIdentity(state, key, { portrait: { type: 'photo', photoDataUrl: dataUrl } });
      if (!result.ok) { npcError = result.error; render(); return; }
      npcError = '';
      npcWarning = result.warning || '';
      addHistory(state, `Nouveau portrait pour ${result.identity.name}.`);
      try { commit(); } catch { npcError = 'Stockage plein : réinitialise le portrait d’un autre PNJ puis réessaie.'; render(); }
    });
  }
}

function onInput(e) {
  const field = e.target.dataset.field;
  if (!field || mode !== 'creation') return;
  draft[field] = e.target.value;
  updateCreatePreview();
}

function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const arg = el.dataset.arg;
  if (act === 'draft') {
    const [key, value] = arg.split(':');
    draft[key] = value;
    render();
    return;
  }
  if (act === 'title-new') { mode = 'creation'; draft = defaultDraft(); render(); return; }
  if (act === 'title-continue') {
    const loaded = loadGame(storage);
    if (loaded) { state = loaded; updateDerived(state); mode = 'game'; npcOverlay = false; render(); }
    return;
  }
  if (act === 'to-title') { mode = 'title'; state = null; npcOverlay = false; render(); return; }
  if (act === 'create-random') { randomizeDraft(); render(); return; }
  if (act === 'create-submit') {
    if (!String(draft.firstName).trim() || !String(draft.lastName).trim()) return;
    state = createInitialState({
      ...draft,
      targetHeightCm: Number(draft.targetHeightCm),
      portrait: { type: draft.portraitType === 'photo' && draft.photoDataUrl ? 'photo' : 'avatar', photoDataUrl: draft.photoDataUrl || null },
    }, meta);
    mode = 'game';
    tab = 'hub';
    npcOverlay = false;
    beginLife(state);
    commit();
    return;
  }
  if (!state) return;
  switch (act) {
    case 'npc-overlay':
      npcReturnTab = tab;
      npcOverlay = true;
      editingNpcKey = null;
      tab = 'npcs';
      npcError = '';
      npcWarning = '';
      render();
      break;
    case 'npc-overlay-close':
      npcOverlay = false;
      editingNpcKey = null;
      tab = npcReturnTab;
      npcError = '';
      npcWarning = '';
      render();
      break;
    case 'tab':
      npcOverlay = false;
      if (arg !== 'npc-edit') { editingNpcKey = null; npcError = ''; npcWarning = ''; }
      tab = arg;
      render();
      break;
    case 'action': applyAction(state, arg); commit(); break;
    case 'event-option': resolveEvent(state, Number(arg)); commit(); break;
    case 'result-continue': continueAfterResult(state); commit(); break;
    case 'match-option': resolveMatchChoice(state, arg); commit(); break;
    case 'invest': invest(state, Number(arg)); commit(); break;
    case 'divest': divest(state, Number(arg)); commit(); break;
    case 'lifestyle': setLifestyle(state, arg); commit(); break;
    case 'look': applyLook(arg); commit(); break;
    case 'portrait-avatar':
      state.player.portrait = { type: 'avatar', photoDataUrl: state.player.portrait?.photoDataUrl || null };
      commit();
      break;
    case 'npc-edit':
      editingNpcKey = arg;
      tab = 'npc-edit';
      npcError = '';
      npcWarning = '';
      render();
      break;
    case 'npc-list':
      editingNpcKey = null;
      tab = 'npcs';
      npcError = '';
      npcWarning = '';
      render();
      break;
    case 'npc-save': {
      const result = applyNpcForm(arg);
      if (!result.ok) { npcError = result.error; render(); break; }
      npcError = '';
      npcWarning = result.warning || '';
      addHistory(state, `PNJ modifié : ${result.identity.name}.`);
      editingNpcKey = null;
      tab = 'npcs';
      try { commit(); } catch {
        editingNpcKey = arg;
        tab = 'npc-edit';
        npcError = 'Stockage plein : réinitialise le portrait d’un autre PNJ puis réessaie.';
        render();
      }
      break;
    }
    case 'npc-portrait': {
      const separator = arg.lastIndexOf(':');
      const key = arg.slice(0, separator);
      const portraitMode = arg.slice(separator + 1);
      const formResult = applyNpcForm(key);
      if (!formResult.ok) { npcError = formResult.error; render(); break; }
      const result = updateNpcIdentity(state, key, { portrait: { type: portraitMode } });
      if (!result.ok) { npcError = result.error; render(); break; }
      npcError = '';
      npcWarning = result.warning || '';
      addHistory(state, `Portrait modifié pour ${result.identity.name}.`);
      try { commit(); } catch { npcError = 'Stockage plein : réinitialise le portrait d’un autre PNJ puis réessaie.'; render(); }
      break;
    }
    case 'end-story': endStory(state); commit(); break;
    case 'new-life':
      registerMeta();
      clearSave(storage);
      state = null;
      mode = 'creation';
      draft = defaultDraft();
      meta = loadMeta(storage);
      render();
      break;
    default: break;
  }
}

function randomizeDraft() {
  const tmp = { rng: { s: Date.now() >>> 0 } };
  const origin = pick(tmp, ORIGINS);
  draft.origin = origin.id;
  draft.firstName = pick(tmp, origin.first.map((s) => s.trim()));
  draft.lastName = pick(tmp, origin.last.map((s) => s.trim()));
  draft.skinTone = pick(tmp, SKIN_TONES).id;
  draft.birthCityId = pick(tmp, CITIES).id;
  draft.targetHeightCm = randInt(tmp, 168, 200);
  draft.hairStyle = pick(tmp, HAIR_STYLES).id;
  draft.hairColor = pick(tmp, HAIR_COLORS.slice(0, 5)).id;
  draft.portraitType = 'avatar';
  draft.photoDataUrl = null;
}

function applyLook(arg) {
  const [key, value] = arg.split(':');
  const p = state.player;
  const a = p.appearance;
  if (key === 'tattooZone') {
    if (a.tattoo) a.tattoo.zone = value;
    return;
  }
  const lists = { hairStyle: HAIR_STYLES, hairColor: HAIR_COLORS, beard: BEARDS, outfit: OUTFITS, accessory: ACCESSORIES, tattoo: TATTOOS };
  const list = lists[key];
  if (!list) return;
  const item = list.find((i) => i.id === value);
  if (!item) return;
  if (key === 'tattoo') {
    if (value === 'aucun') { a.tattoo = null; return; }
    if (p.finances.cash < item.price) return;
    p.finances.cash -= item.price;
    a.tattoo = { motif: value, zone: a.tattoo?.zone || 'bras-droit' };
    addHistory(state, `Nouveau tatouage : ${item.label} (${TATTOO_ZONES.find((z) => z.id === a.tattoo.zone)?.label}).`);
    return;
  }
  if (a[key] === value) return;
  if (p.finances.cash < item.price) return;
  p.finances.cash -= item.price;
  a[key] = value;
}

function render() {
  if (mode === 'title' || !state) { renderTitleOrCreation(); return; }
  renderGame();
}

function renderTitleOrCreation() {
  $('#navbar').innerHTML = '';
  $('#topbar').innerHTML = '';
  if (mode === 'creation') { renderCreation(); return; }
  const save = loadGame(storage);
  $('#screen').innerHTML = `
    <div class="center" style="padding:24px 0 10px">
      <div style="font-size:52px">🏈</div>
      <h1>Gridiron Life</h1>
      <p class="subtitle">Une vie de football américain, de la naissance à l'héritage.</p>
    </div>
    <div class="card">
      <button class="btn primary" data-act="title-new">Nouvelle vie<small>Créer ton joueur et commencer à la naissance</small></button>
      ${save ? `<button class="btn" data-act="title-continue">Continuer<small>${esc(fullName(save.player))} · ${save.player.age} ans · ${esc(stageLabel(save))}</small></button>` : ''}
    </div>
    <div class="card center">
      <span class="badge gold">Vies vécues : ${meta.lives || 0}</span>
      <span class="badge">Points legacy : ${meta.totalPoints || 0}</span>
      ${meta.bestGrade ? `<span class="badge green">Meilleur rang : ${meta.bestGrade}</span>` : ''}
      <p class="small muted mt">Les points legacy améliorent le potentiel de tes prochaines vies.</p>
    </div>`;
}

function chipGroup(key, items, current, withColor = false) {
  return `<div class="chips">${items.map((i) => `
    <button class="chip ${current === i.id ? 'selected' : ''}" data-act="draft" data-arg="${key}:${i.id}">
      ${withColor ? `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${i.color};margin-right:6px;vertical-align:-2px"></span>` : ''}${esc(i.label)}
    </button>`).join('')}</div>`;
}

function renderCreation() {
  const countries = [...new Set(CITIES.map((c) => c.country))];
  $('#screen').innerHTML = `
    <h2>Crée ton joueur</h2>
    <p class="subtitle">Cette identité te suivra toute ta vie. Tu pourras changer de look en cours de route.</p>
    <div class="card">
      <div class="avatar-wrap" id="create-preview"></div>
      <label class="label">Portrait du joueur</label>
      ${chipGroup('portraitType', [{ id: 'avatar', label: '🎨 Avatar dessiné' }, { id: 'photo', label: '📷 Ma photo' }], draft.portraitType)}
      ${draft.portraitType === 'photo' ? `
        <input type="file" id="photo-input" accept="image/*" />
        <p class="small muted">Ta photo est recadrée en carré et compressée automatiquement. Tu pourras la changer dans l’onglet Look.</p>
      ` : '<p class="small muted">L’avatar dessiné reste personnalisable à tout moment (coiffure, barbe, tatouages, tenues…).</p>'}
      <label class="label">Prénom</label>
      <input data-field="firstName" value="${esc(draft.firstName)}" placeholder="Ex. Malik" maxlength="20" />
      <label class="label">Nom</label>
      <input data-field="lastName" value="${esc(draft.lastName)}" placeholder="Ex. Jefferson" maxlength="20" />
      <label class="label">Ethnie d'origine</label>
      ${chipGroup('origin', ORIGINS, draft.origin)}
      <label class="label">Carnation</label>
      ${chipGroup('skinTone', SKIN_TONES, draft.skinTone, true)}
      <label class="label">Ville / pays de naissance</label>
      <select data-field="birthCityId">
        ${countries.map((country) => `<optgroup label="${esc(country)}">${CITIES.filter((c) => c.country === country).map((c) => `<option value="${c.id}" ${draft.birthCityId === c.id ? 'selected' : ''}>${esc(cityLabel(c))} · coût ${c.costIndex} · culture foot ${Math.round(c.footballCulture * 100)}%</option>`).join('')}</optgroup>`).join('')}
      </select>
      <label class="label">Taille adulte visée : <strong>${esc(draft.targetHeightCm)} cm</strong></label>
      <input type="range" min="160" max="210" step="1" data-field="targetHeightCm" value="${esc(draft.targetHeightCm)}" />
      <p class="small muted">Ta taille influence les postes accessibles. Ton poids évolueras selon tes choix.</p>
      <label class="label">Coiffure de départ</label>
      ${chipGroup('hairStyle', HAIR_STYLES, draft.hairStyle)}
      <label class="label">Couleur de cheveux</label>
      ${chipGroup('hairColor', HAIR_COLORS, draft.hairColor, true)}
    </div>
    <button class="btn" data-act="create-random">🎲 Personnage aléatoire</button>
    <button class="btn primary" data-act="create-submit">Commencer sa vie</button>
    <button class="btn" data-act="to-title">Retour</button>`;
  updateCreatePreview();
}

function updateCreatePreview() {
  const wrap = $('#create-preview');
  if (wrap) {
    if (draft.portraitType === 'photo' && draft.photoDataUrl) {
      wrap.innerHTML = `<img class="photo-preview" src="${draft.photoDataUrl}" alt="Aperçu de ta photo" />`;
    } else {
      wrap.innerHTML = '<canvas id="create-avatar" class="avatar"></canvas>';
      drawAvatar($('#create-avatar'), fakePreviewPlayer());
    }
  }
  const range = document.querySelector('input[type="range"][data-field="targetHeightCm"]');
  if (range) {
    const label = range.previousElementSibling;
    if (label) label.innerHTML = `Taille adulte visée : <strong>${esc(range.value)} cm</strong>`;
  }
}

function topbarHTML() {
  const p = state.player;
  return `
    <div class="row spread">
      <div class="row" style="gap:10px">
        ${portraitHTML({ player: p, size: 46, act: 'tab', arg: 'look' })}
        <div>
          <strong>${esc(fullName(p))}</strong>
          <div class="small muted">${p.age} ans · ${esc(stageLabel(state))} · Semaine ${state.time.week}/12 · ${state.time.year}</div>
        </div>
      </div>
      <div style="text-align:right">
        <strong class="gold-text">${fmt(p.finances.cash)}</strong>
        <div class="small muted">${state.time.week > SEASON_WEEKS ? 'Hors-saison' : 'Saison'}</div>
        <button class="chip" data-act="${npcOverlay ? 'npc-overlay-close' : 'npc-overlay'}">${npcOverlay ? '← Retour au jeu' : '👥 PNJ'}</button>
      </div>
    </div>`;
}

const NAV = [['hub', '🏠', 'Vie'], ['career', '📊', 'Carrière'], ['finances', '💰', 'Argent'], ['relations', '❤️', 'Liens'], ['npcs', '👥', 'PNJ'], ['look', '✂️', 'Look']];

function navbarHTML() {
  return NAV.map(([id, icon, label]) => `<button data-act="tab" data-arg="${id}" class="${tab === id ? 'active' : ''}"><span class="icon">${icon}</span>${label}</button>`).join('');
}

function renderGame() {
  if (state.phase === 'end') registerMeta();
  $('#topbar').innerHTML = topbarHTML();
  const screen = $('#screen');
  const nav = $('#navbar');
  if (npcOverlay) {
    screen.innerHTML = tab === 'npc-edit' ? npcEditHTML() : npcsHTML();
    nav.innerHTML = '<button class="btn" data-act="npc-overlay-close">← Retour au jeu</button>';
  } else if (state.phase === 'end') { screen.innerHTML = legacyHTML(); nav.innerHTML = ''; }
  else if (state.phase === 'event') { screen.innerHTML = eventHTML(); nav.innerHTML = ''; }
  else if (state.phase === 'result') { screen.innerHTML = resultHTML(); nav.innerHTML = ''; }
  else if (state.phase === 'match') { screen.innerHTML = matchHTML(); nav.innerHTML = ''; }
  else {
    screen.innerHTML = { hub: hubHTML, career: careerHTML, finances: financesHTML, relations: relationsHTML, npcs: npcsHTML, 'npc-edit': npcEditHTML, look: lookHTML }[tab]();
    nav.innerHTML = navbarHTML();
  }
  postRender();
}

function postRender() {
  document.querySelectorAll('canvas[data-avatar]').forEach((canvas) => {
    drawAvatar(canvas, state.player, { jersey: canvas.dataset.avatar === 'jersey' });
  });
  document.querySelectorAll('canvas[data-portrait]').forEach((canvas) => drawPortraitCanvas(canvas, state));
  const field = $('#field');
  if (field && state.match) drawField(field, state.match, state.player);
}

function badgesHTML() {
  const p = state.player;
  const positionText = positionLabel(p);
  const badges = [
    positionText ? `<span class="badge gold">${esc(positionText)}</span>` : '',
    `<span class="badge">OVR ${overall(p)}</span>`,
    p.stage === 'high' || p.stage === 'college' ? `<span class="badge gold">${'★'.repeat(computeStars(state))}${'☆'.repeat(5 - computeStars(state))}</span>` : '',
    p.team ? `<span class="badge green">${esc(p.team.name)}</span>` : '',
    p.injury ? `<span class="badge red">🤕 ${esc(p.injury.label)} (${p.injury.weeksLeft} sem.)</span>` : '',
    p.retirement?.hallOfFame ? '<span class="badge gold">🏛️ Hall of Fame</span>' : '',
  ];
  return badges.join('');
}

function physicalHTML() {
  const p = state.player;
  const [min, max] = idealBMIRange(p);
  const info = bmiLabel(p);
  return `
    <div class="card">
      <h3>Physique</h3>
      <div class="row spread small"><span>Taille</span><strong>${p.heightCm} cm</strong></div>
      <div class="row spread small"><span>Poids</span><strong>${p.weightKg} kg</strong></div>
      <div class="row spread small"><span>IMC</span><strong class="${info.tone === 'good' ? 'good-text' : 'bad-text'}">${bmi(p).toFixed(1)} <span class="muted">(idéal ${min}-${max})</span></strong></div>
      <p class="small ${info.tone === 'good' ? 'good-text' : 'bad-text'}">${esc(info.label)}</p>
      <div class="stat mt"><div class="row spread"><span class="small">Santé</span><span class="small">${Math.round(p.health)}</span></div>${bar(p.health, 100, p.health > 50 ? 'good' : 'bad')}</div>
      <div class="stat"><div class="row spread"><span class="small">Moral</span><span class="small">${Math.round(p.morale)}</span></div>${bar(p.morale, 100, p.morale > 50 ? 'good' : 'bad')}</div>
    </div>`;
}

function hubHTML() {
  const p = state.player;
  const actions = currentActions(state);
  return `
    <div class="card center">
      <div class="avatar-wrap"><canvas data-avatar="${p.team ? 'jersey' : 'plain'}" class="avatar"></canvas></div>
      <div>${badgesHTML()}</div>
    </div>
    ${physicalHTML()}
    <div class="card">
      <h3>Ta semaine</h3>
      <p class="small muted">Choisis une action. Ensuite : événement éventuel, puis match le week-end.</p>
      ${actions.map((a) => `
        <button class="btn" data-act="action" data-arg="${a.id}" ${a.disabled ? 'disabled' : ''}>
          ${a.icon} ${esc(a.label)}<small>${esc(a.disabled || a.desc)}</small>
        </button>`).join('')}
      ${['retired', 'reconversion'].includes(p.stage) ? '<button class="btn danger" data-act="end-story">Terminer l’histoire et voir ton héritage</button>' : ''}
    </div>`;
}

function careerHTML() {
  const p = state.player;
  const c = p.career;
  const potentialLabel = p.potential >= 90 ? 'Élite' : p.potential >= 80 ? 'Élevé' : p.potential >= 70 ? 'Moyen' : 'Faible';
  const nflTeam = p.team?.kind === 'nfl' ? getTeam(p.team.id) : null;
  return `
    <div class="card">
      <h3>Statistiques</h3>
      <p class="small muted">Potentiel estimé : <strong>${potentialLabel}</strong> · Note globale : <strong>${overall(p)}</strong></p>
      ${STAT_KEYS.map((k) => {
        const eff = effectiveStat(p, k);
        const modified = Math.abs(eff - p.stats[k]) > 0.5;
        return `<div class="stat"><div class="row spread"><span class="small">${STAT_LABELS[k]}</span><span class="small">${Math.round(p.stats[k])}${modified ? ` <span class="bad-text">(eff. ${Math.round(eff)})</span>` : ''}</span></div>${bar(p.stats[k])}</div>`;
      }).join('')}
    </div>
    <div class="card">
      <h3>Équipe & contrat</h3>
      ${p.team ? `<p><strong>${esc(p.team.name)}</strong></p>` : '<p class="muted">Sans équipe.</p>'}
      ${nflTeam ? `<p class="small muted">${esc(nflTeam.stadium)} · ${esc(nflTeam.conf)} ${esc(nflTeam.div)}</p>` : ''}
      ${p.contract ? `<p class="small">Salaire : <strong>${fmt(p.contract.salary)}</strong>/an · ${p.contract.yearsLeft} an(s) restant(s)</p>` : ''}
      ${p.scholarship ? `<p class="small">Université : ${esc(p.team?.name || '')} · ${p.scholarship.scholarship ? 'Bourse' : 'Walk-on'} · NIL ${fmt(p.scholarship.nilPerWeek || 0)}/sem.</p>` : ''}
      ${c.draft ? `<p class="small">Draft : ${c.draft.round ? `tour ${c.draft.round}, pick ${c.draft.pick}` : 'non drafté'}</p>` : ''}
      ${p.retirement ? `<p class="small">Retraite à ${p.retirement.age} ans · pension ${fmt(p.retirement.pensionPerYear)}/an · voie : ${esc(p.retirement.path || 'à définir')}</p>` : ''}
    </div>
    <div class="card">
      <h3>Palmarès</h3>
      <span class="badge">Matchs ${c.games}</span><span class="badge">Victoires ${c.wins}</span>
      <span class="badge">Yards ${c.yards}</span><span class="badge">TD ${c.tds}</span>
      <span class="badge">Plaquages ${c.tackles}</span><span class="badge">Sacks ${c.sacks}</span>
      <span class="badge">Interceptions ${c.ints}</span><span class="badge">FG ${c.fg || 0}</span>
      <span class="badge gold">Pro Bowls ${c.probowls}</span><span class="badge gold">All-Pro ${c.allpros}</span>
      <span class="badge gold">Titres ${c.championships}</span>
      <span class="badge">Saisons pro ${c.seasonsPro}</span><span class="badge">Note moy. ${avgRating(p).toFixed(0)}</span>
    </div>
    <div class="card">
      <h3>Ta histoire</h3>
      <div class="timeline">${p.history.slice(-40).reverse().map((h) => `<div class="event"><div class="year">${h.year} · ${h.age} ans</div>${esc(h.text)}</div>`).join('')}</div>
    </div>`;
}

function financesHTML() {
  const p = state.player;
  const f = p.finances;
  return `
    <div class="card">
      <h3>Patrimoine</h3>
      <div class="row spread"><span>Liquidités</span><strong class="gold-text">${fmt(f.cash)}</strong></div>
      <div class="row spread"><span>Investissements</span><strong>${fmt(f.investments)}</strong></div>
      <div class="row spread"><span>Dettes</span><strong class="${f.debt > 0 ? 'bad-text' : ''}">${fmt(f.debt)}</strong></div>
      <p class="small muted mt">Revenus semaine : ${fmt(p.flags.lastIncome || 0)} · Dépenses : ${fmt(p.flags.lastExpenses || 0)}</p>
      ${p.flags.bankruptcy ? '<p class="bad-text small">⚠️ Tu as fait faillite. Ton héritage en souffre.</p>' : ''}
    </div>
    <div class="card">
      <h3>Train de vie</h3>
      <div class="chips">
        ${[['simple', 'Simple'], ['standard', 'Standard'], ['luxueuse', 'Luxueuse']].map(([id, label]) => `<button class="chip ${f.lifestyle === id ? 'selected' : ''}" data-act="lifestyle" data-arg="${id}">${label}</button>`).join('')}
      </div>
      <p class="small muted">Un train de vie luxueux coûte 2,2× plus cher chaque semaine.</p>
    </div>
    <div class="card">
      <h3>Investir ( +5 % / an )</h3>
      <div class="row">
        <button class="btn" data-act="invest" data-arg="1000" ${f.cash < 1000 ? 'disabled' : ''}>Investir 1 000 $</button>
        <button class="btn" data-act="invest" data-arg="10000" ${f.cash < 10000 ? 'disabled' : ''}>Investir 10 000 $</button>
      </div>
      <div class="row">
        <button class="btn" data-act="divest" data-arg="1000" ${f.investments < 1000 ? 'disabled' : ''}>Retirer 1 000 $</button>
        <button class="btn" data-act="divest" data-arg="10000" ${f.investments < 10000 ? 'disabled' : ''}>Retirer 10 000 $</button>
      </div>
    </div>
    <div class="card">
      <h3>Sponsors & revenus</h3>
      ${p.sponsors.length ? p.sponsors.map((s) => `<p class="small">📣 ${esc(s.name)} : ${fmt(s.perWeek)}/sem. (${s.weeksLeft} sem. restantes)</p>`).join('') : '<p class="small muted">Aucun sponsor actif.</p>'}
      ${p.retirement ? `<p class="small">🏦 Pension NFL : ${fmt(p.retirement.pensionPerYear)}/an</p>` : ''}
    </div>`;
}

function relationsHTML() {
  const p = state.player;
  const ids = p.npcs.identities || {};
  const parents = resolveParents(state);
  const friends = (p.npcs.friends?.length ? p.npcs.friends : (ids.friend ? [ids.friend] : [])).slice(0, MAX_FRIENDS_PER_GAME);
  const rows = [
    ...parents.map((parent, index) => ({ name: `${parent.gender === 'femme' ? 'Mère' : 'Père'} ${parent.name}`, role: 'parents', key: `parents:${index}`, v: p.relations.parents, identity: parent })),
    { name: `Coach ${ids.coach?.name || p.npcs.coachName}`, role: 'coach', key: 'coach', v: p.relations.coach },
    { name: `Agent ${ids.agent?.name || p.npcs.agentName}`, role: 'agent', key: 'agent', v: p.relations.agent },
    { name: p.npcs.partnerName ? `❤ ${p.npcs.partnerName}` : 'Vie amoureuse (célibataire)', role: 'partner', key: 'partner', v: p.relations.partner },
    { name: `Rival ${ids.rival?.name || p.npcs.rivalName}`, role: 'rival', key: 'rival', v: p.relations.rival },
    ...friends.map((friend, index) => ({ name: friend.name, role: 'friend', key: `friend:${index}`, v: p.relations.friends, identity: friend })),
  ];
  return `
    <div class="card">
      <h3>Tes relations</h3>
      <p class="small muted">Ils se souviennent de tes choix. Une relation proche de -100 peut fermer des portes.</p>
      <p class="small">${esc(familyStatusText(state))}</p>
      <p class="small muted">Tes ${friends.length} amis sont tirés au sort parmi les profils disponibles, avec un maximum de ${MAX_FRIENDS_PER_GAME} par partie.</p>
      ${rows.map((r) => `<div class="stat"><div class="row" style="gap:10px">${npcPortraitHTML(state, r.role, 38, r.identity)}<div class="grow"><div class="row spread"><span class="small">${esc(r.name)}</span><span class="small">${Math.round(r.v)}</span></div>${relBar(r.v)}</div>${r.key ? `<button class="btn" data-act="npc-edit" data-arg="${r.key}">Modifier</button>` : ''}</div></div>`).join('')}
    </div>
    <div class="card">
      <h3>Origines</h3>
      <p class="small">${esc(getOrigin(p.origin).label)} · né à ${esc(cityLabel(getCity(p.birthCityId)))}</p>
      <p class="small muted">Taille adulte visée : ${p.targetHeightCm} cm</p>
    </div>`;
}

function npcRoleLabel(entry) {
  if (entry.role === 'parents') return `Parent ${Number(entry.key.split(':')[1]) + 1}`;
  if (entry.role === 'friend') return `Ami ${Number(entry.key.split(':')[1]) + 1}`;
  return ROLE_LABEL[entry.role] || entry.role;
}

function npcsHTML() {
  const npcs = editableNpcs(state);
  return `
    <div class="card">
      <h3>Personnages PNJ</h3>
      <p class="small muted">Modifie leurs identités, leur âge, leur background et leur apparence. Les changements sont sauvegardés dans cette vie.</p>
      ${npcWarning ? `<p class="small bad-text">${esc(npcWarning)}</p>` : ''}
      ${npcs.map((entry) => {
        const resolved = resolveIdentityData(state, entry.identity);
        return `<div class="stat"><div class="row" style="gap:10px">
          ${npcPortraitHTML(state, entry.role, 44, entry.identity)}
          <div class="grow"><strong class="small">${esc(resolved.name)}</strong><div class="small muted">${esc(npcRoleLabel(entry))} · ${resolved.age ?? '?'} ans${entry.identity.edited ? ' · modifié' : ''}</div></div>
          <button class="btn" data-act="npc-edit" data-arg="${entry.key}">Modifier</button>
        </div></div>`;
      }).join('')}
    </div>`;
}

function npcSelectField(id, label, items, current) {
  return `<label class="label" for="${id}">${esc(label)}</label><select id="${id}">${items.map((item) => `<option value="${item.id}" ${item.id === current ? 'selected' : ''}>${esc(item.label)}</option>`).join('')}</select>`;
}

function npcEditHTML() {
  const found = findEditableNpc(state, editingNpcKey);
  if (!found) return '<div class="card">Personnage introuvable.</div>';
  const { key, role, identity } = found;
  const resolved = resolveIdentityData(state, identity);
  const fake = npcFakePlayer(resolved);
  const appearance = { ...fake.appearance, ...(identity.appearance || {}) };
  const parts = resolved.name.trim().split(/\s+/);
  const firstName = parts.shift() || '';
  const lastName = parts.join(' ');
  const portraitMode = identity.portrait?.type || 'avatar';
  return `
    <div class="card">
      <button class="btn" data-act="npc-list">← Tous les PNJ</button>
      <h3>Modifier ${esc(resolved.name)}</h3>
      <div class="center"><div class="avatar-wrap">${npcPortraitHTML(state, role, 96, identity)}</div></div>
      ${npcError ? `<p class="small bad-text">${esc(npcError)}</p>` : ''}
      ${npcWarning ? `<p class="small bad-text">${esc(npcWarning)}</p>` : ''}
      <label class="label" for="npc-first-name">Prénom</label>
      <input id="npc-first-name" value="${esc(firstName)}" maxlength="60" />
      <label class="label" for="npc-last-name">Nom</label>
      <input id="npc-last-name" value="${esc(lastName)}" maxlength="60" />
      <label class="label" for="npc-birth-city">Lieu de naissance</label>
      <select id="npc-birth-city">${CITIES.map((city) => `<option value="${city.id}" ${city.id === (resolved.birthCityId || 'houston') ? 'selected' : ''}>${esc(cityLabel(city))}</option>`).join('')}</select>
      <label class="label" for="npc-age">Âge</label>
      <input id="npc-age" type="number" min="0" max="120" step="1" value="${resolved.age ?? 0}" />
      ${role === 'partner' ? `<label class="label"><input id="npc-same-age" type="checkbox" ${identity.ageMode === 'joueur' ? 'checked' : ''} /> Même âge que le joueur</label>` : ''}
      <p class="small muted">Après l’enregistrement, cet âge évoluera en même temps que celui du joueur.</p>
      <label class="label" for="npc-background">Background / présentation</label>
      <textarea id="npc-background" rows="5" maxlength="2000">${esc(resolved.description)}</textarea>
    </div>
    <div class="card">
      <h3>Portrait</h3>
      <div class="chips">
        <button class="chip ${portraitMode === 'avatar' ? 'selected' : ''}" data-act="npc-portrait" data-arg="${key}:avatar">🎨 Avatar 2D</button>
      </div>
      <label class="label" for="npc-photo-input">Importer une photo</label>
      <input type="file" id="npc-photo-input" data-key="${key}" accept="image/*" />
      <p class="small muted">Recadrage carré, compression JPEG et sauvegarde locale automatiques. ${portraitMode === 'photo' ? 'Une photo personnalisée est active.' : ''}</p>
    </div>
    <div class="card">
      <h3>Apparence de l’avatar</h3>
      ${npcSelectField('npc-skin-tone', 'Carnation', SKIN_TONES, resolved.skinTone)}
      ${npcSelectField('npc-hair-style', 'Coiffure', HAIR_STYLES, appearance.hairStyle)}
      ${npcSelectField('npc-hair-color', 'Couleur de cheveux', HAIR_COLORS, appearance.hairColor)}
      ${npcSelectField('npc-beard', 'Barbe', BEARDS, appearance.beard)}
      ${npcSelectField('npc-tattoo', 'Tatouage', TATTOOS, appearance.tattoo?.motif || 'aucun')}
      ${npcSelectField('npc-tattoo-zone', 'Zone du tatouage', TATTOO_ZONES, appearance.tattoo?.zone || 'bras-droit')}
      ${npcSelectField('npc-outfit', 'Tenue', OUTFITS, appearance.outfit)}
      ${npcSelectField('npc-accessory', 'Accessoire', ACCESSORIES, appearance.accessory)}
    </div>
    <button class="btn primary" data-act="npc-save" data-arg="${key}">Enregistrer les modifications</button>
    <button class="btn" data-act="npc-list">Annuler</button>`;
}

function applyNpcForm(key) {
  const found = findEditableNpc(state, key);
  if (!found) return { ok: false, error: 'Personnage introuvable.' };
  const firstName = $('#npc-first-name')?.value.trim() || '';
  const lastName = $('#npc-last-name')?.value.trim() || '';
  if (!firstName || !lastName) return { ok: false, error: 'Le prénom et le nom sont obligatoires.' };
  const ageText = $('#npc-age')?.value.trim() || '';
  if (!ageText) return { ok: false, error: 'L’âge est obligatoire.' };
  const resolved = resolveIdentityData(state, found.identity);
  const description = $('#npc-background')?.value || '';
  const tattoo = $('#npc-tattoo')?.value || 'aucun';
  const changes = {
    name: `${firstName} ${lastName}`,
    age: Number(ageText),
    description: description === resolved.description ? found.identity.description : description,
    skinTone: $('#npc-skin-tone')?.value,
    birthCityId: $('#npc-birth-city')?.value,
    appearance: {
      hairStyle: $('#npc-hair-style')?.value,
      hairColor: $('#npc-hair-color')?.value,
      beard: $('#npc-beard')?.value,
      outfit: $('#npc-outfit')?.value,
      accessory: $('#npc-accessory')?.value,
      tattoo: tattoo === 'aucun' ? null : { motif: tattoo, zone: $('#npc-tattoo-zone')?.value || 'bras-droit' },
    },
  };
  if (found.role === 'partner' && $('#npc-same-age')?.checked) changes.ageMode = 'joueur';
  return updateNpcIdentity(state, key, changes);
}

function lookSection(key, title, items, current, withColor = false) {
  const cash = state.player.finances.cash;
  return `
    <h3>${title}</h3>
    <div class="chips">${items.map((i) => {
      const selected = current === i.id;
      const disabled = !selected && cash < (i.price || 0);
      return `<button class="chip ${selected ? 'selected' : ''}" data-act="look" data-arg="${key}:${i.id}" ${disabled ? 'disabled' : ''}>
        ${withColor ? `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${i.color};margin-right:6px;vertical-align:-2px"></span>` : ''}
        ${esc(i.label)}${i.price ? ` · ${i.price} $` : ''}
      </button>`;
    }).join('')}</div>`;
}

function lookHTML() {
  const p = state.player;
  const a = p.appearance;
  return `
    <div class="card center">
      <h3>Photo de profil</h3>
      <div class="avatar-wrap">${portraitHTML({ player: p, size: 96 })}</div>
      <input type="file" id="look-photo-input" accept="image/*" />
      ${p.portrait?.type === 'photo' ? '<button class="btn" data-act="portrait-avatar">🎨 Revenir à l’avatar dessiné</button>' : ''}
      <p class="small muted">Le petit rond en haut de l’écran, dans les dialogues et les matchs utilise cette photo — ou ton avatar dessiné. Recadrage carré et compression automatiques.</p>
    </div>
    <div class="card center">
      <div class="avatar-wrap"><canvas data-avatar="plain" class="avatar"></canvas></div>
      <p class="small muted">Personnalise ton look à tout moment. Les options payantes débitent tes liquidités (${fmt(p.finances.cash)}).</p>
    </div>
    <div class="card">
      ${lookSection('hairStyle', 'Coiffure', HAIR_STYLES, a.hairStyle)}
      ${lookSection('hairColor', 'Couleur de cheveux', HAIR_COLORS, a.hairColor, true)}
      ${lookSection('beard', 'Barbe', BEARDS, a.beard)}
      ${lookSection('tattoo', 'Tatouage', TATTOOS, a.tattoo?.motif || 'aucun')}
      ${a.tattoo ? `<h3>Zone du tatouage</h3><div class="chips">${TATTOO_ZONES.map((z) => `<button class="chip ${a.tattoo.zone === z.id ? 'selected' : ''}" data-act="look" data-arg="tattooZone:${z.id}">${esc(z.label)}</button>`).join('')}</div>` : ''}
      ${lookSection('outfit', 'Style vestimentaire', OUTFITS, a.outfit, true)}
      ${lookSection('accessory', 'Accessoires', ACCESSORIES, a.accessory)}
    </div>`;
}

function eventHTML() {
  const view = getEvent(state);
  if (!view) return '<div class="card">Événement inconnu.</div>';
  if (view.id === 'npc_intro' && view.data?.role) {
    const identity = npcIdentity(state, view.data.role);
    return `
      <div class="card speaker center">
        <div class="avatar-wrap">${npcPortraitHTML(state, view.data.role, 120)}</div>
        <h2>${esc(view.title)}</h2>
        <p class="small muted">${identity.gender === 'femme' ? 'Femme' : 'Homme'} · ${identity.age} ans · ${esc(getOrigin(identity.origin).label)}</p>
        <p>${nl2br(view.text)}</p>
      </div>
      ${view.options.map((o, i) => `<button class="btn" data-act="event-option" data-arg="${i}">${esc(o.label)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</button>`).join('')}`;
  }
  const speakerPortrait = view.speaker.key === 'narrator'
    ? '<div style="width:52px;height:52px;border-radius:50%;background:var(--panel-2);display:flex;align-items:center;justify-content:center;font-size:24px;flex:none">🏈</div>'
    : view.speaker.key === 'parents'
      ? npcFamilyPortraitHTML(state, 52)
      : view.speaker.key === 'self'
        ? portraitHTML({ player: state.player, size: 52 })
        : npcPortraitHTML(state, view.speaker.key, 52);
  return `
    <div class="card speaker">
      <div class="row">
        ${speakerPortrait}
        <div><strong>${esc(view.speaker.name || 'Narration')}</strong><div class="small muted">${esc(view.speaker.role)}</div></div>
      </div>
      <h2 class="mt">${esc(view.title)}</h2>
      <p>${nl2br(view.text)}</p>
    </div>
    ${view.options.map((o, i) => `<button class="btn" data-act="event-option" data-arg="${i}">${esc(o.label)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</button>`).join('')}`;
}

function resultHTML() {
  const r = state.pendingResult;
  if (!r) return '<div class="card">…</div>';
  return `
    <div class="card">
      <h2>${esc(r.title || 'Résultat')}</h2>
      <p>${nl2br(r.text)}</p>
      ${r.summary?.length ? `<div class="mt">${r.summary.map((s) => `<span class="badge">${esc(s)}</span>`).join('')}</div>` : ''}
    </div>
    <button class="btn primary" data-act="result-continue">Continuer</button>`;
}

function matchHTML() {
  const m = state.match;
  if (!m) return '<div class="card">Pas de match.</div>';
  const choice = getMatchChoice(state);
  return `
    <div class="scoreboard">
      <span>${esc(m.teamName)}</span>
      <span class="gold-text">${m.scoreUs} - ${m.scoreThem}</span>
      <span>${esc(m.opp.name)}</span>
    </div>
    <div class="row" style="gap:10px;margin-bottom:10px">
      ${portraitHTML({ player: state.player, size: 42, jersey: true })}
      <div><strong>Toi</strong><div class="small muted">${esc(positionLabel(state.player))} · OVR ${overall(state.player)}</div></div>
    </div>
    <canvas id="field" class="field"></canvas>
    <div class="log mt">${m.log.slice(-9).reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>
    ${choice ? `
      <div class="card speaker">
        <h3>${esc(choice.title)}</h3>
        <p class="small">${esc(choice.text)}</p>
      </div>
      ${choice.options.map((o) => `<button class="btn primary" data-act="match-option" data-arg="${o.id}">${esc(o.label)}<small>${esc(o.hint)}</small></button>`).join('')}
    ` : '<div class="card center">Simulation en cours…</div>'}`;
}

function legacyHTML() {
  const p = state.player;
  const l = p.legacy;
  const c = p.career;
  if (!l) return '<div class="card">Héritage indisponible.</div>';
  return `
    <div class="card center">
      <div class="avatar-wrap"><canvas data-avatar="plain" class="avatar"></canvas></div>
      <div style="font-size:64px;font-weight:800" class="gold-text">${l.grade}</div>
      <h2>${esc(l.title)}</h2>
      <p class="subtitle">${esc(fullName(p))} · ${p.age} ans · score d'héritage ${l.score}</p>
      <span class="badge gold">+${l.points} points legacy</span>
      ${p.retirement?.hallOfFame ? '<span class="badge gold">🏛️ Hall of Fame</span>' : ''}
    </div>
    <div class="card">
      <h3>Carrière en bref</h3>
      <span class="badge">Saisons pro ${c.seasonsPro}</span><span class="badge">Matchs ${c.games}</span>
      <span class="badge">Yards ${c.yards}</span><span class="badge">TD ${c.tds}</span>
      <span class="badge gold">Pro Bowls ${c.probowls}</span><span class="badge gold">Titres ${c.championships}</span>
      <p class="small mt">Patrimoine final : <strong>${fmt(l.money)}</strong></p>
      <p class="small">Draft : ${c.draft?.round ? `tour ${c.draft.round} (pick ${c.draft.pick})` : 'non drafté'} · Retraite : ${p.retirement ? `${p.retirement.age} ans (${esc(p.retirement.reason)})` : 'précoce'}</p>
    </div>
    <div class="card">
      <h3>Moments clés</h3>
      <div class="timeline">${p.history.filter((h) => /Draft|Super Bowl|Hall of Fame|Pro Bowl|Engagement|Retraite|Naissance|bienvenue|Bienvenue/i.test(h.text)).slice(-12).reverse().map((h) => `<div class="event"><div class="year">${h.year} · ${h.age} ans</div>${esc(h.text)}</div>`).join('')}</div>
    </div>
    <button class="btn primary" data-act="new-life">Commencer une nouvelle vie<small>Tes points legacy rendent la prochaine vie plus forte</small></button>
    <button class="btn" data-act="to-title">Retour au menu</button>`;
}
