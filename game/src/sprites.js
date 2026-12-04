// sprites.js — loads the painted art and tells the renderer when every sprite is ready,
// so a screenshot never catches an empty stage. Until a sprite lands (or if one fails),
// the renderer draws its flat vector stand-in in the same place.
const SOURCES = {
  backdrop: 'assets/backdrop-gate.jpg',
  mira: 'assets/warden-mira.png',
  bram: 'assets/warden-bram.png',
  sella: 'assets/warden-sella.png',
  imp: 'assets/enemy-imp.png',
  hound: 'assets/enemy-hound.png',
  brute: 'assets/enemy-brute.png',
  tile: 'assets/tile-gold.png',
};

const images = {};
let readyPromise = null;

export function loadSprites() {
  if (readyPromise) return readyPromise;
  const jobs = Object.entries(SOURCES).map(([name, src]) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { images[name] = img; resolve(name); };
    img.onerror = () => resolve(name); // a missing sprite falls back to vector, never to a blank
    img.src = src;
  }));
  readyPromise = Promise.all(jobs);
  return readyPromise;
}

export function whenSpritesReady() {
  return loadSprites();
}

export function sprite(name) {
  return images[name] ?? null;
}
