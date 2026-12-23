const C = require('../src/core.js');
const H = require('../src/hyrox.js');
const G = require('../src/gymcore.js');
const assert = require('assert');
const lib = require('../lib/exercises.json'); const M = {}; lib.forEach(e => { M[e.id] = e; });
const eq = id => (id && M[id] ? M[id].eq : undefined);

// targets
assert.deepStrictEqual([G.parseReps('8–12').n, G.parseReps('30–45 sec hold').unit, G.parseReps('50 meters').unit, G.parseReps('10 each leg').side], [12, 'seconds', 'meters', 'each leg']);

// what takes a weight
const items = k => G.makeItems({ blocks: C.liftBlocks(k, 3) }, eq);
const by = (k, name) => items(k).find(i => i.move === name);
assert.strictEqual(by('liftA', 'Goblet squat').weighted, true); assert.strictEqual(by('liftA', 'Dead bug').weighted, false);
assert.strictEqual(by('liftC', 'Push-up').weighted, false); assert.strictEqual(by('liftC', 'Plank').unit, 'seconds');
const hx = H.normalize({ on: true, date: '2027-05-16', division: 'doubles-men', goal: 4800, equip: { kb: true, wb: true, bike: true } });
const hxItems = d => G.makeItems(H.buildStations(d, hx, H.phaseOf(d, hx)), eq);
const wb = hxItems('2027-01-04').find(i => i.key === 'wall-balls'); assert.ok(wb.weighted && wb.fixed);
assert.strictEqual(hxItems('2027-01-04').find(i => i.key === 'Dumbbell_Step_Ups').fixed, false);
assert.strictEqual(hxItems('2027-01-04').find(i => i.key === 'race-lunges').fixed, true);

// order: straight sets, then circuits; skipped sets come round again
const two = [{ sets: 2, done: [] }, { sets: 3, done: [] }];
assert.deepStrictEqual(G.order(two, false), [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2]]);
assert.deepStrictEqual(G.order(two, true), [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]]);
two[0].done[1] = {}; two[1].done = [{}, {}, {}];
assert.deepStrictEqual(G.nextOpen(two, false, [1, 2]), [0, 0]);
two[0].done[0] = {}; assert.strictEqual(G.nextOpen(two, false, [0, 0]), null);

// next weight
const sq = by('liftA', 'Goblet squat');
const day = (date, sets, target, u) => ({ id: 'g' + date, date, name: 'x', u: u || 'lb', ex: [{ key: 'Goblet_Squat', name: 'Goblet squat', target: target || 10, unit: 'reps', planned: 3, sets }] });
const S = (log, item, u) => G.suggest(item || sq, log, u || 'lb');
assert.strictEqual(S([]).w, null);
assert.deepStrictEqual([S([day('2026-12-01', [[35, 10], [35, 10], [35, 10]])]).w, S([day('2026-12-01', [[35, 10], [35, 10], [35, 10]])]).up], [40, true]);
assert.strictEqual(S([day('2026-12-01', [[35, 10], [35, 10], [35, 9]])]).w, 35);
assert.strictEqual(S([day('2026-12-01', [[35, 10], [35, 10]])]).w, 35, 'an unfinished exercise is not a reason to go up');
assert.strictEqual(S([day('2026-12-01', [[40, 7], [40, 6], [40, 6]]), day('2026-12-08', [[40, 8], [40, 7], [40, 7]])]).w, 35);
assert.strictEqual(S([day('2026-12-01', [[40, 10], [40, 10], [40, 10]]), day('2026-12-08', [[45, 8], [45, 7], [45, 7]])]).w, 45, 'one short day keeps the weight');
const twenty = Object.assign({}, sq, { target: 20 });
const lighter = S([day('2026-12-01', [[50, 10], [50, 10], [50, 10]])], twenty); assert.ok(lighter.w < 50 && lighter.w >= 30, 'more reps, less weight: ' + lighter.w);
assert.strictEqual(S([day('2026-12-01', [[20, 10], [20, 10], [20, 10]], 10, 'kg')], sq, 'kg').w, 22.5);
assert.ok(Math.abs(S([day('2026-12-01', [[20, 10], [20, 10], [20, 9]], 10, 'kg')]).w - 44) < 0.6, 'kg history shows in lb');
assert.strictEqual(G.suggest(wb, [{ id: 'a', date: '2026-12-01', u: 'lb', ex: [{ key: 'wall-balls', target: 15, unit: 'reps', planned: 3, sets: [[14, 15], [14, 15], [14, 15]] }] }], 'lb').w, 14, 'the ball stays the ball');

// log entry, records, cleaning
const live = { id: 'g9', date: '2026-12-09', name: 'Lower', startedAt: 0, items: [Object.assign({}, sq, { done: [{ w: 45, r: 10, t: 60000 }, null, { w: 45, r: 9, t: 1800000 }] }), Object.assign({}, by('liftA', 'Dead bug'), { done: [] })] };
const e = G.toEntry(live, 'lb');
assert.deepStrictEqual([e.ex.length, e.ex[0].sets, e.sec], [1, [[45, 10], [45, 9]], 1800]);
const log = [day('2026-12-01', [[40, 10], [40, 10], [40, 10]]), e];
assert.deepStrictEqual(G.records(e, log).map(r => [r.from, r.to]), [[40, 45]]);
assert.strictEqual(G.movements(log, 'lb')[0].best, 45);
assert.deepStrictEqual(G.normalizeGym({ log: [{ date: 'bad' }, e, null], live: {} }), { log: [e], live: null });
assert.deepStrictEqual(G.normalizeGym(null), { log: [], live: null });

// a gym log counts as doing the session, and as a session for the week
const st = { age: 36, planStart: '2026-11-30', schedule: Object.assign({}, C.DEFAULT_SCHEDULE, { mon: 'liftA' }) };
assert.strictEqual(C.planDays(st, '2026-12-07', 1, { today: '2026-12-07', activities: [], gymDates: ['2026-12-07'] })[0].status, 'done');
console.log('gym tests passed');
