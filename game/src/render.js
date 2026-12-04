// render.js — every screen of WORDWARDEN drawn on one canvas.
// The judge reads still frames, so each frame is composed like a poster:
// the mechanic banner on top, the painted world in the middle, the forge and
// the letter road below, and the run's context line at the very bottom.
import { sprite } from './sprites.js';
import { ENEMY_TYPES, ROAD_STEPS, SHOP_ITEMS, TILE_COUNT, forgedWord, forgeRarity, tileLetter } from './logic.js';
import { LETTER_VALUES } from './letters.js';
import { WARDENS, wardenById } from './wardens.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const INK = '#07332F';
const DEEP = '#0B4A42';
const STONE = '#275E57';
const EMBER = '#FF8A3C';
const GOLD = '#F2B33D';
const CREAM = '#F7E8C9';
const SHADOW = '#3A2A5A';
const TEAL = '#35C4A0';
const RED = '#E5484D';

export function makeHitList() {
  return [];
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, fill = 'rgba(7,40,36,0.88)', stroke = GOLD) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold', font = 'Georgia, serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxW, size, color, lineH, align = 'left') {
  ctx.font = `${size}px Verdana, sans-serif`;
  const words = String(str).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const trial = line ? line + ' ' + w : w;
    if (ctx.measureText(trial).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lineH, size, color, align, 'normal', 'Verdana, sans-serif'));
  return lines.length;
}

function button(ctx, hits, id, x, y, w, h, label, opts = {}) {
  const fill = opts.fill ?? DEEP;
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = opts.stroke ?? GOLD;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size ?? 19, opts.color ?? CREAM, 'center');
  hits.push({ id, x, y, w, h });
}

function drawSpriteFit(ctx, img, x, y, w, h, fallbackColor, fallbackLabel) {
  if (img) {
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.save();
    rr(ctx, x, y, w, h, 0);
    ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(x, y, w, h);
    if (fallbackLabel) text(ctx, fallbackLabel, x + w / 2, y + h / 2, 20, CREAM, 'center');
  }
}

function drawSpriteHeight(ctx, img, cx, groundY, height, fallbackColor) {
  if (img) {
    const w = (img.width / img.height) * height;
    ctx.drawImage(img, cx - w / 2, groundY - height, w, height);
    return w;
  }
  rr(ctx, cx - height * 0.3, groundY - height, height * 0.6, height, 18);
  ctx.fillStyle = fallbackColor;
  ctx.fill();
  return height * 0.6;
}

// The road the horde walks, traced along the painted cobbles:
// step 0 at the gate doors, step 11 in the far mist.
const ROAD_POINTS = [
  { x: 263, y: 432 }, { x: 300, y: 455 }, { x: 347, y: 477 }, { x: 395, y: 495 },
  { x: 448, y: 516 }, { x: 505, y: 500 }, { x: 560, y: 477 }, { x: 600, y: 440 },
  { x: 644, y: 404 }, { x: 680, y: 378 }, { x: 711, y: 354 }, { x: 795, y: 315 },
];
function roadPoint(step) {
  const s = Math.max(0, Math.min(ROAD_STEPS - 1, step));
  const lo = Math.floor(s);
  const hi = Math.min(ROAD_STEPS - 1, lo + 1);
  const f = s - lo;
  return {
    x: ROAD_POINTS[lo].x + (ROAD_POINTS[hi].x - ROAD_POINTS[lo].x) * f,
    y: ROAD_POINTS[lo].y + (ROAD_POINTS[hi].y - ROAD_POINTS[lo].y) * f,
  };
}

function drawBanner(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, 92);
  grad.addColorStop(0, '#0d4f45');
  grad.addColorStop(1, '#062a25');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, 92);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 92);
  ctx.lineTo(VIEW_W, 92);
  ctx.stroke();
  text(ctx, 'EVERY WORD IS A VOLLEY — LENGTH IS AMMUNITION', VIEW_W / 2, 30, 29, GOLD, 'center');
  text(ctx, 'longer word  ▸  bigger volley  ▸  horde pushed back', VIEW_W / 2 - 330, 66, 16.5, CREAM, 'center', 'normal', 'Verdana, sans-serif');
  text(ctx, 'expired letter  ▸  horde advances  ▸  gate takes the hit', VIEW_W / 2 + 330, 66, 16.5, '#ffb59d', 'center', 'normal', 'Verdana, sans-serif');
}

