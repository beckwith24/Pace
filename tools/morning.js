#!/usr/bin/env node
/* Pace morning update. Runs on a schedule (see .github/workflows/morning.yml) so the
   watch gets today's adjusted workout without the app being opened.

   It reads the plan the app saved in your own Intervals.icu account, your sleep, HRV
   and resting heart rate, rebuilds the next 7 days with the same code the app uses,
   and updates the calendar only where something changed.

   It needs one secret, INTERVALS_API_KEY. Logs are public on a public repository, so
   this prints counts only: never names, dates of illness or health numbers. */
const C = require('../src/core.js');
require('../src/hyrox.js');
require('../src/health.js');

const NOTE_DAY = '2020-01-01', STATE_ID = 'pace-state', JOB_ID = 'pace-job';

function localNow(now, tz) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(now));
  return { date, hour };
}

async function run(opts) {
  const key = opts.key, now = opts.now || new Date(), log = opts.log || console.log, doFetch = opts.fetch || fetch, athlete = opts.athlete || '0';
  if (!key) { log('Morning updates are off: no INTERVALS_API_KEY secret is set.'); return { status: 'off' }; }
  const auth = 'Basic ' + Buffer.from('API_KEY:' + key).toString('base64'), base = 'https://intervals.icu/api/v1/athlete/' + athlete;
  const api = async (path, o) => {
    o = o || {};
    const res = await doFetch(base + path, { method: o.method || 'GET', headers: Object.assign({ Authorization: auth }, o.body ? { 'Content-Type': 'application/json' } : {}), body: o.body ? JSON.stringify(o.body) : undefined });
    if (!res.ok) { const e = new Error('Intervals.icu answered ' + res.status + ' for ' + (o.method || 'GET') + ' ' + path.split('?')[0]); e.status = res.status; e.body = await res.text().catch(() => ''); throw e; }
    return (res.headers.get('content-type') || '').includes('json') ? res.json() : res.text();
  };
  const parse = e => { try { return e ? JSON.parse(e.description) : null; } catch (err) { return null; } };

  const notes = await api('/events?oldest=' + NOTE_DAY + '&newest=' + NOTE_DAY) || [];
  const state = parse(notes.find(e => e.external_id === STATE_ID)), last = parse(notes.find(e => e.external_id === JOB_ID)) || {};
  if (!state || state.v !== 1 || state.off || !state.plan) { log(state && state.off ? 'Morning updates are switched off in Pace.' : 'No plan found yet. Turn on Morning updates in Pace and open it once.'); return { status: state && state.off ? 'off' : 'no-plan' }; }

  const S = state.plan, { date: today, hour } = localNow(now, state.tz || 'UTC');
  if (!opts.force && (hour < 3 || hour > 11)) { log('Outside the morning window. Nothing to do.'); return { status: 'not-morning' }; }
  S.planStart = S.planStart || C.mondayOf(today);

  const [wellness, activities, existing, sport] = await Promise.all([
    api('/wellness?oldest=' + C.addDays(today, -119) + '&newest=' + today),
    api('/activities?oldest=' + C.addDays(C.mondayOf(today), -98) + '&newest=' + C.addDays(today, 1)),
    api('/events?oldest=' + today + '&newest=' + C.addDays(today, 6) + '&category=WORKOUT'),
    api('/sport-settings').catch(() => []),
  ]);
  const runSet = (sport || []).find(s => (s.types || []).includes('Run'));
  C.CFG.icuMax = runSet && Number(runSet.max_hr) > 0 ? Number(runSet.max_hr) : 0;
  C.CFG.hr = C.hrProfile(S);

  const readiness = C.readiness(wellness, today);
  const days = C.planDays(S, today, 7, { today, readiness, activities: Array.isArray(activities) ? activities : null, overrides: S.overrides || {}, gymDates: S.gymDates || [] });
  const events = C.weekEvents(days), have = {};
  (existing || []).forEach(e => { if (e.external_id) have[e.external_id] = e; });
  // Send a workout when the calendar's copy differs. If Intervals.icu stores the text differently from how it
  // was written, fall back to "is this exactly what I sent last time?", so nothing is re-sent every hour.
  const sig = last.sig || {}, mine = e => { const h = have[e.external_id]; return !!h && h.name === e.name && h.type === e.type && sig[e.external_id] === C.eventSig(e); };
  const send = events.filter(e => !C.sameEvent(e, have[e.external_id]) && !mine(e)), stale = C.staleEvents(existing, events);

  for (const e of stale) await api('/events/' + e.id, { method: 'DELETE' });
  if (send.length) {
    try { await api('/events/bulk?upsert=true', { method: 'POST', body: send }); }
    catch (err) {
      if (err.status >= 400 && err.status < 500 && /indoor/i.test(err.body || '')) { send.forEach(e => delete e.indoor); await api('/events/bulk?upsert=true', { method: 'POST', body: send }); } else throw err;
    }
  }
  const changed = send.length + stale.length, todayPlan = days[0];
  // One status note a day (more only when something changed), kept in your Intervals.icu account.
  if (changed || last.day !== today) {
    const status = { v: 1, ranAt: now.toISOString(), day: today, changed: (last.day === today ? last.changed || 0 : 0) + changed, hadData: !!readiness, today: todayPlan.sport ? todayPlan.name : 'Rest', adjusted: !!todayPlan.adjusted, sig: {} };
    events.forEach(e => { const was = sig[e.external_id]; if (send.includes(e) || was === C.eventSig(e)) status.sig[e.external_id] = C.eventSig(e); });
    await api('/events/bulk?upsert=true', { method: 'POST', body: [{ category: 'NOTE', start_date_local: NOTE_DAY + 'T00:00:00', name: 'Pace morning update (status)', description: JSON.stringify(status), external_id: JOB_ID }] });
  }
  log(changed ? 'Updated ' + send.length + ' workout(s), removed ' + stale.length + '.' : 'Checked. The calendar already matches the plan.');
  return { status: 'ok', sent: send.length, removed: stale.length, readiness: !!readiness };
}

module.exports = { run, localNow, NOTE_DAY, STATE_ID, JOB_ID };
if (require.main === module) {
  if (typeof fetch !== 'function') { console.error('Morning update needs Node 18 or newer.'); process.exit(1); }
  run({ key: process.env.INTERVALS_API_KEY, athlete: process.env.INTERVALS_ATHLETE_ID || '0', force: process.env.PACE_FORCE === '1' })
    .catch(err => { console.error('Morning update failed: ' + err.message); process.exit(1); });
}
