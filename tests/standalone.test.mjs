import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStandalone } from '../build-standalone.mjs';

function makeDom() {
  const memory = new Map();
  const handlers = {};
  const ctx = new Proxy({}, {
    get(t, prop) {
      if (prop in t) return t[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, prop, v) { t[prop] = v; return true; },
  });
  const makeEl = () => ({
    innerHTML: '', dataset: {}, style: {}, width: 0, height: 0,
    value: '', previousElementSibling: null,
    getContext: () => ctx,
    addEventListener() {},
  });
  const document = {
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    addEventListener: (type, fn) => { handlers[type] = fn; },
  };
  const window = {
    localStorage: {
      getItem: (k) => (memory.has(k) ? memory.get(k) : null),
      setItem: (k, v) => memory.set(k, String(v)),
      removeItem: (k) => memory.delete(k),
    },
  };
  return { memory, handlers, document, window };
}

test('fichier autonome : une carrière complète jouable sans serveur', () => {
  const { html, js, photoCount, dataSize } = buildStandalone();
  assert.equal(photoCount, 0);
  assert.equal(dataSize, 0);
  assert.ok(!html.includes('assets/portraits/coach/coach_1.jpg'));
  assert.ok(html.includes('<style>'));
  assert.ok(html.includes('id="app"'));
  assert.ok(!html.includes('type="module"'));

  const { memory, handlers, document, window } = makeDom();
  globalThis.window = window;
  globalThis.document = document;
  try {
    new Function(js)();
    assert.equal(typeof handlers.click, 'function');
    const click = (act, arg) => handlers.click({ target: { closest: () => ({ dataset: { act, arg } }) } });
    const save = () => JSON.parse(memory.get('gridiron_save_v1'));

    click('title-new');
    click('create-random');
    click('create-submit');
    assert.ok(save()?.player, 'partie créée et sauvegardée');

    let steps = 0;
    while (steps++ < 4000) {
      const s = save();
      if (s.phase === 'end') break;
      if (s.phase === 'action') click('action', 'film');
      else if (s.phase === 'event') click('event-option', '0');
      else if (s.phase === 'result') click('result-continue');
      else if (s.phase === 'match') {
        const choice = s.match?.awaitChoice;
        assert.ok(choice, 'match sans choix disponible');
        click('match-option', choice.options[0].id);
      } else assert.fail(`phase inattendue : ${s.phase}`);
    }
    const final = save();
    assert.equal(final.phase, 'end', `carrière non terminée après ${steps} actions (phase ${final.phase}, âge ${final.player.age})`);
    assert.ok(final.player.legacy, 'héritage calculé');
    assert.ok(final.player.age >= 18);
    assert.ok(memory.get('gridiron_meta_v1'), 'méta-progression sauvegardée');

    click('new-life');
    assert.equal(memory.get('gridiron_save_v1'), undefined, 'nouvelle vie réinitialise la sauvegarde');
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});
