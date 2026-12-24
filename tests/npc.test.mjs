import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIdentity, buildIdentities, ensureIdentities, originFromEthnie, skinFromCarnation, NPC_ROLES, resolveIdentity, resolveIdentityData, resolveParents, partnerForPlayer, roleEntries, MAX_FRIENDS_PER_GAME, familyStatusText, editableNpcs, findEditableNpc, updateNpcIdentity,
} from '../js/core/npc.js';
import { FEMALE_FIRST } from '../js/data/names.js';
import { createInitialState, updateDerived, saveGame, loadGame, SAVE_KEY } from '../js/core/state.js';
import * as engine from '../js/core/engine.js';

const entriesFor = (role, base) => roleEntries(role).filter((entry) => (entry.file || entry.fiche || '').replace(/\.[^.]+$/, '') === base);

const sofiaEntry = [{
  file: null, url: null, fiche: 'sofia.json', meta: { genre: 'femme', age: 35, ethnie: 'antillaise-americaine', carnation: 'peau ébène foncée', description: 'Agent au caractère bien trempé.' },
}];

test('identité héritée de la fiche JSON : genre, âge, origine, carnation, prénom', () => {
  const id = buildIdentity('agent', 123, null, sofiaEntry);
  assert.equal(id.gender, 'femme');
  assert.equal(id.age, 35);
  assert.equal(id.origin, 'antillaise');
  assert.equal(id.skinTone, 'foncee');
  assert.equal(id.photoFile, null);
  assert.equal(id.sourceId, 'sofia');
  assert.equal(id.description, 'Agent au caractère bien trempé.');
  const firstName = id.name.split(' ')[0];
  assert.ok(FEMALE_FIRST.antillaise.includes(firstName), `prénom ${firstName} non antillais féminin`);
});

test('fiche sans photo : identité vectorielle cohérente', () => {
  const entries = [{ file: null, url: null, fiche: 'agent_3.json', meta: { genre: 'homme', age: 50, ethnie: 'afro-américain', description: 'Rigoureux et chaleureux.' } }];
  const id = buildIdentity('agent', 7, null, entries);
  assert.equal(id.gender, 'homme');
  assert.equal(id.age, 50);
  assert.equal(id.origin, 'africain-americain');
  assert.equal(id.photoFile, null);
  assert.ok(['foncee', 'brune'].includes(id.skinTone));
  assert.equal(id.description, 'Rigoureux et chaleureux.');
});

test('mapping ethnie et carnation', () => {
  assert.equal(originFromEthnie('afro-américain'), 'africain-americain');
  assert.equal(originFromEthnie('caucasienne américaine'), 'caucasien');
  assert.equal(originFromEthnie('antillaise'), 'antillaise');
  assert.equal(skinFromCarnation('peau ébène foncée'), 'foncee');
  assert.equal(skinFromCarnation('claire'), 'claire');
});

test('identités créées pour tous les rôles et noms synchronisés', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 11 });
  for (const role of NPC_ROLES) assert.ok(state.player.npcs.identities[role], `identité manquante : ${role}`);
  assert.equal(state.player.npcs.coachName, state.player.npcs.identities.coach.name);
  assert.equal(state.player.npcs.agentName, state.player.npcs.identities.agent.name);
});

test('migration : une vieille sauvegarde garde ses noms de PNJ', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 12 });
  state.player.npcs.coachName = 'Ancien Coach';
  delete state.player.npcs.identities;
  ensureIdentities(state);
  assert.equal(state.player.npcs.identities.coach.name, 'Ancien Coach');
  assert.equal(state.player.npcs.coachName, 'Ancien Coach');
});

