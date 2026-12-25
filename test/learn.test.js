const C = require('../src/core.js');
const H = require('../src/hyrox.js');
const I = require('../src/insight.js');
const L = require('../src/health.js');
const assert = require('assert');

// ---- zones ----
const max = C.hrProfile({ age: 36 }), hrr = C.hrProfile({ age: 36, zoneMethod: 'hrr', restHr: 54 }), lt = C.hrProfile({ age: 36, zoneMethod: 'lthr', lthr: 168 });
assert.deepStrictEqual([max.tops[1], hrr.tops[1], lt.tops[1]], [129, 145, 151]);
[max, hrr, lt].forEach(p => p.tops.forEach((t, i) => assert.ok(i === 0 || t > p.tops[i - 1], p.method + ' zones rise')));
assert.strictEqual(C.hrProfile({ age: 36, zoneMethod: 'hrr' }).method, 'max', 'no resting HR falls back');
assert.strictEqual(C.hrProfile({ age: 36, zoneMethod: 'lthr', lthr: 190 }).method, 'max', 'threshold above max falls back');
assert.deepStrictEqual(C.zoneTops(184), [110, 129, 147, 166, 184], 'plain max still works');
assert.strictEqual(C.zoneBpm(C.RACE_ZONE, hrr), '152–171 bpm');
const step = Object.assign(C.hr('Run 1', 330, C.RACE_ZONE.slice()), { dist: 1000 });
C.CFG.icuMax = 0; assert.ok(/Z3-Z4 HR/.test(C.icuText({ blocks: [step] })));
C.CFG.icuMax = 184; C.CFG.hr = hrr; assert.ok(/1km 83-93% HR/.test(C.icuText({ blocks: [step] })), C.icuText({ blocks: [step] }));
C.CFG.icuMax = 0;

// ---- threshold test ----
const hrs = []; for (let i = 0; i < 3000; i++) hrs.push(i < 720 ? 125 : i < 2520 ? Math.min(168, 140 + (i - 720) / 20) : 120);
assert.strictEqual(I.lthrFromStream(hrs.map((_, i) => i), hrs).lthr, 168);
assert.strictEqual(I.lthrFromStream(null, hrs).lthr, 168);
assert.strictEqual(I.lthrFromStream(null, hrs.slice(0, 1000)), null);
assert.deepStrictEqual(I.streams([{ type: 'heartrate', data: [1] }]), { heartrate: [1] });

// ---- observed max ignores a glitch ----
const act = (d, o) => Object.assign({ id: d, type: 'Run', name: 'Morning run', start_date_local: d + 'T07:00:00', moving_time: 1800, distance: 5000, average_heartrate: 140, max_heartrate: 165 }, o);
assert.strictEqual(I.observedMax([act('2026-12-01'), act('2026-12-02', { max_heartrate: 188 }), act('2026-12-03', { max_heartrate: 186 })]).bpm, 188);
assert.strictEqual(I.observedMax([act('2026-12-01'), act('2026-12-02', { max_heartrate: 211 }), act('2026-12-03', { max_heartrate: 186 })]).bpm, 186);

// ---- reviews ----
const easy = { date: '2026-12-01', sport: 'Run', type: 'easyRun', name: 'Easy run', blocks: [C.hr('Easy', 1800, [1, 2])] };
const good = I.review(easy, act('2026-12-01', { icu_hr_zone_times: [600, 1100, 100, 0, 0] })), hot = I.review(easy, act('2026-12-01', { icu_hr_zone_times: [100, 500, 900, 300, 0] }));
assert.ok(good.score >= 95 && hot.score < 65 && hot.hot, good.score + ' vs ' + hot.score);
const reps = { date: '2026-12-01', sport: 'Run', type: 'qualityRun', name: 'Run', blocks: [C.hr('Warm up', 600, [1, 2]), { repeat: 3, label: 'x', steps: [C.hr('Work', 360, [4, 4]), C.hr('Easy', 120, [1, 2])] }, C.hr('Cool', 480, [1, 1])] };
assert.ok(I.review(reps, act('2026-12-01', { moving_time: 2520, icu_hr_zone_times: [900, 600, 300, 700, 20] })).score >= 95);
assert.ok(I.review(reps, act('2026-12-01', { moving_time: 2520, icu_hr_zone_times: [1500, 900, 120, 0, 0] })).cold);
assert.ok(I.review(easy, act('2026-12-01', { moving_time: 700, icu_hr_zone_times: [300, 400, 0, 0, 0] })).score < 75, 'cut short');
assert.strictEqual(I.review(easy, null), null);
// zones changed since: fall back to average heart rate
const o = { hr: hrr, stale: () => true };
assert.ok(I.review(easy, act('2026-12-01', { average_heartrate: 140, icu_hr_zone_times: [50, 200, 1300, 250, 0] }), null, o).score >= 95, 'fine under the new limit');
assert.ok(I.review(easy, act('2026-12-01', { average_heartrate: 158, icu_hr_zone_times: [600, 1200, 0, 0, 0] }), null, o).hot);
assert.ok(I.review(reps, act('2026-12-01', { moving_time: 2520, max_heartrate: 174, icu_hr_zone_times: [0, 0, 900, 900, 700] }), null, o).score >= 95);

