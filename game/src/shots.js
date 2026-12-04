// shots.js — staged, deterministic states for the maker's screenshots.
// Each shot is the real game with its real renderer; only the state is arranged,
// the way a player would reach it mid-run: ?shot=play|menu|event|shop&seed=n
import { createGame, selectTile, EVENTS } from './logic.js';

export function readShotRequest() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(params.get('seed') ?? 7) || 7 };
}

function baseGame(seed, wardenId) {
  const g = createGame(seed, wardenId);
  g.bestNightShown = 5;
  return g;
}

// Mid night 3, wave 4: the horde is close, QUELL stands forged on the anvil.
export function stagePlay(seed) {
  const g = baseGame(seed, 'mira');
  g.night = 3;
  g.wave = 4;
  g.wardWord = 'LANTERN';
  g.ink = 47;
  g.score = 1284;
  g.integrity = 4;
  g.stats = { volleys: 14, wordsForged: 11, longestWord: 'STING', wardForged: 1, tilesExpired: 3 };
  const letters = ['Q', 'U', 'E', 'L', 'L', 'A', 'R', 'T'];
  g.tiles.forEach((tile, i) => {
    tile.letter = letters[i];
    tile.wild = false;
    tile.wildLetter = null;
    tile.age = (i % 4) * 2100;
  });
  g.enemies = [
    { id: 901, type: 'imp', hp: 20, maxHp: 38, step: 3, advanceClock: 0 },
    { id: 902, type: 'hound', hp: 30, maxHp: 54, step: 5, advanceClock: 0 },
    { id: 903, type: 'imp', hp: 38, maxHp: 38, step: 7, advanceClock: 0 },
    { id: 904, type: 'brute', hp: 107, maxHp: 107, step: 9, advanceClock: 0 },
  ];
  g.spawnQueue = ['imp', 'hound'];
  g.forge = [];
  for (let i = 0; i < 5; i++) selectTile(g, g.tiles[i].id);
  g.feedback = 'The Ward Book knows QUELL — fire when ready.';
  g.feedbackKind = 'info';
  return g;
}

// Night 3 has just ended; the library choice is on the table.
export function stageEvent(seed) {
  const g = baseGame(seed, 'bram');
  g.night = 3;
  g.wave = 6;
  g.ink = 47;
  g.score = 1284;
  g.integrity = 4;
  g.stats = { volleys: 14, wordsForged: 11, longestWord: 'STING', wardForged: 1, tilesExpired: 3 };
  g.enemies = [];
  g.spawnQueue = [];
  g.event = EVENTS[0];
  g.phase = 'event';
  return g;
}

// The gate held: the end screen after a won run.
export function stageEnd(seed) {
  const g = baseGame(seed, 'mira');
  g.night = 7;
  g.wave = 6;
  g.ink = 23;
  g.score = 4210;
  g.integrity = 2;
  g.stats = { volleys: 41, wordsForged: 38, longestWord: 'THRESHOLD', wardForged: 5, tilesExpired: 12 };
  g.enemies = [];
  g.spawnQueue = [];
  g.phase = 'won';
  return g;
}

// The Dawn Market after night 3, one upgrade already owned.
export function stageShop(seed) {
  const g = baseGame(seed, 'sella');
  g.night = 3;
  g.wave = 6;
  g.ink = 86;
  g.score = 1560;
  g.integrity = 4;
  g.upgrades.gilded = true;
  g.stats = { volleys: 17, wordsForged: 14, longestWord: 'LANTERN', wardForged: 2, tilesExpired: 4 };
  g.enemies = [];
  g.spawnQueue = [];
  g.phase = 'shop';
  return g;
}
