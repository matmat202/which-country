// node site/country-logic.test.mjs — the page's pure logic on a made-up pool, then the
// shipped pool against facts read straight out of data/*.csv by test/facts.py (not by
// build.py). Exit 1 on any failure.
//   test/plant.sh   # mutates a copy of the logic; each mutant must FAIL this suite
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const L = await import(process.env.LOGIC ? pathToFileURL(process.env.LOGIC).href : './country-logic.js');
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

// --- small pieces ----------------------------------------------------------------------
eq('hash is FNV-1a', [L.hash(''), L.hash('a')], [0x811c9dc5, 0xe40c292c]);
const r1 = L.rng(1), r2 = L.rng(1);
eq('rng repeats for a seed', [r1(), r1(), r1()], [r2(), r2(), r2()]);
ok('rng in [0,1)', Array.from({ length: 1000 }, L.rng(7)).every((x) => x >= 0 && x < 1));
eq('years of life', [L.fmt('life', 84.7123), L.fmt('age', 18.04)], ['84.7 years', '18.0 years']);
eq('co2 at every size', [L.fmt('co2', 41.27118), L.fmt('co2', 7.77), L.fmt('co2', 0.5837), L.fmt('co2', 0.0412)],
  ['41.3 tonnes', '7.8 tonnes', '0.58 tonnes', '0.041 tonnes']);
eq('gdp to three figures', [L.fmt('gdp', 131234.5), L.fmt('gdp', 10039.07), L.fmt('gdp', 912.4)], ['$131,000', '$10,000', '$912']);
eq('population', [L.fmt('pop', 1438069596), L.fmt('pop', 343477335), L.fmt('pop', 46164219), L.fmt('pop', 3185073)],
  ['1.44 billion', '343 million', '46.2 million', '3.2 million']);
eq('shares and children', [L.fmt('net', 84.6), L.fmt('urban', 100), L.fmt('kids', 6.0123)], ['85%', '100%', '6.01']);
eq('higher both ways', [L.higherIndex(3, 2), L.higherIndex(2, 3)], [0, 1]);
eq('right and wrong picks', [L.isRight(3, 2, 0), L.isRight(3, 2, 1), L.isRight(2, 3, 1)], [true, false, true]);
eq('a tie is right either way', [L.isRight(2, 2, 0), L.isRight(2, 2, 1)], [true, true]);
eq('times', [L.times(30, 10), L.times(11, 10), L.times(140, 10), L.times(19.4, 10), L.times(5, 0)],
  ['3.0 times as high', '10% higher', '14 times as high', '94% higher', '']);
eq('verdict names the higher first', L.verdict({ id: 'life' }, 'Nigeria', 54.46, 'Japan', 84.71),
  'Japan: 84.7 years. Nigeria: 54.5 years. 30.2 years longer.');
// A share's gap is in points, years are years, and both come from the numbers as shown:
// 75.84 and 74.36 show as 75.8 and 74.4, so 1.4 years, not the raw 1.48 -> 1.5.
eq('gap: points and years, from the shown numbers', [L.gap('urban', 92.4, 79.6), L.gap('net', 98.6, 67.5), L.gap('net', 51.4, 49.6),
  L.gap('life', 75.84, 74.36), L.gap('age', 29.6, 17.8), L.gap('gdp', 30, 10), L.gap('kids', 4.61, 4.48)],
  ['12 percentage points higher', '31 percentage points higher', '1 percentage point higher', '1.4 years longer', '11.8 years older', '3.0 times as high', '3% higher']);
eq('verdict on a share speaks in points', L.verdict({ id: 'urban' }, 'United States', 79.6, 'Japan', 92.4),
  'Japan: 92%. United States: 80%. 12 percentage points higher.');
eq('day key is local', L.dayKey(new Date(2026, 9, 26, 23, 30)), '2026-10-26');
eq('share', L.shareText('2026-10-26', [true, false, true]), 'Which Country? 2026-10-26: 2/3\n🟩🟥🟩');
{ // the shared link deals the shared day: opened later it is that day's ten, opened the same day it is today's
  const link = L.shareLink('https://x.test/wc/', '2026-11-15'), q = new URL(link).searchParams.get('day');
  eq('share link carries its day', [link, L.pastDay(q, '2026-11-21'), L.pastDay(q, '2026-11-15')], ['https://x.test/wc/?day=2026-11-15', '2026-11-15', null]);
}
eq('streak', [L.streak(['2026-10-24', '2026-10-25', '2026-10-26'], '2026-10-26'), L.streak(['2026-10-24', '2026-10-25'], '2026-10-26'),
  L.streak(['2026-10-23', '2026-10-25'], '2026-10-26'), L.streak([], '2026-10-26')], [3, 2, 1, 0]);
const ord = L.metricOrder(['a', 'b', 'c', 'd'], L.rng(3), 10);
eq('metric order: every metric before a repeat', [new Set(ord.slice(0, 4)).size, new Set(ord.slice(4, 8)).size, ord.length], [4, 4, 10]);
ok('metric order: never the same twice running', Array.from({ length: 200 }, (_, s) => L.metricOrder(['a', 'b', 'c'], L.rng(s), 10))
  .every((o) => o.every((x, k) => !k || x !== o[k - 1])));