test('première rencontre : intro coach puis retour à l’action', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 13 });
  state.player.stage = 'junior';
  state.player.position = 'WR';
  state.phase = 'action';
  assert.equal(engine.maybeNpcIntro(state, 'action'), true);
  assert.equal(state.pendingEvent.id, 'npc_intro');
  assert.equal(state.pendingEvent.data.role, 'coach');
  assert.equal(state.phase, 'event');
  const view = engine.getEvent(state);
  assert.ok(view.title.includes(state.player.npcs.identities.coach.name));
  assert.ok(view.text.includes(String(state.player.npcs.identities.coach.age)));
  engine.resolveEvent(state, 0);
  assert.equal(state.pendingResult.next, 'action');
  engine.continueAfterResult(state);
  assert.equal(state.phase, 'action');
  assert.equal(engine.maybeNpcIntro(state, 'action'), false, 'pas de double intro coach au même stade');
});

test('les intros ne se déclenchent pas après la fin de l’histoire', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 14 });
  state.player.stage = 'junior';
  state.player.legacy = { grade: 'C' };
  assert.equal(engine.maybeNpcIntro(state, 'end'), false);
});

test('nom imposé, âge aligné sur le joueur et origine afro-asiatique', () => {
  const entries = [{ file: null, url: null, fiche: 'partner_1.json', meta: { nom: 'Kylee Tsubasa', genre: 'femme', ageMode: 'joueur', ethnie: 'afro-asiatique' } }];
  const id = buildIdentity('partner', 42, null, entries);
  assert.equal(id.name, 'Kylee Tsubasa');
  assert.equal(id.ageMode, 'joueur');
  assert.equal(id.origin, 'afro-asiatique');
  assert.equal(id.photoFile, null);
  assert.ok(id.description.includes('même âge que le joueur'));
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 1 });
  state.player.npcs.identities.partner = id;
  state.player.age = 19;
  assert.equal(resolveIdentity(state, 'partner').age, 19);
  state.player.age = 21;
  assert.equal(resolveIdentity(state, 'partner').age, 21);
});

test('origine afro-asiatique reconnue et description aléatoire déterministe', () => {
  assert.equal(originFromEthnie('afro asiatique'), 'afro-asiatique');
  const a = buildIdentity('partner', 77, null, []);
  const b = buildIdentity('partner', 77, null, []);
  assert.equal(a.description, b.description);
  assert.ok(a.description.length > 30);
});

test('Joy Guerrero : nom imposé, origine afro-latine et background fixe', () => {
  const entries = [{ file: null, url: null, fiche: 'partner_2.json', meta: { nom: 'Joy Guerrero', genre: 'femme', ageMode: 'joueur', ethnie: 'afro-latine, originaire de Porto Rico', background: 'Fille d’un coach.' } }];
  const id = buildIdentity('partner', 5, null, entries);
  assert.equal(id.name, 'Joy Guerrero');
  assert.equal(id.origin, 'afro-latine');
  assert.equal(id.ageMode, 'joueur');
  assert.equal(id.photoFile, null);
  assert.ok(id.description.includes('Fille d’un coach'));
  assert.equal(originFromEthnie('afro latina'), 'afro-latine');
});

test('Lahani Lucksum : origine amérindienne, nom imposé et background fixe', () => {
  const entries = [{ file: null, url: null, fiche: 'partner_3.json', meta: { nom: 'Lahani Lucksum', genre: 'femme', ageMode: 'joueur', ethnie: 'amérindienne', background: 'Fille d’un coach.' } }];
  const id = buildIdentity('partner', 9, null, entries);
  assert.equal(id.name, 'Lahani Lucksum');
  assert.equal(id.origin, 'amerindienne');
  assert.equal(id.ageMode, 'joueur');
  assert.ok(id.description.includes('Fille d’un coach'));
  assert.ok(['halee', 'brune', 'medium', 'foncee'].includes(id.skinTone));
  assert.equal(originFromEthnie('amérindienne'), 'amerindienne');
});

