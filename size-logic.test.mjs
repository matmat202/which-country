// node site/size-logic.test.mjs — the Mercator Trap's pure logic on made-up countries, then the
// shipped shapes.json against areas published elsewhere (CIA World Factbook totals) and against
// Mercator's own formula. Exit 1 on any failure.
//   test/plant.sh   # mutates a copy of the logic; each mutant must FAIL this suite
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const S = await import(process.env.SIZE_LOGIC ? pathToFileURL(process.env.SIZE_LOGIC).href : './size-logic.js');
const CL = await import('./country-logic.js'); // the day machinery the page walks with
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

// --- small pieces ----------------------------------------------------------------------
// ?day= reaches back to the Mercator Trap's own first day, not the main game's.
{
  const L = await import('./country-logic.js');
  eq('the first day is launch day', S.FIRST_DAY, '2026-11-03');
  eq('?day= takes launch day and later, not before', ['2026-11-02', '2026-11-03', '2026-11-15', '2026-11-16'].map((p) => L.pastDay(p, '2026-11-16', S.FIRST_DAY)), [null, '2026-11-03', '2026-11-15', null]);
  eq('the missed-day link stops at launch day', [L.missedDay('2026-11-05', () => false, S.FIRST_DAY), L.missedDay('2026-11-05', (d) => d !== '2026-11-03', S.FIRST_DAY), L.missedDay('2026-11-04', (d) => d === '2026-11-03', S.FIRST_DAY)], ['2026-11-04', '2026-11-03', null]);
}
eq('areas to two figures', [S.fmtArea(16635777), S.fmtArea(2190190), S.fmtArea(593399), S.fmtArea(64123), S.fmtArea(20480)],
  ['17 million km²', '2.2 million km²', '590,000 km²', '64,000 km²', '20,000 km²']);
eq('times', [S.times(1.19), S.times(2.5), S.times(16.53), S.times(1.951)], ['19%', '2.5 times', '17 times', '2.0 times']);
eq('the edges: a million km² and 1.95x are the bigger form', [S.fmtArea(1e6), S.fmtArea(999999), S.times(1.95), S.times(1.9499)], ['1.0 million km²', '1.0 million km²', '2.0 times', '95%']);
// The three edges above those: ten million km² and 10x drop the decimal, and the equator
// is north. Each was unguarded — 1e6 and 1.95 were tested, 1e7, 10x and 0° were not.
eq('the edges above: 10 million km² and 10x lose the decimal, 0° is north',
  [S.fmtArea(1e7), S.fmtArea(9.9e6), S.times(10), S.times(10.4), S.latText(0), S.latText(-0.2)],
  ['10 million km²', '9.9 million km²', '10 times', '10 times', '0°N', '0°S']);
eq('latitude', [S.latText(55.4), S.latText(-7.2), S.latText(0.2)], ['55°N', '7°S', '0°N']);
eq('bigger both ways', [S.biggerIndex(3, 2), S.biggerIndex(2, 3)], [0, 1]);
eq('right and wrong picks', [S.isRight(3, 2, 0), S.isRight(3, 2, 1), S.isRight(2, 3, 1)], [true, false, true]);

// Made-up countries: t is true area, m Mercator area. K and N are the trap (N drawn bigger, K bigger).
const C = (name, t, m, lat, w = 10, h = 10) => ({ name, code: name, pop: 0, t, m, lat, w, h, d: '' });
const K = C('Kenya', 590000, 594000, 1), N = C('Norway', 390000, 3700000, 68, 30, 80);
ok('a trap is a trap', S.isTrap(K, N) && S.isTrap(N, K));
ok('an honest pair is not', !S.isTrap(C('a', 2, 2, 0), C('b', 1, 1, 0)));
eq('trap verdict, either order', [S.verdict(K, N), S.verdict(N, K)].map((v) => v.slice(0, 60)),
  Array(2).fill('Kenya is 51% bigger: 590,000 km² to 390,000 km². Mercator dr'));
eq('trap verdict explains', S.verdict(N, K), 'Kenya is 51% bigger: 590,000 km² to 390,000 km². Mercator draws Norway 6.2 times bigger: at 68°N it inflates area 9.5×, and at 1°N only 1.0×.');
eq('honest verdict', S.verdict(C('Canada', 9.9e6, 4e7, 60), C('Brazil', 8.5e6, 9e6, -10)),
  'Canada is 16% bigger: 9.9 million km² to 8.5 million km². The map tells the truth this time.');
