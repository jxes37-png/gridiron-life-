import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanPortraits } from '../build-standalone.mjs';
import { photoUrl, photoFor, npcFakePlayer, portraitHTML, npcPortraitHTML, npcFamilyPortraitHTML, drawPortraitCanvas } from '../js/ui/portraits.js';
import { createInitialState, updateDerived } from '../js/core/state.js';

test('scanPortraits : dossiers par rôle et data URLs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portraits-'));
  mkdirSync(join(dir, 'coach'));
  mkdirSync(join(dir, 'agent'));
  writeFileSync(join(dir, 'coach', 'a.png'), Buffer.from([137, 80, 78, 71]));
  writeFileSync(join(dir, 'coach', 'a.json'), JSON.stringify({ genre: 'femme', age: 35, ethnie: 'antillaise-americaine', carnation: 'ébène', description: 'Test' }));
  writeFileSync(join(dir, 'coach', 'ignore.txt'), 'x');
  writeFileSync(join(dir, 'agent', 'b.jpg'), Buffer.from([255, 216, 255]));
  writeFileSync(join(dir, 'agent', 'solo.json'), JSON.stringify({ genre: 'homme', age: 50 }));
  const { folders, data, meta } = scanPortraits(dir);
  assert.deepEqual(folders.coach, ['assets/portraits/coach/a.png']);
  assert.deepEqual(folders.agent, ['assets/portraits/agent/b.jpg']);
  assert.ok(data.coach[0].startsWith('data:image/png;base64,'));
  assert.ok(data.agent[0].startsWith('data:image/jpeg;base64,'));
  assert.equal(meta.coach['a.json'].age, 35);
  assert.equal(meta.coach['a.json'].genre, 'femme');
  assert.equal(meta.agent['solo.json'].age, 50, 'fiche JSON sans photo bien lue');
  assert.deepEqual(scanPortraits(join(dir, 'inexistant')).folders, {});
  rmSync(dir, { recursive: true, force: true });
});

test('PNJ vectoriel déterministe et varié', () => {
  const a = npcFakePlayer({ name: 'Rick Malone', role: 'coach', gender: 'homme', age: 50, skinTone: 'foncee' });
  const b = npcFakePlayer({ name: 'Rick Malone', role: 'coach', gender: 'homme', age: 50, skinTone: 'foncee' });
  assert.deepEqual(a, b);
  const c = npcFakePlayer({ name: 'Sofia Vega', role: 'partner', gender: 'femme', age: 30, skinTone: 'claire' });
  assert.notDeepEqual(a.appearance, c.appearance);
  assert.equal(c.appearance.beard, 'aucune');
  assert.equal(a.skinTone, 'foncee');
  assert.equal(c.skinTone, 'claire');
  const doctorPhoto = photoUrl('doctor', 'Rick Malone');
  assert.ok(doctorPhoto.includes('assets/portraits/doctor/'));
  assert.equal(doctorPhoto, photoUrl('doctor', 'Rick Malone'));
  const coachPhoto = photoUrl('coach', 'Rick Malone');
  assert.ok(coachPhoto === null || coachPhoto.includes('assets/portraits/coach/'));
  assert.equal(coachPhoto, photoUrl('coach', 'Rick Malone'), 'photo de PNJ déterministe');
});

test('portraitHTML : photo joueur, avatar joueur et PNJ', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 1 });
  assert.ok(portraitHTML({ player: state.player, size: 40 }).includes('data-portrait="player"'));
  state.player.portrait = { type: 'photo', photoDataUrl: 'data:image/jpeg;base64,XXXX' };
  const photoHtml = portraitHTML({ player: state.player, size: 40 });
  assert.ok(photoHtml.includes('<img') && photoHtml.includes('data:image/jpeg;base64,XXXX'));
  const npcHtml = npcPortraitHTML(state, 'coach', 40);
  assert.ok(npcHtml.includes('data-portrait="npc"') || npcHtml.includes('<img'));
});

test('portrait d’un ami sélectionné parmi les sept amis de la partie', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 42 });
  const friend = state.player.npcs.friends[1];
  const html = npcPortraitHTML(state, 'friend', 38, friend);
  assert.ok(html.includes('<img'));
  assert.ok(html.includes(`alt="${friend.name}"`));
});

test('portraits de la famille : un ou deux selon le foyer', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const state = createInitialState({ firstName: 'A', lastName: 'B', seed });
    const html = npcFamilyPortraitHTML(state, 52);
    const count = (html.match(/class="portrait"/g) || []).length;
    assert.equal(count, state.player.npcs.parents.length);
  }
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

test('photoFor privilégie la photo importée et permet de revenir à l’avatar ou à l’original', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 2 });
  const identity = state.player.npcs.identities.coach;
  const original = photoFor(identity);
  const dataUrl = 'data:image/jpeg;base64,custom';
  assert.equal(photoFor({ ...identity, portrait: { type: 'photo', photoDataUrl: dataUrl } }), dataUrl);
  assert.equal(photoFor({ ...identity, portrait: { type: 'avatar', photoDataUrl: null } }), null);
  assert.equal(photoFor({ ...identity, portrait: null }), original);
  const html = npcPortraitHTML(state, 'coach', 40, { ...identity, portrait: { type: 'photo', photoDataUrl: dataUrl } });
  assert.ok(html.includes(dataUrl));
});

test('npcFakePlayer applique l’apparence personnalisée', () => {
  const fake = npcFakePlayer({
    name: 'Ada Lovelace', role: 'coach', gender: 'femme', age: 50, skinTone: 'claire',
    appearance: { hairStyle: 'long', hairColor: 'blond', outfit: 'classique', accessory: 'lunettes', tattoo: null },
  });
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
