import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../js/core/state.js';
import { drawAvatar, drawField } from '../js/ui/avatar.js';

function fakeContext() {
  const calls = [];
  const target = { calls };
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return (...a) => { calls.push([prop, ...a]); return { addColorStop() {} }; };
      }
      return (...a) => { calls.push([prop, ...a]); };
    },
    set(t, prop, v) { t[prop] = v; return true; },
  });
}

function fakeCanvas() {
  const ctx = fakeContext();
  return { width: 0, height: 0, ctx, getContext: () => ctx };
}

const samplePlayer = () => {
  const state = createInitialState({
    firstName: 'Test', lastName: 'Avatar', origin: 'mixte', skinTone: 'brune',
    birthCityId: 'miami', targetHeightCm: 190, seed: 99,
  });
  const p = state.player;
  p.age = 26;
  p.heightCm = 190;
  p.weightKg = 95;
  p.position = 'WR';
  p.team = { kind: 'nfl', id: 'mia', name: 'Miami Dolphins', colors: ['#008E97', '#FC4C02'], prestige: 3 };
  p.appearance = { hairStyle: 'tresses', hairColor: 'noir', beard: 'complete', tattoo: { motif: 'couronne', zone: 'bras-droit' }, outfit: 'luxe', accessory: 'chaine' };
  return p;
};

test('avatar : tous les styles se dessinent sans erreur', () => {
  const p = samplePlayer();
  for (const hairStyle of ['court', 'buzz', 'afro', 'tresses', 'locks', 'long', 'mohawk', 'chauve']) {
    for (const beard of ['aucune', 'boucle', 'complete', 'moustache', 'bouc']) {
      for (const accessory of ['aucun', 'chaine', 'lunettes', 'casquette', 'boucles', 'montre']) {
        p.appearance.hairStyle = hairStyle;
        p.appearance.beard = beard;
        p.appearance.accessory = accessory;
        const canvas = fakeCanvas();
        drawAvatar(canvas, p, { jersey: true });
        assert.ok(canvas.ctx.calls.length > 20, `avatar trop vide (${hairStyle}/${beard}/${accessory})`);
      }
    }
  }
});

test('avatar : visage et silhouette distincts selon le genre', () => {
  const male = samplePlayer();
  male.gender = 'homme';
  male.appearance = { ...male.appearance, beard: 'aucune', accessory: 'aucun' };
  const female = { ...male, gender: 'femme', appearance: { ...male.appearance } };
  const maleCanvas = fakeCanvas();
  const femaleCanvas = fakeCanvas();
  drawAvatar(maleCanvas, male);
  drawAvatar(femaleCanvas, female);
  assert.notDeepEqual(maleCanvas.ctx.calls, femaleCanvas.ctx.calls);
  const lines = (canvas) => canvas.ctx.calls.filter((call) => call[0] === 'lineTo').length;
  assert.ok(lines(femaleCanvas) > lines(maleCanvas), 'les cils féminins ajoutent des traits visibles');
  assert.ok(maleCanvas.ctx.calls.some((call) => call[0] === 'bezierCurveTo'));
  assert.ok(femaleCanvas.ctx.calls.some((call) => call[0] === 'bezierCurveTo'));
});

test('avatar : tatouages, blessure et vieillesse', () => {
  const p = samplePlayer();
  for (const motif of ['etoile', 'couronne', 'serpent', 'loup', 'couronne-epines', 'nom-ville', 'croix', 'jauge']) {
    for (const zone of ['bras-droit', 'bras-gauche', 'epaule', 'torse', 'cou']) {
      p.appearance.tattoo = { motif, zone };
      const canvas = fakeCanvas();
      drawAvatar(canvas, p);
      assert.ok(canvas.ctx.calls.length > 20);
    }
  }
  p.injury = { label: 'Genou touché', weeksLeft: 4 };
  p.age = 52;
  const canvas = fakeCanvas();
  drawAvatar(canvas, p);
  assert.ok(canvas.ctx.calls.length > 20);
});

test('terrain de match se dessine', () => {
  const p = samplePlayer();
  const canvas = fakeCanvas();
  const match = { moment: 4, possession: 'us', opp: { colors: ['#111111', '#ffffff'] } };
  drawField(canvas, match, p);
  assert.ok(canvas.ctx.calls.length > 30);
});

test('module UI : graphe d’imports valide avec DOM factice', async () => {
  const memory = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (memory.has(k) ? memory.get(k) : null),
      setItem: (k, v) => memory.set(k, v),
      removeItem: (k) => memory.delete(k),
    },
  };
  globalThis.document = { addEventListener: () => {}, querySelector: () => null };
  const app = await import('../js/ui/app.js');
  assert.equal(typeof app.boot, 'function');
  delete globalThis.window;
  delete globalThis.document;
});
