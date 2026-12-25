const C = require('../src/core.js');
const H = require('../src/hyrox.js');
const L = require('../src/health.js');
const J = require('../tools/morning.js');
const assert = require('assert');

const equip = { kb: true, wb: true, bike: true };
const hx = H.normalize({ on: true, date: '2027-05-16', division: 'doubles-men', goal: 4800, equip });
const S = { age: 36, planStart: '2026-12-07', schedule: H.TEMPLATE_WEEK(hx.equip), easyCeiling: true, hyrox: hx };
const T = '2027-02-10'; // Wednesday
const days = (extra, from, n, today) => C.planDays(Object.assign({}, S, extra), from, n, { today: today || T });

// ---- something hurts ----
const base = days({}, '2027-02-08', 7), legs = days({ health: [{ kind: 'hurt', part: 'legs', from: '2027-02-08' }] }, '2027-02-08', 7, '2027-02-08');
legs.forEach((d, i) => { const b = base[i]; if (b.sport === 'Run') assert.strictEqual(d.sport, 'VirtualRide', b.name + ' should move to the bike'); assert.ok(d.sport !== 'Run'); });
assert.strictEqual(legs[0].name, 'Upper body strength'); assert.ok(/Bike intervals/.test(legs[1].name) && legs[1].hard && /Endurance spin/.test(legs[6].name));
assert.ok(legs.filter(d => d.sport).every(d => C.icuText(d).length > 10));
const noBike = days({ hyrox: Object.assign({}, hx, { equip: { kb: true, wb: true, bike: false } }), health: [{ kind: 'hurt', part: 'legs', from: '2027-02-08' }] }, '2027-02-09', 1, '2027-02-08')[0];
assert.ok(!noBike.sport && noBike.health === 'hurt');
const upper = days({ health: [{ kind: 'hurt', part: 'upper', from: '2027-02-08' }] }, '2027-02-08', 7, '2027-02-08');
assert.ok(!upper[0].sport && upper[1].sport === 'Run' && upper[1].name === base[1].name, 'lifting pauses, running continues');
assert.ok(/race effort/.test(upper[3].name) && !upper[3].blocks.some(b => b.kind === 'station') && upper[3].blocks.filter(b => b.dist).length === base[3].blocks.filter(b => b.dist).length);
// ten days off running, then a staged return
const backLog = [{ kind: 'hurt', part: 'legs', from: '2027-01-31', to: '2027-02-09' }], back = days({ health: backLog }, T, 12);
assert.strictEqual(L.rampDays(L.normalize(backLog)[0]), 10);
const caps = back.filter(d => d.sport === 'Run' && d.health === 'ramp').map(d => C.totalSec(d.blocks) / 60);
assert.ok(caps.length >= 4 && caps[0] <= 20 && Math.max.apply(null, caps) <= 45 && caps[caps.length - 1] >= caps[0], 'run minutes ' + caps.join(','));
assert.ok(back.filter(d => d.sport === 'Run' && d.health === 'ramp').every(d => !d.hard) && !back[11].health);
assert.strictEqual(L.normalize([{ kind: 'hurt', from: T }])[0].part, 'legs');

// ---- gym day: real stations instead of home swaps ----
const sat = '2027-03-06', home = days({}, sat, 1)[0], gym = days({ kit: { [sat]: true } }, sat, 1)[0];
assert.ok(/KB swings/.test(C.icuText(home)) && !/sub\)/.test(C.icuText(gym)) && /Press lap SkiErg/.test(C.icuText(gym)) && /Press lap Sled push/.test(C.icuText(gym)));
assert.deepStrictEqual(H.swapsOf({ kind: 'sim', date: sat }, H.kitFor({ hyrox: hx, kit: { [sat]: true } }, sat)), []);
assert.deepStrictEqual(H.swapsOf({ kind: 'sim', date: sat }, hx), [0, 1, 2, 4]);
assert.deepStrictEqual(H.guessed(hx, T), [0, 1, 2, 3, 4, 5, 6, 7]);
assert.deepStrictEqual(H.guessed(Object.assign({}, hx, { benchmarks: [{ key: 'wb', sec: 400, date: T }, { key: 'push', sec: 150, date: T }] }), T), [0, 2, 3, 4, 5, 6]);

