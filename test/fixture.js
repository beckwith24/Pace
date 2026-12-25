/* Prints mocked Intervals.icu data for the UI tests: everything done as planned up to
   `today`, except the dates in `skip`. Usage: node fixture.js TODAY SKIP,SKIP [offset wellness] */
const C = require('../src/core.js'), H = require('../src/hyrox.js');
const [today, skipArg, mode] = process.argv.slice(2), skip = (skipArg || '').split(',');
const equip = { kb: true, wb: true, bike: true };
const S = { age: 36, planStart: '2026-12-07', schedule: H.TEMPLATE_WEEK(equip), hyrox: H.normalize({ on: true, date: '2027-05-16', event: 'HYROX Chicago', division: 'doubles-men', goal: 4800, equip, partner: 'Jake', me: 'Luke' }) };
let n = 0; const rnd = k => { n = (n * 9301 + 49297 + k) % 233280; return n / 233280; };
const activities = [];
for (let d = '2026-12-07'; d < today; d = C.addDays(d, 1)) {
  const s = C.planDays(S, d, 1, { today: '2026-12-07' })[0], w = C.daysBetween('2026-12-07', d) / 7;
  if (!s.sport || skip.includes(d)) continue;
  const sec = C.totalSec(s.blocks), hard = s.hard, run = s.sport === 'Run', hot = d === C.addDays(today, -5);
  const z = s.sport === 'WeightTraining' ? [sec * 0.7, sec * 0.3, 0, 0, 0] : hot ? [sec * 0.1, sec * 0.3, sec * 0.45, sec * 0.15, 0] : hard ? [sec * 0.25, sec * 0.25, sec * 0.15, sec * 0.33, sec * 0.02] : [sec * 0.4, sec * 0.55, sec * 0.05, 0, 0];
  const hr = hot ? 156 : hard ? 158 : 138 + Math.round(rnd(1) * 4), v = run ? (hard ? 2.9 : 2.45) + w * 0.02 : s.sport === 'VirtualRide' ? 8 : 0;
  activities.push({ id: 'a' + d, type: s.sport, name: s.name, start_date_local: d + 'T06:30:00', moving_time: sec, elapsed_time: sec, distance: Math.round(v * sec), average_speed: v || null, average_heartrate: hr, max_heartrate: hard ? 187 : hr + 16, icu_hr_zone_times: z.map(Math.round), icu_training_load: Math.round(sec / 60) });
}
const wellness = C.dateRange(C.addDays(today, -100), today).map((id, i, a) => { const last = i === a.length - 1, sick = mode === 'sick' && last; return { id, hrv: sick ? 37 : 50 + Math.round(rnd(2) * 5), restingHR: sick ? 63 : 54, sleepSecs: 26000 + Math.round(rnd(3) * 3000), ctl: 30, atl: 31 }; });
process.stdout.write(JSON.stringify({ settings: Object.assign({ apiKey: 'abc123', autoSend: true }, S), activities, wellness }));
