// letters.js — letter values (rarity) and the weighted letter bag the road draws from.
// Rarity is printed on every tile: common letters are cheap, rare letters are ammunition.
export const LETTER_VALUES = {
  E: 1, A: 1, I: 1, O: 1, N: 1, R: 1, T: 1, L: 1, S: 1, U: 1,
  D: 2, G: 2,
  B: 3, C: 3, M: 3, P: 3,
  F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5,
  J: 6, X: 6,
  Q: 7, Z: 7,
};

export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

// Draw weights roughly follow English frequency, with a vowel floor so words stay forgeable.
const BAG_WEIGHTS = {
  E: 12, A: 9, I: 9, O: 8, N: 6, R: 6, T: 6, L: 4, S: 4, U: 4,
  D: 4, G: 3, B: 2, C: 2, M: 2, P: 2, F: 2, H: 2, V: 2, W: 2, Y: 2,
  K: 1, J: 1, X: 1, Q: 1, Z: 1,
};

const BAG = [];
for (const [letter, count] of Object.entries(BAG_WEIGHTS)) {
  for (let i = 0; i < count; i++) BAG.push(letter);
}

export function drawLetter(rng) {
  return BAG[Math.floor(rng() * BAG.length)];
}

export function letterValue(letter, wardenId, upgrades) {
  let value = LETTER_VALUES[letter] ?? 1;
  if (wardenId === 'mira' && VOWELS.has(letter)) value *= 2; // Mira: vowels count double
  if (upgrades && upgrades.gilded) value *= 2; // Gilded Letters shop upgrade
  return value;
}