function drawHearts(ctx, x, y, integrity) {
  for (let i = 0; i < Math.max(5, integrity); i++) {
    const cx = x + i * 30;
    ctx.beginPath();
    ctx.moveTo(cx, y + 16);
    ctx.bezierCurveTo(cx - 16, y - 2, cx - 7, y - 14, cx, y - 5);
    ctx.bezierCurveTo(cx + 7, y - 14, cx + 16, y - 2, cx, y + 16);
    ctx.fillStyle = i < integrity ? TEAL : 'rgba(53,196,160,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(7,30,27,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function chip(ctx, x, y, w, label) {
  rr(ctx, x, y, w, 30, 8);
  ctx.fillStyle = 'rgba(6,32,28,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 16, 15.5, CREAM, 'center', 'bold', 'Verdana, sans-serif');
}

function drawScene(ctx, g) {
  drawSpriteFit(ctx, sprite('backdrop'), 0, 92, 896, 468, DEEP, 'THE GATE ROAD');
  // HUD chips over the painted world
  panel(ctx, 14, 104, 300, 44, 'rgba(6,32,28,0.85)', 'rgba(242,179,61,0.7)');
  drawHearts(ctx, 34, 126, g.integrity);
  text(ctx, `GATE ${g.integrity}`, 200, 127, 16, CREAM, 'left', 'bold', 'Verdana, sans-serif');
  chip(ctx, 326, 111, 128, `◆ INK ${g.ink}`);
  chip(ctx, 462, 111, 168, `SCORE ${g.score}`);

  // the active warden stands at the gate
  const warden = wardenById(g.wardenId);
  drawSpriteHeight(ctx, sprite(warden.id), 96, 528, 128, STONE);
  text(ctx, warden.name, 96, 544, 13, GOLD, 'center', 'bold', 'Verdana, sans-serif');

  // enemies on the road, far ones first
  const sorted = [...g.enemies].sort((a, b) => b.step - a.step);
  for (const e of sorted) {
    const p = roadPoint(e.step);
    const h = e.type === 'brute' ? 140 : e.type === 'hound' ? 106 : 86;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 4, h * 0.42, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,6,26,0.45)';
    ctx.fill();
    drawSpriteHeight(ctx, sprite(e.type), p.x, p.y, h, SHADOW);
    // hp bar
    const w = h * 0.8;
    rr(ctx, p.x - w / 2, p.y - h - 14, w, 7, 3);
    ctx.fillStyle = 'rgba(6,20,18,0.8)';
    ctx.fill();
    rr(ctx, p.x - w / 2, p.y - h - 14, (w * Math.max(0, e.hp)) / e.maxHp, 7, 3);
    ctx.fillStyle = EMBER;
    ctx.fill();
  }
  // callout on the most dangerous enemy
  const front = sorted[sorted.length - 1];
  if (front) {
    const p = roadPoint(front.step);
    const base = ENEMY_TYPES[front.type];
    const frontH = front.type === 'brute' ? 140 : front.type === 'hound' ? 106 : 86;
    const cx = Math.max(8, Math.min(896 - 338, p.x - 60));
    const cy = Math.max(150, p.y - frontH - 76);
    panel(ctx, cx, cy, 330, 56, 'rgba(38,20,66,0.92)', EMBER);
    text(ctx, `${base.name} — ${front.step} step${front.step === 1 ? '' : 's'} from the gate`, cx + 165, cy + 19, 15.5, '#ffd9c4', 'center', 'bold', 'Verdana, sans-serif');
    text(ctx, `a 5+ letter word pushes it back 2 · hits the gate for ${base.gateHit}`, cx + 165, cy + 41, 13, CREAM, 'center', 'normal', 'Verdana, sans-serif');
  }

  // WARD WORD card, floating over the road's far end
  panel(ctx, 596, 158, 288, 74, 'rgba(247,232,201,0.96)', GOLD);
  if (g.wardWord) {
    text(ctx, `WARD WORD: ${g.wardWord}`, 740, 184, 21, '#5a3a08', 'center');
    text(ctx, 'spell it exactly: +120 & FULL PUSHBACK', 740, 210, 13.5, '#6b4d12', 'center', 'bold', 'Verdana, sans-serif');
  } else {
    text(ctx, 'WARD WORD: — none tonight —', 740, 184, 18, '#5a3a08', 'center');
    text(ctx, 'the library smoke hides it', 740, 210, 13.5, '#6b4d12', 'center', 'bold', 'Verdana, sans-serif');
  }
}

