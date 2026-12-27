// BotArena analytics: league, Elo, win-rate matrix, knockout bracket.
// Everything is derived from runDuel on fixed seed ranges, so every table,
// curve and bracket is exactly reproducible — no stored state, no randomness.
import { runDuel } from './engine.js';

// Round-robin league: every pair duels on seeds 1..seedCount (each duel
// already swaps seats). Returns ranked rows plus the raw pair matrix.
export function runLeague(bots, seedCount = 20) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, conceded: 0, games: 0, ordersWon: 0,
  }]));
  const matrix = {}; // matrix[a][b] = {w,d,l,score} from a's perspective
  for (const a of bots) { matrix[a.id] = {}; for (const b of bots) matrix[a.id][b.id] = { w: 0, d: 0, l: 0, score: 0 }; }
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (let seed = 1; seed <= seedCount; seed++) {
      const log = runDuel(seed, bots[i], bots[j]);
      const a = table.get(bots[i].id), b = table.get(bots[j].id);
      a.games++; b.games++;
      a.score += log.totals.X; b.score += log.totals.Y;
      a.conceded += log.totals.Y; b.conceded += log.totals.X;
      for (const rows of log.halves) for (const r of rows) {
        if (r.winner === null) continue;
        const xWon = (r.winner === 'A') === (r.half === 1);
        if (xWon) a.ordersWon++; else b.ordersWon++;
      }
      const ma = matrix[bots[i].id][bots[j].id], mb = matrix[bots[j].id][bots[i].id];
      ma.score += log.totals.X; mb.score += log.totals.Y;
      if (log.winner === 'draw') { a.d++; b.d++; a.pts++; b.pts++; ma.d++; mb.d++; }
      else if (log.winner === 'X') { a.w++; b.l++; a.pts += 3; ma.w++; mb.l++; }
      else { b.w++; a.l++; b.pts += 3; mb.w++; ma.l++; }
    }
  }
  const rows = [...table.values()].sort((x, y) => y.pts - x.pts || (y.score - y.conceded) - (x.score - x.conceded));
  for (const r of rows) {
    r.winRate = r.games ? r.w / r.games : 0;
    r.avgScore = r.games ? r.score / r.games : 0;
  }
  return { rows, matrix, seedCount };
}

// Elo ratings replayed over the same deterministic duel stream, with the
// rating history kept for the curve chart. K=24, start 1500.
export function eloRatings(bots, seedCount = 20) {
  const rating = new Map(bots.map((b) => [b.id, 1500]));
  const history = new Map(bots.map((b) => [b.id, [1500]]));
  let step = 0;
  for (let seed = 1; seed <= seedCount; seed++) {
    for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
      const log = runDuel(seed, bots[i], bots[j]);
      const ra = rating.get(bots[i].id), rb = rating.get(bots[j].id);
      const ea = 1 / (1 + 10 ** ((rb - ra) / 400));
      const sa = log.winner === 'draw' ? 0.5 : log.winner === 'X' ? 1 : 0;
      rating.set(bots[i].id, ra + 24 * (sa - ea));
      rating.set(bots[j].id, rb + 24 * ((1 - sa) - (1 - ea)));
      step++;
      if (step % 66 === 0) for (const b of bots) history.get(b.id).push(Math.round(rating.get(b.id)));
    }
  }
  for (const b of bots) history.get(b.id).push(Math.round(rating.get(b.id)));
  return { rating, history };
}

// Single-elimination bracket seeded by league rank (1v12, 2v11, ... with
// byes to the next power of two). Each tie is best-of-3 duels on fixed
// seeds; ties on aggregate score go to the higher seed.
export function runTournament(bots, seedBase = 1000) {
  const { rows } = runLeague(bots, 10);
  const seededBots = rows.map((r) => r.bot);
  let size = 1; while (size < seededBots.length) size *= 2;
  let round = [];
  for (let i = 0; i < size / 2; i++) {
    round.push({ a: seededBots[i] || null, b: seededBots[size - 1 - i] || null });
  }
  const rounds = [];
  let tieIndex = 0;
  while (round.length >= 1) {
    const played = round.map((tie) => {
      if (!tie.a || !tie.b) return { ...tie, winner: tie.a || tie.b, scoreA: 0, scoreB: 0, bye: true };
      let scoreA = 0, scoreB = 0;
      for (let k = 0; k < 3; k++) {
        const log = runDuel(seedBase + tieIndex * 10 + k, tie.a, tie.b);
        scoreA += log.totals.X; scoreB += log.totals.Y;
      }
      tieIndex++;
      return { ...tie, scoreA, scoreB, winner: scoreA >= scoreB ? tie.a : tie.b, bye: false };
    });
    rounds.push(played);
    if (played.length === 1) break;
    const next = [];
    for (let i = 0; i < played.length; i += 2) next.push({ a: played[i].winner, b: played[i + 1].winner });
    round = next;
  }
  return { rounds, champion: rounds.at(-1)[0].winner, seeding: seededBots };
}

// Key moments of a duel: biggest score swings and the turning point where
// the eventual winner took the lead for good.
export function keyMoments(steps, winner) {
  const moments = [];
  let prevDiff = 0, lastLeadChange = -1;
  steps.forEach((s, i) => {
    const diff = s.scoreX - s.scoreY;
    if (Math.sign(diff) !== 0 && Math.sign(diff) !== Math.sign(prevDiff) && prevDiff !== 0) lastLeadChange = i;
    if (diff !== 0) prevDiff = diff;
  });
  const swings = steps.map((s, i) => ({
    i, swing: Math.abs((s.scoreX - s.scoreY) - (i ? steps[i - 1].scoreX - steps[i - 1].scoreY : 0)),
  })).sort((a, b) => b.swing - a.swing).slice(0, 3);
  for (const s of swings) if (s.swing >= 6) moments.push({ index: s.i, label: `Big swing ±${s.swing}` });
  if (lastLeadChange >= 0 && winner !== 'draw') moments.push({ index: lastLeadChange, label: 'Lead taken for good' });
  return moments.sort((a, b) => a.index - b.index);
}
