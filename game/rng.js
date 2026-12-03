// rng.js — seeded deterministic random numbers for Senja Circuit.
// Every run with the same seed draws the same clouds, rival offsets and
// particles, so a screenshot taken with ?seed=N is stable.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
  };
}

/** Read ?seed= from the page URL, defaulting to 1 for stable screenshots. */
export function seedFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = Number.parseInt(params.get('seed') || '1', 10);
  return Number.isFinite(raw) ? raw : 1;
}

/** Read ?shot= from the page URL (cover | corner | drift | finish), or ''. */
export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('shot') || '').toLowerCase();
}
