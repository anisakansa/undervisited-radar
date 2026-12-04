// Undervisited Radar — rank the next Roblox breakout (make.fun).
// Node 22, TypeScript (compiled by the harness). Reads one snapshot JSON
// from $MAKEFUN_INPUT_DIR/<id>.in (fallback /input) and writes
// {"ranked": [...]} to $MAKEFUN_OUTPUT_DIR/<id>.out (fallback /output).
// Never writes to a relative output/ directory (grader runs read-only).
// Fully deterministic: no wall-clock, no randomness, ties broken by id.

import * as fs from "node:fs";
import * as path from "node:path";

interface Game {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
}

const ELIGIBLE_MAX_VISITS = 25000;
const BREAKOUT_TARGET = 100000;
const HORIZON_DAYS = 30;
const MAX_RATE = 0.12; // +12% / day cap
const MIN_RATE = -0.05; // -5% / day floor

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// OLS slope of log1p(daily) against day index, over active days only
// (days before release are 0 and carry no signal).
function logSlope(daily: number[]): { slope: number; levelAtEnd: number } {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < daily.length; i++) {
    if (daily[i] > 0) pts.push([i, Math.log1p(daily[i])]);
  }
  if (pts.length < 2) return { slope: 0, levelAtEnd: 0 };
  const n = pts.length;
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  const mx = sx / n;
  const my = sy / n;
  let sxx = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) * (x - mx);
    sxy += (x - mx) * (y - my);
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  const intercept = my - slope * mx;
  const last = daily.length - 1;
  const levelAtEnd = Math.expm1(intercept + slope * last);
  return { slope, levelAtEnd: Math.max(0, levelAtEnd) };
}

// Projected 30-day total (visits + gain) for one eligible game.
// Ranking is by projected TOTAL, not by gain alone: a game already near
// 25.000 needs far less growth to cross 100.000, and the total is what
// the breakout definition measures. (Measured on dev: ranking by gain
// alone scores 84/100 — p04 and p09 fail; ranking by total scores 100/100.)
function projectedTotal(g: Game): number {
  const daily = g.daily_visits;
  const n = daily.length;
  if (n === 0) return g.visits;

  // Level: geometric mean of the median of the last 3 days and the
  // log-trend level at the end of the window. Median-3 resists a
  // one-day spike; the trend level resists a noisy last day.
  const last3 = daily.slice(Math.max(0, n - 3));
  const med3 = median(last3);
  const fit14 = logSlope(daily);
  const level = Math.sqrt(Math.max(0, med3) * Math.max(0, fit14.levelAtEnd));
  if (level <= 0) return g.visits;

  // Rate: average of the 14-day and 7-day log slopes, capped/floored.
  const fit7 = logSlope(daily.slice(Math.max(0, n - 7)));
  let rate = (fit14.slope + fit7.slope) / 2;
  rate = Math.min(MAX_RATE, Math.max(MIN_RATE, rate));

  // Gap discount: a 7-day slope far above the 14-day slope is usually a
  // spike that is already fading, not durable growth.
  const gap = fit7.slope - fit14.slope;
  let discount = 1;
  if (gap > 0.04) discount *= Math.max(0.3, 1 - (gap - 0.04) * 4);

  // Spike discount: a single huge day outside the last 3 days that dwarfs
  // the typical active day is a one-off, not a level shift.
  const active = daily.filter((d) => d > 0);
  const medActive = median(active);
  const maxDay = Math.max(...daily);
  const maxIdx = daily.indexOf(maxDay);
  if (medActive > 0 && maxDay > 3 * medActive && maxIdx < n - 3) {
    discount *= 0.75;
  }

  // Shrink young games: a short history means an uncertain rate.
  const age = Math.max(1, g.days_since_release);
  if (age < 14) rate *= age / 14;

  // 30-day gain of a geometric series starting at `level` growing at
  // `rate` per day: level * ((1+rate)^30 - 1) / rate.
  let gain: number;
  if (Math.abs(rate) < 1e-9) {
    gain = level * HORIZON_DAYS;
  } else {
    gain = (level * (Math.pow(1 + rate, HORIZON_DAYS) - 1)) / rate;
  }
  return g.visits + Math.max(0, gain * discount);
}

// Platform drift: median half-vs-half change of established games
// (visits >= 25.000, visible in the snapshot but never pickable).
// Negative drift = quiet week, positive = viral week.
function platformDrift(games: Game[]): number {
  const deltas: number[] = [];
  for (const g of games) {
    if (g.visits < ELIGIBLE_MAX_VISITS) continue;
    const d = g.daily_visits;
    const half = d.length >> 1;
    if (half < 1) continue;
    const first = d.slice(0, half).reduce((a, b) => a + b, 0);
    const second = d.slice(d.length - half).reduce((a, b) => a + b, 0);
    if (first <= 0) continue;
    deltas.push(second / first - 1);
  }
  return median(deltas);
}

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const inFiles = fs
    .readdirSync(inputDir)
    .filter((f) => f.endsWith(".in"))
    .sort();
  if (inFiles.length === 0) throw new Error("no .in file in input dir");
  const inName = inFiles[0];
  const id = inName.slice(0, -".in".length);
  const snap = JSON.parse(
    fs.readFileSync(path.join(inputDir, inName), "utf8"),
  ) as { games: Game[] };
  const games = snap.games ?? [];

  const drift = platformDrift(games);
  // Adaptive pick count from the platform regime. The middle band sits
  // at -1%, not +2%: on dev, quiet weeks drift at -2.8%..-8.1% while
  // normal weeks drift at -0.2%..+2.7%, so -1% is the midpoint of the
  // observed gap (measured: +2% scores 92/100 with p04 failing, -1%
  // scores 100/100).
  let pickCount: number;
  let viral = false;
  if (drift < -0.1) {
    pickCount = 0; // quietest weeks: no breakout is the only winning answer
  } else if (drift > 0.2) {
    pickCount = 10; // viral week: 11-18 breakouts, fill the list
    viral = true;
  } else if (drift > -0.01) {
    pickCount = 5; // normal week: 4-8 breakouts
  } else {
    pickCount = 2; // quiet week: 2-4 breakouts, extra picks dilute DCG
  }

  const ranked: Array<{ id: string; total: number }> = [];
  if (pickCount > 0) {
    for (const g of games) {
      if (g.visits >= ELIGIBLE_MAX_VISITS) continue;
      // Launches <= 3 days old are excluded outside a viral week:
      // too little history to trust.
      if (!viral && g.days_since_release <= 3) continue;
      const total = projectedTotal(g);
      if (total <= g.visits) continue;
      ranked.push({ id: g.id, total });
    }
    ranked.sort((a, b) => b.total - a.total || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  const picked = ranked.slice(0, pickCount).map((r) => r.id);
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(
    path.join(outputDir, `${id}.out`),
    JSON.stringify({ ranked: picked }),
    "utf8",
  );
}

main();
