// Clean Hourly Solana (Dec 23): a slow, trend-gated momentum rotation.
//
// The final window is only 72 hourly bars with no warm-up, so the bot
// waits for 13 closes, then rebalances every 12 bars: it ranks the seven
// symbols by 0.6 * 6h return + 0.4 * 12h return, keeps only names that
// are above their trailing mean (up to 24 closes) with a positive score,
// and holds the top three at 24% of equity each (under the 25% weight
// cap). Everything else sits in cash, which is how it aims to beat the
// equal-weight buy-and-hold baseline in a falling tape without giving up
// the upside when three names are genuinely trending.
//
// Sells and buys never share a reply (sell proceeds cannot fund a buy in
// the same reply): a rebalance that sells defers its buys to the next
// batch. Fully deterministic: no clock, no randomness, no environment.

import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const REBALANCE_EVERY = 12;
const MIN_HISTORY = 13;
const TOP_K = 3;
const TARGET_WEIGHT = 0.24;
const MAX_SLIPPAGE_BPS = 300;

const history = new Map<string, number[]>();
let batchesSeen = 0;
let lastRebalanceAt = -REBALANCE_EVERY;
let pendingBuys: { symbol: string; fraction: number }[] = [];

function score(closes: number[]): number | null {
  if (closes.length < MIN_HISTORY) return null;
  const last = closes[closes.length - 1]!;
  // A zero or missing close would poison every return below; sit it out.
  if (!(last > 0) || !(closes[closes.length - 13]! > 0)) return null;
  const ret6 = last / closes[closes.length - 7]! - 1;
  const ret12 = last / closes[closes.length - 13]! - 1;
  const window = closes.slice(-24);
  const mean = window.reduce((a, b) => a + b, 0) / window.length;
  if (last < mean) return null; // trend gate: no catching falling knives
  const value = 0.6 * ret6 + 0.4 * ret12;
  return value > 0 ? value : null;
}

await runBars({
  onBatch(state, batch) {
    batchesSeen += 1;
    for (const bar of batch.bars) {
      const closes = history.get(bar.symbol) ?? [];
      closes.push(Number(bar.c));
      history.set(bar.symbol, closes);
    }
    if (state.warmingUp) return [];

    const orders: OrderInput[] = [];
    const equity = Number(state.equity);
    const minNotional = Number(state.hello.fees.min_notional_quote_units);

    // Deferred buys from a rebalance that had to sell first.
    if (pendingBuys.length > 0) {
      let cash = Number(state.cash);
      for (const buy of pendingBuys) {
        const held = state.positions.get(buy.symbol)?.qty ?? 0n;
        const heldValue = Number(state.value(buy.symbol, held));
        const room = Number(state.weightRoom(buy.symbol));
        const amount = Math.floor(
          Math.min(TARGET_WEIGHT * equity - heldValue, room, cash),
        );
        if (amount >= minNotional && amount > 0.03 * equity) {
          orders.push({
            side: 'buy',
            symbol: buy.symbol,
            notional_quote_units: BigInt(amount),
            max_slippage_bps: MAX_SLIPPAGE_BPS,
          });
          cash -= amount;
        }
      }
      pendingBuys = [];
      return orders;
    }

    const due =
      batchesSeen >= MIN_HISTORY &&
      batchesSeen - lastRebalanceAt >= REBALANCE_EVERY;
    if (!due) return [];
    lastRebalanceAt = batchesSeen;

    const ranked = state.hello.symbols
      .map((s) => ({ symbol: s.symbol, value: score(history.get(s.symbol) ?? []) }))
      .filter((r): r is { symbol: string; value: number } => r.value !== null)
      .sort((a, b) => b.value - a.value || (a.symbol < b.symbol ? -1 : 1))
      .slice(0, TOP_K)
      .map((r) => r.symbol);
    const target = new Set(ranked);

    let sold = false;
    for (const [symbol, position] of state.positions) {
      if (!target.has(symbol) && position.qty > 0n) {
        orders.push({
          side: 'sell',
          symbol,
          qty: position.qty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
        sold = true;
      }
    }

    const wanted = ranked.map((symbol) => ({ symbol, fraction: TARGET_WEIGHT }));
    if (sold) {
      pendingBuys = wanted; // buy next batch, once the proceeds have landed
      return orders;
    }

    let cash = Number(state.cash);
    for (const buy of wanted) {
      const held = state.positions.get(buy.symbol)?.qty ?? 0n;
      const heldValue = Number(state.value(buy.symbol, held));
      const room = Number(state.weightRoom(buy.symbol));
      const amount = Math.floor(
        Math.min(TARGET_WEIGHT * equity - heldValue, room, cash),
      );
      if (amount >= minNotional && amount > 0.03 * equity) {
        orders.push({
          side: 'buy',
          symbol: buy.symbol,
          notional_quote_units: BigInt(amount),
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
        cash -= amount;
      }
    }
    return orders;
  },
});