test('Talia Kibasawa : origine antillaise-asiatique et nièce de l’agent 1', () => {
  const entries = [{ file: null, url: null, fiche: 'partner_1.json', meta: { nom: 'Talia Kibasawa', genre: 'femme', ageMode: 'joueur', ethnie: 'antillaise-asiatique', background: 'Nièce de l’agent 1.' } }];
  const id = buildIdentity('partner', 17, null, entries);
  assert.equal(id.name, 'Talia Kibasawa');
  assert.equal(id.origin, 'antillaise-asiatique');
  assert.equal(id.ageMode, 'joueur');
  assert.ok(id.description.includes('Nièce de l’agent 1'));
  assert.equal(originFromEthnie('antillaise-asiatique'), 'antillaise-asiatique');
});

test('Verónica Montero : 40 ans, doyenne, origine porto-ricaine et contrainte 18+', () => {
  const entries = [{ file: null, url: null, fiche: 'partner_4.json', meta: { nom: 'Verónica Montero', genre: 'femme', age: 40, ethnie: 'latina, originaire de Porto Rico', background: 'Doyenne de l’université du joueur (ou directrice).', minPlayerAge: 18 } }];
  const id = buildIdentity('partner', 3, null, entries);
  assert.equal(id.name, 'Verónica Montero');
  assert.equal(id.age, 40);
  assert.equal(id.minPlayerAge, 18);
  assert.equal(id.origin, 'porto-ricaine');
  assert.ok(id.description.includes('Doyenne'));
});

test('partnerForPlayer ne propose jamais de partenaire inadapté à l’âge du joueur', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 2024 });
  state.player.age = 16;
  for (let i = 0; i < 12; i++) {
    state.rng.s += 97;
    const id = partnerForPlayer(state);
    assert.ok((id.minPlayerAge || 0) <= 16, `partenaire inadaptée : ${id.name}`);
    assert.ok(id.ageMode === 'joueur' || id.age === null || id.age <= 18, `âge incohérent : ${id.name} ${id.age}`);
  }
  state.player.age = 20;
  for (let i = 0; i < 20; i++) {
    state.rng.s += 97;
    const id = partnerForPlayer(state);
    assert.ok((id.minPlayerAge || 0) <= 20);
    if (id.name === 'Verónica Montero') {
      assert.equal(id.age, 40);
      assert.equal(id.minPlayerAge, 18);
    }
  }
});

test('coach et parent 52 ans afro-américain, rigoureux et dévoué', () => {
  const entries = [{ file: null, url: null, fiche: 'coach_1.json', meta: { genre: 'homme', age: 52, ethnie: 'afro-américain', description: 'Rigoureux, passionné, intègre et dévoué.' } }];
  const id = buildIdentity('coach', 21, null, entries);
  assert.equal(id.gender, 'homme');
  assert.equal(id.age, 52);
  assert.equal(id.origin, 'africain-americain');
  assert.equal(id.photoFile, null);
  assert.ok(id.description.includes('Rigoureux'));
  assert.ok(['foncee', 'brune'].includes(id.skinTone));
});

test('parent 2 : mère élégante, distinguée et déterminée, background combiné', () => {
  const entries = [{ file: null, url: null, fiche: 'parent_2.json', meta: { genre: 'femme', age: 48, ethnie: 'afro-américaine', background: 'Mère du joueur.', description: 'Élégante, distinguée et déterminée.' } }];
  const id = buildIdentity('parents', 31, null, entries);
  assert.equal(id.gender, 'femme');
  assert.equal(id.age, 48);
  assert.equal(id.origin, 'africain-americain');
  assert.ok(id.description.includes('Élégante'));
  assert.ok(id.description.includes('Mère du joueur'), 'background combiné à la description');
});

