// Which Country? — the page's pure logic. No DOM; imported by app.js and the test.
//
// pool.json: countries [[name, code]] most populous first; metrics [{id, ask, what, year}];
// values {metricId: [number | null, one per country]}.

export const ROUNDS = 10;
// How far apart the two countries sit in that metric's ranking, as a share of the
// countries that have it: half the world apart first, a few places apart last.
export const BANDS = [
  [0.5, 1], [0.4, 0.8], [0.3, 0.6], [0.24, 0.48], [0.18, 0.38], [0.12, 0.3], [0.08, 0.22], [0.05, 0.16], [0.03, 0.11], [0.012, 0.07],
];

// FNV-1a: a date string to a 32-bit seed.
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// mulberry32: small, fast, and the same sequence in every browser.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sig = (v, n) => Number(v.toPrecision(n));
const num = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

// The number as the page shows it. Two countries that show the same number are never paired.
export function fmt(id, v) {
  switch (id) {
    case 'life': case 'age': return `${num(v, 1)} years`;
    case 'co2': return `${v >= 10 ? num(v, 1) : v >= 0.1 ? num(sig(v, 2), v >= 1 ? 1 : 2) : num(v, 3)} tonnes`;
    case 'gdp': return `$${num(sig(v, 3))}`;
    case 'pop': return v >= 1e9 ? `${num(v / 1e9, 2)} billion` : `${num(sig(v / 1e6, 3), v >= 1e8 ? 0 : 1)} million`;
    case 'net': case 'urban': return `${num(v)}%`;
    case 'kids': return num(v, 2);
    default: return String(v);
  }
}

// Each metric's values ranked: rank[id][country] is 0 for the lowest, null if missing.
export function ranks(pool) {
  const out = {};
  for (const m of pool.metrics) {
    const v = pool.values[m.id];
    const have = v.map((x, i) => i).filter((i) => v[i] != null).sort((a, b) => v[a] - v[b] || a - b);
    const r = v.map(() => null);
    have.forEach((i, k) => { r[i] = k; });
    out[m.id] = { r, n: have.length };
  }
  return out;
}

// Where country i stands on metric id, counted from the highest: 1 + how many show a higher
// number. Ranked as shown, so two countries the page shows as 85% share a place instead of
// reading 40th and 44th. n counts only the countries that have the number.
export function place(pool, id, i) {
  const v = pool.values[id];
  if (v[i] == null) return null;
  const me = fmt(id, v[i]);
  let k = 1, n = 0;
  for (const x of v) { if (x == null) continue; n++; if (x > v[i] && fmt(id, x) !== me) k++; }
  return { k, n };
}

export function ordinal(k) {
  const t = k % 100, u = k % 10;
  return `${k}${t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'}`;
}

// The last rounds also cap how many times the one number is the other (2026-12-01). A few
// places apart is neck and neck in the middle of a ranking but not at its heavy top: China
// and Brazil are five places apart in population and 6.7 times apart, and 6% of rounds 8-10
// were 2 times or more (population, CO2). CLOSE[k] is round k+1's cap; Infinity is none.
export const CLOSE = [Infinity, Infinity, Infinity, Infinity, Infinity, Infinity, Infinity, 2, 1.6, 1.35];
// A saved pick is a side, so the cap starts on a day no time zone had reached when it
// shipped (a tomorrow link is honoured, so not 12-02). Earlier days deal as they were served.
export const CLOSE_FROM = '2026-12-03';
export const capped = (key) => !(/^\d{4}-\d{2}-\d{2}$/.test(key) && key < CLOSE_FROM);

export function fits(pool, R, id, i, j, [lo, hi], cap = Infinity) {
  const v = pool.values[id], { r, n } = R[id];
  if (v[i] == null || v[j] == null) return false;
  const d = Math.abs(r[i] - r[j]) / (n - 1);
  if (cap !== Infinity && !(Math.max(v[i], v[j]) / Math.min(v[i], v[j]) <= cap)) return false; // x / 0 is never under a cap
  return d >= lo && d <= hi && fmt(id, v[i]) !== fmt(id, v[j]);
}

// The pool is most populous first. Squaring a uniform draw leans every pick toward the
// well-known without ruling out the rest: the median pick sits a quarter of the way down.
const draw = (r, n) => Math.floor(r() * r() * n);

