# Undervisited Radar

[![make.fun · u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/anisakansa/undervisited-radar/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/anisakansa/undervisited-radar/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

A breakout forecaster for the make.fun bounty **Undervisited Radar: Rank the Next Roblox Breakout**. It reads one snapshot JSON (`$MAKEFUN_INPUT_DIR/<id>.in`) and writes a ranked shortlist of at most 10 eligible games (`< 25,000` visits) most likely to pass 100,000 visits within the next 30 days (`$MAKEFUN_OUTPUT_DIR/<id>.out`).

## How it works

1. **Log-gain model.** For every eligible game, an ordinary-least-squares model fitted on the 12 public practice snapshots predicts `log(30-day gain + 100)` from its 14-day trajectory: recent level (median of the last 3 non-zero days), log-slope of daily visits (whole window and last 7 days, shrunk by how many days of history exist), recent trend, one-day-spike discount, favorites ratio, average session length, age, and the platform drift. Games are ranked by predicted log-gain minus `log(100,000 − visits)`, i.e. how far the forecast clears the breakout bar.
2. **Week-kind detection.** The platform drift — the change in daily visits of the established games (≥ 25,000 visits, visible but never pickable) — tells the week apart: viral weeks drift up sharply, quiet weeks drift down, and no-breakout weeks drift down hardest (below −7% in all three practice cases, while quiet weeks stay above −2%).
3. **Adaptive picks.** Viral weeks get 10 picks (launches included — brand-new games break out often when the platform surges); normal weeks 5 picks and quiet weeks 2 picks, with games released ≤ 3 days ago excluded (one or two days of history make the growth estimate pure noise, and they almost never break out outside viral weeks); a suspected no-breakout week answers with an empty list — the only answer that passes those tests.

Everything is deterministic (plain arithmetic, no randomness, no clock, no network) and runs in well under 0.5 s per snapshot.

## Files

- `main.ts` — the whole program (Node.js 22, no dependencies).
- `LICENSE` — MIT.

## Local validation

Dev scores on the 13 public examples (provisional — the final re-judges from zero on hidden snapshots): see the build report. Run the program on one case with:

```sh
MAKEFUN_INPUT_DIR=<dir with <id>.in> MAKEFUN_OUTPUT_DIR=<dir> node main.ts
```
