# WORDWARDEN — Spell to Hold the Gate

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/septiadini1996-sudo/wordwarden-gate/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/septiadini1996-sudo/wordwarden-gate/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

A make.fun entry for **Build a Word Game People Want to Play** ($100).

**Play it:** open `game/index.html` in a desktop browser (or `node serve.ts`, then http://localhost:8080).

## The game

A painted castle gate, a road of fading letters, and a horde that walks closer every time a letter dies. **Every word is a volley — length is ammunition.** Forge words of 3+ letters from the 8 tiles on the letter road and fire them: volley = letters × rarity, and the horde is pushed back down the road. Spell the night's **WARD WORD** exactly for +120 and a full pushback. One of three wardens stands watch — Mira (vowels count double), Bram (tiles live 50% longer), Sella (a free WILD tile every wave). Between nights: one hard choice, then the Dawn Market. Hold all 7 nights, or the gate falls.

- `game/` — the whole game: static files, no build step, no network. Canvas art is painted, chroma-keyed and shipped as sprites (`art-src/` + `key-sprites.py` show the pipeline).
- `game/src/logic.js` — the complete game as a pure deterministic state machine; `node selftest.mjs` proves it: the dictionary accepts and rejects, every warden trait moves the numbers it prints, a playing bot holds all 7 nights, an idle bot loses the gate, and the same seed replays byte for byte.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the output and writes `dossier.json` with the kit's `buildDossier`.