test('parent 3 : homme d’affaires asiatique de 47 ans, reste aléatoire', () => {
  const entries = [{ file: null, url: null, fiche: 'parent_3.json', meta: { genre: 'homme', age: 47, ethnie: 'asiatique', background: 'Père du joueur. Homme d’affaires.' } }];
  const id = buildIdentity('parents', 47, null, entries);
  assert.equal(id.gender, 'homme');
  assert.equal(id.age, 47);
  assert.equal(id.origin, 'asiatique');
  assert.ok(id.description.includes('Père du joueur'));
  assert.ok(id.description.includes('Homme d’affaires'));
  assert.ok(id.description.length > 60, 'caractère et background aléatoires présents');
});

test('liens familiaux résolus : sœur de l’agent 1 et mère de Talia', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 123 });
  const agent1 = buildIdentity('agent', state.familySeed, null, entriesFor('agent', 'agent_1'));
  const parentEntries = [{ file: null, url: null, fiche: 'parent_4.json', meta: { genre: 'femme', age: 44, ethnie: 'antillaise-américaine', background: 'Sœur de {agent1}. Mère de {partner1}.', description: 'Élégante et chaleureuse.' } }];
  state.player.npcs.identities.parents = buildIdentity('parents', 123, null, parentEntries);
  const resolved = resolveIdentity(state, 'parents');
  assert.ok(resolved.description.includes(agent1.name), resolved.description);
  assert.ok(resolved.description.includes('Talia Kibasawa'), resolved.description);
  assert.ok(!resolved.description.includes('{agent1}'));
  assert.ok(!resolved.description.includes('{partner1}'));
  assert.equal(resolved.age, 44);
  assert.equal(resolved.origin, 'antillaise');
  const talia = buildIdentity('partner', 123, null, entriesFor('partner', 'partner_1'));
  state.player.npcs.identities.partner = talia;
  assert.ok(resolveIdentity(state, 'partner').description.includes(agent1.name), 'Talia est bien la nièce de l’agent 1 nommé');
  const before = resolveIdentity(state, 'parents').description;
  state.rng.s += 999;
  assert.equal(resolveIdentity(state, 'parents').description, before, 'les liens familiaux restent stables pendant la partie');
});

test('buildIdentities produit des identités stables pour une même graine', () => {
  const a = buildIdentities(999, {});
  const b = buildIdentities(999, {});
  assert.deepEqual(a, b);
});

test('profils complémentaires : genres respectés et fiches sans image', () => {
  for (const role of ['coach', 'rival']) {
    const entries = roleEntries(role);
    assert.ok(entries.length >= 4, `${role} doit avoir au moins quatre profils`);
    assert.ok(entries.every((entry) => entry.meta.genre === 'homme'), `${role} doit être exclusivement masculin`);
  }
  const doctors = roleEntries('doctor');
  assert.equal(doctors.length, 4);
  assert.ok(doctors.filter((entry) => entry.meta.genre === 'femme').length > doctors.filter((entry) => entry.meta.genre === 'homme').length);
  for (const role of ['doctor', 'media', 'sponsor', 'friend']) {
    const entries = roleEntries(role);
    assert.ok(entries.length >= (role === 'friend' ? 14 : role === 'doctor' ? 4 : 3), `pas assez de profils ${role}`);
    assert.ok(entries.every((entry) => entry.meta.nom && entry.fiche?.endsWith('.json') && !entry.file), `nom fixe et fiche JSON sans image requis pour ${role}`);
  }
  const agents = ['agent_3', 'agent_4'].flatMap((base) => entriesFor('agent', base));
  assert.deepEqual(agents.map((entry) => entry.meta.nom).sort(), ['Brad Callahan', 'Marcus Reed']);
});