// Ten metrics for a day: every metric before any repeats, in a seeded order.
export function metricOrder(ids, r, n = ROUNDS) {
  const out = [];
  while (out.length < n) {
    const deck = ids.slice();
    for (let k = deck.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [deck[k], deck[j]] = [deck[j], deck[k]]; }
    if (out.length && deck[0] === out[out.length - 1]) deck.push(deck.shift());
    out.push(...deck);
  }
  return out.slice(0, n);
}

// The day's rounds: {m, a, b} with a and b indexes into pool.countries, in the order shown.
// No country appears twice in a day. A band nothing fits widens until something does.
// `seen` (a Set of 'country:metric') and `cool` (a Set of country indexes) are dayRounds'
// memory of the days before; each is skipped for the first FRESH_TRIES draws of a band, so
// a band keeps its difficulty over freshness. Without them the deal is the one served before COOL_FROM.
export function roundsFor(pool, seedStr, n = ROUNDS, seen = null, cool = null) {
  const r = rng(hash(seedStr));
  const R = ranks(pool);
  const N = pool.countries.length;
  const order = metricOrder(pool.metrics.map((m) => m.id), r, n);
  const used = new Set();
  const out = [];
  for (let k = 0; k < n; k++) {
    const id = order[k];
    let [lo, hi] = BANDS[Math.min(k, BANDS.length - 1)];
    let cap = capped(seedStr) ? CLOSE[Math.min(k, CLOSE.length - 1)] : Infinity;
    let pair = null;
    for (let widen = 0; !pair && widen < 6; widen++) {
      for (let t = 0; t < 4000 && !pair; t++) {
        const i = draw(r, N), j = draw(r, N);
        if (i === j || used.has(i) || used.has(j)) continue;
        if (t < FRESH_TRIES && seen && (seen.has(i + ':' + id) || seen.has(j + ':' + id))) continue;
        if (t < FRESH_TRIES && cool && (cool.has(i) || cool.has(j))) continue;
        if (fits(pool, R, id, i, j, [lo, hi], cap)) pair = r() < 0.5 ? [i, j] : [j, i];
      }
      lo /= 2; hi = Math.min(1, hi * 2); cap *= 2;
    }
    if (!pair) continue;
    used.add(pair[0]); used.add(pair[1]);
    out.push({ m: id, a: pair[0], b: pair[1] });
  }
  return out;
}

// A dated day's ten as served. Before COOL_FROM it is roundsFor's; from then on a country
// is not asked the same metric it was asked in the SEEN_DAYS before (its number was on the
// screen: 31% of rounds re-asked one within a week), and a country dealt in the COOL_DAYS
// before sits out (India was on 63% of days). Each day depends on the days before it, so
// days are dealt forward from COOL_FROM and kept, per pool. `pool` is poolFile(day)'s.
export const COOL_FROM = '2026-12-07';
export const SEEN_DAYS = 14;
export const COOL_DAYS = 1;
export const FRESH_TRIES = 3000;
const dealt = new WeakMap();
export function dayRounds(pool, day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < COOL_FROM) return roundsFor(pool, day);
  if (!dealt.has(pool)) {
    const m = { last: null, days: [], byDay: new Map() }; // days: [[country, metric], ...] per day, oldest first
    for (let d = COOL_FROM, k = 0; k < SEEN_DAYS; k++) { d = prevDay(d); m.days.unshift(roundsFor(pool, d)); }
    dealt.set(pool, m);
  }
  const m = dealt.get(pool);
  for (let d = m.last ? nextDay(m.last) : COOL_FROM; d <= day && !m.byDay.has(day); d = nextDay(d)) {
    const seen = new Set(m.days.slice(-SEEN_DAYS).flat().flatMap((x) => [x.a + ':' + x.m, x.b + ':' + x.m]));
    const cool = new Set(m.days.slice(m.days.length - COOL_DAYS).flat().flatMap((x) => [x.a, x.b]));
    const R = roundsFor(pool, d, ROUNDS, seen, cool);
    m.byDay.set(d, R); m.days.push(R); m.last = d;
  }
  return m.byDay.get(day) ?? roundsFor(pool, day); // not a calendar day (2026-02-30)
}

