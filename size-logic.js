// Mercator Trap — the page's pure logic. No DOM; imported by size-app.js and the test.
//
// shapes.json: countries [{name, code, pop, lat, t, m, w, h, d}], most populous first.
// t is the true area in km², m the area Mercator draws the same outline at (km² at the
// equator's scale), w/h the drawn size and d the SVG path, both in Mercator km, centred.
import { hash, rng, prevDay, nextDay } from './country-logic.js';

export const ROUNDS = 10;
export const FIRST_DAY = '2026-11-03'; // the Mercator Trap's first ten; ?day= goes back no further
export const HONEST = 3;          // rounds a day where the one drawn bigger really is bigger
export const TRUE_GAP = 1.15;     // the truly bigger is at least this much bigger: 1:110m can't flip it
export const TRAP_GAP = 1.3;      // a trap's truly smaller one is drawn at least this much bigger
export const HONEST_MAX = 2.5;    // an honest pair is no walkover
export const HONEST_LAT = 15;     // and its bigger one sits nearer a pole, so "pick the tropical one" loses
export const FRESH_FROM = '2026-12-03'; // from this day no pair comes back within FRESH_DAYS (dayRounds)
export const FRESH_DAYS = 14;
export const COOL_FROM = '2026-12-04'; // from this day a country dealt in the COOL_DAYS before sits out (dayRounds)
export const COOL_DAYS = 2;

// Every pair worth dealing, each as [bigger, smaller] by true area, split into
// traps (the smaller is drawn bigger) and honest pairs (the bigger is drawn bigger too).
export function pairs(cs) {
  const traps = [], honest = [];
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const [a, b] = cs[i].t >= cs[j].t ? [i, j] : [j, i];
    const tr = cs[a].t / cs[b].t, mr = cs[b].m / cs[a].m;
    if (tr < TRUE_GAP) continue;
    if (mr >= TRAP_GAP) traps.push([a, b]);
    else if (mr < 1 && tr <= HONEST_MAX && Math.abs(cs[a].lat) - Math.abs(cs[b].lat) >= HONEST_LAT) honest.push([a, b]);
  }
  return { traps, honest };
}

// From REF_FROM a pair is dealt only if the published areas (`r`, fetch_areas.py) agree on
// the bigger, by REF_GAP at least, and neither outline is more than REF_OFF off its own
// published area. The outlines are what the game measures, but Natural Earth draws Morocco
// with part of Western Sahara (+33%) and Somalia without Somaliland (-24%): "Ukraine is
// bigger than Somalia" was dealt as honest, and Albania beat the Solomon Islands by 19% on
// outlines that are 0.5% apart in print. A country with no `r` is not dealt.
export const REF_FROM = '2026-12-09';
export const REF_GAP = 1.05;
export const REF_OFF = 0.15;
export const outlineTrue = (c) => Math.abs(c.t / c.r - 1) <= REF_OFF; // no r: NaN, never dealt
const checked = new WeakMap();
export function refPairs(cs, P = pairs(cs)) {
  if (!checked.has(P)) {
    const ok = ([a, b]) => outlineTrue(cs[a]) && outlineTrue(cs[b]) && cs[a].r >= REF_GAP * cs[b].r;
    checked.set(P, { traps: P.traps.filter(ok), honest: P.honest.filter(ok) });
  }
  return checked.get(P);
}

// Lean toward the well-known: a pair's fame is its less famous country's place in the
// population order, and squaring a uniform draw puts the median pick a quarter of the way down.
const byFame = (list) => list.slice().sort((p, q) => Math.max(...p) - Math.max(...q) || p[0] - q[0] || p[1] - q[1]);
const draw = (r, n) => Math.floor(r() * r() * n);

// The day's rounds: {a, b} indexes into countries, in the order shown (either side may be
// the bigger). HONEST of them are honest pairs at seeded places; no country twice in a day.
// `avoid` (a Set of 'bigger>smaller' keys) skips pairs; without it the deal is the one served before FRESH_FROM.
// `cool` (a Set of country indexes) skips pairs holding one, unless 2000 draws find nothing else.
export function roundsFor(cs, seedStr, n = ROUNDS, P = pairs(cs), avoid = null, cool = null) {
  const r = rng(hash('size:' + seedStr));
  const lists = { trap: byFame(P.traps), honest: byFame(P.honest) };
  const slots = Array.from({ length: n }, (_, k) => k);
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [slots[k], slots[j]] = [slots[j], slots[k]]; }
  const honestAt = new Set(slots.slice(0, Math.min(HONEST, n)));
  const used = new Set(), out = [];
  for (let k = 0; k < n; k++) {
    const list = lists[honestAt.has(k) ? 'honest' : 'trap'];
    let pair = null;
    for (let t = 0; t < 4000 && !pair; t++) {
      const p = list[draw(r, list.length)];
      if (p && !used.has(p[0]) && !used.has(p[1]) && !(avoid && avoid.has(p[0] + '>' + p[1]))
        && !(cool && t < 2000 && (cool.has(p[0]) || cool.has(p[1])))) pair = p;
    }
    if (!pair) continue;
    used.add(pair[0]); used.add(pair[1]);
    out.push(r() < 0.5 ? { a: pair[0], b: pair[1] } : { a: pair[1], b: pair[0] });
  }
  return out;
}

