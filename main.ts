// Undervisited Radar — rank the next Roblox breakout.
//
// Approach (fitted + validated on the 12 public practice snapshots):
// for each eligible game (visits < 25,000) project its visits 30 days out
// from its own recent trajectory, then rank by projected total visits.
//   - level: geometric mean of the median of the last 3 daily visits and
//     the level implied by the 14-day log-trend (a one-day spike inflates
//     the median but not the trend, so the mix discounts spikes);
//   - sustained rate: mean of the 14-day and 7-day log-slopes, capped at
//     +12%/day and floored at -5%/day (explosive young launches do not
//     sustain their snapshot slope);
//   - gap discount: when the 7-day slope far exceeds the 14-day slope the
//     recent level is a fading spike — shrink the level;
//   - spike discount: a single huge day vs the 14-day mean shrinks level;
//   - young-game shrink: very young games' slopes are noisy — shrink the
//     projected gain for small days_since_release;
//   - 30-day gain = level * ((1+rate)^30 - 1) / rate.
// Platform drift (median half-vs-half change of established games'
// daily visits, visits >= 25,000) sets the pick count adaptively:
// drift < -10% -> [] (a no-breakout week: only an empty list scores),
// drift > 20% -> 10 picks (viral), > 2% -> 5 picks, else 2 picks.
// Games launched <= 3 days ago are excluded outside a viral week.
// No wall-clock, no randomness, no network: two runs are byte-identical.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

type Game = {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
};

function median(a: number[]): number {
  const s = [...a].sort((x, y) => x - y);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

// OLS slope + intercept of y on x.
function linreg(xs: number[], ys: number[]): { a: number; b: number } {
  const n = xs.length;
  const mx = xs.reduce((p, c) => p + c, 0) / n;
  const my = ys.reduce((p, c) => p + c, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) * (xs[i] - mx);
  }
  const b = den === 0 ? 0 : num / den;
  return { a: my - b * mx, b };
}

function geomSum(rate: number, days: number): number {
  if (Math.abs(rate) < 1e-9) return days;
  return (Math.pow(1 + rate, days) - 1) / rate;
}

function main(): void {
  const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const files = readdirSync(inDir).filter((f) => f.endsWith('.in'));
  if (files.length === 0) process.exit(1);
  const inFile = files.sort()[0];
  const id = inFile.slice(0, -3);
  const snap = JSON.parse(readFileSync(join(inDir, inFile), 'utf8'));
  const games: Game[] = Array.isArray(snap.games) ? snap.games : [];

  // Platform drift from established games (not pickable, but visible).
  const est = games.filter(
    (g) => g.visits >= 25000 && Array.isArray(g.daily_visits) && g.daily_visits.length >= 4,
  );
  let drift = 0;
  if (est.length > 0) {
    const rs = est.map((g) => {
      const d = g.daily_visits;
      const h = Math.floor(d.length / 2);
      const first = d.slice(0, h).reduce((p, c) => p + c, 0);
      const second = d.slice(h).reduce((p, c) => p + c, 0);
      return first > 0 ? second / first - 1 : 0;
    });
    drift = median(rs);
  }

  const nPick = drift < -0.1 ? 0 : drift > 0.2 ? 10 : drift > 0.02 ? 5 : 2;
  const viral = drift > 0.2;

  const scored: { id: string; total: number }[] = [];
  for (const g of games) {
    if (typeof g.id !== 'string' || !(g.visits < 25000)) continue;
    if (g.days_since_release <= 3 && !viral) continue;
    const d = Array.isArray(g.daily_visits) ? g.daily_visits : [];
    if (d.length === 0) continue;
    const m = Math.min(Math.max(1, g.days_since_release | 0), d.length);
    const act = d.slice(d.length - m);
    const med3 = median(act.slice(-3));
    const lg = act.map((v) => Math.log(v + 1));
    const idx = act.map((_, i) => i);
    const r14 = linreg(idx, lg);
    const tail = Math.min(7, act.length);
    const r7 = linreg(idx.slice(-tail), lg.slice(-tail));
    const trend = Math.exp(r14.a + r14.b * (act.length - 1));
    const mean = act.reduce((p, c) => p + c, 0) / act.length;
    const mx = Math.max(...act);
    const spike = Math.log(mx / (mean + 1) + 1e-9);

    const rate = Math.max(-0.05, Math.min(0.12, (r14.b + r7.b) / 2));
    let level = Math.exp(
      0.5 * Math.log(Math.max(1, med3)) + 0.5 * Math.log(Math.max(1, trend)),
    );
    level *= Math.exp(-3 * Math.max(0, r7.b - r14.b));
    level *= Math.exp(-0.5 * Math.max(0, spike - 0.7));
    let gain = level * geomSum(rate, 30);
    gain *= 1 - 0.5 * Math.exp(-Math.max(1, g.days_since_release) / 7);
    scored.push({ id: g.id, total: g.visits + gain });
  }

  scored.sort((a, b) => b.total - a.total || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ranked = scored.slice(0, nPick).map((s) => s.id);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, id + '.out'), JSON.stringify({ ranked }) + '\n', 'utf8');
}

main();