// Which side is higher: 0 (left) or 1 (right). A tie never gets picked, but counts as right.
export function higherIndex(va, vb) { return va >= vb ? 0 : 1; }
export function isRight(va, vb, pick) { return va === vb || higherIndex(va, vb) === pick; }

export function times(hi, lo) {
  if (lo <= 0) return '';
  // Rounded to 9 places so a ratio the player can check by hand (20.7 / 6.0 = 3.45) is not
  // shown as 3.4 because the float quotient is 3.4499999999999997 (land-review, 2026-12-15).
  const x = Math.round((hi / lo) * 1e9) / 1e9;
  if (x >= 1.95) return `${num(x, x >= 10 ? 0 : 1)} times as high`;
  return `${num(Math.round((x - 1) * 100))}% higher`;
}

// A share or a span of years reads best as a gap in its own unit: 92% against 80% is
// "12 percentage points higher", which "15% higher" passes off as 15 points. The gap is
// taken between the numbers as shown, so the player's own subtraction agrees with it.
// The number a player reads off the card, back as a number: "$35,500" -> 35500, "1.42 billion"
// -> 1.42e9. The ratio is taken between these, not the raw values: 2.6 against 1.9 tonnes is
// 37% higher, and the raw 2.63/1.85 said 42%, which a player checking it could not reproduce.
export function shown(id, v) {
  const s = fmt(id, v);
  const k = / billion/.test(s) ? 1e9 : / million/.test(s) ? 1e6 : 1;
  return parseFloat(s.replace(/[$,]/g, '')) * k;
}

export function gap(id, hi, lo) {
  const unit = { net: 'percentage points higher', urban: 'percentage points higher', life: 'years longer', age: 'years older' }[id];
  if (!unit) {
    const h = shown(id, hi), l = shown(id, lo);
    return h > l ? times(h, l) : '';
  }
  const d = parseFloat(fmt(id, hi)) - parseFloat(fmt(id, lo));
  return id === 'net' || id === 'urban' ? `${num(d)} ${d === 1 ? 'percentage point higher' : unit}` : `${num(d, 1)} ${unit}`;
}

export function verdict(metric, an, av, bn, bv) {
  const [hn, hv, ln, lv] = higherIndex(av, bv) === 0 ? [an, av, bn, bv] : [bn, bv, an, av];
  const t = gap(metric.id, hv, lv);
  return `${hn}: ${fmt(metric.id, hv)}. ${ln}: ${fmt(metric.id, lv)}.${t ? ` ${t[0].toUpperCase()}${t.slice(1)}.` : ''}`;
}

// Local calendar date, so "today's ten" turns over at the player's midnight.
export function dayKey(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// The first day a daily ten was served. ?day= plays any day from here up to yesterday.
export const FIRST_DAY = '2026-10-26';

// Global Carbon Budget 2026 (OWID, 2026-11-10) added 2025 and revised earlier years: Qatar's
// 2024 went from 41.3 to 33.2 tonnes. A new pool re-deals every day, and a saved pick is a
// side, so days already served keep the pool they were played from (pool-1.json). The fresh
// one starts on a day no time zone had reached when it shipped.
export const FRESH_FROM = '2026-11-14';
export const poolFile = (key) => (/^\d{4}-\d{2}-\d{2}$/.test(key) && key < FRESH_FROM ? 'data/pool-1.json' : 'data/pool.json');

export function prevDay(key) {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

// A ?day= worth honouring: a real calendar date, `first` or later and before `today`.
// Anything else is null, and the page plays today's ten. `first` is the game's own first
// day: the Mercator Trap started after FIRST_DAY.
export function pastDay(param, today, first = FIRST_DAY) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(param || '')) return null;
  const d = new Date(param + 'T12:00:00');
  if (Number.isNaN(d.getTime()) || dayKey(d) !== param) return null;
  return param >= first && param < today ? param : null;
}

// The day a shared ?day= link plays: an earlier day (pastDay), or tomorrow. Time zones
// put a sharer up to a day ahead: a link from Tokyo on its 23rd reaches California on the
// 22nd, and refusing it served the friend a different ten from the one being compared.
// Today, and anything later than tomorrow, is null.
export function linkDay(param, today, first = FIRST_DAY) {
  return pastDay(param, today, first) ?? (param === nextDay(today) && param >= first ? param : null);
}

