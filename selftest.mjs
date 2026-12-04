// selftest.mjs — proves the game is a game: deterministic, winnable, losable,
// and that every printed rule (dictionary, warden traits, ward word) is real.
// Run: node selftest.mjs
import {
  createGame, selectTile, assignWild, fireVolley, chooseEvent, buyItem, closeShop,
  tick, snapshot, forgedWord, forgeRarity, tileLetter,
} from './game/src/logic.js';
import { WORD_SET, isWord } from './game/src/dictionary.js';
import { letterValue } from './game/src/letters.js';

let failures = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) failures += 1;
}

// ---- the Ward Book -------------------------------------------------------
check('dictionary holds 2,000–4,000 words', WORD_SET.size >= 2000 && WORD_SET.size <= 4000, `${WORD_SET.size} words`);
check('dictionary accepts QUELL', isWord('QUELL'));
check('dictionary accepts LANTERN', isWord('LANTERN'));
check('dictionary rejects ZXQW', !isWord('ZXQW'));
check('dictionary rejects BLORP', !isWord('BLORP'));

// ---- warden traits change the numbers they print -------------------------
{
  const mira = createGame(42, 'mira');
  const aTile = mira.tiles.find((t) => t.letter === 'A') ?? mira.tiles[0];
  aTile.letter = 'A'; aTile.wild = false;
  selectTile(mira, aTile.id);
  check('Mira: a forged A counts rarity 2 (vowels double)', forgeRarity(mira) === 2, `rarity ${forgeRarity(mira)}`);

  const bram = createGame(42, 'bram');
  check('Bram: tiles live 24s (50% longer)', bram.tiles.every((t) => t.life === 24000), `life ${bram.tiles[0].life}`);

  const sella = createGame(42, 'sella');
  check('Sella: a WILD tile rides the first wave', sella.tiles.some((t) => t.wild));
  const wild = sella.tiles.find((t) => t.wild);
  selectTile(sella, wild.id);
  assignWild(sella, 'Q');
  check('Sella: the wild tile becomes the named letter', tileLetter(wild) === 'Q' && forgedWord(sella) === 'Q');
}

// ---- the Ward Word pays what the card promises ---------------------------
{
  const g = createGame(9, 'bram');
  const need = ['E', 'M', 'B', 'E', 'R'];
  g.tiles.forEach((tile, i) => { if (i < need.length) { tile.letter = need[i]; tile.wild = false; } });
  for (let i = 0; i < need.length; i++) selectTile(g, g.tiles[i].id);
  const before = g.score;
  const res = fireVolley(g);
  check('Ward Word EMBER fires as a ward volley', res.ok && g.stats.wardForged === 1 && g.score - before >= 120, `score +${g.score - before}`);
}

// ---- a bot that plays by the rules wins; a bot that sleeps loses ---------
function bestWord(g) {
  const counts = {};
  let wilds = 0;
  for (const t of g.tiles) {
    if (g.forge.includes(t.id)) continue;
    if (t.wild) wilds += 1;
    else counts[t.letter] = (counts[t.letter] ?? 0) + 1;
  }
  let best = null;
  for (const word of WORD_SET) {
    if (word.length < 3 || word.length > g.tiles.length) continue;
    const need = {};
    for (const ch of word.toUpperCase()) need[ch] = (need[ch] ?? 0) + 1;
    let missing = 0;
    let rarity = 0;
    for (const [ch, n] of Object.entries(need)) {
      rarity += letterValue(ch, g.wardenId, g.upgrades) * n;
      if ((counts[ch] ?? 0) < n) missing += n - (counts[ch] ?? 0);
    }
    if (missing > wilds) continue;
    const volley = word.length * rarity + (g.wardWord === word.toUpperCase() ? 120 : 0);
    if (!best || volley > best.volley) best = { word: word.toUpperCase(), volley };
  }
  return best;
}

function forgeWord(g, word) {
  const used = new Set(g.forge);
  for (const ch of word) {
    let tile = g.tiles.find((t) => !used.has(t.id) && !t.wild && t.letter === ch);
    if (!tile) tile = g.tiles.find((t) => !used.has(t.id) && t.wild);
    if (!tile) return false;
    used.add(tile.id);
    selectTile(g, tile.id);
    if (tile.wild) assignWild(g, ch);
  }
  return true;
}

function playBot(seed) {
  const g = createGame(seed, 'mira');
  let simMs = 0;
  const CAP = 60 * 60 * 1000;
  while ((g.phase === 'play' || g.phase === 'event' || g.phase === 'shop') && simMs < CAP) {
    if (g.phase === 'event') { chooseEvent(g, g.ink >= 25 ? 0 : 1); continue; }
    if (g.phase === 'shop') {
      if (g.integrity <= 3) buyItem(g, 'timber');
      buyItem(g, 'slowerRoad');
      buyItem(g, 'gilded');
      buyItem(g, 'inkwell');
      closeShop(g);
      continue;
    }
    const best = bestWord(g);
    if (best && forgeWord(g, best.word)) {
      const res = fireVolley(g);
      if (!res.ok) break;
    } else {
      // nothing forgeable: let time pass so tiles cycle
      tick(g, 500);
      simMs += 500;
    }
    tick(g, 220);
    simMs += 220;
  }
  return g;
}

const won1 = playBot(2026);
check('playing bot holds all 7 nights (WIN reachable)', won1.phase === 'won', `phase ${won1.phase}, night ${won1.night}, score ${won1.score}, integrity ${won1.integrity}`);

const won2 = playBot(2026);
check('same seed + same play = byte-identical run', snapshot(won1) === snapshot(won2));

{
  const g = createGame(2026, 'mira');
  let simMs = 0;
  while (g.phase === 'play' && simMs < 30 * 60 * 1000) { tick(g, 500); simMs += 500; }
  check('idle bot loses the gate (LOSE reachable)', g.phase === 'lost', `fell on night ${g.night} after ${(simMs / 1000).toFixed(0)}s`);
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