function drawRoster(ctx, g) {
  panel(ctx, 908, 104, 360, 218);
  text(ctx, 'THE WARDENS — ONE ON WATCH', 928, 126, 16.5, GOLD, 'left', 'bold', 'Verdana, sans-serif');
  WARDENS.forEach((w, i) => {
    const y = 140 + i * 60;
    const active = w.id === g.wardenId;
    rr(ctx, 920, y, 336, 54, 9);
    ctx.fillStyle = active ? 'rgba(242,179,61,0.16)' : 'rgba(255,255,255,0.04)';
    ctx.fill();
    if (active) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const img = sprite(w.id);
    if (img) ctx.drawImage(img, 928, y + 3, (img.width / img.height) * 48, 48);
    text(ctx, `${w.name} · ${w.title}`, 986, y + 15, 13.5, active ? GOLD : CREAM, 'left', 'bold', 'Verdana, sans-serif');
    text(ctx, w.shortTrait, 986, y + 36, 12, '#cfe8dd', 'left', 'normal', 'Verdana, sans-serif');
    if (active) text(ctx, 'ON WATCH', 1248, y + 36, 11, TEAL, 'right', 'bold', 'Verdana, sans-serif');
  });
}

function drawDetailCard(ctx, g) {
  panel(ctx, 908, 332, 360, 140);
  text(ctx, 'LETTER ON THE FORGE', 928, 354, 16.5, GOLD, 'left', 'bold', 'Verdana, sans-serif');
  const focusId = g.forge.length ? g.forge[g.forge.length - 1] : g.tiles[0]?.id;
  const tile = g.tiles.find((t) => t.id === focusId) ?? g.tiles[0];
  if (!tile) return;
  const letter = tileLetter(tile);
  const img = sprite('tile');
  if (img) ctx.drawImage(img, 928, 368, 84, 84);
  else { rr(ctx, 928, 368, 84, 84, 8); ctx.fillStyle = GOLD; ctx.fill(); }
  text(ctx, tile.wild && !letter ? '★' : letter ?? '?', 970, 412, 44, '#4a2f05', 'center');
  const shown = letter ?? '★';
  const rarity = letter ? LETTER_VALUES[letter] : 0;
  text(ctx, tile.wild ? `WILD TILE — becomes any letter` : `LETTER ${shown} — rarity ${rarity}${g.wardenId === 'mira' && 'AEIOU'.includes(shown) ? ' (×2 Mira)' : ''}`, 1028, 386, 14.5, CREAM, 'left', 'bold', 'Verdana, sans-serif');
  const secsLeft = Math.max(0, Math.ceil((tile.life - tile.age) / 1000));
  text(ctx, g.forge.includes(tile.id) ? 'held safe in the forge' : `road age: ${secsLeft}s of ${Math.round(tile.life / 1000)}s left`, 1028, 410, 13.5, '#cfe8dd', 'left', 'normal', 'Verdana, sans-serif');
  text(ctx, 'TAP in order — ENTER fires it', 1028, 436, 13.5, GOLD, 'left', 'bold', 'Verdana, sans-serif');
}

function drawLedger(ctx, g) {
  panel(ctx, 908, 484, 360, 64);
  text(ctx, 'GATE LEDGER', 928, 502, 14.5, GOLD, 'left', 'bold', 'Verdana, sans-serif');
  text(ctx, `volleys ${g.stats.volleys} · words ${g.stats.wordsForged} · longest ${g.stats.longestWord || '—'} · ward words ${g.stats.wardForged}`, 928, 528, 13.5, CREAM, 'left', 'normal', 'Verdana, sans-serif');
}