test('sept amis uniques, stables pendant la partie et variables selon les graines', () => {
  const combinations = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const state = createInitialState({ firstName: 'A', lastName: 'B', seed });
    const friends = state.player.npcs.friends;
    assert.equal(friends.length, MAX_FRIENDS_PER_GAME);
    assert.equal(new Set(friends.map((friend) => friend.name)).size, MAX_FRIENDS_PER_GAME);
    assert.ok(friends.every((friend) => friend.ageMode === 'joueur' && friend.sourceId && !friend.photoFile));
    combinations.add(friends.map((friend) => friend.name).sort().join('|'));
    const before = friends.map((friend) => friend.name);
    state.rng.s += 999;
    state.time.year = state.player.birthYear + 16;
    updateDerived(state);
    assert.deepEqual(state.player.npcs.friends.map((friend) => friend.name), before, 'sélection stable après dérivation de l’état');
    assert.ok(state.player.npcs.friends.every((friend) => resolveIdentityData(state, friend).age === 16));
  }
  assert.ok(combinations.size > 1, 'les parties ne doivent pas toujours avoir les mêmes amis');
});

test('migration des amis : ancienne sauvegarde et maximum de sept', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 77 });
  delete state.player.npcs.friends;
  updateDerived(state);
  assert.equal(state.player.npcs.friends.length, MAX_FRIENDS_PER_GAME);
  state.player.npcs.friends = [...state.player.npcs.friends, ...state.player.npcs.friends];
  updateDerived(state);
  assert.equal(state.player.npcs.friends.length, MAX_FRIENDS_PER_GAME);
});

test('foyer : deux parents homme/femme ou un parent seul avec une raison stable', () => {
  const types = new Set();
  const reasons = new Set();
  const presentGenders = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const state = createInitialState({ firstName: 'A', lastName: 'B', seed });
    const npcs = state.player.npcs;
    const parents = npcs.parents;
    const status = npcs.familyStatus;
    const text = familyStatusText(state);
    assert.ok(parents.length >= 1 && parents.length <= 2);
    assert.equal(npcs.identities.parents.name, parents[0].name);
    assert.equal(resolveParents(state).length, parents.length);
    assert.ok(state.player.history.some((entry) => entry.text === text), 'situation familiale absente de l’historique');
    types.add(status.type);
    if (status.type === 'couple') {
      assert.equal(parents.length, 2);
      assert.deepEqual(parents.map((parent) => parent.gender).sort(), ['femme', 'homme']);
      assert.ok(parents.every((parent) => text.includes(parent.name)));
    } else {
      assert.equal(parents.length, 1);
      assert.ok(['divorce', 'deces'].includes(status.reason));
      assert.ok(status.absentParent?.name);
      assert.notEqual(status.absentParent.gender, parents[0].gender);
      assert.ok(text.includes('Foyer monoparental'));
      assert.ok(text.includes(status.absentParent.name));
      assert.ok(text.includes(status.reason === 'deces' ? 'décédé' : 'divorce'));
      reasons.add(status.reason);
      presentGenders.add(parents[0].gender);
    }
    const before = JSON.stringify({ parents, status });
    state.rng.s += 999;
    updateDerived(state);
    assert.equal(JSON.stringify({ parents: npcs.parents, status: npcs.familyStatus }), before, 'foyer stable pendant la partie');
  }
  assert.deepEqual([...types].sort(), ['couple', 'monoparental']);
  assert.deepEqual([...reasons].sort(), ['deces', 'divorce']);
  assert.deepEqual([...presentGenders].sort(), ['femme', 'homme']);
});

test('migration famille : parent existant conservé et second parent ajouté', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 5 });
  const existing = state.player.npcs.identities.parents;
  existing.name = 'Existing Parent';
  existing.nameEdited = false;
  delete state.player.npcs.parents;
  delete state.player.npcs.familyStatus;
  updateDerived(state);
  assert.equal(state.player.npcs.parents[0].name, existing.name);
  assert.equal(state.player.npcs.parents.length, 2);
  assert.notEqual(state.player.npcs.parents[0].gender, state.player.npcs.parents[1].gender);
  assert.equal(state.player.npcs.familyStatus.type, 'couple');
  assert.ok(state.player.npcs.parents.some((parent) => parent.name.endsWith(' B')));
});