// ---- partner ----
const mine = { benchmarks: [{ key: '5k', sec: 1500, date: '2027-02-01' }, { key: 'wb', sec: 420, date: '2027-02-01' }, { key: 'bbj', sec: 300, date: '2027-02-01' }] };
const est = o => H.estimate(Object.assign({}, hx, mine, o), { today: T });
const solo = est({}), slow = est({ mate: { bench: { '5k': { sec: 1680 } } } }), fast = est({ mate: { bench: { '5k': { sec: 1380 } } } });
assert.ok(slow.total > solo.total + 150 && slow.pace.limiter === 'mate' && slow.runKm === slow.pace.mate, 'a slower partner sets the pace');
assert.ok(fast.total === solo.total && fast.pace.limiter === 'me');
assert.strictEqual(solo.pace.limiter, null);
const wbFast = est({ mate: { bench: { wb: { sec: 300 } } } }), wbSlow = est({ mate: { bench: { wb: { sec: 600 } } } });
assert.ok(wbFast.stations[7] < solo.stations[7] && wbSlow.stations[7] > solo.stations[7] && wbFast.mateUsed.length === 1);
const more = est({ mate: { bench: { wb: { sec: 300 } } }, pair: { wb: { first: 'them', me: 10, them: 20 } } });
assert.ok(more.stations[7] < wbFast.stations[7], 'giving the faster partner more wall balls is faster');
const sg = H.suggestPair(Object.assign({}, hx, mine, { mate: { bench: { wb: { sec: 300 }, bbj: { sec: 310 } } } }));
assert.deepStrictEqual([sg.pair.wb, sg.notes.map(n => n.key + n.fast), sg.differs], [{ first: 'them', them: 20, me: 12 }, ['wbthem'], true]);
assert.strictEqual(H.suggestPair(hx).differs, false);
const link = JSON.parse(JSON.stringify(H.packShare(Object.assign({}, hx, mine))));
assert.deepStrictEqual(H.readShare(link).bench, { '5k': 1500, wb: 420, bbj: 300 });
assert.deepStrictEqual(H.readShare(Object.assign({}, link, { bench: { '5k': 'x', wb: 5, zz: 100, row: 250 } })).bench, { row: 250 });

// ---- busy week ----
const wk = days({}, '2027-02-08', 7, '2027-02-08'), names = r => r.keep.map(k => C.DAY_SHORT[C.dayIndex(k.to)] + ':' + k.s.type).join(' ');
let bz = L.busyPlan(wk, ['2027-02-09', '2027-02-11', '2027-02-13'], '2027-02-08');
assert.strictEqual(names(bz), 'Tue:qualityRun Thu:hxCompromised Sat:longRun'); assert.deepStrictEqual(bz.drop.map(s => s.type).sort(), ['easyRun', 'hxStations', 'zwiftEasy']);
bz = L.busyPlan(wk, ['2027-02-08', '2027-02-10', '2027-02-12'], '2027-02-08'); // Mon, Wed, Fri: the long run and compromised run must move
assert.ok(bz.keep.some(k => k.s.type === 'longRun' && k.to !== k.s.date) && bz.keep.some(k => k.s.type === 'hxCompromised'), names(bz));
assert.strictEqual(bz.keep.length, 3);
bz = L.busyPlan(wk, ['2027-02-12', '2027-02-13'], '2027-02-08'); // only Fri + Sat: two hard days, back to back can't be avoided
assert.deepStrictEqual(bz.keep.map(k => k.s.type).sort(), ['hxCompromised', 'longRun']);
bz = L.busyPlan(wk, wk.map(d => d.date), '2027-02-08'); assert.strictEqual(bz.drop.length, 0);
bz = L.busyPlan(wk, ['2027-02-08'], '2027-02-11'); assert.deepStrictEqual([bz.keep.length, bz.drop.length], [0, 3], 'past days are left alone');

