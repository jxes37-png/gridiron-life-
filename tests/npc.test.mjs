import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIdentity, buildIdentities, ensureIdentities, originFromEthnie, skinFromCarnation, NPC_ROLES,
} from '../js/core/npc.js';
import { FEMALE_FIRST } from '../js/data/names.js';
import { createInitialState } from '../js/core/state.js';
import * as engine from '../js/core/engine.js';

const sofiaEntry = [{
  file: 'sofia.jpg',
  url: 'assets/portraits/agent/sofia.jpg',
  meta: { genre: 'femme', age: 35, ethnie: 'antillaise-americaine', carnation: 'peau ébène foncée', description: 'Agent au caractère bien trempé.' },
}];

test('identité héritée de la photo : genre, âge, origine, carnation, prénom', () => {
  const id = buildIdentity('agent', 123, null, sofiaEntry);
  assert.equal(id.gender, 'femme');
  assert.equal(id.age, 35);
  assert.equal(id.origin, 'antillaise');
  assert.equal(id.skinTone, 'foncee');
  assert.equal(id.photoFile, 'sofia.jpg');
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

test('buildIdentities produit des identités stables pour une même graine', () => {
  const a = buildIdentities(999, {});
  const b = buildIdentities(999, {});
  assert.deepEqual(a, b);
});