// The latest day before `from` whose ten is unfinished, back to `first`; null if none.
// `done(day)` says whether that day's ten was played to the end.
export function missedDay(from, done, first = FIRST_DAY) {
  for (let d = prevDay(from); d >= first; d = prevDay(d)) if (!done(d)) return d;
  return null;
}

// The link a shared result carries: that day's ten, so a friend who opens it tomorrow, or
// a share of an earlier ten, plays the ten being compared. On the day itself the page
// drops ?day= (pastDay is null for today) and plays today's ten as usual.
export const shareLink = (base, day) => `${base}?day=${day}`;

export function shareText(day, marks) {
  const score = marks.filter(Boolean).length;
  return `Which Country? ${day}: ${score}/${marks.length}\n${marks.map((m) => (m ? '🟩' : '🟥')).join('')}`;
}

// Consecutive days played, ending today or yesterday. `days` is a list of dayKeys.
export function streak(days, today) {
  const have = new Set(days);
  const d = new Date(today + 'T12:00:00');
  if (!have.has(today)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (have.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// The longest run of consecutive days in `days` (a list of dayKeys, any order).
export function bestStreak(days) {
  const have = new Set(days);
  let best = 0;
  for (const d of have) {
    if (have.has(prevDay(d))) continue; // not the start of a run
    let n = 0;
    for (let k = d; have.has(k); k = nextDay(k)) n++;
    best = Math.max(best, n);
  }
  return best;
}

export function nextDay(key) {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + 1);
  return dayKey(d);
}

// A player's record over every daily ten they finished (today's or an earlier ?day=).
// `scores` is a list of right-answer counts; dist[s] is how many tens scored s of `n`.
export function record(scores, n = ROUNDS) {
  const dist = Array(n + 1).fill(0);
  for (const s of scores) dist[s]++;
  const played = scores.length;
  const avg = played ? scores.reduce((a, b) => a + b, 0) / played : 0;
  return { played, avg: Math.round(avg * 10) / 10, dist };
}

// Which numbers fool this player: per metric, how many of its rounds were right over every
// finished daily ten. `days` is [[pool, day, picks], ...], each pool the one that day was
// dealt from; an unfinished day is skipped.
export function metricTally(days) {
  const t = {};
  for (const [pool, day, picks] of days) {
    const D = dayRounds(pool, day);
    if (!picks || picks.length < D.length) continue;
    D.forEach((x, k) => {
      const c = (t[x.m] ??= { right: 0, of: 0 });
      c.of++;
      if (isRight(pool.values[x.m][x.a], pool.values[x.m][x.b], picks[k])) c.right++;
    });
  }
  return t;
}

// The hardest and the easiest metric, each asked at least `min` times. Lower share right is
// harder; a tie goes to the one asked more (more evidence), then to the id. Null until two
// eligible metrics differ, so one lucky ten does not call anything hard.
export const TALLY_MIN = 3;
export function hardEasy(tally, min = TALLY_MIN) {
  const e = Object.entries(tally).filter(([, c]) => c.of >= min);
  const by = (sign) => (a, b) => sign * (a[1].right * b[1].of - b[1].right * a[1].of) || b[1].of - a[1].of || (a[0] < b[0] ? -1 : 1);
  if (!e.length) return null; // one eligible metric is its own hardest and easiest: null below
  const [hard] = e.slice().sort(by(1)), [easy] = e.slice().sort(by(-1));
  if (hard[1].right * easy[1].of === easy[1].right * hard[1].of) return null;
  return { hard: { id: hard[0], ...hard[1] }, easy: { id: easy[0], ...easy[1] } };
}
export function hardEasyLine(he, what) {
  if (!he) return '';
  return `Hardest for you: ${what(he.hard.id)} (${he.hard.right} of ${he.hard.of} right). Easiest: ${what(he.easy.id)} (${he.easy.right} of ${he.easy.of}).`;
}

// How many of a finished day's picks were right; null if that day's ten is unfinished.
// `pool` must be the one that day was dealt from (poolFile(day)).
export function dayScore(pool, day, picks) {
  const R = dayRounds(pool, day);
  if (!picks || picks.length < R.length) return null;
  return R.reduce((n, x, k) => n + (isRight(pool.values[x.m][x.a], pool.values[x.m][x.b], picks[k]) ? 1 : 0), 0);
}
