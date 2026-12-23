const C = require('../src/core.js');
const H = require('../src/hyrox.js');
const assert = require('assert');

const hx = H.normalize({ on: true, date: '2027-05-16', event: 'HYROX Chicago', division: 'doubles-men', goal: 80 * 60, equip: { kb: true, wb: true, bike: true } });
const settings = { age: 36, planStart: '2026-12-07', schedule: H.TEMPLATE_WEEK(hx.equip), easyCeiling: true, hyrox: hx };

// split model adds up to the goal, for every division and a spread of goals
Object.keys(H.DIVS).forEach(d => {
  [60, 75, 90, 120].forEach(min => {
    const p = H.plan(H.normalize({ division: d, goal: min * 60 }));
    assert.strictEqual(H.planTotal(p), min * 60, d + ' ' + min);
    assert.ok(p.runs.every(x => x > 0) && p.st.every(x => x > 0) && p.rox.every(x => x > 0));
  });
});
// faster goals spend relatively less time on wall balls
const fast = H.plan(H.normalize({ division: 'open-men', goal: 65 * 60 })), slow = H.plan(H.normalize({ division: 'open-men', goal: 110 * 60 }));
assert.ok(fast.st[7] / H.planTotal(fast) < slow.st[7] / H.planTotal(slow));

// fitToGoal keeps the shape and lands on the goal
const custom = H.plan(hx); custom.st[7] += 60;
const fit = H.fitToGoal(custom, 82 * 60);
assert.strictEqual(H.planTotal(fit), 82 * 60);

// segments: 16 laps simple, 32 with Roxzone laps, cumulative clock ends on the total
const p = H.plan(hx);
const simple = H.segments(p, false), rox = H.segments(p, true);
assert.strictEqual(simple.length, 16); assert.strictEqual(rox.length, 32);
assert.strictEqual(simple[15].by, H.planTotal(p)); assert.strictEqual(rox[31].by, H.planTotal(p));

// phases: calendar weeks to a Sunday race
assert.strictEqual(H.phaseOf('2027-05-16', hx).key, 'race');
assert.strictEqual(H.phaseOf('2027-05-11', hx).key, 'raceweek');
assert.strictEqual(H.phaseOf('2027-05-08', hx).key, 'taper');
assert.strictEqual(H.phaseOf('2027-04-01', hx).key, 'specific');
assert.strictEqual(H.phaseOf('2027-02-01', hx).key, 'build');
assert.strictEqual(H.phaseOf('2026-12-12', hx).key, 'base');
assert.strictEqual(H.phaseOf('2027-05-18', hx).key, 'after');

// the season: every Saturday from now to race day
const sats = [];
for (let d = '2026-12-12'; d <= '2027-05-16'; d = C.addDays(d, 7)) sats.push(C.planDays(settings, d, 1, { today: d })[0]);
const sims = sats.filter(s => s.type === 'hxSim').map(s => s.date + ' ' + s.simPct);
console.log('simulations:', sims.join(', '));
assert.deepStrictEqual(sims, ['2027-03-06 50', '2027-03-27 50', '2027-04-10 75', '2027-04-24 100']);

