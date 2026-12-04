// wardens.js — the three gate wardens. Each trait is a real rule the engine applies,
// and the roster panel prints it, so what the player reads is what the numbers do.
export const WARDENS = [
  {
    id: 'mira',
    name: 'MIRA',
    title: 'THE LEXICOGRAPHER',
    trait: 'Vowels count double rarity in every volley.',
    shortTrait: 'Vowels count double rarity.',
    sprite: 'assets/warden-mira.png',
  },
  {
    id: 'bram',
    name: 'BRAM',
    title: 'THE PORTER',
    trait: 'Letter tiles live 50% longer on the road.',
    shortTrait: 'Tiles live 50% longer.',
    sprite: 'assets/warden-bram.png',
  },
  {
    id: 'sella',
    name: 'SELLA',
    title: 'THE WILDCARD',
    trait: 'One free WILD tile every wave — it becomes any letter.',
    shortTrait: 'One free WILD tile per wave.',
    sprite: 'assets/warden-sella.png',
  },
];

export function wardenById(id) {
  return WARDENS.find((w) => w.id === id) ?? WARDENS[0];
}

// Tile lifetime multiplier granted by the active warden (Bram's lantern keeps letters lit).
export function tileLifeFactor(wardenId, upgrades) {
  let factor = 1;
  if (wardenId === 'bram') factor *= 1.5;
  if (upgrades && upgrades.slowerRoad) factor *= 1.25;
  return factor;
}
