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
