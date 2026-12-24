import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanPortraits } from '../build-standalone.mjs';
import { photoFor, npcFakePlayer, portraitHTML, npcPortraitHTML, npcFamilyPortraitHTML, drawPortraitCanvas } from '../js/ui/portraits.js';
import { createInitialState, updateDerived } from '../js/core/state.js';
import { resolveParents, updateNpcIdentity } from '../js/core/npc.js';

test('scanPortraits : métadonnées JSON lues et images ignorées', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portraits-'));
  mkdirSync(join(dir, 'coach'));
  mkdirSync(join(dir, 'agent'));
  mkdirSync(join(dir, 'friend'));
  writeFileSync(join(dir, 'coach', 'a.png'), Buffer.from([137, 80, 78, 71]));
  writeFileSync(join(dir, 'coach', 'a.json'), JSON.stringify({ genre: 'femme', age: 35, ethnie: 'antillaise-americaine', carnation: 'ébène', description: 'Test' }));
  writeFileSync(join(dir, 'coach', 'ignore.txt'), 'x');
  writeFileSync(join(dir, 'agent', 'b.jpg'), Buffer.from([255, 216, 255]));
  writeFileSync(join(dir, 'agent', 'solo.json'), JSON.stringify({ genre: 'homme', age: 50 }));
  writeFileSync(join(dir, 'friend', 'f.json'), JSON.stringify({ genre: 'femme', ageMode: 'joueur' }));
  const { meta } = scanPortraits(dir);
  assert.equal(meta.coach['a.json'].age, 35);
  assert.equal(meta.coach['a.json'].genre, 'femme');
  assert.equal(meta.agent['solo.json'].age, 50);
  assert.equal(meta.friend['f.json'].ageMode, 'joueur');
  assert.deepEqual(scanPortraits(join(dir, 'inexistant')).meta, {});
  rmSync(dir, { recursive: true, force: true });
});

test('aucune image PNJ intégrée dans les assets', () => {
  const files = readdirSync(new URL('../assets/portraits', import.meta.url), { recursive: true }).map(String);
  assert.equal(files.filter((file) => /\.(jpg|jpeg|png|webp|gif)$/i.test(file)).length, 0);
});

test('PNJ vectoriel déterministe, varié et genré', () => {
  const a = npcFakePlayer({ name: 'Rick Malone', role: 'coach', gender: 'homme', age: 50, skinTone: 'foncee' });
  const b = npcFakePlayer({ name: 'Rick Malone', role: 'coach', gender: 'homme', age: 50, skinTone: 'foncee' });
  assert.deepEqual(a, b);
  const c = npcFakePlayer({ name: 'Sofia Vega', role: 'partner', gender: 'femme', age: 30, skinTone: 'claire' });
  assert.notDeepEqual(a.appearance, c.appearance);
  assert.equal(a.gender, 'homme');
  assert.equal(c.gender, 'femme');
  assert.equal(c.appearance.beard, 'aucune');
  assert.equal(a.skinTone, 'foncee');
  assert.equal(c.skinTone, 'claire');
  assert.equal(photoFor(a), null);
  assert.equal(photoFor(c), null);
  const base = { name: 'Rick Malone', role: 'coach', gender: 'homme', age: 50, skinTone: 'foncee' };
  const seeded = npcFakePlayer({ ...base, avatarSeed: 123 });
  assert.deepEqual(seeded, npcFakePlayer({ ...base, avatarSeed: 123 }));
  assert.notDeepEqual(seeded.appearance, npcFakePlayer({ ...base, avatarSeed: 124 }).appearance);
});

test('portraitHTML : photo joueur, avatar joueur et avatar PNJ par défaut', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 1 });
  assert.ok(portraitHTML({ player: state.player, size: 40 }).includes('data-portrait="player"'));
  state.player.portrait = { type: 'photo', photoDataUrl: 'data:image/jpeg;base64,XXXX' };
  const photoHtml = portraitHTML({ player: state.player, size: 40 });
  assert.ok(photoHtml.includes('<img') && photoHtml.includes('data:image/jpeg;base64,XXXX'));
  const npcHtml = npcPortraitHTML(state, 'coach', 40);
  assert.ok(npcHtml.includes('data-portrait="npc"'));
  assert.ok(!npcHtml.includes('<img'));
});

test('portrait vectoriel d’un ami sélectionné parmi les sept amis de la partie', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 42 });
  const friend = state.player.npcs.friends[1];
  const html = npcPortraitHTML(state, 'friend', 38, friend);
  assert.ok(html.includes('data-portrait="npc"'));
  assert.ok(html.includes(`data-source="${friend.sourceId}"`));
  assert.ok(!html.includes('<img'));
});

