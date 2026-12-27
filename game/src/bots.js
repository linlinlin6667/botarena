// Built-in deterministic bots. A bot is {id, name, style, bid(state)} where
// state is the visible state (see engine.js view) and bid returns an integer
// bid or null to pass. No Math.random anywhere: Zufall-fix derives its
// pseudo-random bid from the seed, order index and seat, so replays match.
import { hashSeed } from './engine.js';

const clampBid = (bid, s) => {
  if (s.capacityLeft < s.size) return null;
  const b = Math.round(bid);
  if (b <= s.cost || b > s.ceiling) return null;
  return b;
};

export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', style: 'Bids cost+1 to win volume',
    bid: (s) => clampBid(s.cost + 1, s),
  },
  {
    id: 'marge', name: 'Marge', style: 'Bids near the ceiling for margin',
    bid: (s) => clampBid(s.ceiling - 1, s),
  },
  {
    id: 'taktik', name: 'Taktik', style: 'Adapts to capacity and orders left',
    bid: (s) => {
      const pressure = s.ordersLeft > 0 ? s.capacityLeft / s.ordersLeft : 0;
      // Plenty of capacity per remaining order: bid low. Scarce: hold margin.
      const margin = pressure > 1.2 ? 1 : pressure > 0.7 ? 3 : 6;
      if (s.size >= 4 && pressure < 0.6) return null; // save room for small orders
      return clampBid(s.cost + margin, s);
    },
  },
  {
    id: 'zufall-fix', name: 'Zufall-fix', style: 'Seeded pseudo-random, replayable',
    bid: (s) => {
      const h = hashSeed(`${s.seed}:${s.half}:${s.orderIndex}:${s.seat}`);
      if (h % 7 === 0) return null;
      const span = s.ceiling - s.cost;
      if (span < 1) return null;
      return clampBid(s.cost + 1 + (h % span), s);
    },
  },
  {
    id: 'value', name: 'Value', style: 'Only takes orders with real headroom',
    bid: (s) => {
      if (s.ceiling - s.cost < 5) return null;
      return clampBid(s.cost + Math.ceil((s.ceiling - s.cost) / 3), s);
    },
  },
  {
    id: 'sniper', name: 'Sniper', style: 'Waits, then strikes late orders cheap',
    bid: (s) => {
      if (s.ordersLeft > 10 && s.size > 2) return null;
      return clampBid(s.cost + 2, s);
    },
  },
];

export const botById = (id) => BOTS.find((b) => b.id === id) || BOTS[0];

// A versioned variant of a bot for the comparison screen: same brain, one
// knob turned (margin delta), so X vs Y diffs are readable order by order.
export function botVariant(base, marginDelta, label) {
  return {
    id: `${base.id}${marginDelta >= 0 ? '+' : ''}${marginDelta}`,
    name: label || `${base.name} ${marginDelta >= 0 ? '+' : ''}${marginDelta}`,
    style: `${base.style} (margin ${marginDelta >= 0 ? '+' : ''}${marginDelta})`,
    bid: (s) => {
      const b = base.bid(s);
      return b === null ? null : clampBid(b + marginDelta, s);
    },
  };
}