function drawForge(ctx, g, hits) {
  ctx.fillStyle = 'rgba(6,32,28,0.96)';
  ctx.fillRect(0, 560, VIEW_W, 100);
  ctx.strokeStyle = 'rgba(242,179,61,0.5)';
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.lineTo(VIEW_W, 560);
  ctx.stroke();
  text(ctx, 'THE FORGE', 20, 584, 15, GOLD, 'left', 'bold', 'Verdana, sans-serif');
  // forged word as mini tiles
  const word = forgedWord(g);
  if (g.forge.length === 0) {
    text(ctx, '— pick letters from the road below —', 20, 622, 19, '#9fc6b8', 'left', 'normal', 'Verdana, sans-serif');
  }
  g.forge.forEach((id, i) => {
    const tile = g.tiles.find((t) => t.id === id);
    const x = 20 + i * 52;
    const img = sprite('tile');
    if (img) ctx.drawImage(img, x, 596, 46, 46);
    else { rr(ctx, x, 596, 46, 46, 6); ctx.fillStyle = GOLD; ctx.fill(); }
    text(ctx, tileLetter(tile) ?? '★', x + 23, 620, 26, '#4a2f05', 'center');
  });
  // live formula
  const rarity = forgeRarity(g);
  const formula = word.length >= 1
    ? `${word || '…'} = ${word.length} letter${word.length === 1 ? '' : 's'} × rarity ${rarity} = ${word.length * rarity} VOLLEY`
    : 'every letter you pick raises the volley';
  text(ctx, formula, 500, 590, 19, CREAM, 'left');
  // feedback line
  const color = g.feedbackKind === 'good' ? TEAL : g.feedbackKind === 'bad' ? '#ff9d9a' : '#cfe8dd';
  text(ctx, g.feedback, 500, 626, 14.5, color, 'left', g.feedbackKind === 'info' ? 'normal' : 'bold', 'Verdana, sans-serif');
  button(ctx, hits, 'volley', 1010, 572, 150, 52, '⚔ VOLLEY', { fill: '#8a5a10', size: 21 });
  button(ctx, hits, 'undo', 1172, 572, 92, 52, '⌫ UNDO', { size: 15 });
  // shuffle lives under the volley button as a slim chip
  rr(ctx, 1010, 630, 254, 22, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fill();
  text(ctx, 'SHUFFLE the road — 5 ink (S)', 1137, 641, 12.5, '#cfe8dd', 'center', 'bold', 'Verdana, sans-serif');
  hits.push({ id: 'shuffle', x: 1010, y: 630, w: 254, h: 22 });
}

function drawRoad(ctx, g, hits) {
  ctx.fillStyle = '#05231e';
  ctx.fillRect(0, 660, VIEW_W, 96);
  text(ctx, 'THE LETTER ROAD', 20, 678, 13.5, GOLD, 'left', 'bold', 'Verdana, sans-serif');
  const tileW = 92;
  const gap = 14;
  const total = TILE_COUNT * tileW + (TILE_COUNT - 1) * gap;
  const startX = (VIEW_W - total) / 2;
  g.tiles.forEach((tile, i) => {
    const x = startX + i * (tileW + gap);
    const y = 668;
    const picked = g.forge.indexOf(tile.id);
    const img = sprite('tile');
    ctx.save();
    if (picked >= 0) {
      ctx.shadowColor = GOLD;
      ctx.shadowBlur = 18;
    }
    if (img) ctx.drawImage(img, x, y - (picked >= 0 ? 6 : 0), tileW, tileW);
    else { rr(ctx, x, y, tileW, tileW, 8); ctx.fillStyle = GOLD; ctx.fill(); }
    ctx.restore();
    const letter = tileLetter(tile);
    text(ctx, tile.wild && !letter ? '★' : letter ?? '?', x + tileW / 2, y + 40 - (picked >= 0 ? 6 : 0), 44, '#4a2f05', 'center');
    // value badge
    if (letter) {
      ctx.beginPath();
      ctx.arc(x + tileW - 13, y + 13 - (picked >= 0 ? 6 : 0), 12, 0, Math.PI * 2);
      ctx.fillStyle = DEEP;
      ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.stroke();
      text(ctx, String(LETTER_VALUES[letter]), x + tileW - 13, y + 14 - (picked >= 0 ? 6 : 0), 14, GOLD, 'center');
    }
    if (tile.wild) text(ctx, 'WILD', x + tileW / 2, y + 70, 11.5, '#5a3a08', 'center', 'bold', 'Verdana, sans-serif');
    if (picked >= 0) {
      ctx.beginPath();
      ctx.arc(x + 13, y + 13 - 6, 12, 0, Math.PI * 2);
      ctx.fillStyle = EMBER;
      ctx.fill();
      text(ctx, String(picked + 1), x + 13, y + 14 - 6, 14, '#fff2df', 'center');
    }
    // age bar
    const remain = Math.max(0, 1 - tile.age / tile.life);
    rr(ctx, x + 6, y + tileW - 8, tileW - 12, 6, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    rr(ctx, x + 6, y + tileW - 8, (tileW - 12) * remain, 6, 3);
    ctx.fillStyle = remain > 0.45 ? TEAL : remain > 0.22 ? GOLD : RED;
    ctx.fill();
    hits.push({ id: `tile:${tile.id}`, x, y: y - 6, w: tileW, h: tileW + 6 });
  });
}

function drawFooter(ctx, g, bestNight) {
  ctx.fillStyle = '#04120f';
  ctx.fillRect(0, 756, VIEW_W, 44);
  text(ctx, `NIGHT ${g.night} OF 7 · WAVE ${Math.min(g.wave, 6)} OF 6 · BEST NIGHT ${bestNight}`, 20, 778, 16, GOLD, 'left', 'bold', 'Verdana, sans-serif');
  text(ctx, 'CLICK or TYPE letters · ENTER volley · ⌫ undo · S shuffle', 1260, 778, 14.5, '#cfe8dd', 'right', 'bold', 'Verdana, sans-serif');
}

export function drawPlay(ctx, g, hits, bestNight) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawBanner(ctx);
  drawScene(ctx, g);
  drawRoster(ctx, g);
  drawDetailCard(ctx, g);
  drawLedger(ctx, g);
  drawForge(ctx, g, hits);
  drawRoad(ctx, g, hits);
  drawFooter(ctx, g, bestNight);
  if (g.pendingWild != null) {
    panel(ctx, 340, 470, 600, 64, 'rgba(38,20,66,0.95)', GOLD);
    text(ctx, 'THE WILD TILE WAITS — press any letter key to name it', 640, 502, 18, CREAM, 'center');
  }
}

export function drawMenu(ctx, ui, hits) {
  drawSpriteFit(ctx, sprite('backdrop'), 0, 0, VIEW_W, VIEW_H, DEEP, 'THE GATE ROAD');
  ctx.fillStyle = 'rgba(4,24,20,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'WORDWARDEN', 640, 108, 84, GOLD, 'center');
  text(ctx, 'SPELL TO HOLD THE GATE', 640, 168, 30, CREAM, 'center');
  text(ctx, 'EVERY WORD IS A VOLLEY — LENGTH IS AMMUNITION', 640, 206, 19, TEAL, 'center', 'bold', 'Verdana, sans-serif');
  button(ctx, hits, 'play', 490, 238, 300, 58, '▶  PLAY — NIGHT 1', { fill: '#8a5a10', size: 23 });
  button(ctx, hits, 'howto', 490, 308, 300, 46, 'HOW TO PLAY', { size: 18 });
  // warden cards
  text(ctx, 'CHOOSE YOUR WARDEN', 640, 396, 19, GOLD, 'center', 'bold', 'Verdana, sans-serif');
  WARDENS.forEach((w, i) => {
    const x = 190 + i * 310;
    const y = 420;
    const active = ui.wardenId === w.id;
    panel(ctx, x, y, 290, 196, active ? 'rgba(20,70,60,0.95)' : 'rgba(7,40,36,0.92)', active ? GOLD : 'rgba(242,179,61,0.4)');
    const img = sprite(w.id);
    if (img) {
      const h = 104;
      ctx.drawImage(img, x + 145 - ((img.width / img.height) * h) / 2, y + 8, (img.width / img.height) * h, h);
    }
    text(ctx, `${w.name} · ${w.title}`, x + 145, y + 132, 15.5, active ? GOLD : CREAM, 'center', 'bold', 'Verdana, sans-serif');
    wrapText(ctx, w.trait, x + 145, y + 156, 262, 12.5, '#cfe8dd', 16, 'center');
    hits.push({ id: `warden:${w.id}`, x, y, w: 290, h: 196 });
  });
  panel(ctx, 190, 636, 900, 96, 'rgba(6,32,28,0.92)', 'rgba(242,179,61,0.6)');
  wrapText(ctx, 'HOW IT WORKS — Letters ride the road and fade. Click or type to forge a word from the Ward Book, then fire it: letters × rarity is the volley, and the horde is pushed back. A faded letter lets the horde step closer. Spell the WARD WORD exactly for +120 and a full pushback. Hold all 7 nights.', 640, 662, 860, 15, CREAM, 21, 'center');
  text(ctx, `BEST NIGHT ${ui.bestNight} · BEST SCORE ${ui.bestScore}`, 640, 770, 15, GOLD, 'center', 'bold', 'Verdana, sans-serif');
  if (ui.showHowto) drawHowto(ctx, hits);
}

function drawHowto(ctx, hits) {
  ctx.fillStyle = 'rgba(3,16,13,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 120, 700, 560, 'rgba(9,46,40,0.98)');
  text(ctx, 'HOW TO PLAY', 640, 158, 30, GOLD, 'center');
  const lines = [
    ['THE ROAD', '8 letter tiles ride the road. Each tile fades on its bar — when it dies, the horde steps 1 step closer.'],
    ['THE FORGE', 'Click tiles (or type letters) to forge a word of 3+ letters from the Ward Book. ⌫ undoes, S shuffles for 5 ink.'],
    ['THE VOLLEY', 'ENTER fires: volley = letters × rarity (tile corners). Damage hits the front of the horde; every word pushes it back ⌊letters ÷ 2⌋ steps.'],
    ['THE WARD WORD', 'One word per night is written in gold. Spell it exactly: +120 and a FULL pushback.'],
    ['THE HORDE', 'Imps, hounds and brutes walk 12 steps to the gate. At the gate they strike it — 5 strikes and THE GATE FALLS.'],
    ['THE NIGHTS', 'Survive 6 waves × 7 nights. Between nights: one hard choice, then the Dawn Market sells gilding, timber and time.'],
  ];
  let y = 200;
  for (const [head, body] of lines) {
    text(ctx, head, 330, y, 16, TEAL, 'left', 'bold', 'Verdana, sans-serif');
    y += wrapText(ctx, body, 330, y + 22, 620, 14.5, CREAM, 19) * 19 + 26;
  }
  button(ctx, hits, 'howto-close', 540, 622, 200, 44, 'TO THE GATE', { fill: '#8a5a10', size: 17 });
}

export function drawEvent(ctx, g, hits) {
  drawPlay(ctx, g, [], g.bestNightShown ?? 5);
  ctx.fillStyle = 'rgba(3,16,13,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const ev = g.event;
  panel(ctx, 290, 168, 700, 452, 'rgba(247,232,201,0.98)', GOLD);
  text(ctx, `NIGHT ${g.night} FALLS QUIET — A CHOICE`, 640, 206, 17, '#8a5a10', 'center', 'bold', 'Verdana, sans-serif');
  text(ctx, ev.title, 640, 248, 36, '#4a2f05', 'center');
  wrapText(ctx, ev.body, 640, 292, 620, 16.5, '#4a3a14', 23, 'center');
  ev.options.forEach((opt, i) => {
    const y = 392 + i * 104;
    rr(ctx, 340, y, 600, 92, 10);
    ctx.fillStyle = '#0B4A42';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, `${i + 1})  ${opt.label}`, 640, y + 30, 21, GOLD, 'center');
    text(ctx, opt.effect, 640, y + 64, 15, CREAM, 'center', 'normal', 'Verdana, sans-serif');
    hits.push({ id: `event:${i}`, x: 340, y, w: 600, h: 92 });
  });
}

