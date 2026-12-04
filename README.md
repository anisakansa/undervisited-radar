[![make.fun · u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/anisakansa/undervisited-radar/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/anisakansa/undervisited-radar/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

# Undervisited Radar — Rank the Next Roblox Breakout

A [make.fun](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4) bounty entry ($500, free).

Given a snapshot of 240–340 Roblox games (each with 14 days of daily visits),
predict which undervisited games (visits < 25,000) will break out to
100,000+ visits within 30 days, and rank up to 10 of them by confidence.

## How it works

For every eligible game the program projects its 30-day gain:

- **Level** — geometric mean of the median of the last 3 days and the
  log-trend level over 14 days (robust to one-day spikes and noisy last days).
- **Rate** — average of the 14-day and 7-day log slopes, capped at +12%/day
  and floored at −5%/day.
- **Discounts** — a 7-day slope far above the 14-day slope (fading spike),
  a single huge day outside the last 3 days, and young games with short
  history are all shrunk.
- **Gain** — `level * ((1 + rate)^30 − 1) / rate`, the 30-day geometric sum.

The number of picks adapts to the platform regime, read from the median
half-vs-half change of established (≥ 25,000 visits) games: drift < −10%
→ no picks (a no-breakout week is only won with an empty list), drift
> 20% → 10 picks (viral week), drift > 2% → 5 picks, otherwise 2 picks.
Launches ≤ 3 days old are excluded outside a viral week.

## Run

```sh
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output \
  node main.ts   # compiled by the harness; reads <id>.in, writes <id>.out
```

Offline, deterministic (two runs produce byte-identical output), well under
the 2 s / 1 CPU / 1024 MB limits.

## License

MIT — see [LICENSE](LICENSE).