// the build never resets: outside recovery weeks, long runs only go up until the last solid week
const weekAt = (m, st, ctx) => C.planDays(st || settings, m, 7, Object.assign({ today: '2026-12-07' }, ctx || {}));
const mins = days => days.filter(d => !d.race).reduce((t, d) => t + C.totalSec(d.blocks || []), 0) / 60;
let prevLong = 0, peak = 0, totals = {};
for (let m = '2026-12-07'; m <= '2027-05-10'; m = C.addDays(m, 7)) {
  const days = weekAt(m), w = days[0].week, sat = days[5];
  totals[m] = mins(days); peak = Math.max(peak, totals[m]);
  if (sat.name === 'Long run' && !w.deload && w.race.weeksOut > 2) { const t = C.totalSec(sat.blocks); assert.ok(t >= prevLong, m + ' long run went down'); prevLong = t; }
  assert.ok(days.every((d, k) => k === 0 || !(d.hard && days[k - 1].hard)), m + ' has hard days back to back');
}
assert.strictEqual(prevLong, 75 * 60);
const cut = 1 - totals['2027-05-03'] / peak;
console.log('taper cut', Math.round(cut * 100) + '%', '| race week before race day', Math.round(totals['2027-05-10']), 'min');
assert.ok(cut >= 0.4 && cut <= 0.6);
assert.ok(totals['2027-05-10'] < totals['2027-05-03']);
// hard runs move from short repeats to threshold to race pace
const tue = m => weekAt(m)[1].name;
assert.ok(/3 min/.test(tue('2027-01-04')) && /threshold/.test(tue('2027-02-01')) && /race pace/.test(tue('2027-03-29')) && /3 × 1 km race pace/.test(tue('2027-05-03')));
// coming back from time off, a simulation turns into a long run
const did = []; for (let d = '2026-12-07'; d <= '2027-02-07'; d = C.addDays(d, 1)) { const x = weekAt(C.mondayOf(d))[C.dayIndex(d)]; if (x.sport) did.push({ type: x.sport, start_date_local: d + 'T07:00:00', moving_time: 2400 }); }
const back = C.planDays(settings, '2027-03-01', 7, { today: '2027-03-01', activities: did });
assert.strictEqual(back[0].week.status, 'back'); assert.strictEqual(back[5].name, 'Long run'); assert.ok(/simulation/.test(back[5].notes[0]));
// the same race on a Saturday also tapers and rests two days out
const satRace = Object.assign({}, settings, { hyrox: Object.assign({}, hx, { date: '2027-05-08' }) });
const sw = C.planDays(satRace, '2027-05-03', 7, { today: '2027-05-03' });
assert.strictEqual(sw[5].type, 'hxRace'); assert.ok(!sw[3].sport); assert.strictEqual(sw[4].type, 'hxShakeout');

// race week
const week = C.planDays(settings, '2027-05-10', 8, { today: '2027-05-10' });
week.forEach(s => console.log(s.date, (s.type || 'rest').padEnd(14), s.name, '|', s.summary || ''));
const comp = week.find(s => s.type === 'hxCompromised');
assert.ok(comp && comp.blocks.filter(b => b.kind === 'work').length >= 2, 'race week compromised run keeps at least 2 pairs');
assert.ok(!/\b1 runs\b|\b1 stations\b/.test(week.map(s => s.summary).join(' ')), 'summaries are pluralized');
const race = week.find(s => s.date === '2027-05-16');
assert.strictEqual(race.type, 'hxRace');
assert.strictEqual(race.blocks.filter(b => b.lap).length, 16);
assert.ok(week.find(s => s.date === '2027-05-15').name.toLowerCase().includes('shakeout'));
assert.ok(!week.find(s => s.date === '2027-05-14').sport, 'two days out is rest');

// workout text: lap steps, distances in km, nothing that reads as minutes
const raceText = C.icuText(race);
console.log('\n--- race workout ---\n' + raceText);
assert.ok(/^- Press lap Run 1/m.test(raceText));
assert.ok(!/\d+ ?m\b(?! ?\/)/.test(raceText.replace(/\d+m\d*s?/g, '')), 'no bare "m" distances');
const sim = sats.find(s => s.type === 'hxSim');
const simText = C.icuText(sim);
console.log('\n--- 50% sim ---\n' + simText);
assert.ok(/- Run 1 0\.5km Z3-Z4 HR/.test(simText) || /Run 1 0\.5km/.test(simText), 'runs are distance steps');
assert.ok(/KB swings \(SkiErg sub\)/.test(simText), 'SkiErg substitute at home');
assert.ok(/Press lap Wall balls 50 reps/.test(simText) || /Press lap Wall balls/.test(simText), 'real wall balls press lap');

// station substitutes follow the equipment
assert.strictEqual(H.stationTask(hx, 0, 1).real, false);
assert.strictEqual(H.stationTask(H.normalize(Object.assign({}, hx, { equip: { ski: true } })), 0, 1).real, true);
assert.ok(/Bike hard/.test(H.stationTask(hx, 4, 1).label));
assert.ok(/thrusters/i.test(H.stationTask(H.normalize(Object.assign({}, hx, { equip: { bike: false } })), 4, 1).label));

