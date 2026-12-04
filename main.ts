// Undervisited Radar — rank the next Roblox breakout.
//
// Model: a log-gain forecaster fitted by least squares on the 12 public
// practice snapshots (outcomes known). For every eligible game (< 25,000
// visits) we predict log(gain over the next 30 days) from its 14-day
// trajectory, retention signals and the platform drift of the week, then
// rank by predicted log-gain minus log(visits still needed to reach
// 100,000). Picks adapt to the week kind, read off the platform drift of
// the established games (>= 25,000 visits, visible but never pickable):
//   drift < -7%   -> a no-breakout week: answer [] (the only passing answer)
//   drift > 20%   -> viral week: 10 picks, launches included
//   drift > 2%    -> normal week: 5 picks, launches excluded
//   otherwise     -> quiet week: 2 picks, launches excluded
// Games released <= 3 days ago are excluded outside viral weeks: with one
// or two days of history their growth estimate is noise, and in quiet /
// normal practice weeks they almost never break out, while in viral weeks
// they often do.
//
// Everything is deterministic: plain arithmetic, no randomness, no clock,
// no network. Runs in well under 0.5 s on a 340-game snapshot.

import * as fs from "node:fs";
import * as path from "node:path";

// Fitted weights (intercept first) for the 14 features below, from an
// ordinary-least-squares fit of log(30-day gain + 100) on the 12 practice
// snapshots. Features, in order:
//   logL, lsShrunk, ls7, fav, sess, logDays, logTrend, logSpike, drift,
//   lastDay, young, youngDrift, lsDrift, nNz
const W = [
  3.834432, -0.100672, 6.648989, -3.212039, 2.059438, 0.007069, -0.126359,
  -0.250443, -0.676772, 0.214149, 0.970709, 0.154279, 0.243798, 5.5911,
  0.057781,
];

interface Game {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

// Log-slope of log(daily + 1) against day index over the given points.
function logSlope(points: [number, number][]): number {
  if (points.length < 2) return 0;
  const mx = mean(points.map((p) => p[0]));
  const my = mean(points.map((p) => p[1]));
  let sxx = 0;
  let sxy = 0;
  for (const [x, y] of points) {
    sxx += (x - mx) * (x - mx);
    sxy += (x - mx) * (y - my);
  }
  return sxx === 0 ? 0 : sxy / sxx;
}

function features(g: Game, drift: number): number[] {
  const d = g.daily_visits;
  const nzIdx: number[] = [];
  for (let i = 0; i < d.length; i++) if (d[i] > 0) nzIdx.push(i);
  const nz = nzIdx.map((i) => d[i]);
  const tail = nz.slice(-3);
  const level = median(tail);
  const pts: [number, number][] = nzIdx.map((i) => [i, Math.log(d[i] + 1)]);
  const ls = logSlope(pts);
  const ls7 = logSlope(pts.slice(-7));
  const prev = nz.slice(-6, -3);
  const trend = prev.length > 0 ? median(tail) / Math.max(1, median(prev)) : 1;
  const spike = nz.length > 0 ? Math.max(...nz) / Math.max(1, level) : 1;
  const young = g.days_since_release <= 3 ? 1 : 0;
  const lsShrunk = ls * (nz.length / (nz.length + 2));
  return [
    Math.log(level + 1),
    clamp(lsShrunk, -0.1, 0.4),
    clamp(ls7, -0.1, 0.4),
    g.favorites / Math.max(1, g.visits),
    g.avg_session_min,
    Math.log(Math.max(1, g.days_since_release)),
    Math.log(clamp(trend, 0.05, 20)),
    Math.log(Math.max(1, spike)),
    drift,
    Math.log(d[d.length - 1] + 1),
    young,
    young * drift,
    ls * drift,
    nz.length,
  ];
}

function main(): void {
  const inDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const files = fs.readdirSync(inDir).filter((f) => f.endsWith(".in"));
  if (files.length === 0) return;
  files.sort();
  const inFile = files[0];
  const id = inFile.slice(0, -3);
  const snap = JSON.parse(
    fs.readFileSync(path.join(inDir, inFile), "utf8"),
  ) as { games: Game[] };
  const games = snap.games ?? [];

  // Platform drift from the established games (never pickable).
  const est = games.filter((g) => g.visits >= 25000);
  let drift = 0;
  if (est.length > 0) {
    const first = mean(
      est.map((g) => mean(g.daily_visits.slice(0, 3))),
    );
    const last = mean(
      est.map((g) => mean(g.daily_visits.slice(-3))),
    );
    drift = (last - first) / Math.max(1, first);
  }

  let ranked: string[] = [];
  if (drift >= -0.07) {
    const viral = drift > 0.2;
    const nPick = viral ? 10 : drift > 0.02 ? 5 : 2;
    const scored: { id: string; s: number; days: number }[] = [];
    for (const g of games) {
      if (g.visits >= 25000) continue;
      const f = features(g, drift);
      let mu = W[0];
      for (let i = 0; i < f.length; i++) mu += W[i + 1] * f[i];
      const need = Math.max(1, 100000 - g.visits);
      scored.push({ id: g.id, s: mu - Math.log(need), days: g.days_since_release });
    }
    scored.sort((a, b) => {
      if (b.s !== a.s) return b.s - a.s;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    const pool = viral ? scored : scored.filter((r) => r.days > 3);
    ranked = pool.slice(0, nPick).map((r) => r.id);
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, id + ".out"),
    JSON.stringify({ ranked }) + "\n",
    "utf8",
  );
}

main();