test('au moins un parent porte le nom de famille du joueur en couple', () => {
  let couples = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const state = createInitialState({ firstName: 'A', lastName: 'Durand', seed });
    const { parents, familyStatus } = state.player.npcs;
    if (familyStatus.type === 'couple') {
      couples += 1;
      assert.ok(parents.some((parent) => parent.name === 'Durand' || parent.name.endsWith(' Durand')), `nom familial absent pour la graine ${seed}`);
    }
  }
  assert.ok(couples > 0);
});

test('cohérence familiale : Talia exclue des partenaires si la parent 4 est la mère du joueur', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 2 });
  const parent4 = buildIdentity('parents', 123, null, entriesFor('parents', 'parent_4'));
  state.player.npcs.parents = [parent4];
  state.player.npcs.identities.parents = parent4;
  state.player.age = 20;
  for (let i = 0; i < 20; i++) {
    state.rng.s += 97;
    assert.notEqual(partnerForPlayer(state).name, 'Talia Kibasawa');
  }
});

test('registre PNJ et modification complète avec âge évolutif sauvegardé', () => {
  const state = createInitialState({ firstName: 'Alex', lastName: 'Durand', seed: 42, birthYear: 2000 });
  state.time.year = 2016;
  updateDerived(state);
  const entries = editableNpcs(state);
  assert.equal(new Set(entries.map((entry) => entry.key)).size, entries.length);
  assert.deepEqual(new Set(entries.map((entry) => entry.role)), new Set(NPC_ROLES));
  assert.ok(findEditableNpc(state, 'coach'));
  const avatarSeed = findEditableNpc(state, 'coach').identity.avatarSeed;
  const result = updateNpcIdentity(state, 'coach', {
    name: 'Ada Lovelace', age: 50, description: 'Nouvelle histoire.', skinTone: 'claire',
    appearance: { hairStyle: 'long', hairColor: 'blond', outfit: 'classique' }, portrait: { type: 'avatar' },
  });
  assert.equal(result.ok, true);
  assert.equal(result.identity.nameEdited, true);
  assert.equal(result.identity.avatarSeed, avatarSeed);
  assert.equal(result.identity.edited, true);
  assert.equal(result.identity.ageOffset, 34);
  assert.equal(resolveIdentity(state, 'coach').age, 50);
  assert.equal(state.player.npcs.coachName, 'Ada Lovelace');
  assert.equal(result.identity.appearance.hairStyle, 'long');
  state.time.year = 2017;
  updateDerived(state);
  assert.equal(resolveIdentity(state, 'coach').age, 51);
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) || null, setItem: (key, value) => memory.set(key, value), removeItem: (key) => memory.delete(key) };
  saveGame(state, storage);
  assert.ok(memory.has(SAVE_KEY));
  const loaded = loadGame(storage);
  assert.equal(resolveIdentity(loaded, 'coach').name, 'Ada Lovelace');
  assert.equal(resolveIdentity(loaded, 'coach').age, 51);
  assert.equal(loaded.player.npcs.identities.coach.appearance.hairColor, 'blond');
  assert.equal(loaded.player.npcs.identities.coach.portrait.type, 'avatar');
});

test('migration des anciennes identités vers les fiches et avatars sans image intégrée', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 3 });
  for (const entry of editableNpcs(state)) delete entry.identity.sourceId;
  const coach = findEditableNpc(state, 'coach').identity;
  coach.photoFile = 'coach_1.jpg';
  updateDerived(state);
  assert.equal(coach.sourceId, 'coach_1');
  for (const entry of editableNpcs(state)) {
    assert.notEqual(entry.identity.sourceId, undefined);
    assert.equal(entry.identity.photoFile, null);
  }
});

