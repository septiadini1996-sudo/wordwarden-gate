// logic.js — the whole game as a pure, deterministic state machine.
// No DOM, no timers of its own: the browser (or the self-test) feeds it ticks and actions,
// and every number the screens print comes from here, so the pictures never lie.
import { isWord, WARD_WORDS } from './dictionary.js';
import { drawLetter, letterValue } from './letters.js';
import { tileLifeFactor } from './wardens.js';

export const ROAD_STEPS = 12; // step 0 is the gate itself; step 11 is the far mist
export const TILE_COUNT = 8;
export const TILE_LIFE_MS = 16000;
export const NIGHTS = 7;
export const WAVES_PER_NIGHT = 6;
export const START_INTEGRITY = 5;
export const START_INK = 20;
export const SHUFFLE_COST = 5;
export const WARD_BONUS = 120;

export const ENEMY_TYPES = {
  imp: { name: 'SHADOW IMP', hp: 26, advanceMs: 5200, gateHit: 1 },
  hound: { name: 'SHADOW HOUND', hp: 42, advanceMs: 3900, gateHit: 1 },
  brute: { name: 'SHADOW BRUTE', hp: 95, advanceMs: 7200, gateHit: 2 },
};

export const SHOP_ITEMS = [
  { id: 'gilded', name: 'GILDED LETTERS', cost: 40, blurb: 'Every letter value doubles.', once: true },
  { id: 'slowerRoad', name: 'SLOWER ROAD', cost: 35, blurb: 'Tiles live 25% longer.', once: true },
  { id: 'timber', name: 'GATE TIMBER', cost: 50, blurb: '+1 gate integrity now.', once: false },
  { id: 'secondWild', name: 'SECOND WILD', cost: 45, blurb: 'One more WILD tile every wave.', once: true },
  { id: 'inkwell', name: 'INK WELL', cost: 30, blurb: '+2 ink from every volley.', once: true },
];

export const EVENTS = [
  {
    id: 'library', title: 'BURN THE LIBRARY',
    body: 'The old library leans over the gate road. Its dry pages would burn bright enough to blind the horde — or light a hundred more nights of reading.',
    options: [
      { label: 'Burn it', effect: '+60 ink now · tonight has NO Ward Word', apply(g) { g.ink += 60; g.nightMods.skipWard = true; } },
      { label: 'Guard it', effect: 'Keep the Ward Word · the horde starts 1 step closer tonight', apply(g) { g.nightMods.spawnStepDelta = -1; } },
    ],
  },
  {
    id: 'stranger', title: 'A STRANGER WITH A LANTERN',
    body: 'A lantern-keeper offers his oil and his patience for a fair price. The road is dark and the letters fade fast.',
    options: [
      { label: 'Hire him', effect: '−25 ink · tiles live 25% longer tonight', apply(g) { g.ink = Math.max(0, g.ink - 25); g.nightMods.tileLifeFactor = 1.25; } },
      { label: 'Buy his spare oil', effect: '+20 ink now · nothing else changes', apply(g) { g.ink += 20; } },
    ],
  },
  {
    id: 'bell', title: 'THE CRACKED BELL',
    body: 'The warning bell is cracked. Rung hard, its clang will scatter the horde — but the same clang rattles the letters off their tiles.',
    options: [
      { label: 'Ring it anyway', effect: 'Horde starts 2 steps farther · tiles live 20% shorter tonight', apply(g) { g.nightMods.spawnStepDelta = 2; g.nightMods.tileLifeFactor = 0.8; } },
      { label: 'Muffle it', effect: '+15 ink from a quiet night market · nothing else changes', apply(g) { g.ink += 15; } },
    ],
  },
  {
    id: 'merchant', title: 'THE INK MERCHANT',
    body: 'An ink merchant unrolls her wares: deep wells, quick quills, and a price for everything.',
    options: [
      { label: 'Buy her deep wells', effect: '−20 ink · +2 ink from every volley tonight', apply(g) { g.ink = Math.max(0, g.ink - 20); g.nightMods.inkPerVolley = 2; } },
      { label: 'Haggle her down', effect: '+25 ink now · nothing else changes', apply(g) { g.ink += 25; } },
    ],
  },
  {
    id: 'cobbles', title: 'LOOSE COBBLESTONES',
    body: 'The gate road is coming up in chunks. Re-laying it costs a night of coin; leaving it costs footing — someone\'s.',
    options: [
      { label: 'Re-lay the road', effect: '−20 ink · the horde advances 20% slower tonight', apply(g) { g.ink = Math.max(0, g.ink - 20); g.nightMods.enemySpeedFactor = 0.8; } },
      { label: 'Leave them loose', effect: '+30 ink · the horde starts 1 step closer tonight', apply(g) { g.ink += 30; g.nightMods.spawnStepDelta = -1; } },
    ],
  },
  {
    id: 'child', title: 'A CHILD WITH A WORD',
    body: 'A child at the gate whispers a word she is not supposed to know. It sounds very much like tonight\'s Ward Word.',
    options: [
      { label: 'Trust her word', effect: 'Ward Word bonus +60 tonight', apply(g) { g.nightMods.wardBonus = 60; } },
      { label: 'Give her your cloak', effect: '+1 gate integrity · −15 ink', apply(g) { g.integrity = Math.min(8, g.integrity + 1); g.ink = Math.max(0, g.ink - 15); } },
    ],
  },
];