// ---- fitness trend: same heart rate, faster each week ----
const runs = []; for (let w = 0; w < 10; w++) runs.push(act(C.addDays('2026-10-05', w * 7), { distance: 4000 + w * 60, average_heartrate: 138 }), act(C.addDays('2026-10-07', w * 7), { distance: 4000 + w * 60, average_heartrate: 138 }));
const tr = I.aerobicTrend(runs, hrr, 54, '2026-12-14'); assert.ok(tr.change.sec < 0 && tr.weeks.length === 10);
const e5 = I.est5k(runs, hrr, 54, '2026-12-14'); assert.ok(e5.sec > 1300 && e5.sec < 1900, 'plausible 5k ' + e5.sec);
assert.strictEqual(I.find5k([act('2026-12-10', { distance: 5010, moving_time: 1450, average_heartrate: 168 })], hrr, [], '2026-12-14').sec, 1447);
assert.strictEqual(I.find5k([act('2026-12-10', { distance: 5010, moving_time: 1450, average_heartrate: 168 })], hrr, [{ key: '5k', date: '2026-12-10', sec: 1447 }], '2026-12-14'), null);

// ---- estimate: real splits count, home swaps don't ----
const hx = H.normalize({ on: true, date: '2027-05-16', division: 'doubles-men', goal: 4800, equip: { kb: true, wb: true, bike: true } }), plan = H.plan(hx);
const sim = (pct, f, date) => { const r = { id: 'x', kind: 'sim', pct, date, roxIncluded: true }, k = pct / 100; r.runs = plan.runs.map((x, i) => Math.round((x + plan.rox[i]) * k * f)); r.st = plan.st.map(x => Math.round(x * H.simScale(r, hx) * f)); return r; };
const est = o => H.estimate(Object.assign({}, hx, o), { today: '2027-02-01' });
assert.ok(Math.abs(est({ results: [sim(100, 1, '2027-01-25')] }).total - 4800) < 60, 'a sim on plan predicts the plan');
assert.ok(est({ results: [sim(100, 1.05, '2027-01-25')] }).total > 4950);
const skewed = sim(100, 1, '2027-01-25'); skewed.st[0] = 900; skewed.st[4] = 900; // timed swaps
assert.strictEqual(est({ results: [skewed] }).total, est({ results: [sim(100, 1, '2027-01-25')] }).total);
assert.strictEqual(H.estimate(hx, { today: '2027-02-01' }), null);
const rough = H.estimate(hx, { today: '2027-02-01', est5k: { sec: 1500 } }); assert.ok(rough.hi - rough.lo > 600 && rough.src === 'runs');

// ---- doubles ----
H.STATIONS.forEach((s, i) => { const q = H.pairSeq(i, H.pairPlan({})[s.key]); assert.ok(Math.abs(q.mine + q.theirs - s.amount) < 0.01 && q.seq.reduce((a, x) => a + x[1], 0) === s.amount, s.key); });
const link = JSON.parse(JSON.stringify(H.packShare(Object.assign({}, hx, { me: 'Sam<b>', event: 'X', custom: plan, pair: { wb: { first: 'me', me: 20, them: 10 } } }))));
const got = H.readShare(link);
assert.deepStrictEqual([got.partner, got.pair.wb, got.goal], ['Samb', { first: 'them', me: 10, them: 20 }, 4800]);
[null, {}, { v: 2 }, Object.assign({}, link, { division: 'nope' }), Object.assign({}, link, { date: 'soon' }), Object.assign({}, link, { goal: 1e9 })].forEach(x => assert.strictEqual(H.readShare(x), null));
assert.strictEqual(H.readShare(Object.assign({}, link, { custom: { runs: ['a'], st: [], rox: [] } })).custom, null);

