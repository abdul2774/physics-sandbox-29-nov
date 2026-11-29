// A small seeded random number generator: a linear congruential generator with
// the Numerical Recipes constants. The same seed gives the same game, which is
// what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** A random integer in [min, max). */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min));
}

/** Pick one item from an array. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}