// Scales: one px/km for both, the larger box fills; honest rescales by sqrt(t/m).
const [sk, sn] = S.scales(K, N, 100, 100, false);
eq('one scale for both, fitted to the taller', [sk, sn], [100 / 80, 100 / 80]);
// and fitted to the wider when width binds: every box above is taller than the frame is
// wide for it, so a broken width term went unseen (mutwatch DIFFERS, 2026-12-11)
eq('fitted to the wider when width binds', S.scales({ ...K, w: 200, h: 50 }, { ...N, w: 40, h: 40 }, 100, 100, false), [0.5, 0.5]);
const [hk, hn] = S.scales(K, N, 100, 100, true);
ok('honest: drawn areas in the ratio of true areas', Math.abs((hk * hk * K.m) / (hn * hn * N.m) - K.t / N.t) < 1e-9, `${hk} ${hn}`);
ok('honest: the biggest drawn still fits', Math.max(hk * K.w, hk * K.h, hn * N.w * 1, hn * N.h) <= 100 + 1e-9 && Math.max(hk * K.h, hn * N.h, hk * K.w, hn * N.w) > 99.9);
eq('share', S.shareText('2026-11-03', [true, false, true]), 'Mercator Trap 2026-11-03: 2/3\n🟩🟥🟩');

// pairs(): the gates on gaps and latitude, on a hand-built world.
const W = [
  C('Equa', 100000, 100000, 0),     // 0
  C('Nord', 80000, 300000, 60),     // 1: trap with Equa (Equa 1.25x bigger, Nord drawn 3x bigger)
  C('Twin', 90000, 95000, 2),       // 2: Equa only 1.11x bigger, and Twin only 1.13x Nord: below TRUE_GAP
  C('Big', 200000, 600000, 55),     // 3: honest over Equa (2x, drawn bigger, 55° nearer a pole)
  C('Huge', 600000, 610000, 5),     // 4: 6x Equa, too easy to be honest; Nord is drawn smaller, so no trap
  C('Mid', 150000, 160000, 10),     // 5: Big over Mid is 1.33x, but only 45° apart and drawn 3.75x: honest
  C('Lean', 120000, 170000, 30),    // 6: honest under Big; honest over Equa and Twin (30° and 28° nearer a pole); trap under Nord
  C('Vast', 400000, 1600000, 60),   // 7: 2.7-4.4x Equa, Twin, Mid and Lean from nearer a pole: walkovers, never honest; trap under Huge
];
const P = S.pairs(W);
const key = (l) => l.map(([a, b]) => `${W[a].name}>${W[b].name}`).sort();
eq('traps', key(P.traps), ['Equa>Nord', 'Huge>Vast', 'Lean>Nord', 'Mid>Nord']);
ok('a gap under TRUE_GAP is never dealt', ![...P.traps, ...P.honest].some(([a, b]) => W[a].t / W[b].t < S.TRUE_GAP));
ok('an honest pair needs its bigger nearer a pole', P.honest.every(([a, b]) => Math.abs(W[a].lat) - Math.abs(W[b].lat) >= S.HONEST_LAT));
eq('honest', key(P.honest), ['Big>Equa', 'Big>Lean', 'Big>Mid', 'Big>Twin', 'Lean>Equa', 'Lean>Twin']);
ok('an honest pair is never a walkover', P.honest.every(([a, b]) => W[a].t / W[b].t <= S.HONEST_MAX));

// --- the shipped outlines ---------------------------------------------------------------
const shapes = JSON.parse(readFileSync(here('./data/shapes.json'), 'utf8'));
const CS = shapes.countries, by = Object.fromEntries(CS.map((c) => [c.name, c]));
ok('about 150 countries', CS.length >= 140 && CS.length <= 170, CS.length);
ok('none under 20,000 km²', CS.every((c) => c.t >= 20000));
ok('most populous first', CS.every((c, k) => !k || CS[k - 1].pop >= c.pop));
// Published total areas (CIA World Factbook, km²). 1:110m outlines are coarse, so within 7%.
const PUBLISHED = { Russia: 17098242, Canada: 9984670, 'United States': 9833517, China: 9596960, Brazil: 8515770, Australia: 7741220,
  India: 3287263, Greenland: 2166086, 'DR Congo': 2344858, Kenya: 580367, France: 551500, Lithuania: 65300, Panama: 75420, Iceland: 103000 };
