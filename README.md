# BotArena — replayable sealed-bid duels for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/linlinlin6667/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/linlinlin6667/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Twelve bidding personalities. Sealed bids. One seed decides everything —
and anyone can re-derive the whole duel from that seed and check the hash.

![BotArena arena](screenshots/1-arena.png)

## Run it

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

No build step, no dependencies, no network requests: plain static files
under `game/`. Sound is WebAudio-synthesised and off by default.

## The duel

30 delivery orders (size 1–5, ceiling 8–28) are played **twice with seats
swapped**, so seat priority can never decide a match. Each bot starts each
playing with 24 capacity; cost is 3 points per unit. A valid bid is an
integer above cost, at most the ceiling, with capacity to spare. Lowest
valid bid wins (seat A wins ties); the winner spends the capacity and earns
`bid − cost`. The same seed and bots always produce the same orders, the
same bids, the same log and the same 64-bit log hash.

## Seven screens

- **🏟️ Arena** — animated head-to-head: avatar cards with capacity bars,
  league form and Elo, momentum readout, bid chips, key-moment markers,
  play/pause/step/scrub at 0.5×–5×, and the full 12-bot roster below.
- **⏪ Replay** — open any duel from its seed; step order by order with a
  plain-language explanation of why each order was won, lost or passed,
  and jump between ⭐ key moments (biggest swings, lead taken for good).
- **🏆 League** — round-robin of all twelve bots, seeds 1–20 (1,320 duels),
  podium, points, win rate, average score and orders won.
- **🥊 Tournament** — knockout bracket seeded by league form; each tie is
  best-of-3 duels on fixed seeds, through to a champion banner.
- **📊 Analytics** — 12×12 win-rate heat matrix (who counters whom) and
  Elo rating curves (K=24) replayed over the same deterministic duel stream.
- **🔬 Version compare** — version X vs Y of one bot against the same four
  opponents on the same seeds, with every order whose result changed.
- **🛠️ Developer** — the bot interface plus hash-verified JSON
  export/import of a full duel log.

Keyboard: `Space` play/pause · `←/→` step · `R` random seed · `M` sound ·
`1–7` switch screens. Fully responsive down to phone width.

![Replay with key moments](screenshots/2-replay.jpg)
![League podium and table](screenshots/3-league.jpg)
![Win-rate matrix and Elo curves](screenshots/4-compare.png)

## The roster

| Bot | Archetype | Idea |
| --- | --- | --- |
| ⚡ Sprint | Volume rusher | Snaps up small orders at cost+1, charges more for big ones |
| 💎 Marge | Margin aristocrat | Bids near the ceiling; few wins, fat profit each |
| ♟️ Taktik | Adaptive planner | Margin follows capacity pressure and order size |
| 🎲 Zufall-fix | Seeded chaos | Pseudo-random bids derived from the seed — replayable |
| 🧮 Value | Headroom hunter | Only orders with real headroom, bids a third in |
| 🎯 Sniper | Late striker | Waits out the rush, strikes late orders cheap |
| 🪞 Mirror | Score mirror | Bids to stay one point ahead of the rival's pace |
| 🔮 Oracle | Order reader | Cheap on small orders, pays up for rare big ones |
| 🏦 Banker | Capacity banker | Guards capacity like capital; spends only at a yield |
| 🌩️ Blitz | Opening storm | All-in aggression for 15 orders, then coasts |
| 👻 Ghost | Selective phantom | Materialises only for mispriced orders |
| 👑 Champion | Endgame closer | Balanced early, ruthless when orders run out |

Every bot has counters: margin bots feast when rivals pass but starve
against volume; rushers drain their capacity and feed snipers late; chaos
blurs every read. The Analytics matrix makes the counter-web visible.

## Architecture

```
game/index.html        seven screens, no framework
game/src/engine.js     deterministic duel engine: PRNG, orders, bids, log hash
game/src/bots.js       the twelve personalities + version variants
game/src/stats.js      league, Elo, tournament bracket, key moments
game/src/app.js        screens, animation, sound, keyboard
game/src/style.css     dark esports theme, responsive, reduced-motion aware
main.ts                entry program: copies game/ + screenshots/, writes dossier
```

## Determinism guarantees

- Orders derive from a mulberry32 PRNG seeded by FNV-1a of the seed string —
  bit-identical in every browser and in Node.
- Bots see only the visible state and must be deterministic; seeded bots
  derive "randomness" from `hashSeed(seed, half, order, seat)`.
- Every duel log carries a 64-bit hash; import re-derives it and rejects
  altered logs.
- League, tournament, matrix and Elo are pure functions of fixed seed
  ranges — recomputing gives identical tables, every time.
- Engine self-tests cover: same seed ⇒ same hash, all 132 ordered bot
  pairs × 5 seeds with no negative capacity and valid bids, export/import
  round-trip, tamper rejection, league/Elo zero-sum, bracket integrity.

## Bot interface

```js
export const myBot = {
  id: 'my-bot', name: 'My Bot', icon: '🤖', color: '#38e1c6',
  archetype: 'What it is', style: 'What it does',
  bid(state) {
    // state: { seed, half, orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, opponentCapacityLeft, score, opponentScore, seat }
    if (state.capacityLeft < state.size) return null; // pass
    return state.cost + 2; // valid only if cost < bid <= ceiling
  },
};
```

Add it to `BOTS` in `game/src/bots.js` and it appears in every screen —
arena, replay, league, bracket, matrix and Elo curves.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