function nextRandom(g) {
  // mulberry32, kept inside the state so a whole run snapshots and replays byte for byte.
  g.rngState = (g.rngState + 0x6d2b79f5) >>> 0;
  let t = g.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createGame(seed, wardenId) {
  const g = {
    seed: seed >>> 0,
    rngState: seed >>> 0,
    wardenId,
    phase: 'play', // play | event | shop | won | lost
    night: 1,
    wave: 0,
    integrity: START_INTEGRITY,
    ink: START_INK,
    score: 0,
    tiles: [],
    forge: [], // tile ids, in the order the player picked them
    pendingWild: null, // tile id waiting for its letter
    enemies: [], // {id, type, hp, maxHp, step, advanceClock}
    spawnQueue: [],
    spawnClock: 0,
    waveLull: 0,
    wardWord: null,
    upgrades: { gilded: false, slowerRoad: false, secondWild: false, inkwell: false },
    nightMods: freshMods(),
    event: null,
    feedback: 'The road is quiet. Forge a word before the mist arrives.',
    feedbackKind: 'info',
    stats: { volleys: 0, wordsForged: 0, longestWord: '', wardForged: 0, tilesExpired: 0 },
    nextId: 1,
    elapsedMs: 0,
  };
  for (let i = 0; i < TILE_COUNT; i++) g.tiles.push(makeTile(g));
  startNight(g, 1);
  return g;
}

function freshMods() {
  return { skipWard: false, spawnStepDelta: 0, tileLifeFactor: 1, inkPerVolley: 0, wardBonus: 0, enemySpeedFactor: 1 };
}

function makeTile(g) {
  return { id: g.nextId++, letter: drawLetter(() => nextRandom(g)), wild: false, wildLetter: null, age: 0, life: tileLife(g) };
}

function tileLife(g) {
  return TILE_LIFE_MS * tileLifeFactor(g.wardenId, g.upgrades) * g.nightMods.tileLifeFactor;
}

function startNight(g, night) {
  g.night = night;
  g.wave = 0;
  g.nightMods = g.pendingMods ?? freshMods();
  g.pendingMods = null;
  g.wardWord = g.nightMods.skipWard ? null : WARD_WORDS[night - 1];
  g.enemies = [];
  g.forge = [];
  g.pendingWild = null;
  startWave(g);
}

function startWave(g) {
  g.wave += 1;
  const rng = () => nextRandom(g);
  const count = 2 + Math.floor(rng() * 2) + (g.wave >= 4 ? 1 : 0) + (g.night >= 5 ? 1 : 0);
  g.spawnQueue = [];
  for (let i = 0; i < count; i++) {
    const roll = rng();
    let type = 'imp';
    if (g.night >= 3 && roll > 0.86) type = 'brute';
    else if (roll > 0.52) type = 'hound';
    g.spawnQueue.push(type);
  }
  g.spawnClock = 0;
  g.waveLull = 0;
  // Sella (and the Second Wild upgrade) seed wild tiles at the wave's start.
  let wilds = (g.wardenId === 'sella' ? 1 : 0) + (g.upgrades.secondWild ? 1 : 0);
  for (const tile of g.tiles) if (tile.wild) wilds -= 1;
  for (let i = 0; i < g.tiles.length && wilds > 0; i++) {
    if (!g.tiles[i].wild && !g.forge.includes(g.tiles[i].id)) {
      g.tiles[i].wild = true;
      g.tiles[i].wildLetter = null;
      wilds -= 1;
    }
  }
}

function spawnStep(g) {
  return Math.max(6, ROAD_STEPS - 1 + g.nightMods.spawnStepDelta);
}

function spawnEnemy(g, type) {
  const base = ENEMY_TYPES[type];
  const hp = base.hp + (g.night - 1) * 4;
  g.enemies.push({ id: g.nextId++, type, hp, maxHp: hp, step: spawnStep(g), advanceClock: 0 });
}

export function tileLetter(tile) {
  return tile.wild ? tile.wildLetter : tile.letter;
}

export function forgedWord(g) {
  return g.forge.map((id) => tileLetter(g.tiles.find((t) => t.id === id)) ?? '').join('');
}

export function forgeRarity(g) {
  let rarity = 0;
  for (const id of g.forge) {
    const tile = g.tiles.find((t) => t.id === id);
    const letter = tileLetter(tile);
    if (letter) rarity += letterValue(letter, g.wardenId, g.upgrades);
  }
  return rarity;
}

export function selectTile(g, tileId) {
  if (g.phase !== 'play') return;
  const at = g.forge.indexOf(tileId);
  if (at >= 0) {
    g.forge.splice(at, 1);
    if (g.pendingWild === tileId) g.pendingWild = null;
    return;
  }
  const tile = g.tiles.find((t) => t.id === tileId);
  if (!tile) return;
  g.forge.push(tileId);
  if (tile.wild && !tile.wildLetter) g.pendingWild = tileId;
}

export function assignWild(g, letter) {
  if (g.pendingWild == null) return;
  const tile = g.tiles.find((t) => t.id === g.pendingWild);
  if (tile) tile.wildLetter = String(letter).toUpperCase();
  g.pendingWild = null;
}

export function undoForge(g) {
  const id = g.forge.pop();
  if (id != null && g.pendingWild === id) g.pendingWild = null;
}

export function shuffleTiles(g) {
  if (g.phase !== 'play' || g.ink < SHUFFLE_COST) return false;
  g.ink -= SHUFFLE_COST;
  g.forge = [];
  g.pendingWild = null;
  for (let i = 0; i < g.tiles.length; i++) g.tiles[i] = makeTile(g);
  setFeedback(g, `The road reshuffles — ${SHUFFLE_COST} ink spent.`, 'info');
  return true;
}

function setFeedback(g, text, kind) {
  g.feedback = text;
  g.feedbackKind = kind;
}

export function fireVolley(g) {
  if (g.phase !== 'play') return { ok: false };
  if (g.pendingWild != null) {
    setFeedback(g, 'CHOOSE A LETTER FOR THE WILD TILE FIRST.', 'bad');
    return { ok: false };
  }
  const word = forgedWord(g);
  if (word.length < 3) {
    setFeedback(g, 'TOO SHORT — a volley needs at least 3 letters.', 'bad');
    return { ok: false };
  }
  if (!isWord(word)) {
    setFeedback(g, `${word} — NOT IN THE WARD BOOK. The horde grins and steps closer.`, 'bad');
    return { ok: false };
  }
  const rarity = forgeRarity(g);
  let volley = word.length * rarity;
  const isWard = g.wardWord != null && word === g.wardWord;
  if (isWard) volley += WARD_BONUS + g.nightMods.wardBonus;
  const push = isWard ? ROAD_STEPS : Math.floor(word.length / 2);

  let damage = volley;
  const targets = [...g.enemies].sort((a, b) => a.step - b.step);
  for (const enemy of targets) {
    if (damage <= 0) break;
    const dealt = Math.min(enemy.hp, damage);
    enemy.hp -= dealt;
    damage -= dealt;
  }
  g.enemies = g.enemies.filter((e) => e.hp > 0);
  for (const enemy of g.enemies) enemy.step = Math.min(ROAD_STEPS - 1, enemy.step + push);

  const inkGain = Math.round(volley / 10) + (g.upgrades.inkwell ? 2 : 0) + g.nightMods.inkPerVolley;
  g.ink += inkGain;
  g.score += volley;
  g.stats.volleys += 1;
  g.stats.wordsForged += 1;
  if (word.length > g.stats.longestWord.length) g.stats.longestWord = word;
  if (isWard) g.stats.wardForged += 1;

  const usedIds = new Set(g.forge);
  g.tiles = g.tiles.map((t) => (usedIds.has(t.id) ? makeTile(g) : t));
  g.forge = [];

  setFeedback(
    g,
    isWard
      ? `★ WARD WORD! ${word} = ${word.length} letters × rarity ${rarity} + ${WARD_BONUS + g.nightMods.wardBonus} = ${volley} VOLLEY — full pushback! +${inkGain} ink`
      : `✓ ${word} = ${word.length} letters × rarity ${rarity} = ${volley} VOLLEY — horde pushed back ${push}. +${inkGain} ink`,
    'good',
  );
  return { ok: true, word, volley };
}

export function chooseEvent(g, optionIndex) {
  if (g.phase !== 'event' || !g.event) return;
  const option = g.event.options[optionIndex];
  if (!option) return;
  g.pendingMods = freshMods();
  // Re-apply onto the pending mods so the effect lands on the coming night.
  const holder = { ink: g.ink, integrity: g.integrity, nightMods: g.pendingMods };
  option.apply(holder);
  g.ink = holder.ink;
  g.integrity = holder.integrity;
  g.event = null;
  g.phase = 'shop';
}

export function buyItem(g, itemId) {
  if (g.phase !== 'shop') return false;
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item || g.ink < item.cost) return false;
  if (item.once && g.upgrades[itemId]) return false;
  if (itemId === 'timber') {
    if (g.integrity >= 8) return false;
    g.integrity += 1;
  } else {
    g.upgrades[itemId] = true;
  }
  g.ink -= item.cost;
  return true;
}