// ---- sick, worn out, coming back ----
const T = '2027-02-10'; // a Wednesday
const S = { age: 36, planStart: '2026-12-07', schedule: H.TEMPLATE_WEEK(hx.equip), easyCeiling: true, hyrox: hx };
const days = (health, from, n, today, extra) => C.planDays(Object.assign({}, S, { health }, extra), from, n, { today: today || T });
const open = days([{ kind: 'sick', from: T }], C.addDays(T, -1), 10);
assert.ok(open[0].sport && open.slice(1, 8).every(d => !d.sport) && open[8].name !== 'Rest' , 'pauses the coming week only');
const cold = days([{ kind: 'cold', from: T }], T, 7);
assert.ok(cold.every(d => !d.hard) && cold.filter(d => d.sport && d.sport !== 'WeightTraining').every(d => C.totalSec(d.blocks) <= 1800));
const back = days([{ kind: 'sick', from: C.addDays(T, -4), to: C.addDays(T, -1) }], T, 7); // four days sick, better today
assert.deepStrictEqual(back.map(d => !!d.health), [true, true, false, true, false, false, false], 'four easier days (one is already a rest day), then normal');
assert.ok(back.slice(0, 4).every(d => !d.hard) && C.totalSec(back[0].blocks) < C.totalSec(days([], T, 1)[0].blocks));
const worn = days([{ kind: 'worn', from: T, to: C.addDays(T, 2) }], T, 4); assert.ok(worn.slice(0, 3).every(d => !d.hard) && !worn[3].health);
assert.ok(days([{ kind: 'sick', from: '2027-05-12' }], '2027-05-16', 1, '2027-05-14')[0].race, 'race day is left alone');
assert.ok(days([{ kind: 'sick', from: T }], T, 1, T, { healthSkip: { [T]: true } })[0].sport, 'a day you set yourself stays');
assert.deepStrictEqual(L.normalize([{ kind: 'x', from: T }, { kind: 'sick', from: 'bad' }, { kind: 'cold', from: T, to: '2020-01-01' }]), []);
assert.strictEqual(L.rampDays({ kind: 'sick', from: '2027-01-01', to: '2027-01-30' }), 10);

// ---- early warning ----
const well = (rhr, hrv, low) => C.dateRange(C.addDays(T, -29), T).map((id, i) => ({ id, restingHR: 54, hrv: 52, sleepSecs: 27000 })).map((w, i, a) => (i === a.length - 1 ? Object.assign(w, { restingHR: rhr, hrv }) : low && i >= a.length - 4 ? Object.assign(w, { hrv: 38, restingHR: 58, sleepSecs: 17000 }) : w));
assert.strictEqual(L.bodyCheck(well(63, 50), T).kind, 'sick'); assert.strictEqual(L.bodyCheck(well(60, 39), T).kind, 'sick');
assert.strictEqual(L.bodyCheck(well(55, 51), T), null); assert.strictEqual(L.bodyCheck(well(57, 41, true), T).kind, 'worn');
assert.strictEqual(L.bodyCheck(well(63, 50), C.addDays(T, 1)), null, 'needs this morning\'s data');

// ---- missed workouts ----
const doneBut = (skip, today) => { const acts = []; for (let d = '2026-12-07'; d < today; d = C.addDays(d, 1)) { const x = C.planDays(S, d, 1, { today: '2026-12-07' })[0]; if (x.sport && !skip.includes(d)) acts.push({ id: d, type: x.sport, start_date_local: d + 'T07:00:00', moving_time: 2400 }); } return C.planDays(S, C.addDays(today, -9), 24, { today, activities: acts }); };
let m = L.makeups(doneBut(['2027-02-11'], '2027-02-12'), '2027-02-12'); // missed Thursday's compromised run, now Friday (rest), long run Saturday
assert.deepStrictEqual(m.fits.map(f => [f.s.date, f.to, f.over]), [['2027-02-11', '2027-02-12', '']]);
m = L.makeups(doneBut(['2027-02-08', '2027-02-09'], '2027-02-10'), '2027-02-10'); // Mon + Tue missed, Wed today
const hardNext = (list, days) => list.every(f => { const at = d => days.find(x => x.date === d); return !f.s.hard || [-1, 1].every(k => { const x = at(C.addDays(f.to, k)); return !(x && x.hard && x.status !== 'missed') && !list.some(g => g !== f && g.s.hard && g.to === C.addDays(f.to, k)); }); });
assert.ok(hardNext(m.fits, doneBut(['2027-02-08', '2027-02-09'], '2027-02-10')), 'never next to a hard day');
m = L.makeups(doneBut(['2027-03-06'], '2027-03-08'), '2027-03-08'); // missed Saturday's simulation, now Monday
assert.deepStrictEqual(m.fits.map(f => [f.s.type, f.to, f.over]), [['hxSim', '2027-03-13', 'Long run']]);
assert.deepStrictEqual(L.makeups(doneBut(['2027-02-07'], '2027-02-08'), '2027-02-08'), { fits: [], drop: [] }, 'a missed easy run is not chased');
console.log('learn tests passed');
