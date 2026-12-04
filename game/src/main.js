// main.js — boots WORDWARDEN, wires mouse and keyboard to the logic, and runs the frame loop.
// The game logic lives in logic.js; this file only translates between the player and it.
import {
  createGame, selectTile, assignWild, undoForge, shuffleTiles, fireVolley,
  chooseEvent, buyItem, closeShop, tick,
} from './logic.js';
import { drawPlay, drawMenu, drawEvent, drawShop, drawEnd, makeHitList, VIEW_W, VIEW_H } from './render.js';
import { whenSpritesReady } from './sprites.js';
import { readShotRequest, stagePlay, stageEvent, stageShop, stageEnd } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

const store = {
  get bestNight() { return Number(localStorage.getItem('wordwarden-best-night') ?? 0); },
  get bestScore() { return Number(localStorage.getItem('wordwarden-best-score') ?? 0); },
  record(g) {
    const nightsHeld = g.phase === 'won' ? 7 : g.night - 1;
    if (nightsHeld > this.bestNight) localStorage.setItem('wordwarden-best-night', String(nightsHeld));
    if (g.score > this.bestScore) localStorage.setItem('wordwarden-best-score', String(g.score));
  },
};

const shotRequest = readShotRequest();
let screen = 'menu';
let game = null;
let hits = makeHitList();
const ui = { wardenId: 'mira', showHowto: false, get bestNight() { return store.bestNight; }, get bestScore() { return store.bestScore; } };
let recordedEnd = false;

if (shotRequest) {
  if (shotRequest.shot === 'play') { game = stagePlay(shotRequest.seed); screen = 'game'; }
  else if (shotRequest.shot === 'event') { game = stageEvent(shotRequest.seed); screen = 'game'; }
  else if (shotRequest.shot === 'shop') { game = stageShop(shotRequest.seed); screen = 'game'; }
  else if (shotRequest.shot === 'end') { game = stageEnd(shotRequest.seed); screen = 'game'; }
  else screen = 'menu';
}

function startRun() {
  game = createGame((Date.now() % 2147483647) >>> 0, ui.wardenId);
  recordedEnd = false;
  screen = 'game';
}

function render() {
  hits = makeHitList();
  if (screen === 'menu') {
    drawMenu(ctx, ui, hits);
    return;
  }
  if (!game) return;
  if (game.phase === 'event') drawEvent(ctx, game, hits);
  else if (game.phase === 'shop') drawShop(ctx, game, hits);
  else if (game.phase === 'won' || game.phase === 'lost') drawEnd(ctx, game, hits, store.bestNight);
  else drawPlay(ctx, game, hits, shotRequest && game.bestNightShown ? game.bestNightShown : Math.max(store.bestNight, game.night - 1));
}

function act(id) {
  if (screen === 'menu') {
    if (id === 'play') startRun();
    else if (id === 'howto') ui.showHowto = true;
    else if (id === 'howto-close') ui.showHowto = false;
    else if (id.startsWith('warden:')) ui.wardenId = id.slice(7);
    return;
  }
  if (!game) return;
  if (id.startsWith('tile:')) selectTile(game, Number(id.slice(5)));
  else if (id === 'volley') fireVolley(game);
  else if (id === 'undo') undoForge(game);
  else if (id === 'shuffle') shuffleTiles(game);
  else if (id.startsWith('event:')) chooseEvent(game, Number(id.slice(6)));
  else if (id.startsWith('buy:')) buyItem(game, id.slice(4));
  else if (id === 'shop-done') closeShop(game);
  else if (id === 'again') startRun();
}

canvas.addEventListener('click', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((ev.clientX - rect.left) / rect.width) * VIEW_W;
  const y = ((ev.clientY - rect.top) / rect.height) * VIEW_H;
  const hit = [...hits].reverse().find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
  if (hit) act(hit.id);
});

window.addEventListener('keydown', (ev) => {
  if (screen === 'menu') {
    if (ev.key === 'Enter') startRun();
    return;
  }
  if (!game) return;
  if (game.phase === 'event') {
    if (ev.key === '1' || ev.key === '2') chooseEvent(game, Number(ev.key) - 1);
    return;
  }
  if (game.phase === 'shop') {
    if (ev.key === 'Enter') closeShop(game);
    else if (['1', '2', '3', '4', '5'].includes(ev.key)) {
      const ids = ['gilded', 'slowerRoad', 'timber', 'secondWild', 'inkwell'];
      buyItem(game, ids[Number(ev.key) - 1]);
    }
    return;
  }
  if (game.phase === 'won' || game.phase === 'lost') {
    if (ev.key === 'Enter') startRun();
    return;
  }
  // play phase
  if (game.pendingWild != null && /^[a-zA-Z]$/.test(ev.key)) {
    assignWild(game, ev.key.toUpperCase());
    return;
  }
  if (ev.key === 'Enter') fireVolley(game);
  else if (ev.key === 'Backspace') { ev.preventDefault(); undoForge(game); }
  else if (ev.key.toLowerCase() === 's' && ev.key.length === 1 && !/^[a-zA-Z]$/.test(ev.key)) shuffleTiles(game);
  else if (/^[a-zA-Z]$/.test(ev.key)) {
    const letter = ev.key.toUpperCase();
    if (letter === 'S' && ev.ctrlKey) return;
    const tile = game.tiles.find((t) => !game.forge.includes(t.id) && (t.wild ? false : t.letter === letter));
    if (tile) selectTile(game, tile.id);
    else if (letter === 'S') shuffleTiles(game);
  }
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(100, now - last);
  last = now;
  if (screen === 'game' && game && !shotRequest) {
    tick(game, dt);
    if ((game.phase === 'won' || game.phase === 'lost') && !recordedEnd) {
      recordedEnd = true;
      store.record(game);
    }
  }
  render();
  requestAnimationFrame(frame);
}

whenSpritesReady().then(() => render());
requestAnimationFrame(frame);