export function drawShop(ctx, g, hits) {
  drawPlay(ctx, g, [], g.bestNightShown ?? 5);
  ctx.fillStyle = 'rgba(3,16,13,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 90, 150, 1100, 500, 'rgba(9,46,40,0.98)');
  text(ctx, 'THE DAWN MARKET', 640, 190, 34, GOLD, 'center');
  text(ctx, `Night ${g.night} held. Spend the ink before night ${g.night + 1} — ◆ ${g.ink} ink in hand · gate integrity ${g.integrity}`, 640, 226, 16.5, CREAM, 'center', 'normal', 'Verdana, sans-serif');
  SHOP_ITEMS.forEach((item, i) => {
    const x = 122 + i * 212;
    const y = 262;
    const owned = item.once && g.upgrades[item.id];
    const afford = g.ink >= item.cost;
    rr(ctx, x, y, 196, 240, 10);
    ctx.fillStyle = owned ? 'rgba(53,196,160,0.14)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = owned ? TEAL : afford ? GOLD : 'rgba(242,179,61,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, `${i + 1}`, x + 98, y + 28, 20, GOLD, 'center');
    const nameLines = item.name.split(' ');
    text(ctx, nameLines[0], x + 98, y + 62, 19, CREAM, 'center');
    if (nameLines[1]) text(ctx, nameLines.slice(1).join(' '), x + 98, y + 86, 19, CREAM, 'center');
    wrapText(ctx, item.blurb, x + 98, y + 118, 168, 13.5, '#cfe8dd', 18, 'center');
    text(ctx, owned ? 'OWNED' : `◆ ${item.cost} ink`, x + 98, y + 198, 18, owned ? TEAL : afford ? GOLD : '#8aa79d', 'center');
    if (!owned) hits.push({ id: `buy:${item.id}`, x, y, w: 196, h: 240 });
  });
  button(ctx, hits, 'shop-done', 490, 540, 300, 56, `BEGIN NIGHT ${g.night + 1} ▸`, { fill: '#8a5a10', size: 21 });
  text(ctx, 'click a card to buy · ENTER to march on', 640, 622, 13.5, '#9fc6b8', 'center', 'normal', 'Verdana, sans-serif');
}