test('portraits de la famille : un ou deux selon le foyer', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const state = createInitialState({ firstName: 'A', lastName: 'B', seed });
    const html = npcFamilyPortraitHTML(state, 52);
    const count = (html.match(/class="portrait"/g) || []).length;
    assert.equal(count, state.player.npcs.parents.length);
  }
});

test('parents harmonisés avec le joueur et âge évolutif', () => {
  const offsets = new Set();
  for (let seed = 1; seed <= 10; seed++) {
    const state = createInitialState({ firstName: 'A', lastName: 'B', seed, skinTone: 'brune', hairColor: 'roux' });
    const before = resolveParents(state);
    for (const parent of before) {
      assert.equal(parent.skinTone, 'brune');
      assert.equal(parent.appearance.hairColor, 'roux');
      assert.equal(parent.birthCityId, state.player.birthCityId);
      assert.ok(parent.age - state.player.age >= 28 && parent.age - state.player.age <= 45);
      offsets.add(parent.age - state.player.age);
      assert.equal(parent.photoFile, null);
      if (parent.descriptionAge !== null) assert.ok(parent.description.includes(`de ${parent.age} ans`), parent.description);
    }
    state.time.year += 1;
    updateDerived(state);
    const after = resolveParents(state);
    after.forEach((parent, index) => {
      assert.equal(parent.age, before[index].age + 1);
      if (parent.descriptionAge !== null) assert.ok(parent.description.includes(`de ${parent.age} ans`), parent.description);
    });
  }
  assert.ok(offsets.size > 1, 'les écarts parentaux varient selon les familles');
});

test('les choix manuels des parents priment sur l’harmonisation', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 1, skinTone: 'brune', hairColor: 'roux' });
  const result = updateNpcIdentity(state, 'parents:0', { age: 60, skinTone: 'claire', birthCityId: 'miami', appearance: { hairColor: 'bleu' } });
  assert.equal(result.ok, true);
  state.player.skinTone = 'foncee';
  state.player.appearance.hairColor = 'noir';
  state.time.year += 1;
  updateDerived(state);
  const parent = resolveParents(state)[0];
  assert.equal(parent.age, 61);
  assert.equal(parent.skinTone, 'claire');
  assert.equal(parent.birthCityId, 'miami');
  assert.equal(parent.appearance.hairColor, 'bleu');
  const custom = updateNpcIdentity(state, 'parents:0', { description: 'Texte parental libre.', age: 70 });
  assert.equal(custom.ok, true);
  assert.equal(resolveParents(state)[0].description, 'Texte parental libre.');
  assert.equal(resolveParents(state)[0].age, 70);
});

test('drawPortraitCanvas dessine un PNJ sans erreur', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 2 });
  const calls = [];
  const ctx = new Proxy({}, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => ({ addColorStop() {} });
      return (...a) => { calls.push([p, ...a]); };
    },
    set(t, p, v) { t[p] = v; return true; },
  });
  const canvas = { dataset: { portrait: 'npc', name: 'Rick Malone', role: 'coach' }, getContext: () => ctx, width: 0, height: 0 };
  drawPortraitCanvas(canvas, state);
  assert.ok(calls.length > 20);
});

test('photoFor accepte uniquement une photo personnelle importée', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 2 });
  const identity = state.player.npcs.identities.coach;
  const dataUrl = 'data:image/jpeg;base64,custom';
  assert.equal(photoFor(identity), null);
  assert.equal(photoFor({ ...identity, portrait: { type: 'photo', photoDataUrl: dataUrl } }), dataUrl);
  assert.equal(photoFor({ ...identity, portrait: { type: 'avatar', photoDataUrl: null } }), null);
  assert.equal(photoFor({ ...identity, portrait: null }), null);
  const html = npcPortraitHTML(state, 'coach', 40, { ...identity, portrait: { type: 'photo', photoDataUrl: dataUrl } });
  assert.ok(html.includes(dataUrl));
});

test('npcFakePlayer applique l’apparence personnalisée', () => {
  const fake = npcFakePlayer({
    name: 'Ada Lovelace', role: 'coach', gender: 'femme', age: 50, skinTone: 'claire',
    appearance: { hairStyle: 'long', hairColor: 'blond', outfit: 'classique', accessory: 'lunettes', tattoo: null },
  });
  assert.equal(fake.gender, 'femme');
  assert.equal(fake.appearance.hairStyle, 'long');
  assert.equal(fake.appearance.hairColor, 'blond');
  assert.equal(fake.appearance.outfit, 'classique');
  assert.equal(fake.appearance.accessory, 'lunettes');
  assert.equal(fake.skinTone, 'claire');
  assert.equal(npcFakePlayer({ name: 'Baby', role: 'friend', age: 0 }).age, 0);
});

test('migration : les vieilles sauvegardes récupèrent un portrait avatar', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 3 });
  delete state.player.portrait;
  updateDerived(state);
  assert.equal(state.player.portrait.type, 'avatar');
});