test('validation des modifications PNJ et photo personnalisée', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 7 });
  const dataUrl = 'data:image/jpeg;base64,abc123';
  const result = updateNpcIdentity(state, 'doctor', { description: 'Background modifié.', birthCityId: 'miami', portrait: { type: 'photo', photoDataUrl: dataUrl } });
  assert.equal(result.ok, true);
  assert.equal(result.identity.description, 'Background modifié.');
  assert.equal(result.identity.birthCityId, 'miami');
  assert.equal(result.identity.portrait.photoDataUrl, dataUrl);
  assert.ok(updateNpcIdentity(state, 'doctor', { name: '' }).error);
  assert.ok(updateNpcIdentity(state, 'doctor', { age: -1 }).error);
  assert.ok(updateNpcIdentity(state, 'doctor', { birthCityId: 'ville-inconnue' }).error);
  assert.ok(updateNpcIdentity(state, 'doctor', { portrait: { type: 'photo', photoDataUrl: 'https://example.com/photo.jpg' } }).error);
});

test('les noms modifiés se propagent dans les liens familiaux', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 123 });
  const agent1 = buildIdentity('agent', state.familySeed, null, entriesFor('agent', 'agent_1'));
  const partner1 = buildIdentity('partner', state.familySeed, null, entriesFor('partner', 'partner_1'));
  const parent4 = buildIdentity('parents', state.familySeed, null, entriesFor('parents', 'parent_4'));
  state.player.npcs.identities.agent = agent1;
  state.player.npcs.identities.partner = partner1;
  state.player.npcs.parents = [parent4];
  state.player.npcs.identities.parents = parent4;
  state.player.npcs.familyStatus = { type: 'monoparental', reason: 'divorce', absentParent: { name: 'Parent Absent', gender: 'homme' } };
  assert.equal(updateNpcIdentity(state, 'agent', { name: 'Agent Modifié' }).ok, true);
  assert.equal(updateNpcIdentity(state, 'partner', { name: 'Talia Modifiée' }).ok, true);
  const description = resolveIdentityData(state, parent4).description;
  assert.ok(description.includes('Agent Modifié'), description);
  assert.ok(description.includes('Talia Modifiée'), description);
});

test('modification volontaire des deux noms parentaux avec avertissement', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'Durand', seed: 1 });
  assert.equal(state.player.npcs.familyStatus.type, 'couple');
  const first = updateNpcIdentity(state, 'parents:0', { name: 'Père Libre' });
  assert.equal(first.ok, true);
  const second = updateNpcIdentity(state, 'parents:1', { name: 'Mère Libre' });
  assert.equal(second.ok, true);
  assert.ok(second.warning.includes('Attention'));
  assert.deepEqual(state.player.npcs.parents.map((parent) => parent.name), ['Père Libre', 'Mère Libre']);
});

test('les retouches partenaire respectent les âges et survive aux tirages', () => {
  const state = createInitialState({ firstName: 'A', lastName: 'B', seed: 1, birthYear: 2000 });
  state.time.year = 2016;
  updateDerived(state);
  const partner = buildIdentity('partner', state.familySeed, null, entriesFor('partner', 'partner_1'));
  state.player.npcs.identities.partner = partner;
  state.player.npcs.partnerName = partner.name;
  assert.ok(updateNpcIdentity(state, 'partner', { age: 17 }).error);
  assert.ok(updateNpcIdentity(state, 'partner', { age: 18 }).error);
  assert.equal(updateNpcIdentity(state, 'partner', { age: 16, ageMode: 'joueur' }).ok, true);
  state.player.npcs.partnerName = null;
  assert.equal(updateNpcIdentity(state, 'partner', { name: 'Future Star', age: 18 }).ok, true);
  assert.notEqual(partnerForPlayer(state).name, 'Future Star');
  state.time.year = 2018;
  updateDerived(state);
  let found = false;
  for (let i = 0; i < 50; i++) {
    state.rng.s += 97;
    if (partnerForPlayer(state).name === 'Future Star') { found = true; break; }
  }
  assert.equal(found, true, 'la retouche du partenaire doit être réappliquée après un nouveau tirage');
});
