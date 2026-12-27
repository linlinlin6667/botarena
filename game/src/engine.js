// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel = 30 orders played twice with seats swapped. Each bot starts each
// playing with 24 capacity. Cost is 3 points per capacity unit; a valid bid
// is an integer above cost, at most the ceiling, with capacity to spare.
// Lowest valid bid wins; seat A has fixed priority on equal bids.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// mulberry32: tiny seeded PRNG, identical in every browser and Node.
export function rngFromSeed(seed) {
  let a = hashSeed(seed) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(seed) {
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// The order sequence for a seed: 30 orders, size 1..5, ceiling 8..28.
export function ordersForSeed(seed) {
  const rnd = rngFromSeed(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rnd() * 5);
    const ceiling = 8 + Math.floor(rnd() * 21);
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacityLeft >= order.size;
}

// Why an order ended the way it did, in one sentence for the replay screen.
export function explainOrder(row) {
  const { order, bidA, bidB, winner } = row;
  if (winner === null) {
    return `No valid bid: cost is ${order.cost}, ceiling is ${order.ceiling}, so a winning bid had to be ${order.cost + 1}..${order.ceiling} with ${order.size} capacity free.`;
  }
  const winBid = winner === 'A' ? bidA : bidB;
  const loseBid = winner === 'A' ? bidB : bidA;
  if (loseBid === null || loseBid === undefined) return `Seat ${winner} bid ${winBid} and the other bot passed, so seat ${winner} takes it.`;
  if (winBid === loseBid) return `Equal bids at ${winBid}: fixed seat priority gives the order to seat A.`;
  return `Seat ${winner} bid ${winBid}, undercutting ${loseBid}, so seat ${winner} wins and earns ${winBid - order.cost}.`;
}

// One playing of the sequence. seatA/seatB are bot objects {id, name, bid(state)}.
export function playHalf(orders, seatA, seatB, seed, half) {
  const state = {
    A: { capacity: START_CAPACITY, score: 0 },
    B: { capacity: START_CAPACITY, score: 0 },
  };
  const rows = [];
  for (const order of orders) {
    const view = (seat) => ({
      seed, half, orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
      size: order.size, ceiling: order.ceiling, cost: order.cost,
      capacityLeft: state[seat].capacity,
      opponentCapacityLeft: state[seat === 'A' ? 'B' : 'A'].capacity,
      score: state[seat].score,
      opponentScore: state[seat === 'A' ? 'B' : 'A'].score,
      seat,
    });
    const rawA = seatA.bid(view('A'));
    const rawB = seatB.bid(view('B'));
    const bidA = isValidBid(rawA, order, state.A.capacity) ? rawA : null;
    const bidB = isValidBid(rawB, order, state.B.capacity) ? rawB : null;
    let winner = null;
    if (bidA !== null && bidB !== null) winner = bidA <= bidB ? 'A' : 'B'; // seat A priority on ties
    else if (bidA !== null) winner = 'A';
    else if (bidB !== null) winner = 'B';
    if (winner) {
      const bid = winner === 'A' ? bidA : bidB;
      state[winner].capacity -= order.size;
      state[winner].score += bid - order.cost;
    }
    const row = {
      half, index: order.index, order, bidA, bidB, winner,
      capacityA: state.A.capacity, capacityB: state.B.capacity,
      scoreA: state.A.score, scoreB: state.B.score,
    };
    row.why = explainOrder(row);
    rows.push(row);
  }
  return { rows, scoreA: state.A.score, scoreB: state.B.score };
}

// Full duel: same orders twice, seats swapped in the second playing.
// botX always sits in seat A first; totals follow the bots, not the seats.
export function runDuel(seed, botX, botY) {
  const orders = ordersForSeed(seed);
  const first = playHalf(orders, botX, botY, seed, 1);
  const second = playHalf(orders, botY, botX, seed, 2);
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  const log = {
    game: 'BotArena', version: 1, seed: String(seed),
    bots: { X: botX.id, Y: botY.id },
    orders, halves: [first.rows, second.rows],
    totals: { X: totalX, Y: totalY },
    winner: totalX === totalY ? 'draw' : totalX > totalY ? 'X' : 'Y',
  };
  log.hash = logHash(log);
  return log;
}

// Short stable hash of the duel log (FNV-1a over its canonical JSON).
export function logHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 2166136261, h2 = 42424242;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 1597334677);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
}

export function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLog(text) {
  const log = JSON.parse(text);
  if (log.game !== 'BotArena' || !Array.isArray(log.halves) || !log.totals) {
    throw new Error('Not a BotArena duel log');
  }
  if (logHash(log) !== log.hash) throw new Error('Log hash mismatch: this log was altered');
  return log;
}
