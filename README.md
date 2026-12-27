# botarena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/linlinlin6667/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/linlinlin6667/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a replayable sealed-bid duel arena for autonomous bots: watch a duel order by order, replay a loss from its seed with a hash-verified log, run a round-robin league, and compare two versions of your bot on identical tasks.

## Run it

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

No build step, no network requests: plain static files under `game/`.

## The duel

30 delivery orders (size 1–5, ceiling 8–28) are played twice with seats swapped.
Each bot starts each playing with 24 capacity; cost is 3 points per unit.
A valid bid is an integer above cost, at most the ceiling, with capacity to spare.
Lowest valid bid wins (seat A wins ties); the winner spends the capacity and earns bid − cost.
The same seed and bots always produce the same log and the same log hash.

## Screens

- **Arena** — pick bot X, bot Y and a seed; play, pause, step forward and back.
- **Replay** — open any duel from its seed and step through why each order was won or lost.
- **Leaderboard** — round-robin of all built-in bots, league points and average score.
- **Version compare** — version X vs Y against the same three opponents on the same seeds,
  with every order whose result changed.
- **Developer** — the bot interface plus JSON export/import of a full duel log.

## Bot interface

A bot is a JavaScript object with a `bid(state)` function returning an integer bid or `null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'My Bot', style: 'What it does',
  bid(state) {
    // state: { seed, half, orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, opponentCapacityLeft, score, opponentScore, seat }
    if (state.capacityLeft < state.size) return null;
    return state.cost + 2;
  },
};
```

Add it to `BOTS` in `game/src/bots.js`. Bots must be deterministic — derive randomness
from `state.seed` (see Zufall-fix), never `Math.random()`.

Built-in bots: Sprint, Marge, Taktik, Zufall-fix, Value, Sniper.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
