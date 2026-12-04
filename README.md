# Undervisited Radar: Rank the Next Roblox Breakout

[![make.fun · u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/anisakansa/undervisited-radar/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/anisakansa/undervisited-radar/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

A Node.js 22 program (`main.ts`) that reads one Roblox snapshot and ranks the
undervisited games (under 25,000 visits) most likely to pass 100,000 visits
within the next 30 days.

## How it works

For each eligible game it projects visits 30 days out from its own recent
trajectory, then ranks by projected total visits:

- **Level**: geometric mean of the median of the last 3 daily visits and the
  level implied by the 14-day log-trend — a one-day spike inflates the median
  but not the trend, so the mix discounts spikes.
- **Sustained rate**: mean of the 14-day and 7-day log-slopes, capped at
  +12%/day and floored at −5%/day.
- **Gap discount**: when the 7-day slope far exceeds the 14-day slope the
  recent level is a fading spike, so the level is shrunk.
- **Spike discount**: a single huge day vs the 14-day mean shrinks the level.
- **Young-game shrink**: very young games' slopes are noisy, so the projected
  gain is shrunk for small `days_since_release`.
- **30-day gain** = level × ((1 + rate)^30 − 1) / rate.

**Platform drift** — the median half-vs-half change of established games'
daily visits — sets the pick count adaptively: drift below −10% → empty list
(a no-breakout week: only an empty list scores), above +20% → 10 picks
(viral week), above +2% → 5 picks, otherwise 2 picks. Games launched ≤ 3 days
ago are excluded outside a viral week.

## Validation

Leave-one-case-out over the 12 public practice snapshots: **12/12 pass**
(p01 0.61, p02 1.00, p03 0.47, p04 0.55, p05 0.64, p06 0.57, p07 0.50,
p08 0.56, p09 0.47, p10–p12 1.00) — 96/96 practice points. Deterministic
(two runs byte-identical), no network, no wall-clock, no randomness.

## Run

```sh
MAKEFUN_INPUT_DIR=<dir with <id>.in> MAKEFUN_OUTPUT_DIR=<dir> node main.ts
```

Reads `$MAKEFUN_INPUT_DIR/<id>.in`, writes `$MAKEFUN_OUTPUT_DIR/<id>.out`
as `{"ranked": [...]}` (at most 10 eligible ids, empty list allowed).
