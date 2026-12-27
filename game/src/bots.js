// BotArena roster: twelve deterministic bidding personalities.
// A bot is {id, name, icon, color, archetype, style, counters, bid(state)}.
// state is the visible state (see engine.js view); bid returns an integer
// bid or null to pass. No Math.random anywhere: every "random" or "read"
// derives from hashSeed(seed, half, order, seat), so replays always match.
import { hashSeed } from './engine.js';

const clampBid = (bid, s) => {
  if (s.capacityLeft < s.size) return null;
  const b = Math.round(bid);
  if (b <= s.cost || b > s.ceiling) return null;
  return b;
};
const headroom = (s) => s.ceiling - s.cost;
const pressure = (s) => (s.ordersLeft > 0 ? s.capacityLeft / s.ordersLeft : 0);
const seeded = (s, salt) => hashSeed(`${salt}:${s.seed}:${s.half}:${s.orderIndex}:${s.seat}`);

export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', icon: '⚡', color: '#38e1c6', archetype: 'Volume rusher',
    style: 'Snaps up small orders at cost+1, charges more for big ones',
    counters: 'Starves margin bots; loses to patient snipers late',
    bid: (s) => clampBid(s.cost + (s.size <= 2 ? 1 : s.size === 3 ? 3 : 5), s),
  },
  {
    id: 'marge', name: 'Marge', icon: '💎', color: '#ffd166', archetype: 'Margin aristocrat',
    style: 'Bids near the ceiling; few wins, fat profit each',
    counters: 'Feasts when rivals pass; starved by Sprint',
    bid: (s) => clampBid(s.ceiling - 1, s),
  },
  {
    id: 'taktik', name: 'Taktik', icon: '♟️', color: '#7aa2ff', archetype: 'Adaptive planner',
    style: 'Margin follows capacity pressure and order size',
    counters: 'No hard counter; out-plans one-note bots',
    bid: (s) => {
      const p = pressure(s);
      const margin = p > 1.2 ? 1 : p > 0.7 ? 3 : 6;
      if (s.size >= 4 && p < 0.6) return null;
      return clampBid(s.cost + margin, s);
    },
  },
  {
    id: 'zufall-fix', name: 'Zufall-fix', icon: '🎲', color: '#c792ff', archetype: 'Seeded chaos',
    style: 'Pseudo-random bids derived from the seed — replayable',
    counters: 'Unreadable; variance beats fixed patterns',
    bid: (s) => {
      const h = seeded(s, 'zufall');
      if (h % 7 === 0) return null;
      const span = headroom(s);
      if (span < 1) return null;
      return clampBid(s.cost + 1 + (h % span), s);
    },
  },
  {
    id: 'value', name: 'Value', icon: '🧮', color: '#8be26b', archetype: 'Headroom hunter',
    style: 'Only takes orders with real headroom, bids a third in',
    counters: 'Punishes overbidders; idle in thin markets',
    bid: (s) => {
      if (headroom(s) < 5) return null;
      return clampBid(s.cost + Math.ceil(headroom(s) / 3), s);
    },
  },
  {
    id: 'sniper', name: 'Sniper', icon: '🎯', color: '#ff7a9e', archetype: 'Late striker',
    style: 'Waits out the early rush, strikes late orders cheap',
    counters: 'Owns the endgame vs capacity-drained rushers',
    bid: (s) => {
      if (s.ordersLeft > 10 && s.size > 2) return null;
      return clampBid(s.cost + 2, s);
    },
  },
  {
    id: 'mirror', name: 'Mirror', icon: '🪞', color: '#9be7ff', archetype: 'Score mirror',
    style: 'Bids to stay one point ahead of the rival score pace',
    counters: 'Shadows leaders; vulnerable to sudden margin jumps',
    bid: (s) => {
      const behind = s.opponentScore - s.score;
      const margin = behind > 12 ? 1 : behind > 0 ? 2 : behind < -12 ? 6 : 4;
      if (headroom(s) < margin) return null;
      return clampBid(s.cost + margin, s);
    },
  },
  {
    id: 'oracle', name: 'Oracle', icon: '🔮', color: '#ffb86b', archetype: 'Order reader',
    style: 'Reads size/ceiling shape: cheap on small, rich on rare big',
    counters: 'Exploits predictable ceilings; chaos blurs its read',
    bid: (s) => {
      const h = headroom(s);
      if (h < 2) return null;
      const frac = s.size >= 4 ? 0.55 : s.size === 3 ? 0.35 : 0.18;
      return clampBid(s.cost + Math.max(1, Math.round(h * frac)), s);
    },
  },
  {
    id: 'banker', name: 'Banker', icon: '🏦', color: '#f2e57a', archetype: 'Capacity banker',
    style: 'Guards capacity like capital; spends only at a yield',
    counters: 'Never goes broke; concedes cheap volume to Sprint',
    bid: (s) => {
      const p = pressure(s);
      const yieldNeeded = p > 1.4 ? 2 : p > 0.9 ? 4 : 7;
      if (headroom(s) < yieldNeeded) return null;
      if (s.size >= 5 && p < 1) return null;
      return clampBid(s.cost + yieldNeeded, s);
    },
  },
  {
    id: 'blitz', name: 'Blitz', icon: '🌩️', color: '#ff9e5e', archetype: 'Opening storm',
    style: 'All-in aggression for 15 orders, then coasts',
    counters: 'Terrifying start; Sniper eats its empty endgame',
    bid: (s) => {
      if (s.orderIndex < 15) return clampBid(s.cost + (s.size <= 3 ? 2 : 4), s);
      if (headroom(s) < 5) return null;
      return clampBid(s.cost + Math.ceil(headroom(s) / 3), s);
    },
  },
  {
    id: 'ghost', name: 'Ghost', icon: '👻', color: '#cfd6ff', archetype: 'Selective phantom',
    style: 'Passes most orders; materialises only for mispriced ones',
    counters: 'Invisible until it is not; volume bots outscore it',
    bid: (s) => {
      const h = seeded(s, 'ghost');
      const mispriced = headroom(s) >= 8 || (s.size <= 2 && headroom(s) >= 4);
      if (!mispriced && h % 4 !== 0) return null;
      return clampBid(s.cost + 3, s);
    },
  },
  {
    id: 'champion', name: 'Champion', icon: '👑', color: '#ffe45e', archetype: 'Endgame closer',
    style: 'Balanced early, ruthless when orders run out',
    counters: 'Closes tight duels; Mirror can shadow it home',
    bid: (s) => {
      const p = pressure(s);
      if (s.ordersLeft <= 6) return clampBid(s.cost + 1, s);
      const margin = p > 1.1 ? 2 : p > 0.65 ? 4 : 6;
      if (s.size >= 4 && p < 0.55) return null;
      return clampBid(s.cost + margin, s);
    },
  },
];

export const botById = (id) => BOTS.find((b) => b.id === id) || BOTS[0];

// A versioned variant of a bot for the comparison screen: same brain, one
// knob turned (margin delta), so X vs Y diffs are readable order by order.
export function botVariant(base, marginDelta, label) {
  return {
    ...base,
    id: `${base.id}${marginDelta >= 0 ? '+' : ''}${marginDelta}`,
    name: label || `${base.name} ${marginDelta >= 0 ? '+' : ''}${marginDelta}`,
    style: `${base.style} (margin ${marginDelta >= 0 ? '+' : ''}${marginDelta})`,
    bid: (s) => {
      const b = base.bid(s);
      return b === null ? null : clampBid(b + marginDelta, s);
    },
  };
}
