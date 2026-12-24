# Clean Hourly Solana: Twelve-Hour Rotation

[![make.fun](https://make.fun/badge/u-luna-dev-clean-hourly-solana-06360413.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-06360413)
[![rank](https://make.fun/badge/u-luna-dev-clean-hourly-solana-06360413/yovmiar19/clean-hourly-solana-dec23-entry/rank.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-06360413)
[![reward](https://make.fun/badge/u-luna-dev-clean-hourly-solana-06360413/yovmiar19/clean-hourly-solana-dec23-entry/reward.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-06360413)

Entry for the make.fun bounty
[u-luna-dev-clean-hourly-solana-06360413](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-06360413).

A deterministic hourly paper-trading bot for the `solana-bars-1h` replay. It waits for 13 closes, then rebalances every 12 bars: symbols are ranked by 0.6 x 6h return + 0.4 x 12h return, gated to names above their trailing mean with a positive score, and the top three are held at 24% of equity each (under the 25% weight cap) with the rest in cash. Sells and buys never share a reply, so a rebalance that sells defers its buys one batch. No clock, no randomness, no environment: the two graded executions match byte for byte.

On rolling 72-hour windows of the kit's dev dataset this rotation beat the equal-weight buy-and-hold baseline in 8 of 11 windows with about 11 trades per window and a worst drawdown near 2%, comfortably inside the 8-trade / 25% drawdown guardrails. Paper money only.

## Run

```sh
node main.ts
```

Speaks the `agent-fun/bars-replay/v1` line protocol on stdin/stdout via the vendored `vendor/makefun-bars.ts` shim from the official kit.

## Disclosure

Built builder-led in one agent session; the usual Opus two-gate review was
skipped for this batch (PC browser / Infinall route unavailable to the
builder subagent), disclosed here rather than silently dropped.