export function closeShop(g) {
  if (g.phase !== 'shop') return;
  if (g.night >= NIGHTS) {
    g.phase = 'won';
    return;
  }
  startNight(g, g.night + 1);
  g.phase = 'play';
}

function endNight(g) {
  if (g.night >= NIGHTS) {
    g.phase = 'won';
    return;
  }
  const index = Math.floor(nextRandom(g) * EVENTS.length);
  g.event = EVENTS[index];
  g.phase = 'event';
}

export function tick(g, dtMs) {
  if (g.phase !== 'play') return;
  g.elapsedMs += dtMs;

  // Tiles age; an expired tile is gone, and the front of the horde steps closer.
  for (let i = 0; i < g.tiles.length; i++) {
    const tile = g.tiles[i];
    if (g.forge.includes(tile.id)) continue; // a letter in the forge is held safe
    tile.age += dtMs;
    if (tile.age >= tile.life) {
      g.tiles[i] = makeTile(g);
      g.stats.tilesExpired += 1;
      const front = frontEnemy(g);
      if (front) front.step -= 1;
      if (front && front.step < 0) hitGate(g, front);
    }
  }

  // The horde spawns from the mist, then creeps.
  if (g.spawnQueue.length > 0) {
    g.spawnClock += dtMs;
    if (g.spawnClock >= 1600) {
      g.spawnClock = 0;
      spawnEnemy(g, g.spawnQueue.shift());
    }
  }
  const speed = g.nightMods.enemySpeedFactor;
  for (const enemy of [...g.enemies]) {
    enemy.advanceClock += dtMs * speed;
    const base = ENEMY_TYPES[enemy.type];
    if (enemy.advanceClock >= base.advanceMs) {
      enemy.advanceClock = 0;
      enemy.step -= 1;
      if (enemy.step < 0) hitGate(g, enemy);
    }
  }
  if (g.phase !== 'play') return;

  // Wave cleared?
  if (g.spawnQueue.length === 0 && g.enemies.length === 0) {
    g.waveLull += dtMs;
    if (g.waveLull >= 900) {
      g.waveLull = 0;
      if (g.wave >= WAVES_PER_NIGHT) endNight(g);
      else startWave(g);
    }
  }
}

function frontEnemy(g) {
  let front = null;
  for (const e of g.enemies) if (front == null || e.step < front.step) front = e;
  return front;
}

function hitGate(g, enemy) {
  g.enemies = g.enemies.filter((e) => e !== enemy);
  g.integrity -= ENEMY_TYPES[enemy.type].gateHit;
  setFeedback(g, `THE ${ENEMY_TYPES[enemy.type].name} HITS THE GATE — integrity down to ${Math.max(0, g.integrity)}.`, 'bad');
  if (g.integrity <= 0) {
    g.integrity = 0;
    g.phase = 'lost';
  }
}

export function snapshot(g) {
  return JSON.stringify(g, (key, value) => (key === 'event' && value ? { id: value.id } : value));
}

export function gradeTitle(g) {
  if (g.phase === 'won') return 'GATEHOLDER';
  if (g.night >= 5) return 'WARDEN';
  return 'APPRENTICE';
}
