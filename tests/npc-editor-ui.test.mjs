import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStandalone } from '../build-standalone.mjs';
import { editableNpcs } from '../js/core/npc.js';

function createHarness() {
  const elements = new Map();
  const handlers = {};
  const memory = new Map();
  const ctx = new Proxy({}, {
    get: (target, prop) => {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set: (target, prop, value) => { target[prop] = value; return true; },
  });
  const makeEl = () => ({ innerHTML: '', dataset: {}, style: {}, width: 0, height: 0, value: '', checked: false, previousElementSibling: null, getContext: () => ctx, addEventListener() {}, toDataURL: () => 'data:image/jpeg;base64,npc-photo' });
  globalThis.document = {
    querySelector: (selector) => {
      if (!elements.has(selector)) elements.set(selector, makeEl());
      return elements.get(selector);
    },
    querySelectorAll: () => [],
    addEventListener: (type, handler) => { handlers[type] = handler; },
    createElement: () => makeEl(),
  };
  globalThis.window = { localStorage: { getItem: (key) => memory.get(key) || null, setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key) } };
  new Function(buildStandalone().js)();
  const click = (act, arg) => handlers.click({ target: { closest: () => ({ dataset: { act, arg } }) } });
  const save = () => JSON.parse(memory.get('gridiron_save_v1'));
  const cleanup = () => { delete globalThis.window; delete globalThis.document; delete globalThis.FileReader; delete globalThis.Image; };
  return { elements, handlers, click, save, cleanup };
}

function createGame(click) {
  click('title-new');
  click('create-random');
  click('create-submit');
}

test('éditeur PNJ autonome : identité, âge, background, apparence et portraits', () => {
  const { elements, handlers, click, save, cleanup } = createHarness();
  try {
    createGame(click);
    let steps = 0;
    while (save().phase !== 'action' && steps++ < 40) {
      if (save().phase === 'event') click('event-option', '0');
      else if (save().phase === 'result') click('result-continue');
      else assert.fail(`phase inattendue : ${save().phase}`);
    }
    click('tab', 'npcs');
    assert.ok(elements.get('#screen').innerHTML.includes('Personnages PNJ'));
    assert.equal((elements.get('#screen').innerHTML.match(/data-act="npc-edit"/g) || []).length, editableNpcs(save()).length);
    click('npc-edit', 'coach');
    assert.ok(elements.get('#screen').innerHTML.includes('npc-photo-input'));
    const values = {
      '#npc-first-name': 'Ada', '#npc-last-name': 'Lovelace', '#npc-age': '50', '#npc-background': 'Nouvelle histoire.',
      '#npc-skin-tone': 'claire', '#npc-hair-style': 'long', '#npc-hair-color': 'blond', '#npc-beard': 'aucune',
      '#npc-tattoo': 'aucun', '#npc-tattoo-zone': 'bras-droit', '#npc-outfit': 'classique', '#npc-accessory': 'lunettes',
    };
    for (const [selector, value] of Object.entries(values)) document.querySelector(selector).value = value;
    click('npc-save', 'coach');
    const state = save();
    assert.equal(state.player.npcs.identities.coach.name, 'Ada Lovelace');
    assert.equal(state.player.npcs.identities.coach.ageOffset, 50 - state.player.age);
    assert.equal(state.player.npcs.identities.coach.description, 'Nouvelle histoire.');
    assert.equal(state.player.npcs.identities.coach.appearance.hairStyle, 'long');
    assert.ok(elements.get('#screen').innerHTML.includes('Ada Lovelace'));
    click('npc-edit', 'coach');
    click('npc-portrait', 'coach:avatar');
    assert.equal(save().player.npcs.identities.coach.portrait.type, 'avatar');
    click('npc-portrait', 'coach:original');
    assert.equal(save().player.npcs.identities.coach.portrait, null);
    globalThis.FileReader = class { readAsDataURL() { this.result = 'data:image/jpeg;base64,source'; this.onload(); } };
    globalThis.Image = class { set src(value) { this.width = 640; this.height = 480; this.onload(); } };
    handlers.change({ target: { id: 'npc-photo-input', dataset: { key: 'coach' }, files: [{}] } });
    assert.equal(save().player.npcs.identities.coach.portrait.type, 'photo');
    assert.equal(save().player.npcs.identities.coach.portrait.photoDataUrl, 'data:image/jpeg;base64,npc-photo');
    assert.ok(elements.get('#screen').innerHTML.includes('data:image/jpeg;base64,npc-photo'));
    click('tab', 'relations');
    assert.ok(elements.get('#screen').innerHTML.includes('data-act="npc-edit"'));
    assert.ok(elements.get('#screen').innerHTML.includes('Ada Lovelace'));
  } finally {
    cleanup();
  }
});

test('éditeur PNJ accessible pendant un événement sans changer la phase', () => {
  const { elements, click, save, cleanup } = createHarness();
  try {
    createGame(click);
    const phase = save().phase;
    assert.equal(phase, 'event');
    assert.ok(elements.get('#topbar').innerHTML.includes('data-act="npc-overlay"'));
    click('npc-overlay');
    assert.ok(elements.get('#screen').innerHTML.includes('Personnages PNJ'));
    assert.equal(save().phase, phase);
    click('npc-overlay-close');
    assert.equal(save().phase, phase);
    assert.ok(!elements.get('#screen').innerHTML.includes('Personnages PNJ'));
  } finally {
    cleanup();
  }
});