// lap parsing
const laps16 = [300, 280, 290, 150, 295, 200, 300, 260, 295, 270, 300, 110, 305, 250, 310, 340];
const sp = H.lapsToSplits([600].concat(laps16, [300]), false);
assert.deepStrictEqual(sp.runs, [300, 290, 295, 300, 295, 300, 305, 310]);
assert.deepStrictEqual(sp.st, [280, 150, 200, 260, 270, 110, 250, 340]);
assert.strictEqual(sp.roxIncluded, true);
assert.deepStrictEqual(sp.fixes, []);
// stray and missed lap presses are repaired and reported, never silently shifted
const dbl = laps16.slice(); dbl.splice(4, 1, 3, 292);
const d1 = H.lapsToSplits(dbl, false, p);
assert.deepStrictEqual([d1.runs, d1.st], [sp.runs, sp.st]); assert.strictEqual(d1.fixes[0].kind, 'merge');
const miss = laps16.slice(); miss.splice(4, 2, 495);
const m1 = H.lapsToSplits(miss, false, p);
assert.strictEqual(m1.fixes[0].kind, 'split'); assert.strictEqual(m1.runs[2] + m1.st[2], 495); assert.deepStrictEqual(m1.est, ['run3', 'st3']);
assert.deepStrictEqual(m1.runs.slice(3), sp.runs.slice(3)); assert.deepStrictEqual(m1.st.slice(3), sp.st.slice(3));
assert.ok(H.lapsToSplits([1, 2, 3], false).error);
const laps32 = []; for (let i = 0; i < 8; i++) laps32.push(280, 20, 240, 25);
const sp32 = H.lapsToSplits(laps32, false); // auto-switches to Roxzone mode
assert.strictEqual(sp32.rox[0], 45); assert.strictEqual(sp32.st[0], 240);
assert.deepStrictEqual(H.intervalsToLaps({ icu_intervals: [{ elapsed_time: 10 }, { moving_time: 20 }] }), [10, 20]);
assert.deepStrictEqual(H.intervalsToLaps([{ start_time: 0, end_time: 30 }]), [30]);

// comparing a result with the plan
const res = Object.assign({ kind: 'race', pct: 100 }, sp);
const cmp = H.compare(res, p);
assert.strictEqual(cmp.runs[0].plan, p.runs[0] + p.rox[0]); // runs include the Roxzone
assert.strictEqual(H.resultTotal(res), laps16.reduce((a, b) => a + b, 0));

// clock parsing
assert.strictEqual(H.parseClock('1:20:00'), 4800);
assert.strictEqual(H.parseClock('24:30'), 1470);
assert.strictEqual(H.parseClock('90'), 90);
assert.ok(!H.parseClock(''));

// estimate from benchmarks
const est = H.estimate(Object.assign({}, hx, { benchmarks: [{ key: '5k', sec: 24 * 60, date: '2026-12-01' }, { key: 'wb', sec: 7 * 60, date: '2026-12-01' }] }));
console.log('\nestimate:', C.fmtClock(est.total), 'run/km', C.fmtClock(est.runKm), est.used);
assert.ok(est.total > 70 * 60 && est.total < 85 * 60);
assert.strictEqual(H.estimate(hx), null);

// HYROX off: no race-day changes
const off = Object.assign({}, settings, { hyrox: Object.assign({}, hx, { on: false }) });
assert.notStrictEqual(C.planDays(off, '2027-05-16', 1, { today: '2027-05-16' })[0].type, 'hxRace');

// every station and swap photo ships with the app
const fs = require('fs');
H.STATIONS.concat([0, 1, 2, 4, 7].map(i => H.stationTask(hx, i, 1))).forEach(x => {
  if (x.ex) { assert.ok(C.BUNDLED_EX.includes(x.ex), 'not bundled ' + x.ex); [0, 1].forEach(n => assert.ok(fs.existsSync(__dirname + '/../img/ex/' + x.ex + '/' + n + '.jpg'), 'missing photo ' + x.ex)); }
});

console.log('\nhyrox tests passed');