for (const [n, a] of Object.entries(PUBLISHED)) ok(`${n} area is about right`, by[n] && Math.abs(by[n].t / a - 1) < 0.07, by[n] && `${by[n].t} vs ${a}`);
// Mercator's own formula: a small country's area grows by sec²(latitude).
for (const n of ['Lithuania', 'Panama', 'Iceland', 'Kenya', 'Uruguay']) {
  const c = by[n], sec2 = 1 / Math.cos((c.lat * Math.PI) / 180) ** 2;
  ok(`${n} inflated by sec² of its latitude`, Math.abs(c.m / c.t / sec2 - 1) < 0.06, `${(c.m / c.t).toFixed(2)} vs ${sec2.toFixed(2)}`);
}
ok('Greenland inflated more than ten times', by.Greenland.m / by.Greenland.t > 10);
ok('every outline has a path', CS.every((c) => /^M-?\d+,-?\d+(L-?\d+,-?\d+)+Z/.test(c.d) && c.w > 0 && c.h > 0));
ok('no contested territory', !CS.some((c) => /Sahara|Falkland|Cyprus|Somaliland|Antarctic/.test(c.name)));
const SP = S.pairs(CS);
ok('a month of traps at least', SP.traps.length >= 300, SP.traps.length);
// A year of days: always seven traps and three honest pairs, nobody twice, and both sides used.
let left = 0, bad = [];
const t0 = new Date('2026-11-03T12:00:00');
for (let k = 0; k < 365; k++) {
  const day = new Date(t0.getTime() + k * 864e5).toISOString().slice(0, 10);
  const R = S.dayRounds(CS, day, SP);
  const traps = R.filter(({ a, b }) => S.isTrap(CS[a], CS[b])).length;
  const ids = R.flatMap(({ a, b }) => [a, b]);
  if (R.length !== 10 || traps !== 7 || new Set(ids).size !== 20) bad.push([day, R.length, traps, new Set(ids).size]);
  left += R.filter(({ a, b }) => CS[a].t > CS[b].t).length;
}
eq('every day of a year: ten rounds, seven traps, twenty countries', bad.slice(0, 3), []);
ok('the bigger is on the left about half the time', left > 3650 * 0.45 && left < 3650 * 0.55, left);
eq('a day is the same ten every time', S.roundsFor(CS, '2026-11-03'), S.roundsFor(CS, '2026-11-03'));
ok('two days differ', JSON.stringify(S.roundsFor(CS, '2026-11-03')) !== JSON.stringify(S.roundsFor(CS, '2026-11-04')));
const days = Array.from({ length: 30 }, (_, k) => new Date(t0.getTime() + k * 864e5).toISOString().slice(0, 10));
const firsts = new Set(days.map((d) => { const [x] = S.roundsFor(CS, d); return [x.a, x.b].sort().join(); }));
ok('a month opens on many different pairs', firsts.size >= 20, firsts.size);
// The trap does not reduce to "pick the one nearer the equator": that rule loses every honest round.
const naive = days.flatMap((d) => S.roundsFor(CS, d)).map(({ a, b }) => {
  const pick = Math.abs(CS[a].lat) <= Math.abs(CS[b].lat) ? 0 : 1;
  return S.isRight(CS[a].t, CS[b].t, pick);
});
ok('"nearer the equator" scores at most 8 of 10', naive.filter(Boolean).length / days.length <= 8, naive.filter(Boolean).length / days.length);

// --- the pair rules at their edges, which the shipped countries never sit on ---------------
{
  const c = (name, t, m, lat) => ({ name, code: name, t, m, lat, w: 100, h: 80 });
  const codes = (P) => [P.traps, P.honest].map((l) => l.map(([a, b]) => a + '>' + b).join());
  // 1.15x truly bigger and drawn 1.3x smaller is a trap: both "at least"s include the edge
  eq('a trap at exactly TRUE_GAP and TRAP_GAP', codes(S.pairs([c('big', 1150, 1000, 0), c('small', 1000, 1300, 50)])), ['0>1', '']);
  // honest: 2.5x bigger, drawn bigger, its bigger one exactly 15 degrees further from the equator
  eq('honest at exactly HONEST_MAX and HONEST_LAT', codes(S.pairs([c('big', 2500, 2000, -45), c('small', 1000, 1000, 30)])), ['', '0>1']);
  eq('drawn the same size is neither', codes(S.pairs([c('big', 2500, 1000, 60), c('small', 1000, 1000, 0)])), ['', '']);
  eq('drawn 1.2x bigger, short of a trap, is neither', codes(S.pairs([c('big', 2500, 1000, 60), c('small', 1000, 1200, 0)])), ['', '']);
  // equal drawn sizes: the product is 0, no trap; a ratio would divide by 0 and call it one
  ok('equal drawn sizes are no trap either way', !S.isTrap(c('a', 1, 5, 0), c('b', 2, 5, 0)) && !S.isTrap(c('a', 2, 5, 0), c('b', 1, 5, 0)));
  ok('equal areas are no trap, nor is a small same-way gap', !S.isTrap(c('a', 5, 9, 0), c('b', 5, 1, 0)) && !S.isTrap(c('a', 1.5, 2, 0), c('b', 1, 1, 0)));
  eq('a tie goes to the left', [S.biggerIndex(7, 7), S.verdict(c('Left', 7, 7, 0), c('Right', 7, 7, 0)).startsWith('Left is')], [0, true]);
  // too few countries: rounds go missing (all 90 of these days are short), and how the search
  // gives up decides every later draw, so the days are pinned by hash
  const { createHash } = await import('node:crypto');
  const out = []; let short = 0;
  for (const size of [6, 12, 20]) {
    const sub = CS.filter((_, i) => i % Math.floor(CS.length / size) === 0).slice(0, size);
    for (let k = 0; k < 30; k++) { const r = S.roundsFor(sub, 'd' + k); out.push(r); if (r.length < 10) short++; }
  }
  eq('small sets run dry and deal the same (hash)', [short, createHash('sha256').update(JSON.stringify(out)).digest('hex')], [90, 'be6241edd66bf385198d735e009988bd8179f8e3f11276ed0d25a43a3f6b5718']);
}

