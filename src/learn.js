  /* ---------------- What your workouts say: zones, reviews, trends ---------------- */
  const I = PaceInsight;
  const hrp = () => C.hrProfile(S);
  const runSport = () => (D.sport || []).find(s => (s.types || []).includes('Run'));
  function applyCfg() { const r = runSport(); C.CFG.icuMax = r && Number(r.max_hr) > 0 ? Number(r.max_hr) : 0; C.CFG.hr = hrp(); }
  /* Typical resting heart rate: middle value of the last 28 days from the watch. */
  function restingHr() {
    const from = C.addDays(today(), -28), v = (D.wellness || []).filter(w => w && w.id >= from && w.restingHR > 30).map(w => w.restingHR);
    return v.length >= 5 ? Math.round(I.med(v)) : Number(S.restHr) || 0;
  }
  const profileFor = method => C.hrProfile(Object.assign({}, S, { zoneMethod: method, restHr: method === 'hrr' ? restingHr() : S.restHr }));
  const easyCap = p => p.tops[1];
  const METHOD_NAMES = { max: 'Percent of max', hrr: 'Resting + max', lthr: 'Threshold test' };
  const zonesMatch = () => { const r = runSport(), p = hrp(); return !!(r && r.hr_zones && r.hr_zones.slice(0, 5).join() === p.tops.join() && Number(r.max_hr) === p.max); };

  async function useZones(patch, msg) {
    Object.assign(S, patch, { zonesSince: today() }); saveSettings(); applyCfg(); render();
    if (isDemo()) { toast(msg); return; }
    const ok = await syncZones();
    if (ok) { toast(msg + ' Intervals.icu is updated too.'); if (S.autoSend) sendWeek({ quiet: true }); }
  }

  /* ----- one suggestion at a time on Today ----- */
  const snoozed = k => S.nudges && S.nudges[k] && S.nudges[k] > today();
  function nudge() {
    if (!D.loaded) return '';
    const card = (key, icon, title, text, act, label, attrs) => '<section class="card note-card nudge">' + icon + '<div class="grow"><b>' + title + '</b><div class="muted small">' + text + '</div><div class="note-actions"><button class="link" data-action="' + act + '"' + (attrs || '') + '>' + label + '</button><button class="link quiet" data-action="nudge-later" data-key="' + key + '">Not now</button></div></div></section>';
    const t = today(), test = testActivity();
    if (test && !snoozed('test')) return card('test', ICON.run, 'Threshold test done', 'Pace can read your threshold heart rate from it and set your zones.', 'lthr-read', 'Read the result', ' data-id="' + esc(test.id) + '"');
    const p = hrp(), h = profileFor('hrr');
    if (p.method === 'max' && h.method === 'hrr' && easyCap(h) - easyCap(p) >= 6 && !snoozed('zones')) {
      return card('zones', ICON.run, 'Your easy runs may be capped too low', 'Your watch complains above ' + easyCap(p) + ' bpm on easy days. Going by your resting heart rate of ' + h.rest + ', ' + easyCap(h) + ' is a better limit for running.', 'zones-hrr', isDemo() ? 'Use ' + easyCap(h) + ' bpm' : 'Use ' + easyCap(h) + ' and update Intervals.icu');
    }
    const top = I.observedMax(D.activities);
    if (top && top.bpm > p.max + 1 && !snoozed('max')) return card('max', ICON.run, 'New max heart rate: ' + top.bpm, 'You reached it on ' + esc(fmtDate(top.date)) + ' (' + esc(top.name) + '). Pace is still using ' + p.max + '.', 'zones-max', 'Use ' + top.bpm, ' data-v="' + top.bpm + '"');
    const h5 = hx(), f = h5.on ? I.find5k(D.activities, p, h5.benchmarks, t) : null;
    if (f && !snoozed('5k-' + f.id)) return card('5k-' + f.id, ICON.flag, 'Was that a 5 km test?', esc(f.name) + ' on ' + esc(fmtDate(f.date)) + ' works out to ' + clock(f.sec) + ' for 5 km. Saving it sharpens your finish estimate.', 'save-5k', 'Save as a benchmark', ' data-sec="' + f.sec + '" data-date="' + f.date + '"');
    return '';
  }

  /* ----- threshold test ----- */
  function testActivity() {
    const t = today();
    const s = plan(C.addDays(t, -10), 11).find(d => d.type === 'lib:run-lthr' && d.done && (!S.lthrDate || d.date > S.lthrDate));
    return s ? I.activityFor(s, D.activities) : null;
  }
  async function readThreshold(id) {
    const a = (D.activities || []).find(x => String(x.id) === String(id));
    if (!a) return;
    UI.lthr = { id: String(id), loading: true }; render();
    try {
      let st = {};
      if (isDemo()) { const n = 3000; st = { heartrate: Array.from({ length: n }, (_, i) => (i < 720 ? 126 : i < 2520 ? Math.min(167, 145 + (i - 720) / 20) : 122)) }; }
      else st = I.streams(await api('/activity/' + encodeURIComponent(id) + '/streams.json?types=time,heartrate'));
      const r = I.lthrFromStream(st.time, st.heartrate), p = hrp();
      if (!r) throw new Error('That activity needs at least 30 minutes of heart rate data.');
      UI.lthr = { id: String(id), date: (a.start_date_local || '').slice(0, 10), bpm: r.lthr, odd: r.lthr < p.max * 0.75 || r.lthr > p.max * 0.97 };
    } catch (e) { UI.lthr = null; toast(e.message, true); }
    render();
  }
  function lthrCard() {
    const L = UI.lthr;
    if (!L) return '';
    if (L.loading) return '<section class="card note-card"><span class="spin"></span><span>Reading heart rate…</span></section>';
    const p = C.hrProfile(Object.assign({}, S, { zoneMethod: 'lthr', lthr: L.bpm })), ok = p.method === 'lthr';
    return '<section class="card"><span class="eyebrow">YOUR THRESHOLD</span><div class="row-between"><span class="big nowrap">' + L.bpm + ' bpm</span><span class="muted small">average of the last 20 minutes</span></div>' +
      (L.odd || !ok ? '<div class="why">' + ICON.warn + '<span>That\'s unusual next to your max of ' + hrp().max + '. Was it a full 30 minutes hard, with a snug strap?</span></div>' : '') +
      (ok ? '<span class="small">Easy runs would go up to ' + easyCap(p) + ' bpm, and threshold work would be ' + C.zoneBpm([4, 4], p) + '.</span><button class="btn primary" data-action="lthr-use" data-bpm="' + L.bpm + '" data-date="' + L.date + '">Use these zones' + (isDemo() ? '' : ' and update Intervals.icu') + '</button>' : '') +
      '<button class="btn ghost" data-action="lthr-close">Don\'t use it</button></section>';
  }

  /* ----- zones page ----- */
  function zoneChooser() {
    const cur = hrp().method;
    const row = (m, desc) => {
      const p = profileFor(m), can = p.method === m;
      return '<button class="zopt' + (cur === m ? ' on' : '') + '" data-action="zone-method" data-m="' + m + '" aria-pressed="' + (cur === m) + '"' + (can ? '' : ' disabled') + '><span class="grow"><b>' + METHOD_NAMES[m] + '</b><span class="muted small">' + desc + '</span></span><span class="zopt-v">' + (can ? '<span class="ml">Easy up to</span><b>' + easyCap(p) + '</b>' : '') + '</span></button>';
    };
    const rest = restingHr();
    return '<span class="eyebrow">HOW ZONES ARE SET</span><div class="list">' +
      row('lthr', S.lthr ? 'Threshold ' + S.lthr + ' bpm' + (S.lthrDate ? ', tested ' + fmtDate(S.lthrDate) : '') + '. The most accurate.' : 'The most accurate. Schedule the 30-minute threshold test from the Library first.') +
      row('hrr', rest ? 'Uses your resting heart rate (' + rest + ') and max. Good without a test.' : 'Needs a week of resting heart rate from your watch.') +
      row('max', 'What most watches start with. Often too low for running.') + '</div>' +
      (S.lthr ? '' : '<button class="btn" data-action="lthr-schedule">' + ICON.plus + ' Find the threshold test</button>');
  }

  /* ----- workout review ----- */
  /* Intervals.icu sorts each activity by the zones it had that day. If those differ from
     yours now (or you're still on the low percent-of-max zones), judge by average heart rate. */
  function reviewOpts() {
    const cur = hrp(), h = profileFor('hrr'), hr = cur.method === 'max' && h.method === 'hrr' ? h : cur;
    return { hr, stale: a => (Array.isArray(a.icu_hr_zones) && a.icu_hr_zones.length >= 2 ? Math.abs(Number(a.icu_hr_zones[1]) - hr.tops[1]) > 4 : hr !== cur || !!(S.zonesSince && (a.start_date_local || '').slice(0, 10) <= S.zonesSince)) };
  }
  const reviewFor = (s, a, date) => I.review(s, a, gym().log.find(g => g.date === date), reviewOpts());
  const reviewOf = s => (s && s.done ? reviewFor(s, I.activityFor(s, D.activities), s.date) : null);
  function reviewCard(r, title, link) {
    if (!r) return '';
    return '<section class="card review r-' + r.tone + '"><div class="row-between"><span class="eyebrow">' + esc(title) + '</span><span class="rv-score">' + r.score + '</span></div><b>' + r.label + '</b>' +
      r.lines.map(l => '<span class="small muted">' + esc(l) + '</span>').join('') + (link || '') + '</section>';
  }
  /* The latest finished workout, today's or yesterday's, on the Today tab. */
  function lastReview() {
    if (!D.loaded) return '';
    const t = today(), days = plan(C.addDays(t, -1), 2).reverse();
    for (const s of days) { const r = reviewOf(s); if (r) return reviewCard(r, (s.date === t ? 'TODAY' : 'YESTERDAY') + ' · ' + s.name.toUpperCase(), '<button class="link" data-action="open" data-date="' + s.date + '">See the workout</button>'); }
    return '';
  }
  function weekCard(mon, title, link) {
    if (!D.loaded) return '';
    const w = I.weekReview(plan(mon, 7), D.activities, gym().log, reviewOpts());
    if (!w) return '';
    return '<section class="card week-rv"><div class="row-between"><span class="eyebrow">' + title + '</span>' + (w.avg != null ? '<span class="muted small">avg score <b>' + w.avg + '</b></span>' : '') + '</div>' +
      '<div class="metrics three"><div><span class="ml">Sessions</span><b>' + w.done + ' of ' + w.planned + '</b></div><div><span class="ml">Time</span><b>' + C.fmtMin(w.doneSec) + '</b><span class="ms">' + C.fmtMin(w.plannedSec) + ' planned</span></div>' + (w.easyPct != null ? '<div><span class="ml">Easy</span><b>' + w.easyPct + '%</b><span class="ms">target 80%</span></div>' : '') + '</div>' +
      (w.best ? '<div class="kv"><b>Best session</b><span class="muted small">' + esc(w.best) + '</span></div>' : '') + '<div class="kv"><b>Work on next</b><span class="muted small">' + esc(w.focus) + '</span></div>' + (link || '') + '</section>';
  }
  function mondayRecap() {
    const t = today();
    return C.dayIndex(t) <= 1 ? weekCard(C.addDays(C.mondayOf(t), -7), 'LAST WEEK', '<button class="link" data-action="last-week">Open last week</button>') : '';
  }

  /* ----- running fitness (Data → Trends) ----- */
  function fitnessChart() {
    const p = hrp(), tr = I.aerobicTrend(D.activities, p, restingHr(), today());
    if (tr.weeks.length < 3) return '';
    const mi = IMP() ? 1.609344 : 1, unit = IMP() ? '/mi' : '/km', c = tr.change;
    const said = c ? (Math.abs(c.sec * mi) < 4 ? 'Holding steady over ' + c.weeks + ' weeks.' : clock(Math.abs(c.sec * mi)) + unit + (c.sec < 0 ? ' faster' : ' slower') + ' at the same heart rate than ' + c.weeks + ' weeks ago.') : 'A few more weeks of easy runs will show a trend.';
    return chartCard('Running fitness', 'Your pace at ' + tr.ref + ' bpm, from easy runs. Lower is fitter. ' + said, CH.line({ labels: tr.weeks.map(w => CH.shortDate(w.monday)), series: [{ name: 'Pace at ' + tr.ref + ' bpm', color: C1, values: tr.weeks.map(w => Math.round(w.sec * mi)) }], fmt: v => clock(v) + unit, tick: v => clock(v), aria: 'Easy-run pace at a fixed heart rate, by week' }));
  }

  /* ----- finish estimate over time ----- */
  const estCtx = () => ({ today: today(), est5k: D.loaded ? I.est5k(D.activities, hrp(), restingHr(), today()) : null });
  function logEstimate() { // once a week, so the Race tab can show whether you're closing in on the goal
    const h = hx(); if (!h.on || !h.date || isDemo()) return;
    const e = HX.estimate(h, estCtx()), log = (h.estLog || []), last = log[log.length - 1];
    if (!e || (last && C.daysBetween(last.date, today()) < 7 && last.src === e.src)) return;
    if (last && last.date === today()) log.pop();
    log.push({ date: today(), sec: e.total, src: e.src }); setHx({ estLog: log.slice(-60) });
  }

  Object.assign(ACTIONS, {
    'nudge-later': el => { S.nudges = Object.assign({}, S.nudges, { [el.dataset.key]: C.addDays(today(), el.dataset.key === 'zones' ? 21 : 14) }); saveSettings(); render(); },
    'zones-hrr': () => useZones({ zoneMethod: 'hrr', restHr: restingHr() }, 'Easy runs now go up to ' + easyCap(profileFor('hrr')) + ' bpm.'),
    'zones-max': el => useZones({ maxHr: String(el.dataset.v) }, 'Max heart rate set to ' + el.dataset.v + '.'),
    'zone-method': el => { const m = el.dataset.m; if (m !== S.zoneMethod) S.zonesSince = today(); S.zoneMethod = m; if (m === 'hrr') S.restHr = restingHr(); saveSettings(); applyCfg(); render(); },
    'lthr-schedule': () => { UI.view = 'library'; UI.sub = null; UI.lib.cat = 'run'; UI.lib.open = 'run-lthr'; render(); goTop(); },
    'lthr-read': el => { UI.view = 'settings'; UI.sub = 'zones'; UI.detail = null; UI.data.act = null; goTop(); readThreshold(el.dataset.id); },
    'lthr-use': el => { UI.lthr = null; useZones({ zoneMethod: 'lthr', lthr: Number(el.dataset.bpm), lthrDate: el.dataset.date }, 'Zones set from your threshold of ' + el.dataset.bpm + ' bpm.'); },
    'lthr-close': () => { UI.lthr = null; S.nudges = Object.assign({}, S.nudges, { test: C.addDays(today(), 14) }); saveSettings(); render(); },
    'save-5k': el => { const h = hx(); h.benchmarks.push({ key: '5k', sec: Number(el.dataset.sec), date: el.dataset.date }); setHx({ benchmarks: h.benchmarks }); render(); toast('5 km benchmark saved: ' + clock(Number(el.dataset.sec)) + '.'); },
    'last-week': () => { UI.view = 'plan'; UI.planWeek = -1; render(); goTop(); },
  });