// A dated day's ten as served. Before FRESH_FROM it is roundsFor's; from then on a pair dealt
// in the FRESH_DAYS before is skipped, since its reveal already gave the answer away (17.6% of
// a year's rounds repeated a pair from the week before). Each day depends on the days before
// it, so they are dealt forward from FRESH_FROM and kept, per pair set.
const dealt = new WeakMap();
const keyOf = (cs, { a, b }) => (cs[a].t >= cs[b].t ? a + '>' + b : b + '>' + a);
export function dayRounds(cs, day, P = pairs(cs)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < FRESH_FROM) return roundsFor(cs, day, ROUNDS, P);
  if (!dealt.has(P)) dealt.set(P, { last: null, keys: [] });
  const m = dealt.get(P); // keys: one list of pair keys per day, from FRESH_DAYS before FRESH_FROM up to m.last
  if (!m.last) {
    for (let d = FRESH_FROM, k = 0; k < FRESH_DAYS; k++) { d = prevDay(d); m.keys.unshift(roundsFor(cs, d, ROUNDS, P).map((r) => keyOf(cs, r))); }
    m.byDay = new Map();
  }
  for (let d = m.last ? nextDay(m.last) : FRESH_FROM; d <= day && !m.byDay.has(day); d = nextDay(d)) {
    const cool = d < COOL_FROM ? null : new Set(m.keys.slice(-COOL_DAYS).flat().flatMap((k) => k.split('>').map(Number)));
    const R = roundsFor(cs, d, ROUNDS, d < REF_FROM ? P : refPairs(cs, P), new Set(m.keys.slice(-FRESH_DAYS).flat()), cool);
    m.byDay.set(d, R); m.keys.push(R.map((r) => keyOf(cs, r))); m.last = d;
  }
  return m.byDay.get(day) ?? roundsFor(cs, day, ROUNDS, P); // not a calendar day (2026-02-30)
}

// Which side is truly bigger: 0 (left) or 1 (right).
export function biggerIndex(ta, tb) { return ta >= tb ? 0 : 1; }
export function isRight(ta, tb, pick) { return ta === tb || biggerIndex(ta, tb) === pick; }
export const isTrap = (A, B) => (A.t - B.t) * (A.m - B.m) < 0;

const num = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

// Areas to two significant figures: the outline is 1:110m, so a third figure would be noise.
export function fmtArea(km2) {
  const s = Number(km2.toPrecision(2));
  return s >= 1e6 ? `${num(s / 1e6, s >= 1e7 ? 0 : 1)} million km²` : `${num(s)} km²`;
}

// The published total beside the outline's own area, when the outline is more than
// 1/PRINT_OFF (5%) off it: Yemen's outline measures 460,000 km2 and a player who looks it up
// finds 527,968. The round still compares outlines (that is what is drawn); this only says
// where the two figures part. Integers, so the edge is reachable: t and r are whole km2.
export const PRINT_OFF = 20;
export const published = (c) => (c.r && Math.abs(c.t - c.r) * PRINT_OFF > c.r ? `published ${fmtArea(c.r)}` : '');

// The end-screen recap's figure for one country: the outline's area, and the published one in
// brackets where the card printed it. Without it the recap read "Ukraine 570,000 km²" (603,550
// in print) on a screen players copy and screenshot, after the card had said otherwise.
export const recapArea = (c) => (published(c) ? `${fmtArea(c.t)} (${published(c)})` : fmtArea(c.t));

export function times(x) {
  return x >= 1.95 ? `${num(x, x >= 10 ? 0 : 1)} times` : `${num(Math.round((x - 1) * 100))}%`;
}

export const latText = (lat) => `${num(Math.abs(Math.round(lat)))}°${lat >= 0 ? 'N' : 'S'}`;

// The answer, and why the map says otherwise when it does.
export function verdict(A, B) {
  const [big, small] = A.t >= B.t ? [A, B] : [B, A];
  const head = `${big.name} is ${times(big.t / small.t)} bigger: ${fmtArea(big.t)} to ${fmtArea(small.t)}.`;
  if (!isTrap(A, B)) return `${head} The map tells the truth this time.`;
  return `${head} Mercator draws ${small.name} ${times(small.m / big.m)} bigger: at ${latText(small.lat)} it inflates area`
    + ` ${num(small.m / small.t, 1)}×, and at ${latText(big.lat)} only ${num(big.m / big.t, 1)}×.`;
}

// Both outlines at one scale, so that their drawn areas compare. `honest` redraws each at its
// true area (its Mercator shape, scaled by the square root of how much Mercator inflated it).
// Returns the per-country scale, in pixels per Mercator km, that fits both into a box w x h.
export function scales(A, B, w, h, honest) {
  const f = (c) => (honest ? Math.sqrt(c.t / c.m) : 1);
  const fit = Math.min(...[A, B].map((c) => Math.min(w / (c.w * f(c)), h / (c.h * f(c)))));
  return [A, B].map((c) => fit * f(c));
}

// How many of a finished day's picks were right; null if that day's ten is unfinished.
export function dayScore(cs, day, picks, P = pairs(cs)) {
  const R = dayRounds(cs, day, P);
  if (!picks || picks.length < R.length) return null;
  return R.reduce((n, { a, b }, k) => n + (isRight(cs[a].t, cs[b].t, picks[k]) ? 1 : 0), 0);
}

export function shareText(day, marks) {
  const score = marks.filter(Boolean).length;
  return `Mercator Trap ${day}: ${score}/${marks.length}\n${marks.map((m) => (m ? '🟩' : '🟥')).join('')}`;
}