// --- the days already served keep their ten (2026-11-11) ---------------------------------
// Live since 2026-11-03; size-logic.js, country-logic.js, shapes.json and size-app.js read
// byte-identical to the live site on 2026-11-11, shapes.json unchanged in git since launch.
// A day's ten draw from every pair, so a new country or a re-measured area re-deals all of
// them: data changes need a day-gated file (which-way's SERIES_FILES) and must move the hash.
{
  const { createHash } = await import('node:crypto');
  const SERVED = {
    '2026-11-03': 'LTU/PAN LKA/NLD PAK/KEN PNG/GBR VNM/BLR ZMB/UKR LAO/DEU JPN/FIN TCD/SWE SDN/DZA',
    '2026-11-04': 'IND/KAZ BLR/MYS GBR/PNG SWE/NGA CHE/TGO MWI/SYR ARE/BGR MOZ/FRA ALB/EST AUT/ERI',
    '2026-11-05': 'UKR/MMR TUR/PRY FIN/TZA CHE/LKA VNM/ROU MAR/GAB ESP/SDS MYS/JPN NLD/DOM GBR/CIV',
    '2026-11-06': 'FRA/SWE LVA/ALB IRN/TCD UKR/ZMB FIN/MMR GBR/ZWE NLD/LKA POL/CMR BLR/BFA NZL/HND',
    '2026-11-07': 'LBR/SYR NLD/TGO KOR/SLE BDI/TWN HND/CZE UZB/KEN THA/GBR POL/CMR FIN/TCD MMR/UKR',
    '2026-11-08': 'TGO/DNK VNM/GBR IND/IDN UZB/MYS LAO/IRQ TKM/KEN PER/SWE MNG/MEX JPN/PNG NOR/MRT',
    '2026-11-09': 'FIN/UZB CHL/PNG POL/ZWE SWE/MOZ BEN/LVA IRQ/DEU PHL/ESP GBR/VNM ECU/MAR CUB/AUT',
    '2026-11-10': 'MOZ/SWE IRQ/POL LKA/ARE DEU/UGA UKR/NGA UZB/KEN SVK/TGO DOM/BEL THA/GBR ZWE/ECU',
    '2026-11-11': 'GEO/ARE KAZ/SAU CZE/MWI MDG/DEU SWE/BWA IRQ/PHL GBR/ZWE FIN/MLI DOM/NLD TUN/SLE',
  };
  for (const [d, want] of Object.entries(SERVED)) eq(`${d}: the ten served`, S.roundsFor(CS, d, S.ROUNDS, SP).map(({ a, b }) => CS[a].code + '/' + CS[b].code).join(' '), want);
  const h = createHash('sha256');
  for (let d = '2026-11-03', k = 0; k < 731; k++) { h.update(d + JSON.stringify(S.roundsFor(CS, d, S.ROUNDS, SP))); const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); }
  eq('two years of tens from launch, unchanged', h.digest('hex'), '6a60aabf058e1f81a60ac9c82d4210cc167ccb5f9d4091094a6cb695f9151f6d');
  // Every day already served, through the eve of FRESH_FROM, deals as it did: the record re-scores them.
  const served = [];
  for (let d = '2026-11-03'; d < '2026-12-03'; d = CL.nextDay(d)) served.push(d);
  eq('served days: 30, launch to 2026-12-02', [served.length, served.at(-1)], [30, '2026-12-02']);
  eq('every served day deals as before FRESH_FROM', served.filter((d) => JSON.stringify(S.dayRounds(CS, d, SP)) !== JSON.stringify(S.roundsFor(CS, d, S.ROUNDS, SP))), []);
  eq('pair counts', [SP.traps.length, SP.honest.length], [358, 861]);
  // keyOf compares the two areas, and its tie-break is unreachable BY CONSTRUCTION, not by
  // luck of the table: pairs() drops anything under TRUE_GAP, so no dealt pair can have equal
  // areas. Measured 2026-12-02 (bin/mutwatch): 0 ties in 6,595 keyOf calls, over the shipped
  // pool and over pools built with duplicate areas. Asserted so that lowering TRUE_GAP to 1
  // reds here instead of silently making an accepted equivalent mutant live again.
  {
    const ratio = ([a, b]) => CS[a].t / CS[b].t;
    const all = [...SP.traps, ...SP.honest];
    ok('every pair is TRUE_GAP apart, so no dealt pair can tie', Math.min(...all.map(ratio)) >= S.TRUE_GAP, Math.min(...all.map(ratio)));
    ok('TRUE_GAP is above 1, which is what makes the tie unreachable', S.TRUE_GAP > 1, S.TRUE_GAP);
  }
  // The record re-scores each finished day. Scored here from the served codes and the raw areas.
  const code = Object.fromEntries(CS.map((c) => [c.code, c]));
  const want = (d, picks) => SERVED[d].split(' ').reduce((n, ab, k) => { const [A, B] = ab.split('/').map((x) => code[x]); return n + ((A.t >= B.t ? 0 : 1) === picks[k] ? 1 : 0); }, 0);
  const lefts = Array(10).fill(0), mixed = [0, 1, 1, 0, 1, 0, 0, 1, 1, 0];
  for (const d of ['2026-11-07', '2026-11-10']) for (const p of [lefts, mixed]) eq(`${d}: day score of ${p.join('')}`, S.dayScore(CS, d, p, SP), want(d, p));
  eq('a perfect day scores ten', S.dayScore(CS, '2026-11-09', SERVED['2026-11-09'].split(' ').map((ab) => { const [A, B] = ab.split('/').map((x) => code[x]); return A.t >= B.t ? 0 : 1; }), SP), 10);
  ok('the two pick lists score differently somewhere', ['2026-11-07', '2026-11-10'].some((d) => want(d, lefts) !== want(d, mixed)));
  eq('an unfinished day has no score', [S.dayScore(CS, '2026-11-07', [0, 1, 0], SP), S.dayScore(CS, '2026-11-07', null, SP)], [null, null]);
}

