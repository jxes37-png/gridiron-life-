export function nextRandom(state) {
  let s = state.rng.s | 0;
  s = (s + 0x6d2b79f5) | 0;
  state.rng.s = s;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rand = (state, min, max) => min + nextRandom(state) * (max - min);
export const randInt = (state, min, max) => Math.floor(rand(state, min, max + 1));
export const chance = (state, p) => nextRandom(state) < p;
export const pick = (state, arr) => arr[Math.floor(nextRandom(state) * arr.length)];

export function pickWeighted(state, items, weightFn) {
  const weights = items.map(weightFn);
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  let roll = nextRandom(state) * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function shuffle(state, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