// --- exact edges -------------------------------------------------------------------------
eq('rng(1), pinned', (() => { const r = L.rng(1); return [r(), r(), r()]; })(), [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
eq('metric order, pinned (the shuffle and the no-repeat rotation)', [L.metricOrder(['a', 'b', 'c', 'd', 'e'], L.rng(3), 12), L.metricOrder(['a', 'b'], L.rng(9), 5)],
  [['c', 'e', 'b', 'a', 'd', 'c', 'a', 'e', 'b', 'd', 'e', 'd'], ['b', 'a', 'b', 'a', 'b']]);
eq('the bands, as designed', L.BANDS, [[0.5, 1], [0.4, 0.8], [0.3, 0.6], [0.24, 0.48], [0.18, 0.38], [0.12, 0.3], [0.08, 0.22], [0.05, 0.16], [0.03, 0.11], [0.012, 0.07]]);
eq('pop: a billion is the first "billion"', [L.fmt('pop', 1e9), L.fmt('pop', 999.4e6), L.fmt('pop', 1e8), L.fmt('pop', 99.94e6)], ['1.00 billion', '999 million', '100 million', '99.9 million']);
eq('a tie: the first named is "higher"', [L.higherIndex(5, 5), L.verdict({ id: 'net' }, 'A', 5, 'B', 5)], [0, 'A: 5%. B: 5%. 0 percentage points higher.']);
// A ratio is taken between the numbers as shown too (2026-12-13): 365 days held 445 ratio
// verdicts a player could not reproduce from the card, e.g. 2.6 vs 1.9 tonnes "42% higher".
eq('shown: the card back as a number', [L.shown('gdp', 35512), L.shown('pop', 1424900000), L.shown('pop', 45140000), L.shown('co2', 0.04123), L.shown('kids', 6.0123)],
  [35500, 1.42e9, 45.1e6, 0.041, 6.01]);
eq('ratio gaps from the shown numbers', [L.gap('co2', 2.63, 1.85), L.gap('pop', 1424900000, 45140000), L.gap('gdp', 12960, 8154), L.gap('pop', 100.4e6, 18.14e6)],
  ['37% higher', '31 times as high', '60% higher', '5.5 times as high']);
eq('a ratio gap of two numbers that look the same says nothing', [L.gap('co2', 2.64, 2.56), L.gap('gdp', 1000.9, 999.6)], ['', '']);
eq('times: 1.95 is the first "times as high", and lo = 1 is not zero', [L.times(19.5, 10), L.times(19.49, 10), L.times(5, 1)], ['2.0 times as high', '95% higher', '5.0 times as high']);
eq('missedDay reaches FIRST_DAY itself, and no further', [L.missedDay('2026-10-27', () => false), L.missedDay('2026-10-27', (d) => d !== '2026-10-26'), L.missedDay('2026-10-26', () => false)],
  ['2026-10-26', '2026-10-26', null]);

// --- a made-up pool ---------------------------------------------------------------------
const N = 120;
const fake = {
  countries: Array.from({ length: N }, (_, i) => [`C${i}`, `C${i}`]),
  metrics: [{ id: 'kids', ask: '?' }, { id: 'net', ask: '?' }, { id: 'age', ask: '?' }],
  values: {
    kids: Array.from({ length: N }, (_, i) => 1 + ((i * 37) % N) / 20),
    net: Array.from({ length: N }, (_, i) => (i % 7 === 3 ? null : (i * 53) % 100)),
    age: Array.from({ length: N }, (_, i) => 15 + ((i * 11) % N) / 4),
  },
};
const R = L.ranks(fake);
eq('ranks: lowest is 0, missing is null', [R.kids.r[0], R.net.r[3], R.net.n], [0, null, N - Math.ceil((N - 3) / 7)]);
eq('ranks: ties broken by index', (() => { const t = L.ranks({ metrics: [{ id: 'x' }], values: { x: [5, 1, 5] } }); return t.x.r; })(), [1, 0, 2]);
const day = L.roundsFor(fake, '2026-10-26');
eq('ten rounds', day.length, 10);
eq('the same day gives the same ten', L.roundsFor(fake, '2026-10-26'), day);
ok('another day gives another ten', JSON.stringify(L.roundsFor(fake, '2026-10-27')) !== JSON.stringify(day));
eq('nothing twice in a day', new Set(day.flatMap((x) => [x.a, x.b])).size, 20);
eq('every pair has both values', day.every((x) => fake.values[x.m][x.a] != null && fake.values[x.m][x.b] != null), true);
const gap = (x) => Math.abs(R[x.m].r[x.a] - R[x.m].r[x.b]) / (R[x.m].n - 1);
eq('every pair is in its band', day.map((x, k) => gap(x) >= L.BANDS[k][0] && gap(x) <= L.BANDS[k][1]), Array(10).fill(true));
eq('no pair shows the same number', day.every((x) => L.fmt(x.m, fake.values[x.m][x.a]) !== L.fmt(x.m, fake.values[x.m][x.b])), true);
eq('fits at both edges', [L.fits(fake, R, 'kids', R.kids.r.indexOf(0), R.kids.r.indexOf(N - 1), [1, 1]),
  L.fits(fake, R, 'kids', R.kids.r.indexOf(0), R.kids.r.indexOf(N - 1), [0, 0.99])], [true, false]);
eq('the closeness caps, as designed', [L.CLOSE, L.CLOSE_FROM], [[Infinity, Infinity, Infinity, Infinity, Infinity, Infinity, Infinity, 2, 1.6, 1.35], '2026-12-03']);
eq('capped from CLOSE_FROM on, and practice always', ['2026-10-26', '2026-12-02', '2026-12-03', '2027-05-01', 'practice-mhx2a9', 's1'].map(L.capped), [false, false, true, true, true, true]);
{
  const two = { countries: [['a', 'A'], ['b', 'B'], ['c', 'C']], metrics: [{ id: 'kids' }], values: { kids: [2, 4, 0] } };
  const T = L.ranks(two);
  eq('the cap: twice is in at 2, out at 1.99; none at Infinity; a zero never fits a cap',
    [L.fits(two, T, 'kids', 0, 1, [0, 1], 2), L.fits(two, T, 'kids', 1, 0, [0, 1], 1.99), L.fits(two, T, 'kids', 0, 1, [0, 1]), L.fits(two, T, 'kids', 0, 2, [0, 1]), L.fits(two, T, 'kids', 0, 2, [0, 1], 1e9)],
    [true, false, true, true, false]);
}
{
  // `fake` kids run 1 to 6.95, so a rank band alone lets a late pair be 1.5 times apart.
  const ratio = (x) => { const v = fake.values[x.m]; return Math.max(v[x.a], v[x.b]) / Math.min(v[x.a], v[x.b]); };
  const late = (key) => Array.from({ length: 40 }, (_, k) => L.roundsFor(fake, `${key}${k}`)).flatMap((d) => d.slice(7).map((x, k) => ratio(x) <= L.CLOSE[7 + k]));
  eq('capped days: every late pair within its cap', late('s').every(Boolean), true);
  const uncapped = Array.from({ length: 40 }, (_, k) => L.roundsFor(fake, `2026-11-${String(k % 28 + 1).padStart(2, '0')}`)).flatMap((d) => d.slice(7).map((x, k) => ratio(x) <= L.CLOSE[7 + k]));
  ok('served days keep their uncapped deal (some late pair over a cap)', uncapped.some((x) => !x), uncapped.filter((x) => !x).length);
}
const look = { countries: [['a', 'A'], ['b', 'B'], ['c', 'C']], metrics: [{ id: 'net' }], values: { net: [84.6, 85.2, 10] } };
eq('fits refuses two that show the same number', [L.fits(look, L.ranks(look), 'net', 0, 1, [0, 1]), L.fits(look, L.ranks(look), 'net', 0, 2, [0, 1])], [false, true]);
// --- the record (played, average, best streak, distribution) ---------------------------
eq('best streak is the longest run, not the current one',
  L.bestStreak(['2026-10-26', '2026-10-27', '2026-10-28', '2026-11-01', '2026-11-02']), 3);
eq('best streak in any order, across a month end', L.bestStreak(['2026-11-01', '2026-10-30', '2026-10-31', '2026-10-05']), 3);
eq('best streak of nothing', L.bestStreak([]), 0);
eq('best streak counts a day once', L.bestStreak(['2026-10-26', '2026-10-26']), 1);
eq('next day crosses a month and a year', [L.nextDay('2026-10-31'), L.nextDay('2026-12-31')], ['2026-11-01', '2027-01-01']);
eq('record: played, average to one place, distribution', L.record([9, 7, 9], 10),
  { played: 3, avg: 8.3, dist: [0, 0, 0, 0, 0, 0, 0, 1, 0, 2, 0] });
eq('record of nothing', L.record([], 3), { played: 0, avg: 0, dist: [0, 0, 0, 0] });
{
  const right = day.map((x) => L.higherIndex(fake.values[x.m][x.a], fake.values[x.m][x.b]));
  eq('day score: all right', L.dayScore(fake, '2026-10-26', right.slice()), 10);
  eq('day score: one wrong', L.dayScore(fake, '2026-10-26', right.map((r, k) => (k ? r : 1 - r))), 9);
  eq('day score: all wrong', L.dayScore(fake, '2026-10-26', right.map((r) => 1 - r)), 0);
  eq('day score: unfinished is null', [L.dayScore(fake, '2026-10-26', right.slice(0, -1)), L.dayScore(fake, '2026-10-26', null)], [null, null]);
  eq('day score is marked against that day\'s deal', L.dayScore(fake, '2026-10-27', right) === 10, false);
}
// metricTally / hardEasy: which numbers fool this player, over every finished ten.
{
  const d1 = '2026-10-26', d2 = '2026-10-27', R1 = L.dayRounds(fake, d1), R2 = L.dayRounds(fake, d2);
  const hi = (x) => L.higherIndex(fake.values[x.m][x.a], fake.values[x.m][x.b]);
  // day 1 all right; day 2 wrong on its first three rounds (a non-tie flips; picks are 0/1)
  const p1 = R1.map(hi), p2 = R2.map((x, k) => (k < 3 ? 1 - hi(x) : hi(x)));
  const want = {};
  for (const [R, p] of [[R1, p1], [R2, p2]]) R.forEach((x, k) => {
    const c = (want[x.m] ??= { right: 0, of: 0 }); c.of++;
    if (fake.values[x.m][x.a] === fake.values[x.m][x.b] || hi(x) === p[k]) c.right++;
  });
  const got = L.metricTally([[fake, d1, p1], [fake, d2, p2], [fake, '2026-10-28', p1.slice(0, 9)], [fake, '2026-10-29', null]]);
  eq('tally: per metric right/of, counted independently', got, want);
  eq('tally: 20 rounds from two finished tens, the unfinished skipped', Object.values(got).reduce((n, c) => n + c.of, 0), 20);
  eq('tally: three wrong', Object.values(got).reduce((n, c) => n + c.of - c.right, 0), 3);
  ok('tally is marked against each day\'s own deal', JSON.stringify(L.metricTally([[fake, d2, p1]])) !== JSON.stringify(L.metricTally([[fake, d1, p1]])));
  eq('tally of nothing', L.metricTally([]), {});
}
eq('hard/easy by share right, not count', L.hardEasy({ a: { right: 3, of: 5 }, b: { right: 2, of: 3 }, c: { right: 9, of: 10 } }),
  { hard: { id: 'a', right: 3, of: 5 }, easy: { id: 'c', right: 9, of: 10 } });
eq('hard/easy: a tie goes to the one asked more', L.hardEasy({ a: { right: 1, of: 3 }, b: { right: 2, of: 6 }, c: { right: 4, of: 4 }, d: { right: 3, of: 3 } }),
  { hard: { id: 'b', right: 2, of: 6 }, easy: { id: 'c', right: 4, of: 4 } });
eq('hard/easy: then by id', L.hardEasy({ z: { right: 0, of: 3 }, y: { right: 0, of: 3 }, x: { right: 3, of: 3 } }).hard.id, 'y');
// ...and the id tie-break in the direction that can actually fail. The {z,y,x} case above
// passes even when the comparator's last arm always says "a first": the entries arrive in
// DESCENDING id order, and insertion sort asks compare(later, earlier), so "a first" happens
// to keep the order that sorting by id would have produced anyway. Only a tied pair arriving
// in ASCENDING id order distinguishes them, and it does so at each end separately
// (bin/mutwatch, 2026-12-06: `a[0] -> a[1]` @L319c114 survived the whole suite while the
// equivalence sweep called it DIFFERS).
eq('hard/easy: by id, tie arriving in ascending id order (hard end)',
  L.hardEasy({ a: { right: 1, of: 3 }, b: { right: 1, of: 3 }, c: { right: 3, of: 3 } }).hard.id, 'a');
eq('hard/easy: by id, tie arriving in ascending id order (easy end)',
  L.hardEasy({ a: { right: 0, of: 3 }, b: { right: 3, of: 3 }, c: { right: 3, of: 3 } }).easy.id, 'b');
eq('hard/easy: asked fewer than TALLY_MIN times is not judged', L.hardEasy({ a: { right: 0, of: L.TALLY_MIN - 1 }, b: { right: 1, of: 3 }, c: { right: 3, of: 3 } }).hard.id, 'b');
eq('hard/easy: exactly TALLY_MIN times is judged', L.hardEasy({ a: { right: 0, of: 3 }, b: { right: 1, of: 3 }, c: { right: 3, of: 3 } }).hard.id, 'a');
eq('TALLY_MIN is 3', L.TALLY_MIN, 3);
eq('hard/easy: null when every eligible metric scores alike', L.hardEasy({ a: { right: 2, of: 4 }, b: { right: 3, of: 6 }, c: { right: 0, of: 1 } }), null);
eq('hard/easy: null with one eligible metric', L.hardEasy({ a: { right: 0, of: 5 }, b: { right: 1, of: 2 } }), null);
eq('hard/easy: null on nothing', L.hardEasy({}), null);
eq('hard/easy line', L.hardEasyLine({ hard: { id: 'co2', right: 2, of: 6 }, easy: { id: 'pop', right: 7, of: 7 } }, (id) => ({ co2: 'CO₂ emissions per person', pop: 'Population' })[id]),
  'Hardest for you: CO₂ emissions per person (2 of 6 right). Easiest: Population (7 of 7).');
eq('hard/easy line is empty when nothing is judged', L.hardEasyLine(null, String), '');
eq('fits refuses a missing value', L.fits(fake, R, 'net', 3, 4, [0, 1]), false);
// dayRounds: from COOL_FROM a country is not re-asked a metric from the SEEN_DAYS before, and
// yesterday's countries sit out. A daily player had seen the number already on 31% of rounds.
{
  const clone = () => JSON.parse(JSON.stringify(fake)); // dayRounds keeps its chain per pool object
  const days = []; for (let d = L.COOL_FROM; days.length < 60; d = L.nextDay(d)) days.push(d);
  const before = []; for (let d = L.COOL_FROM; before.length < L.SEEN_DAYS; ) { d = L.prevDay(d); before.unshift(d); }
  const P = clone(), dealt = [...before.map((d) => L.roundsFor(P, d)), ...days.map((d) => L.dayRounds(P, d))];
  eq('dayRounds: the constants it was measured with', [L.COOL_FROM, L.SEEN_DAYS, L.COOL_DAYS, L.FRESH_TRIES], ['2026-12-07', 14, 1, 3000]);
  eq('dayRounds: before COOL_FROM it deals roundsFor', ['2026-10-26', '2026-12-03', L.prevDay(L.COOL_FROM), 'practice-x1', '2026-02-30'].map((d) => L.dayRounds(clone(), d)),
    ['2026-10-26', '2026-12-03', L.prevDay(L.COOL_FROM), 'practice-x1', '2026-02-30'].map((d) => L.roundsFor(fake, d)));
  ok('dayRounds: from COOL_FROM it is not roundsFor', JSON.stringify(L.dayRounds(clone(), L.COOL_FROM)) !== JSON.stringify(L.roundsFor(fake, L.COOL_FROM)));
  // This pool is too small for the memory (3 metrics, 120 countries), so the soft fallback
  // is exercised here: far fresher than without it, and still a full ten in its bands.
  const stale = (D) => { let re = 0, run = 0; for (let k = L.SEEN_DAYS; k < D.length; k++) {
    const seen = new Set(D.slice(k - L.SEEN_DAYS, k).flat().flatMap((x) => [x.a + ':' + x.m, x.b + ':' + x.m]));
    const y = new Set(D[k - 1].flatMap((x) => [x.a, x.b]));
    for (const x of D[k]) { if (seen.has(x.a + ':' + x.m) || seen.has(x.b + ':' + x.m)) re++; if (y.has(x.a) || y.has(x.b)) run++; } } return [re, run]; };
  const [re, run] = stale(dealt), [re0, run0] = stale([...before, ...days].map((d) => L.roundsFor(fake, d)));
  ok('dayRounds re-asks a country\'s metric less than half as often as roundsFor', re0 > 100 && re < re0 / 2, `${re} vs ${re0}`);
  ok('dayRounds brings back yesterday\'s countries less than a quarter as often', run0 > 100 && run < run0 / 4, `${run} vs ${run0}`);
  eq('dayRounds: every day a full ten, every round inside its band', dealt.slice(L.SEEN_DAYS).map((D) => D.length === 10 && D.every((x, k) => L.fits(fake, R, x.m, x.a, x.b, L.BANDS[k], L.CLOSE[k]))).filter((b) => !b).length, 0);
  // A day is the same however the page got there: straight to it, or past it to a later one first.
  const far = clone(); L.dayRounds(far, days[50]);
  eq('dayRounds: the same ten whichever day was asked first', [L.dayRounds(far, days[20]), L.dayRounds(far, days[59])], [dealt[L.SEEN_DAYS + 20], dealt[L.SEEN_DAYS + 59]]);
  const right = dealt[L.SEEN_DAYS + 3].map((x) => L.higherIndex(fake.values[x.m][x.a], fake.values[x.m][x.b]));
  eq('day score from COOL_FROM marks against dayRounds', L.dayScore(clone(), days[3], right), 10);
  ok('the page deals dated days with dayRounds', /rounds: L\.dayRounds\(POOL, key\)/.test(readFileSync(here('./app.js'), 'utf8')) && !/L\.roundsFor\(/.test(readFileSync(here('./app.js'), 'utf8')));
}
const many = Array.from({ length: 30 }, (_, k) => L.roundsFor(fake, `s${k}`)).flat();
const sides = many.map((x) => L.higherIndex(fake.values[x.m][x.a], fake.values[x.m][x.b]));
ok('the higher one is on either side', sides.filter((s) => s === 0).length > 100 && sides.filter((s) => s === 1).length > 100, sides.filter((s) => s === 0).length);
eq('every metric gets asked', new Set(many.map((x) => x.m)).size, 3);
const picks = many.flatMap((x) => [x.a, x.b]);
const median = picks.slice().sort((a, b) => a - b)[picks.length >> 1];
ok('picks lean populous (median in the top 40%)', median < N * 0.4, median);
ok('but reach the tail', Math.max(...picks) > N * 0.8, Math.max(...picks));
const tiny = { countries: [['a', 'A'], ['b', 'B'], ['c', 'C']], metrics: [{ id: 'kids' }], values: { kids: [1, 2, 3] } };
eq('a pool too small for ten gives what it can', L.roundsFor(tiny, 'x').length, 1);
eq('more rounds than bands: the rest use the last band', L.roundsFor(fake, 'n', 12).length, 12);
// A sparse pool, where few countries have each number and the draws lean away from them, so
// bands exhaust and widen. An exhausted loop draws the same stream whatever the band, so a
// try more or less, or a different widening, only shows when the fitting draw sits on the
// boundary. Each seed was searched for: it tells one widening or try-count change apart.
const sparse = { countries: Array.from({ length: N }, (_, i) => [`C${i}`, `C${i}`]), metrics: [{ id: 'kids' }, { id: 'net' }],
  values: { kids: Array.from({ length: N }, (_, i) => (i > 70 ? 1 + i / 50 : null)), net: Array.from({ length: N }, (_, i) => (i % 9 ? null : i)) } };
eq('widening and try counts, pinned on searched seeds', Object.fromEntries(['w0', 'w1', 'w8', 'w15', 'w92', 'w127', 'w242', 'd15'].map((s) => [s, L.roundsFor(sparse, s).map((x) => [x.m[0], x.a, x.b])])),
  {'w0': [['n', 72, 0], ['k', 89, 109], ['n', 81, 45], ['k', 93, 77], ['n', 63, 27], ['k', 92, 86], ['n', 36, 18], ['k', 90, 85], ['n', 54, 9], ['k', 73, 74]], 'w1': [['k', 110, 82], ['n', 72, 0], ['k', 93, 75], ['n', 9, 45], ['k', 88, 79], ['n', 27, 36], ['k', 80, 84], ['n', 54, 18], ['k', 92, 90], ['n', 81, 63]], 'w8': [['n', 0, 72], ['k', 110, 80], ['n', 54, 9], ['k', 75, 87], ['n', 63, 36], ['k', 77, 83], ['n', 18, 45], ['k', 85, 90], ['n', 108, 99], ['k', 73, 71]], 'w15': [['n', 0, 63], ['k', 73, 100], ['n', 54, 9], ['k', 102, 82], ['n', 45, 18], ['k', 106, 93], ['n', 36, 27], ['k', 90, 86], ['k', 76, 78]], 'w92': [['n', 0, 108], ['k', 74, 97], ['n', 9, 45], ['k', 88, 107], ['n', 36, 81], ['k', 92, 82], ['n', 99, 72], ['k', 85, 79], ['n', 18, 27], ['k', 73, 75]], 'w127': [['n', 81, 18], ['k', 87, 111], ['n', 36, 0], ['k', 92, 72], ['n', 27, 54], ['k', 94, 82], ['n', 9, 45], ['k', 75, 71], ['k', 88, 90]], 'w242': [['n', 72, 0], ['k', 73, 104], ['n', 63, 18], ['k', 96, 81], ['n', 45, 9], ['k', 79, 71], ['n', 54, 36], ['k', 78, 74], ['k', 75, 76]], 'd15': [['k', 98, 74], ['n', 0, 72], ['k', 97, 71], ['n', 18, 54], ['k', 89, 73], ['n', 63, 36], ['k', 80, 85], ['n', 45, 27], ['k', 78, 81], ['n', 9, 99]]});
// bin/mutwatch, 2026-12-02: `cap *= 2` above survived as a DIFFERS -- 'd15' is the seed that
// tells a cap widening of 2 from one of 3; none of the w-seeds did, because they were searched
// for BAND widening and try counts, which the cap's own factor does not move.
// And the cap's round index is clamped to CLOSE's last entry, so a day with more rounds than
// CLOSE has entries keeps capping instead of reading past the end: `CLOSE.length - 1` survived
// as a DIFFERS too. A coarse pool (few distinct values, so the cap decides) at 14 rounds is
// where rounds 12 and 13 move if that clamp changes.
{
  const coarse = { countries: Array.from({ length: N }, (_, i) => [`C${i}`, `C${i}`]), metrics: [{ id: 'net' }, { id: 'urban' }, { id: 'kids' }],
    values: { net: Array.from({ length: N }, (_, i) => Math.floor(i / 30) * 10), urban: Array.from({ length: N }, (_, i) => 50 + (i % 4)), kids: Array.from({ length: N }, (_, i) => (i % 5) / 2) } };
  eq('rounds past the end of CLOSE keep its last cap', L.roundsFor(coarse, 'x', 14).map((x) => [x.m[0], x.a, x.b]),
    [['k', 78, 40], ['n', 11, 99], ['u', 46, 16], ['n', 52, 1], ['k', 13, 2], ['u', 41, 26], ['k', 32, 23], ['n', 82, 97], ['u', 6, 81], ['n', 56, 65], ['k', 118, 24], ['u', 17, 104], ['n', 77, 92], ['k', 9, 93]]);
}

// --- earlier days (?day=) ----------------------------------------------------------------
eq('prevDay crosses a month', [L.prevDay('2026-11-01'), L.prevDay('2027-01-01')], ['2026-10-31', '2026-12-31']);
eq('pastDay takes an earlier real day', L.pastDay('2026-10-27', '2026-10-30'), '2026-10-27');
eq('pastDay takes the first day', L.pastDay(L.FIRST_DAY, '2026-10-30'), L.FIRST_DAY);
eq('pastDay refuses before the first day', L.pastDay('2026-10-25', '2026-10-30'), null);
eq('pastDay refuses today and later', [L.pastDay('2026-10-30', '2026-10-30'), L.pastDay('2026-10-31', '2026-10-30')], [null, null]);
eq('pastDay refuses non-dates', ['2026-11-31', '2027-02-29', '2026-13-01', '26-10-27', '', null, '2026-10-27x'].map((p) => L.pastDay(p, '2027-06-01')), [null, null, null, null, null, null, null]);
const played = new Set(['2026-10-29', '2026-10-28']);
eq('missedDay skips played days', L.missedDay('2026-10-30', (d) => played.has(d)), '2026-10-27');
eq('missedDay is yesterday when unplayed', L.missedDay('2026-10-30', () => false), '2026-10-29');
// a sharer ahead in time zone: Tokyo's 23rd reaches California on its 22nd
eq('linkDay takes tomorrow, earlier days, not today or later', ['2026-11-23', '2026-11-21', L.FIRST_DAY, '2026-11-22', '2026-11-24', '2026-12-01'].map((p) => L.linkDay(p, '2026-11-22')),
  ['2026-11-23', '2026-11-21', L.FIRST_DAY, null, null, null]);
eq('linkDay crosses a month and a year end', [L.linkDay('2026-12-01', '2026-11-30'), L.linkDay('2027-01-01', '2026-12-31'), L.linkDay('2026-11-31', '2026-11-30')], ['2026-12-01', '2027-01-01', null]);
eq('linkDay refuses non-dates and before first', ['', null, '2026-11-23x', '2026-10-25'].map((p) => L.linkDay(p, '2026-11-22')), [null, null, null, null]);
eq('linkDay honours a later first day', [L.linkDay('2026-11-02', '2026-11-16', '2026-11-03'), L.linkDay('2026-11-03', '2026-11-02', '2026-11-03'), L.linkDay('2026-11-02', '2026-11-01', '2026-11-03')], [null, '2026-11-03', null]);
eq('pastDay honours a later first day', ['2026-11-02', '2026-11-03'].map((p) => L.pastDay(p, '2026-11-16', '2026-11-03')), [null, '2026-11-03']);
eq('missedDay stops at a later first day', [L.missedDay('2026-11-04', (d) => d === '2026-11-03', '2026-11-03'), L.missedDay('2026-11-04', () => false, '2026-11-03')], [null, '2026-11-03']);
eq('missedDay stops at the first day', [L.missedDay('2026-10-30', () => true), L.missedDay(L.FIRST_DAY, () => false)], [null, null]);

eq('ordinal: the teens are th, the rest follow the last digit', [1, 2, 3, 4, 10, 11, 12, 13, 14, 21, 22, 23, 101, 111, 112, 113, 121, 160].map(L.ordinal),
  ['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '14th', '21st', '22nd', '23rd', '101st', '111th', '112th', '113th', '121st', '160th']);
{ // place counts from the highest, shares a tie, and skips a country without the number
  const P = { values: { net: [50, 90, null, 50, 10, 95] } };
  eq('place: from the highest, ties shared, missing skipped', [0, 1, 2, 3, 4, 5].map((i) => L.place(P, 'net', i)),
    [{ k: 3, n: 5 }, { k: 2, n: 5 }, null, { k: 3, n: 5 }, { k: 5, n: 5 }, { k: 1, n: 5 }]);
  // 85.4 and 84.6 both show as 85%: they share 2nd, and 84.4 (84%) is 4th, not 2nd
  const S = { values: { net: [99, 85.4, 84.6, 84.4] } };
  eq('place: ranked as shown', [0, 1, 2, 3].map((i) => L.place(S, 'net', i).k), [1, 2, 2, 4]);
}
// co2 changes digits at 0.1, 1 and 10; it rounds once, so 0.1449 is 0.14, not 0.145 -> 0.15
eq('co2 at its edges', [0.1, 1, 1.5, 0.1449, 0.0999].map((v) => L.fmt('co2', v)), ['0.10 tonnes', '1.0 tonnes', '1.5 tonnes', '0.14 tonnes', '0.100 tonnes']);
// ...and at 10 itself, which the line above names but never checked: above 10 the number is
// shown as it is, below it is cut to two significant figures first. 10.5 reads 10.5, not 11.0.
// (mutwatch survivor, 2026-11-23: moving the 10 to 11 changed nothing any test or sweep saw --
// the sweep samples 10**e every 0.05, so it jumps 10 -> 11.22 and never lands inside.)
eq('co2 just above 10 keeps its own digit', [9.96, 10, 10.05, 10.5, 10.94, 10.99].map((v) => L.fmt('co2', v)),
  ['10.0 tonnes', '10.0 tonnes', '10.1 tonnes', '10.5 tonnes', '10.9 tonnes', '11.0 tonnes']);
eq('times: 10 is the first whole "times"', [L.times(100, 10), L.times(105, 10), L.times(99.4, 10)], ['10 times as high', '11 times as high', '9.9 times as high']);
// --- the shipped pool ---------------------------------------------------------------------
// facts.json sits in test/ here and beside this file in the published copy.
const poolFile = here('./data/pool.json'), factFile = existsSync(here('./facts.json')) ? here('./facts.json') : here('../test/facts.json');
if (existsSync(poolFile) && existsSync(factFile)) {
  const P = JSON.parse(readFileSync(poolFile, 'utf8'));
  const F = JSON.parse(readFileSync(factFile, 'utf8'));
  const at = Object.fromEntries(P.countries.map(([, c], i) => [c, i]));
  eq('shipped: every country with a million people', P.countries.length, F.big);
  eq('shipped: each country once', new Set(P.countries.map((c) => c[1])).size, P.countries.length);
  eq('shipped: most populous first', P.values.pop.every((v, i) => !i || P.values.pop[i - 1] >= v), true);
  eq('shipped: eight metrics, each formatted', P.metrics.map((m) => m.id), ['life', 'co2', 'gdp', 'pop', 'net', 'kids', 'urban', 'age']);
  eq('shipped: the years', Object.fromEntries(P.metrics.map((m) => [m.id, m.year])), F.year);
  for (const m of P.metrics) {
    const v = P.values[m.id];
    eq(`shipped ${m.id}: one value per country`, v.length, P.countries.length);
    ok(`shipped ${m.id}: nine in ten countries have it`, v.filter((x) => x != null).length >= 0.9 * P.countries.length);
    for (const [c, want] of Object.entries(F.values[m.id])) {
      ok(`shipped ${m.id}: ${c} is ${want}`, Math.abs(v[at[c]] - want) <= Math.abs(want) * 1e-4, v[at[c]]);
      eq(`shipped ${m.id}: ${c} shows as the source rounds`, L.fmt(m.id, v[at[c]]), L.fmt(m.id, want));
    }
    for (const c of Object.keys(F.values[m.id])) { // counted from facts.json's numbers, not the pool's
      const all = Object.values(F.all[m.id]), me = L.fmt(m.id, F.all[m.id][c]);
      eq(`shipped ${m.id}: ${c}'s place`, L.place(P, m.id, at[c]), { k: 1 + all.filter((x) => L.fmt(m.id, x) !== me && x > F.all[m.id][c]).length, n: all.length });
    }
    eq(`shipped ${m.id}: ${F.top[m.id]} is 1st`, L.place(P, m.id, at[F.top[m.id]]).k, 1);
    eq(`shipped ${m.id}: the highest is ${F.top[m.id]}`, Math.max(...v.filter((x) => x != null)), v[at[F.top[m.id]]]);
    ok(`shipped ${m.id}: a question and a source`, /\?$/.test(m.ask) && m.source && /^https:\/\/ourworldindata\.org\/grapher\//.test(m.url), JSON.stringify(m));
  }
  eq('shipped: names from the source', ['JPN', 'NGA', 'USA'].map((c) => P.countries[at[c]][0]), ['JPN', 'NGA', 'USA'].map((c) => F.names[c]));
  // Read off ourworldindata.org by eye, 2026-10-26.
  ok('shipped: Japan outlives Nigeria, India outnumbers the US, Qatar out-emits Niger',
    P.values.life[at.JPN] > P.values.life[at.NGA] && P.values.pop[at.IND] > P.values.pop[at.USA] && P.values.co2[at.QAT] > 100 * P.values.co2[at.NER]);
  {
    // every ratio verdict of a year of served days, recomputed from the card's text by this
    // test's own reading of it (not L.shown): the player's sum and the page agree
    const read = (t) => parseFloat(t.replace(/[$,]/g, '')) * (/billion/.test(t) ? 1e9 : /million/.test(t) ? 1e6 : 1);
    let n = 0, bad = [];
    for (let d = '2026-12-13', k = 0; k < 365; k++, d = L.nextDay(d)) for (const x of L.dayRounds(P, d)) {
      if (['net', 'urban', 'life', 'age'].includes(x.m)) continue;
      const [a, b] = [P.values[x.m][x.a], P.values[x.m][x.b]], [hi, lo] = a >= b ? [a, b] : [b, a];
      const h = read(L.fmt(x.m, hi)), l = read(L.fmt(x.m, lo)), r = h / l;
      const want = r >= 1.95 ? `${(r >= 10 ? Math.round(r) : Math.round(r * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: r >= 10 ? 0 : 1 })} times as high` : `${Math.round((r - 1) * 100)}% higher`;
      n++; if (L.gap(x.m, hi, lo) !== want) bad.push(`${d} ${L.fmt(x.m, hi)} vs ${L.fmt(x.m, lo)}: ${L.gap(x.m, hi, lo)}`);
    }
    ok(`shipped: ${n} ratio verdicts in a year agree with the shown numbers`, n > 1500 && !bad.length, bad.slice(0, 3).join('; '));
  }
  const days = Array.from({ length: 120 }, (_, k) => L.roundsFor(P, `2026-11-${k}`));
  eq('shipped: 120 days of full tens', days.every((d) => d.length === 10), true);
  eq('shipped: no pair shows the same number', days.flat().filter((x) => L.fmt(x.m, P.values[x.m][x.a]) === L.fmt(x.m, P.values[x.m][x.b])).length, 0);
  eq('shipped: no day asks one metric three times', days.every((d) => Object.values(d.reduce((a, x) => ({ ...a, [x.m]: (a[x.m] || 0) + 1 }), {})).every((n) => n <= 2)), true);
  // The two days actually served (pool.json and the dealing code unchanged since launch), pinned
  // by metric, country and side. "The same day gives the same ten" compares a day with itself,
  // which every rng, hash, shuffle and band constant satisfies; a stored pick is a side.
  // Served from the launch pool, frozen as pool-1.json when GCB 2026 refreshed CO2 (2026-11-12).
  const P1 = JSON.parse(readFileSync(here('./data/pool-1.json'), 'utf8'));
  eq('pool-1.json is the pool as first shipped', (await import('node:crypto')).createHash('sha256').update(readFileSync(here('./data/pool-1.json'))).digest('hex'),
    'e9a5a16fe1a688f0dac5e5f72c9daa5a969760a3aa59a51da51ec5b0c453d85e');
  eq('each day reads the pool it was served from', ['2026-10-26', '2026-11-12', '2026-11-13', L.FRESH_FROM, '2026-11-15', '2027-03-01', 'practice-mhx2a9', '2026-11-1'].map(L.poolFile),
    ['data/pool-1.json', 'data/pool-1.json', 'data/pool-1.json', 'data/pool.json', 'data/pool.json', 'data/pool.json', 'data/pool.json', 'data/pool.json']);
  ok('the fresh pool starts on a day not yet served anywhere when it shipped', L.FRESH_FROM > '2026-11-13');
  eq('index.html preloads by the same date', (readFileSync(here('./index.html'), 'utf8').match(/key < '([\d-]+)' \? 'data\/pool-1\.json'/) || [])[1], L.FRESH_FROM);
  const served = (d) => L.roundsFor(P1, d).map((x) => [x.m, P1.countries[x.a][1], P1.countries[x.b][1]]);
  eq('shipped: 2026-10-26 as served', served('2026-10-26'), [['pop', 'BIH', 'DZA'], ['gdp', 'SWE', 'LKA'], ['urban', 'MOZ', 'AGO'], ['life', 'FIN', 'IND'],
    ['net', 'PHL', 'IRN'], ['age', 'UKR', 'BRA'], ['co2', 'SLV', 'DOM'], ['kids', 'UGA', 'CAF'], ['co2', 'COL', 'BOL'], ['urban', 'USA', 'DEU']]);
  eq('shipped: 2026-10-27 as served', served('2026-10-27'), [['gdp', 'IRL', 'SLV'], ['kids', 'COD', 'IND'], ['urban', 'ARM', 'PAK'], ['net', 'TGO', 'IRN'],
    ['pop', 'TZA', 'CHL'], ['co2', 'CMR', 'ETH'], ['life', 'KEN', 'ZMB'], ['age', 'FRA', 'GBR'], ['urban', 'CHN', 'ITA'], ['life', 'BLR', 'ROU']]);
  // Served since (bin/mutate survivors, 2026-11-11): country-logic.js, app.js and pool.json
  // byte-identical to the live site that day and unchanged in git since 10-27. 11-11 is
  // served east of UTC.
  const SERVED = {
    '2026-10-28': [["co2", "IRN", "YEM"], ["net", "DZA", "JOR"], ["urban", "IDN", "LKA"], ["gdp", "ARG", "PNG"], ["pop", "ARE", "CMR"], ["kids", "IRQ", "GTM"], ["age", "HTI", "TKM"], ["life", "MYS", "CZE"], ["age", "BWA", "GHA"], ["kids", "MEX", "PHL"]],
    '2026-10-29': [["urban", "BGD", "SLV"], ["net", "ITA", "MLI"], ["co2", "ECU", "NZL"], ["pop", "CAN", "LAO"], ["life", "TUN", "ARE"], ["age", "BEN", "EGY"], ["kids", "KOR", "NOR"], ["gdp", "MEX", "IDN"], ["pop", "NER", "KAZ"], ["kids", "MMR", "PHL"]],
    '2026-10-30': [["age", "BEL", "HTI"], ["co2", "CHN", "BGD"], ["urban", "RUS", "LBR"], ["net", "KGZ", "EGY"], ["gdp", "MDG", "IRQ"], ["kids", "RWA", "ZAF"], ["pop", "ARG", "THA"], ["life", "DZA", "DOM"], ["gdp", "MEX", "BLR"], ["net", "NLD", "JOR"]],
    '2026-10-31': [["co2", "ETH", "SAU"], ["gdp", "TGO", "BRA"], ["life", "KEN", "RUS"], ["net", "IDN", "MWI"], ["urban", "ZMB", "BDI"], ["age", "JOR", "NGA"], ["kids", "TUR", "VNM"], ["pop", "PRK", "ARG"], ["urban", "MRT", "MAR"], ["life", "IRN", "CHN"]],
    '2026-11-01': [["life", "IDN", "FRA"], ["net", "ETH", "RUS"], ["co2", "GBR", "SLV"], ["pop", "JPN", "TCD"], ["gdp", "KGZ", "BFA"], ["kids", "BRA", "POL"], ["urban", "AUT", "USA"], ["age", "GTM", "ZAF"], ["gdp", "MMR", "AGO"], ["co2", "VNM", "HUN"]],
    '2026-11-02': [["kids", "BEN", "FRA"], ["co2", "CHN", "AFG"], ["urban", "COL", "IDN"], ["age", "KGZ", "UGA"], ["net", "PHL", "PRT"], ["gdp", "USA", "ESP"], ["pop", "PAK", "ARG"], ["life", "URY", "TUR"], ["urban", "KHM", "KEN"], ["age", "SSD", "TGO"]],
    '2026-11-03': [["urban", "CHN", "NER"], ["net", "CAN", "IND"], ["gdp", "DEU", "IRQ"], ["co2", "SVK", "SEN"], ["kids", "EGY", "COD"], ["life", "TZA", "SYR"], ["pop", "MEX", "ESP"], ["age", "KWT", "TUR"], ["net", "UZB", "CZE"], ["pop", "VNM", "THA"]],
    '2026-11-04': [["gdp", "NER", "POL"], ["net", "PAK", "MYS"], ["kids", "MWI", "TUN"], ["life", "CHL", "VEN"], ["age", "BGD", "MOZ"], ["urban", "PHL", "BFA"], ["co2", "ESP", "KOR"], ["pop", "SWE", "BLR"], ["net", "GBR", "RUS"], ["kids", "TGO", "CMR"]],
    '2026-11-05': [["gdp", "MMR", "GRC"], ["age", "CAN", "GIN"], ["urban", "USA", "PAK"], ["net", "DEU", "CUB"], ["kids", "IND", "GHA"], ["pop", "RUS", "MDG"], ["life", "BRA", "JOR"], ["co2", "DZA", "ARG"], ["kids", "COD", "TZA"], ["co2", "NLD", "JPN"]],
    '2026-11-06': [["urban", "ARG", "EGY"], ["age", "FRA", "UGA"], ["net", "SRB", "COD"], ["gdp", "THA", "PAK"], ["kids", "IDN", "IRQ"], ["pop", "MMR", "TWN"], ["life", "IND", "VNM"], ["co2", "NGA", "SYR"], ["urban", "CIV", "PHL"], ["age", "KOR", "ESP"]],
    '2026-11-07': [["urban", "YEM", "COL"], ["pop", "BOL", "BGD"], ["co2", "ARE", "IND"], ["age", "FRA", "PHL"], ["gdp", "COD", "KEN"], ["life", "VNM", "IRN"], ["net", "RUS", "CHN"], ["kids", "BGR", "IDN"], ["life", "NGA", "NER"], ["kids", "MOZ", "CAF"]],
    '2026-11-08': [["net", "IND", "USA"], ["co2", "AFG", "ARG"], ["kids", "TCD", "VNM"], ["gdp", "THA", "ETH"], ["urban", "CHN", "MOZ"], ["life", "PRY", "IDN"], ["age", "NGA", "SYR"], ["pop", "PAK", "TUR"], ["age", "HND", "KEN"], ["net", "RUS", "DEU"]],
    '2026-11-09': [["kids", "MWI", "CHN"], ["urban", "IND", "MEX"], ["life", "BRA", "JPN"], ["net", "MAR", "KHM"], ["co2", "SSD", "SYR"], ["age", "CUB", "DEU"], ["gdp", "TKM", "ARG"], ["pop", "CAN", "ZAF"], ["co2", "IRN", "KAZ"], ["gdp", "SLE", "TZA"]],
    '2026-11-10': [["urban", "MEX", "IND"], ["kids", "MMR", "MRT"], ["pop", "GBR", "NIC"], ["net", "UGA", "LKA"], ["co2", "CIV", "BRA"], ["life", "BGD", "MNG"], ["gdp", "AGO", "ECU"], ["age", "ZMB", "BDI"], ["urban", "ESP", "RUS"], ["pop", "CHN", "NGA"]],
    '2026-11-11': [["kids", "TZA", "USA"], ["urban", "KOR", "PAK"], ["co2", "ETH", "IND"], ["gdp", "MEX", "NGA"], ["life", "FRA", "POL"], ["net", "PHL", "VNM"], ["age", "BEN", "SEN"], ["pop", "ESP", "UZB"], ["life", "CHN", "DZA"], ["gdp", "BOL", "BGD"]],
  };
  for (const [d, want] of Object.entries(SERVED)) eq(`shipped: ${d} as served`, served(d), want);
  // The deal is frozen, not just its served days (2026-11-11). Pinning only served days goes
  // stale every midnight: on 10-27 the band constants were left as "re-deal only future days",
  // and 15 days later those days had been played. So two years from launch are hashed. A
  // deliberate retune must start on a date not yet served, the way poolFile() does, and then
  // move this hash in the same commit.
  {
    const days = []; for (let d = '2026-10-26'; days.length < 731; ) { days.push(d); const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); }
    const h = (await import('node:crypto')).createHash('sha256');
    for (const d of days) h.update(d + JSON.stringify(L.roundsFor(P1, d)));
    eq('two years of tens from launch, unchanged', h.digest('hex'), 'fbd35cc1e714eb25aca3707b92c835a5e02327f5bcdf0dc98dcbc077bef35931');
    // The caps (CLOSE_FROM) moved both hashes on 2026-12-01; every day before CLOSE_FROM
    // still deals what it dealt before them (this hash was taken from the pre-cap code).
    const e = (await import('node:crypto')).createHash('sha256');
    for (const d of days.filter((d) => d < L.CLOSE_FROM)) e.update(d + JSON.stringify(L.roundsFor(L.poolFile(d) === 'data/pool-1.json' ? P1 : P, d)));
    eq('every day before the caps, dealt as before them', e.digest('hex'), 'e260610dea27063a34035943e55cf0aad8b9cd5e1a2711480a2a0826df9d774f');
    const over = days.filter((d) => d >= L.CLOSE_FROM).flatMap((d) => L.roundsFor(P, d).filter((x, k) => Math.max(P.values[x.m][x.a], P.values[x.m][x.b]) / Math.min(P.values[x.m][x.a], P.values[x.m][x.b]) > L.CLOSE[k]).map((x) => d + ' ' + x.m));
    eq('shipped: no late round from CLOSE_FROM on is further apart than its cap', over, []);
    // The deal players get: launch pool before FRESH_FROM, the fresh one from then on.
    const g = (await import('node:crypto')).createHash('sha256');
    for (const d of days) g.update(d + JSON.stringify(L.roundsFor(L.poolFile(d) === 'data/pool-1.json' ? P1 : P, d)));
    eq('two years of tens as dealt, unchanged', g.digest('hex'), '11cb1086be09714c964356420e7a75caa79d0d23153bec4b3d7a80ebcd50c8bb');
    // From COOL_FROM the page deals dayRounds (2026-12-05). Every earlier day, as dealt; the
    // year from the cutover hashed, so a retune has to move this in the same commit.
    eq('dayRounds before COOL_FROM is the deal as dealt', days.filter((d) => d < L.COOL_FROM).filter((d) => { const p = L.poolFile(d) === 'data/pool-1.json' ? P1 : P; return JSON.stringify(L.dayRounds(p, d)) !== JSON.stringify(L.roundsFor(p, d)); }), []);
    ok('the cool-down starts on a day not yet served anywhere when it shipped', L.COOL_FROM > '2026-12-06');
    const fresh = days.filter((d) => d >= L.COOL_FROM).slice(0, 365);
    const c = (await import('node:crypto')).createHash('sha256');
    for (const d of fresh) c.update(d + JSON.stringify(L.dayRounds(P, d)));
    eq('a year of tens from COOL_FROM, unchanged', c.digest('hex'), 'ff4b0e2f0f00895ce23e3eb79a5f540e79b9cf4ab260da384e1db530db98f319');
    eq('shipped: a year from COOL_FROM, full tens', fresh.filter((d) => L.dayRounds(P, d).length !== 10), []);
    const seenIn = (d) => { const s = new Set(); for (let k = 0, e = d; k < L.SEEN_DAYS; k++) { e = L.prevDay(e); for (const x of L.dayRounds(P, e)) s.add(x.a + ':' + x.m).add(x.b + ':' + x.m); } return s; };
    eq('shipped: no country two days running, a year from COOL_FROM', fresh.filter((d) => { const y = new Set(L.dayRounds(P, L.prevDay(d)).flatMap((x) => [x.a, x.b])); return L.dayRounds(P, d).some((x) => y.has(x.a) || y.has(x.b)); }), []);
    eq('shipped: no country re-asked a metric within SEEN_DAYS, a year from COOL_FROM', fresh.flatMap((d) => { const s = seenIn(d); return L.dayRounds(P, d).filter((x) => s.has(x.a + ':' + x.m) || s.has(x.b + ':' + x.m)).map((x) => d + ' ' + x.m); }), []);
  }
} else ok('shipped: site/data/pool.json and test/facts.json exist (run build.py, test/facts.py)', false);

// --- the cool-down's own bounds (bin/mutwatch, 2026-12-05) ------------------------------
// Six survivors sat on dayRounds and on roundsFor's seen/cool arms reading `same`. They were
// unjudged, not equivalent: test/equiv-sweep.mjs called neither, so the mutant and the
// original both ran zero lines of them. The checks above do not reach the bounds either, and
// not for want of days -- over the SHIPPED pool the freshness filter is thin, so the draw
// loop finds a pair within a few tries and never comes near FRESH_TRIES, and every day it is
// asked for is a real calendar day. Only a saturated exclusion set and a non-date key get
// there. COOL_FROM is 2026-12-07, so this closed before the branch dealt its first real day.
{
  const NS = 120, CS = Array.from({ length: NS }, (_, i) => [`C${i}`, `C${i}`]);
  const spool = () => ({ countries: CS, metrics: [{ id: 'net' }, { id: 'urban' }, { id: 'kids' }],
    values: { net: CS.map((_, i) => Math.floor(i / 30) * 10), urban: CS.map((_, i) => 50 + (i % 4)), kids: CS.map((_, i) => (i % 5) / 2) } });
  const cool = new Set(), seen = new Set();
  for (let i = 0; i < NS - 1; i++) { cool.add(i); for (const m of ['net', 'urban', 'kids']) seen.add(i + ':' + m); }
  // 119 of 120 countries sitting out: no fresh pair exists at all, so a full ten can only be
  // dealt by the try count passing the bound and the filter switching itself off.
  const one = L.roundsFor(spool(), '2026-12-09', 10, null, cool);
  eq('a saturated cool-down is given up on, not left undealt', one.length, 10);
  ok('giving up means cooled countries are dealt after all', one.some((x) => cool.has(x.a) || cool.has(x.b)));
  // The pin is what kills a move of the bound itself. It is deliberately NOT written in
  // terms of FRESH_TRIES: a boundary check whose input is the constant moves with the mutant
  // and can never fail. Measured 2026-12-05: `t < FRESH_TRIES` as `<=` moves this hash.
  const q = (await import('node:crypto')).createHash('sha256');
  for (const d of ['2026-12-09', '2026-12-10', '2026-12-11'])
    for (const [sa, co] of [[null, cool], [seen, null], [seen, cool]])
      q.update(d + JSON.stringify(L.roundsFor(spool(), d, 10, sa, co)));
  eq('the try bound decides a saturated deal, unchanged', q.digest('hex'),
     '3e8105b24b84aae20676f40aab28d9ffd9186d16d6fee7bdc4672e6ec2ad0d62');
  // A key past COOL_FROM that is not a calendar day: dayRounds deals forward until it passes
  // the key, never records it, and falls back. `d <= day && !m.byDay.has(day)` is the only
  // thing that stops that loop -- weakened to `||` it never terminates, so this check kills
  // that mutant by hanging (bin/mutate counts a timeout as killed). Keep the assertion on
  // the RESULT as well, so it is a real check and not just a liveness probe.
  const odd = L.dayRounds(spool(), '2027-02-30');
  eq('a non-date key past the cool-down still returns a deal', odd.length, 10);
  eq('and that deal is the unfiltered one for that key', odd, L.roundsFor(spool(), '2027-02-30'));
}

eq('times: a hand-checkable ratio is not shaved by float error (20.7 / 6.0 = 3.45 -> 3.5)', [L.times(20.7, 6), L.gap('co2', 20.7, 6.0)], ['3.5 times as high', '3.5 times as high']);
console.log(`${fail ? 'FAILED' : 'ok'}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