// --- from 2026-12-03 no pair comes back within two weeks (dayRounds) ---------------------
// A pair's reveal gives its answer away, and before this 17.6% of a year's rounds repeated a
// pair from the week before (Germany/Thailand 44 times). Counted here from the deals alone.
{
  const { createHash } = await import('node:crypto');
  const pk = ({ a, b }) => [a, b].sort((x, y) => x - y).join('-');
  const days = [];
  for (let d = '2026-11-19'; days.length < 14 + 400; d = CL.nextDay(d)) days.push(d); // 14 served days before the switch
  const deals = days.map((d) => S.dayRounds(CS, d, SP).map(pk));
  let rep = 0, total = 0, oldRep = 0, back = [];
  days.forEach((d, i) => {
    if (d < '2026-12-03') return;
    for (const p of deals[i]) { total++; if (deals.slice(i - 14, i).some((x) => x.includes(p))) { rep++; back.push(d + ' ' + p); } }
  });
  eq('400 days from 2026-12-03: no pair seen in the 14 days before', [total, rep, back.slice(0, 3)], [4000, 0, []]);
  // the window does reach back across the switch, into days roundsFor dealt
  const eve = new Set(deals.slice(0, 14).flat()), first = deals[14];
  ok('2026-12-03 avoids the 14 served days before it', days[14] === '2026-12-03' && first.every((p) => !eve.has(p)), first);
  // the same days, dealt without the window, do repeat: the check above is not vacuous
  const plain = days.map((d) => S.roundsFor(CS, d, S.ROUNDS, SP).map(pk));
  plain.forEach((ps, i) => { if (i >= 14) for (const p of ps) if (plain.slice(i - 14, i).some((x) => x.includes(p))) oldRep++; });
  ok('dealt without the window, hundreds would repeat', oldRep > 500, oldRep);
  ok('and the window still deals often-seen pairs again later', deals.slice(14).flat().length > new Set(deals.slice(14).flat()).size);
  // order of asking must not matter: a fresh pair set asked for a late day first, then an early one
  const SP2 = S.pairs(CS);
  const late = JSON.stringify(S.dayRounds(CS, '2027-06-01', SP2)), early = JSON.stringify(S.dayRounds(CS, '2026-12-10', SP2));
  eq('a late day asked first deals as when walked to', [late, early], [JSON.stringify(S.dayRounds(CS, '2027-06-01', SP)), JSON.stringify(S.dayRounds(CS, '2026-12-10', SP))]);
  eq('not a calendar day falls back to its seed', S.dayRounds(CS, '2026-12-32', SP), S.roundsFor(CS, '2026-12-32', S.ROUNDS, SP));
  eq('practice keys are not dated days', S.dayRounds(CS, 'practice-abc', SP), S.roundsFor(CS, 'practice-abc', S.ROUNDS, SP));
  // dayScore scores the deal actually served
  const d = '2026-12-20', R = S.dayRounds(CS, d, SP), best = R.map(({ a, b }) => S.biggerIndex(CS[a].t, CS[b].t));
  ok('2026-12-20 differs from its unwindowed deal', JSON.stringify(R) !== JSON.stringify(S.roundsFor(CS, d, S.ROUNDS, SP)));
  eq('a perfect pick of the served 2026-12-20 scores ten', S.dayScore(CS, d, best, SP), 10);
  const h = createHash('sha256'); for (let i = 14; i < 14 + 365; i++) h.update(days[i] + JSON.stringify(S.dayRounds(CS, days[i], SP)));
  eq('a year of tens from 2026-12-03, pinned', h.digest('hex'), 'c59a308899b4b6877087a55ec5ef461b0e43df24c9fcb5e4c044359a756309cf'); // re-pinned 2026-12-07: refPairs re-deals from 12-09 (12-03..12-08 pinned below)
}

