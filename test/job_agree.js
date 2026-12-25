/* Runs the morning job against a recorded copy of the mocked account and prints what it did.
   Usage: node job_agree.js STATE.json NOW_ISO */
const fs = require('fs'), M = require('../tools/morning.js');
const db = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), calls = [];
const ok = body => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
const fetch = async (url, o) => {
  const u = new URL(url), q = u.searchParams, m = (o && o.method) || 'GET';
  if (u.pathname.endsWith('/wellness')) return ok(db.wellness);
  if (u.pathname.endsWith('/activities')) return ok(db.activities);
  if (u.pathname.endsWith('/sport-settings')) return ok(db.sport);
  if (u.pathname.endsWith('/events/bulk')) { const evs = JSON.parse(o.body); calls.push({ post: evs }); return ok(evs); }
  if (m === 'DELETE') { calls.push({ del: u.pathname }); return ok({}); }
  if (u.pathname.endsWith('/events')) return ok(db.events.filter(e => e.start_date_local.slice(0, 10) >= q.get('oldest') && e.start_date_local.slice(0, 10) <= q.get('newest') && (!q.get('category') || (e.category || 'WORKOUT') === q.get('category'))));
  return ok({});
};
const lines = [];
M.run({ key: 'k', fetch, now: new Date(process.argv[3]), log: l => lines.push(l) }).then(r => {
  const sent = [].concat.apply([], calls.filter(c => c.post && c.post[0].category !== 'NOTE').map(c => c.post));
  process.stdout.write(JSON.stringify({ result: r, sent, removed: calls.filter(c => c.del).length, log: lines }));
});