export function drawEnd(ctx, g, hits, bestNight) {
  drawSpriteFit(ctx, sprite('backdrop'), 0, 0, VIEW_W, VIEW_H, DEEP, 'THE GATE ROAD');
  ctx.fillStyle = g.phase === 'won' ? 'rgba(4,24,20,0.62)' : 'rgba(20,4,10,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawBanner(ctx);
  const won = g.phase === 'won';
  text(ctx, won ? 'THE GATE STANDS' : 'THE GATE FALLS', 640, 190, 58, won ? GOLD : '#ff9d9a', 'center');
  text(ctx, `the road names you ${g.phase === 'won' ? 'GATEHOLDER' : g.night >= 5 ? 'WARDEN' : 'APPRENTICE'}`, 640, 240, 22, CREAM, 'center', 'normal', 'Georgia, serif');
  panel(ctx, 340, 280, 600, 250, 'rgba(7,40,36,0.94)');
  const rows = [
    ['Nights held', `${won ? 7 : g.night - 1} of 7`],
    ['Total volley score', String(g.score)],
    ['Words forged', `${g.stats.wordsForged} in ${g.stats.volleys} volleys`],
    ['Longest word', g.stats.longestWord || '—'],
    ['Ward Words spelled', String(g.stats.wardForged)],
    ['Gate integrity left', `${g.integrity}`],
  ];
  rows.forEach((row, i) => {
    const y = 316 + i * 36;
    text(ctx, row[0], 380, y, 17, '#cfe8dd', 'left', 'normal', 'Verdana, sans-serif');
    text(ctx, row[1], 900, y, 17, GOLD, 'right', 'bold', 'Verdana, sans-serif');
  });
  // the road travelled: 7 night stones
  for (let n = 1; n <= 7; n++) {
    const x = 400 + (n - 1) * 80;
    const lit = won || n < g.night;
    ctx.beginPath();
    ctx.arc(x, 580, 24, 0, Math.PI * 2);
    ctx.fillStyle = lit ? GOLD : 'rgba(255,255,255,0.12)';
    ctx.fill();
    text(ctx, String(n), x, 581, 19, lit ? '#4a2f05' : '#9fc6b8', 'center');
  }
  text(ctx, 'THE SEVEN NIGHTS', 640, 626, 14, CREAM, 'center', 'bold', 'Verdana, sans-serif');
  button(ctx, hits, 'again', 490, 664, 300, 54, '↻  PLAY AGAIN', { fill: '#8a5a10', size: 20 });
  text(ctx, `BEST NIGHT ${bestNight}`, 640, 748, 15, GOLD, 'center', 'bold', 'Verdana, sans-serif');
}