// --- from 2026-12-04 a country sits out the two days after it is dealt (dayRounds) ------------
// byFame squares the draw, so before this Sweden came up on 77% of days and Norway and Finland
// on ~70%: a daily player saw the same three countries every week. Counted from the deals alone.
{
  const days = [];
  for (let d = '2026-12-04'; days.length < 400; d = CL.nextDay(d)) days.push(d);
  const seen = (R) => R.flatMap(({ a, b }) => [a, b]);
  const deals = days.map((d) => seen(S.dayRounds(CS, d, SP)));
  const back = [];
  deals.forEach((cs, i) => { for (const c of cs) for (let k = 1; k <= 2 && i - k >= 0; k++) if (deals[i - k].includes(c)) back.push(days[i] + ' ' + CS[c].name); });
  eq('400 days from 2026-12-04: no country seen in the 2 days before', [deals.flat().length, back.slice(0, 3)], [8000, []]);
  // the cool-down reaches back across its own switch, into 2026-12-03's and 12-02's deals
  const eve = new Set([...seen(S.dayRounds(CS, '2026-12-03', SP)), ...seen(S.dayRounds(CS, '2026-12-02', SP))]);
  ok('2026-12-04 avoids every country of 12-02 and 12-03', deals[0].every((c) => !eve.has(c)), deals[0].filter((c) => eve.has(c)));
  const share = (ds) => Math.max(...[...new Set(ds.flat())].map((c) => ds.filter((x) => x.includes(c)).length)) / ds.length;
  ok('no country in more than a third of days', share(deals) <= 1 / 3 + 1e-9, share(deals));
  // the same days dealt with only the pair window do pile up: the checks above are not vacuous
  const plain = days.map((d) => seen(S.roundsFor(CS, d, S.ROUNDS, SP)));
  ok('dealt without the cool-down, one country is in over 60% of days', share(plain) > 0.6, share(plain));
  // When every country is cooling, the deal gives way rather than come up short: the
  // `t < 2000` half of the loop's guard stops enforcing `cool` for the last 2000 of the
  // 4000 draws, so a slot that cannot be filled without a cooled country still fills.
  //
  // PINNED, not counted. Asserting only `.length === 10` left both mutants of that
  // threshold alive in mutwatch's 2026-12-03 re-score (`< -> <=` and `2000 -> 2001`,
  // both DIFFERS, so neither is equivalent): ten pairs come back whichever draw the
  // hatch opens on, and the length is the one thing the boundary cannot change. The
  // WHICH is what moves -- off-by-one in the threshold shifts the first unenforced draw
  // from t=2000 to t=2001 and the whole deal with it. Both mutants give
  // '97,107 6,113 46,31 ...' against the real '1,63 86,11 116,44 ...'.
  const allCool = S.roundsFor(CS, '2026-12-05', S.ROUNDS, SP, null, new Set(CS.map((_, i) => i)));
  eq('all countries cooling still deals ten', allCool.length, 10);
  eq('...and deals THESE ten: the draw the escape hatch opens on is pinned',
    allCool.map(({ a, b }) => a + ',' + b).join(' '),
    '1,63 86,11 116,44 24,18 72,20 76,93 10,113 68,119 17,50 41,122');
  // the day served before the switch is the one players already have
  eq('2026-12-03 deals as served', S.dayRounds(CS, '2026-12-03', SP).map(({ a, b }) => a + ',' + b).join(' '),
    '30,15 16,113 17,51 60,14 107,85 67,110 66,83 101,112 19,39 20,25');
}