// ---- shared send logic ----
const evs = C.weekEvents(wk); assert.strictEqual(evs.length, 6);
assert.ok(C.sameEvent(evs[0], Object.assign({ id: 5 }, evs[0], { description: evs[0].description.replace(/\n/g, ' \r\n') })) && !C.sameEvent(evs[0], evs[1]) && !C.sameEvent(evs[0], null));
assert.deepStrictEqual(C.staleEvents([{ id: 1, external_id: 'pace-2027-02-12' }, { id: 2, external_id: 'pace-state' }, { id: 3, external_id: 'mine' }, { id: 4, external_id: evs[0].external_id }], evs).map(e => e.id), [1]);
const snap = C.snapshot(Object.assign({}, S, { apiKey: 'SECRET', gym: { log: [1] }, overrides: { '2020-01-01': {}, [T]: { type: 'rest' } }, hyrox: Object.assign({}, hx, { results: [1], mate: { bench: {} } }) }), T, 'America/Chicago', ['2027-02-08', '2026-01-01']);
assert.ok(!JSON.stringify(snap).includes('SECRET') && !snap.plan.gym && !snap.plan.hyrox.results && Object.keys(snap.plan.overrides).join() === T && snap.plan.gymDates.join() === '2027-02-08');

// ---- morning update, against a pretend Intervals.icu ----
function fake(over) {
  const db = Object.assign({ notes: [], events: [], calls: [], wellness: C.dateRange(C.addDays(T, -40), T).map(id => ({ id, hrv: 52, restingHR: 54, sleepSecs: 27000 })) }, over);
  const fetch = async (url, o) => {
    const u = url.replace('https://intervals.icu/api/v1/athlete/0', ''), m = (o && o.method) || 'GET'; db.calls.push(m + ' ' + u.split('?')[0]);
    assert.ok(o.headers.Authorization.startsWith('Basic '));
    let body = [];
    if (db.fail && u.startsWith(db.fail)) return { ok: false, status: 500, text: async () => 'boom', headers: { get: () => '' } };
    if (u.startsWith('/events/bulk')) JSON.parse(o.body).map(e => (db.mangle && e.category !== 'NOTE' ? Object.assign({}, e, { description: db.mangle(e.description) }) : e)).forEach(e => { const list = e.category === 'NOTE' ? db.notes : db.events, i = list.findIndex(x => x.external_id === e.external_id); if (i >= 0) list[i] = Object.assign({}, list[i], e); else list.push(Object.assign({ id: 'e' + (db.notes.length + db.events.length) }, e)); });
    else if (m === 'DELETE') db.events = db.events.filter(e => !u.endsWith('/' + e.id));
    else if (u.startsWith('/events?oldest=2020')) body = db.notes;
    else if (u.startsWith('/events')) { const q = new URL('http://x' + u).searchParams; body = db.events.filter(e => !e.start_date_local || (e.start_date_local.slice(0, 10) >= q.get('oldest') && e.start_date_local.slice(0, 10) <= q.get('newest'))); }
    else if (u.startsWith('/wellness')) body = db.wellness;
    else if (u.startsWith('/sport-settings')) body = [{ types: ['Run'], max_hr: 184 }];
    return { ok: true, status: 200, json: async () => body, text: async () => '', headers: { get: () => 'application/json' } };
  };
  return { db, fetch };
}
const note = (id, o) => ({ id, external_id: id, category: 'NOTE', description: JSON.stringify(o) });
const go = (f, now, extra) => J.run(Object.assign({ key: 'k', fetch: f.fetch, log: () => {}, now: new Date(now) }, extra));
(async () => {
  assert.deepStrictEqual(J.localNow(new Date('2027-02-10T12:30:00Z'), 'America/Chicago'), { date: '2027-02-10', hour: 6 });
  assert.strictEqual((await J.run({ key: '', log: () => {} })).status, 'off');
  let f = fake(); assert.strictEqual((await go(f, '2027-02-10T12:30:00Z')).status, 'no-plan');
  f = fake({ notes: [note('pace-state', { v: 1, off: true })] }); assert.strictEqual((await go(f, '2027-02-10T12:30:00Z')).status, 'off');
  const state = note('pace-state', C.snapshot(S, T, 'America/Chicago', []));
  f = fake({ notes: [state] }); assert.strictEqual((await go(f, '2027-02-10T22:30:00Z')).status, 'not-morning'); assert.strictEqual(f.db.calls.length, 1);
  // first morning run fills the calendar, the second changes nothing
  f = fake({ notes: [state], events: [{ id: 'old', external_id: 'pace-2027-02-12', name: 'Left over', type: 'Run', description: '' }, { id: 'own', external_id: null, name: 'My own workout' }] });
  let r = await go(f, '2027-02-10T12:30:00Z'); // the job plans from what really got done (nothing, here), like the app does
  const planned = C.weekEvents(C.planDays(S, T, 7, { today: T, readiness: C.readiness(f.db.wellness, T), activities: [], overrides: {}, gymDates: [] }));
  assert.deepStrictEqual([r.status, r.sent, r.removed], ['ok', planned.length, 1]);
  assert.ok(f.db.events.some(e => e.id === 'own') && !f.db.events.some(e => e.id === 'old') && planned.every(e => f.db.events.some(x => C.sameEvent(x, e))));
  const status = JSON.parse(f.db.notes.find(n => n.external_id === 'pace-job').description); assert.deepStrictEqual([status.day, status.changed, status.hadData], [T, planned.length + 1, true]);
  const before = f.db.calls.length; r = await go(f, '2027-02-10T13:30:00Z');
  assert.deepStrictEqual([r.sent, r.removed], [0, 0]); assert.ok(!f.db.calls.slice(before).some(c => c.startsWith('POST') || c.startsWith('DELETE')), 'a second run writes nothing');
  // a rough night: today's hard session is softened and only that workout is resent
  f.db.wellness[f.db.wellness.length - 1] = { id: T, hrv: 30, restingHR: 64, sleepSecs: 15000 };
  f.db.wellness.push({ id: C.addDays(T, 1), hrv: 30, restingHR: 64, sleepSecs: 15000 });
  r = await go(f, '2027-02-11T12:30:00Z'); const thu = f.db.events.find(e => e.external_id === 'pace-2027-02-11');
  assert.ok(r.sent >= 1 && r.sent <= 2 && !/Compromised/.test(thu.name), 'Thursday after a bad night: ' + thu.name);
  // sick: the calendar is cleared
  f = fake({ notes: [note('pace-state', C.snapshot(Object.assign({}, S, { health: [{ kind: 'sick', from: T }] }), T, 'America/Chicago', []))], events: planned.map((e, i) => Object.assign({ id: 'p' + i }, e)) });
  r = await go(f, '2027-02-10T12:30:00Z'); assert.deepStrictEqual([r.sent, r.removed, f.db.events.length], [0, planned.length, 0]);
  // if Intervals.icu stores the steps differently from how they were written, the job still sends each workout once, not every hour
  f = fake({ notes: [state], mangle: d => d.split('\n').map(l => l.replace(/^- /, '-  ')).join('\n') + '\n\nEdited by the server' });
  r = await go(f, '2027-02-10T12:30:00Z'); assert.strictEqual(r.sent, planned.length);
  assert.ok(!C.sameEvent(f.db.events[0], planned.find(e => e.external_id === f.db.events[0].external_id)), 'the fake really does store it differently');
  r = await go(f, '2027-02-10T13:30:00Z'); assert.deepStrictEqual([r.sent, r.removed], [0, 0], 'no re-send an hour later');
  r = await go(f, '2027-02-11T12:30:00Z'); assert.deepStrictEqual([r.sent, r.removed], [1, 0], 'next morning: only the new seventh day goes out, and yesterday is left alone');
  r = await go(f, '2027-02-11T13:30:00Z'); assert.deepStrictEqual([r.sent, r.removed], [0, 0]);
  f.db.events.find(e => e.external_id === 'pace-2027-02-13').name = 'Renamed by hand'; r = await go(f, '2027-02-11T14:30:00Z'); assert.strictEqual(r.sent, 1, 'a changed workout is put right');
  assert.notStrictEqual(C.eventSig(planned[0]), C.eventSig(Object.assign({}, planned[0], { description: planned[0].description + '\n- Extra 5m Z1 HR' })));
  // a failure stops the run with an error and no partial status
  f = fake({ notes: [state], fail: '/wellness' }); await assert.rejects(go(f, '2027-02-10T12:30:00Z'), /answered 500/);
  // nothing personal in the log
  const lines = []; f = fake({ notes: [note('pace-state', C.snapshot(Object.assign({}, S, { health: [{ kind: 'sick', from: T }] }), T, 'America/Chicago', []))] });
  await J.run({ key: 'k', fetch: f.fetch, log: l => lines.push(l), now: new Date('2027-02-10T12:30:00Z') });
  assert.ok(lines.length === 1 && !/sick|run|hrv|\d{4}-\d\d/i.test(lines[0]), lines.join());
  console.log('more tests passed');
})().catch(e => { console.error(e); process.exit(1); });