// --- from 2026-12-09 the published areas must agree (refPairs) --------------------------------
// The outlines are what the game measures, and Natural Earth's put Morocco at 592,000 km²
// (with part of Western Sahara; 446,550 recognised) and Somalia at 486,000 (without
// Somaliland; 637,657), so honest rounds said Ukraine and Botswana beat Somalia.
{
  const { createHash } = await import('node:crypto');
  const c = (name, t, r) => ({ name, code: name, t, m: t, lat: 0, w: 10, h: 10, r });
  // the edges: REF_GAP and REF_OFF both "at most"/"at least", and no r is no deal
  eq('an outline just inside REF_OFF either way is dealt; past it, or with no r, is not',
    [c('a', 1150, 1000), c('b', 851, 1000), c('c', 1151, 1000), c('d', 849, 1000), c('e', 1000), c('f', 1000, 0)].map(S.outlineTrue),
    [true, true, false, false, false, false]);
  const pair = (rBig) => { const W = [c('big', rBig, rBig), c('small', 1000, 1000)], Q = S.refPairs(W, { traps: [[0, 1]], honest: [[0, 1]] }); return [Q.traps.length, Q.honest.length]; };
  eq('published areas exactly REF_GAP apart deal; closer, or the wrong way, do not',
    [pair(1050), pair(1049), pair(999), pair(3000)], [[1, 1], [0, 0], [0, 0], [1, 1]]);
  // the outline gate alone: the order is right both times, one outline is 30% off
  eq('a far-off outline is refused even when the order is right',
    [S.refPairs([c('big', 2000, 2000), c('small', 1000, 1000)], { traps: [[0, 1]], honest: [] }).traps.length,
     S.refPairs([c('big', 2000, 2000), c('small', 1000, 1300)], { traps: [[0, 1]], honest: [] }).traps.length,
     S.refPairs([c('big', 2000, 2600), c('small', 1000, 1000)], { traps: [[0, 1]], honest: [] }).traps.length],
    [1, 0, 0]);
  // the shipped figures
  const by = Object.fromEntries(CS.map((x) => [x.name, x]));
  // the card's published line: shown only past 5% either way, never with no r
  eq('the published area is shown past 5% off, either way, and not at or inside it',
    [c('a', 1051, 1000), c('b', 1050, 1000), c('c', 949, 1000), c('d', 950, 1000), c('e', 1000), c('f', 1000, 0), c('g', 460000, 527968)].map(S.published),
    ['published 1,000 km²', '', 'published 1,000 km²', '', '', '', 'published 530,000 km²']);
  eq('the shipped cards that carry a published area', CS.filter((x) => S.published(x)).length, 29);
  eq('Yemen and Serbia print their published areas', ['Yemen', 'Serbia', 'Sweden'].map((n) => S.published(by[n])), ['published 530,000 km²', 'published 88,000 km²', '']);
  eq('published areas of the outlines that disagree', ['Morocco', 'Somalia', 'Ukraine', 'Albania', 'Solomon Islands'].map((n) => by[n].r), [446550, 637657, 603550, 28750, 28446]);
  eq('the recap carries the published area where the card does, and only there',
    [c('a', 1051, 1000), c('b', 1050, 1000), c('e', 1000)].map(S.recapArea).concat(['Ukraine', 'Sweden'].map((n) => S.recapArea(by[n]))),
    ['1,100 km² (published 1,000 km²)', '1,100 km²', '1,000 km²', '570,000 km² (published 600,000 km²)', '450,000 km²']);
  ok('every shipped recap figure starts with the outline area and adds exactly the card line',
    CS.every((x) => S.recapArea(x) === S.fmtArea(x.t) + (S.published(x) ? ` (${S.published(x)})` : '')));
  ok('every country has a published area', CS.every((x) => x.r > 0), CS.filter((x) => !(x.r > 0)).map((x) => x.name));
  eq('not dealt from REF_FROM: the outlines over 15% off', CS.filter((x) => !S.outlineTrue(x)).map((x) => x.name).sort(), ['Ireland', 'Morocco', 'New Caledonia', 'Somalia']);
  const RP = S.refPairs(CS, SP);
  eq('pair counts once checked', [RP.traps.length, RP.honest.length], [339, 816]);
  // a year and more of days from the switch: every dealt pair is one the published areas back
  const days = [];
  for (let d = S.REF_FROM; days.length < 400; d = CL.nextDay(d)) days.push(d);
  const wrong = (R) => R.filter(({ a, b }) => { const [A, B] = CS[a].t >= CS[b].t ? [CS[a], CS[b]] : [CS[b], CS[a]]; return !(S.outlineTrue(A) && S.outlineTrue(B) && A.r >= S.REF_GAP * B.r); });
  const bad = days.flatMap((d) => wrong(S.dayRounds(CS, d, SP)).map(({ a, b }) => d + ' ' + CS[a].name + '/' + CS[b].name));
  eq('400 days from REF_FROM: no pair the published areas disagree with', bad.slice(0, 3), []);
  // the same days dealt from every pair do hold some: the check above is not vacuous
  const before = days.flatMap((d) => wrong(S.roundsFor(CS, d, S.ROUNDS, SP)));
  ok('dealt from every pair, dozens would be wrong', before.length > 30, before.length);
  ok('and those 400 days are still full tens of seven traps', days.every((d) => { const R = S.dayRounds(CS, d, SP); return R.length === 10 && R.filter(({ a, b }) => S.isTrap(CS[a], CS[b])).length === 7; }));
  // the eve and before are untouched: 12-03 to 12-08, hashed from the code before the switch
  const h = createHash('sha256');
  for (let d = '2026-12-03'; d < S.REF_FROM; d = CL.nextDay(d)) h.update(d + JSON.stringify(S.dayRounds(CS, d, SP)));
  eq('2026-12-03 to 12-08 deal as before REF_FROM', h.digest('hex'), 'df7593d1c788a59a9c6ae1ef46fb75a78b77731939a15bdf1dc3cb4ac33c1bce');
  eq('REF_FROM is a day no time zone had reached when it shipped', S.REF_FROM, '2026-12-09');

  // The window the reference check came too late for. REF_FROM filters days from 12-09 on;
  // 2026-11-03..12-08 were dealt from every pair and stay replayable via ?day=, so whatever
  // is wrong in them is still reachable. Counted in DECISION units -- not how far an area
  // is off, but how often the published figures answer the round the other way than the
  // game marks right -- that window holds exactly one, and it is the case the gate above
  // was written for. SAY IT PLAINLY, because the next reader will find the contradiction
  // and otherwise spend a session rediscovering it: that round IS WRONG. Natural Earth
  // draws Morocco with part of Western Sahara, so its outline (592,487) beats Thailand's
  // (511,935) while the published areas run the other way (446,550 against 513,115), and
  // the card says "Morocco is 1.2x bigger: 590,000 km2 to 510,000 km2". It is KEPT, not
  // missed. Fixing it is what costs too much: refusing that pair re-deals
  // 2026-12-03 onward through the FRESH/COOL chain and rewrites tens already played. Named
  // here so a refetch of data/areas.json that turns a second round cannot land unnoticed.
  const flipped = (lo, n) => {
    const out = [];
    for (let d = lo, k = 0; n ? k < n : d < S.REF_FROM; k++, d = CL.nextDay(d))
      for (const { a, b } of S.dayRounds(CS, d, SP)) {
        const [A, B] = CS[a].t >= CS[b].t ? [CS[a], CS[b]] : [CS[b], CS[a]];
        if (!(A.r > B.r)) out.push(d + ' ' + A.name + '>' + B.name);
      }
    return out;
  };
  eq('before REF_FROM one round is answered the other way by the published areas',
    flipped(S.FIRST_DAY, 0), ['2026-12-03 Morocco>Thailand']);
  // the same predicate over the days the gate does cover: 0 here is the gate working, and
  // the line above proves the predicate can fire, so neither reading is vacuous
  eq('from REF_FROM none are', flipped(S.REF_FROM, 400), []);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
