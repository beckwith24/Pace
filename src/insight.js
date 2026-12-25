/* Pace insights: what your recorded workouts say. Reviews against the plan, week
   reviews, a running-fitness trend, max and threshold heart rate. Pure functions. */
(function () {
  const C = typeof PaceCore !== 'undefined' ? PaceCore : require('./core.js');
  const sum = a => a.reduce((x, y) => x + y, 0);
  const med = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const day = a => (a.start_date_local || '').slice(0, 10);
  const isRaceLike = a => /hyrox|sim|race|compromised/i.test(a.name || '');

  /* The recorded activity for a planned session: same day, same sport, longest first. */
  function activityFor(s, acts) {
    if (!s || !s.sport) return null;
    const cat = C.catOf(s.sport);
    return (acts || []).filter(a => day(a) === s.date && C.catOf(a.type) === cat).sort((a, b) => (b.moving_time || 0) - (a.moving_time || 0))[0] || null;
  }
  const zoneTimes = a => (a && Array.isArray(a.icu_hr_zone_times) && a.icu_hr_zone_times.some(x => x > 0) ? a.icu_hr_zone_times.map(Number) : null);

  /* Did it match the plan? Half the score is time done, half is effort in the right
     zones. Strength is scored on sets logged in gym mode. Heart rate lags behind
     effort, so half the planned hard minutes in the zone counts as a full hit.
     o.hr = your zones, o.stale(a) = this activity was sorted with different zones, in
     which case average and max heart rate stand in for time in zone. */
  function review(s, a, gymEntry, o) {
    o = o || {};
    if (!s || !s.sport || s.type === 'hxRace') return null;
    if (s.sport === 'WeightTraining') {
      const want = sum((s.blocks || []).filter(b => b.kind === 'lift').map(b => b.sets)), got = gymEntry ? sum(gymEntry.ex.map(e => e.sets.length)) : 0;
      if (!gymEntry || !want) return null;
      const score = Math.round(Math.min(1, got / want) * 100);
      return finish(score, [got >= want ? 'All ' + want + ' sets done.' : got + ' of ' + want + ' sets done.'], { kind: 'strength' });
    }
    if (!a) return null;
    const plan = C.totalSec(s.blocks), did = Number(a.moving_time || a.elapsed_time || 0);
    if (!plan || !did) return null;
    const ratio = did / plan, lines = [], z = zoneTimes(a), steps = C.flatSteps(s.blocks);
    if (ratio < 0.8) lines.push('Cut short: ' + C.fmtMin(did) + ' of ' + C.fmtMin(plan) + '.');
    else if (ratio > 1.3) lines.push('Went long: ' + C.fmtMin(did) + ' against ' + C.fmtMin(plan) + ' planned.');
    else lines.push('Full time done: ' + C.fmtMin(did) + '.');
    const timePart = Math.min(1, ratio / 0.95);
    if (!z) return finish(Math.round(timePart * 100), lines.concat(['No heart rate recorded, so this only checks time.']), { kind: 'time' });
    const tot = sum(z), above2 = sum(z.slice(2)) / tot;
    const hard4 = sum(steps.filter(x => C.stepLevel(x) >= 4).map(x => x.sec)), hard3 = sum(steps.filter(x => C.stepLevel(x) === 3).map(x => x.sec));
    let effort, kind, hot = false, cold = false;
    if (o.hr && o.stale && o.stale(a) && a.average_heartrate) {
      const cap = C.zoneBounds([1, 2], o.hr)[1], avg = Math.round(a.average_heartrate);
      if (hard4 + hard3 < 120) {
        kind = 'easy'; effort = avg <= cap ? 1 : Math.max(0, 1 - (avg - cap) / 20); hot = avg > cap + 6;
        lines.push(avg <= cap ? 'Kept it easy: ' + avg + ' bpm average, under ' + cap + '.' : 'Averaged ' + avg + ' bpm, over the ' + cap + ' that\'s easy for you.' + (hot ? ' Slow down or walk the hills.' : ''));
      } else {
        const need = C.zoneBounds(hard4 >= 120 ? [4, 4] : [3, 3], o.hr)[0], top = Math.round(a.max_heartrate || avg);
        kind = 'hard'; effort = top >= need ? 1 : 0.5; cold = top < need - 5;
        lines.push(top >= need ? 'Got up to ' + top + ' bpm on the hard parts.' : 'Peaked at ' + top + ' bpm. The hard parts should reach ' + need + '.');
      }
    } else if (hard4 + hard3 < 120) {
      kind = 'easy';
      effort = above2 <= 0.15 ? 1 : Math.max(0, 1 - (above2 - 0.15) / 0.5);
      const pct = Math.round(above2 * 100);
      if (above2 <= 0.15) lines.push('Kept it easy: ' + (100 - pct) + '% in Zones 1–2.');
      else { hot = above2 > 0.35; lines.push(pct + '% was above Zone 2. ' + (hot ? 'Too hard for an easy day: slow down or walk the hills.' : 'A little hot, so ease off next time.')); }
    } else {
      kind = 'hard';
      const from = hard4 >= 120 ? 3 : 2, want = hard4 >= 120 ? hard4 : hard3, got = sum(z.slice(from));
      effort = Math.min(1, got / (want * 0.5));
      const name = 'Zone ' + (from + 1) + ' or higher';
      if (effort >= 1) lines.push('Hit the hard parts: ' + C.fmtMin(got) + ' in ' + name + '.');
      else { cold = effort < 0.5; lines.push(C.fmtMin(got) + ' in ' + name + ', with ' + C.fmtMin(want) + ' of hard work planned. ' + (cold ? 'Push the work parts more, or check that your watch strap is snug.' : 'Close, so press a bit harder on the work parts.')); }
      if ((z[4] || 0) > want * 0.6 && from === 3) { lines.push('A lot of it was in Zone 5. Threshold work pays off more when it stays controlled.'); effort *= 0.85; }
    }
    return finish(Math.round((timePart * 0.5 + effort * 0.5) * 100), lines, { kind, hot, cold, short: ratio < 0.8 });
  }
  function finish(score, lines, extra) {
    return Object.assign({ score, lines, label: score >= 85 ? 'On target' : score >= 65 ? 'Mostly there' : 'Off plan', tone: score >= 85 ? 'good' : score >= 65 ? 'mid' : 'low' }, extra);
  }

  /* One week, looking back: totals, easy/hard split, and one thing to work on. */
  function weekReview(days, acts, gymLog, o) {
    o = o || {}; const hr = o.hr;
    const from = days[0].date, to = days[6].date, inWeek = (acts || []).filter(a => day(a) >= from && day(a) <= to && a.type !== 'Walk' && Number(a.moving_time || 0) >= 600);
    const planned = days.filter(d => d.sport), done = planned.filter(d => d.done);
    if (!planned.length || (!inWeek.length && !done.length)) return null;
    const rows = done.map(d => ({ s: d, r: review(d, activityFor(d, acts), (gymLog || []).find(g => g.date === d.date), o) })).filter(x => x.r);
    let easy = 0, hard = 0;
    inWeek.forEach(a => { const z = zoneTimes(a); if (!z || C.catOf(a.type) === 'strength') return;
      if (hr && o.stale && o.stale(a) && a.average_heartrate) { if (a.average_heartrate <= C.zoneBounds([1, 2], hr)[1]) easy += sum(z); else hard += sum(z) / 2, easy += sum(z) / 2; return; }
      easy += z[0] + (z[1] || 0); hard += sum(z.slice(2)); });
    const doneSec = sum(inWeek.map(a => Number(a.moving_time || 0))), plannedSec = sum(planned.map(d => C.totalSec(d.blocks)));
    const easies = rows.filter(x => x.r.kind === 'easy'), hot = easies.filter(x => x.r.hot || x.r.score < 85), colds = rows.filter(x => x.r.cold);
    const missed = planned.filter(d => !d.done), long = planned.slice().filter(d => d.sport !== 'WeightTraining').sort((a, b) => C.totalSec(b.blocks) - C.totalSec(a.blocks))[0];
    const cap = hr ? C.zoneBounds([1, 2], hr)[1] : 0, best = rows.slice().sort((a, b) => b.r.score - a.r.score)[0];
    let focus;
    if (done.length / planned.length < 0.6) focus = 'Get more sessions in. A 20-minute version beats a missed one, and you can move sessions to days that work.';
    else if (easies.length && hot.length >= easies.length / 2) focus = 'Slow the easy days down' + (cap ? ' to under ' + cap + ' bpm' : '') + '. That leaves more in your legs for the hard ones.';
    else if (colds.length) focus = 'Press harder on the work parts of ' + colds[0].s.name + '.';
    else if (missed.some(d => d === long)) focus = 'Protect the ' + long.name.toLowerCase() + '. It does the most for race day.';
    else if (easies.some(x => x.r.hot)) focus = 'One easy day ran too hard: ' + easies.find(x => x.r.hot).s.name + (cap ? '. Keep it under ' + cap + ' bpm.' : '.');
    else if (missed.length) focus = 'You were ' + missed.length + (missed.length === 1 ? ' session' : ' sessions') + ' short. Otherwise, keep doing what you\'re doing.';
    else focus = 'Nothing to fix. Do the same again.';
    return { planned: planned.length, done: done.length, plannedSec, doneSec, easyPct: easy + hard > 600 ? Math.round(easy / (easy + hard) * 100) : null, avg: rows.length ? Math.round(sum(rows.map(x => x.r.score)) / rows.length) : null, best: best && best.r.score >= 85 ? best.s.name : '', focus };
  }

  /* Highest believable max heart rate in recent workouts. A single reading far above
     everything else is treated as a sensor glitch. */
  function observedMax(acts) {
    const v = (acts || []).filter(a => a.max_heartrate > 0 && a.max_heartrate <= 215 && a.average_heartrate >= 110 && (a.moving_time || 0) >= 900 && C.catOf(a.type) !== 'strength')
      .map(a => ({ bpm: Math.round(a.max_heartrate), date: day(a), name: a.name || a.type })).sort((a, b) => b.bpm - a.bpm);
    if (v.length < 3) return null;
    return v[0].bpm - v[1].bpm > 6 ? v[1] : v[0];
  }
  /* Threshold heart rate from a 30-minute hard effort: average of its last 20 minutes.
     The effort is the 30-minute stretch with the highest average. */
  function lthrFromStream(time, hr) {
    if (!Array.isArray(hr) || hr.length < 300) return null;
    const t = Array.isArray(time) && time.length === hr.length ? time : hr.map((_, i) => i);
    const len = Math.floor(t[t.length - 1]) + 1;
    if (len < 1740) return null;
    const per = new Array(len).fill(0); // one value per second; gaps hold the last reading
    let k = 0, last = 0;
    for (let s = 0; s < len; s++) { while (k < t.length && t[k] <= s) { if (hr[k] > 40) last = hr[k]; k++; } per[s] = last; }
    const pre = [0]; per.forEach((x, i) => pre.push(pre[i] + x));
    const W = Math.min(1800, len); let best = -1, at = 0;
    for (let i = 0; i + W <= len; i++) { const m = pre[i + W] - pre[i]; if (m > best) { best = m; at = i; } }
    const a = at + W - 1200, lthr = Math.round((pre[at + W] - pre[a]) / 1200);
    return { lthr, from: at, avg30: Math.round(best / W) };
  }
  /* Intervals.icu streams come as [{type, data}] or {type: data}. */
  function streams(resp) {
    if (Array.isArray(resp)) return resp.reduce((m, s) => { if (s && s.type) m[s.type] = s.data || s.values; return m; }, {});
    return resp && typeof resp === 'object' ? resp : {};
  }

  /* ---------- running fitness ----------
     Heart rate above resting rises about in step with speed, so any easy run can be
     restated as the pace you'd run at one fixed heart rate. Faster at the same heart
     rate means fitter. */
  function easyRuns(acts, hr, rest) {
    const cap = C.zoneRanges(hr)[2].hi;
    return (acts || []).filter(a => C.catOf(a.type) === 'run' && !isRaceLike(a) && a.distance >= 2000 && a.moving_time >= 900 && a.average_heartrate > rest + 30 && a.average_heartrate <= cap)
      .map(a => ({ date: day(a), v: a.distance / a.moving_time, hr: a.average_heartrate })).filter(x => x.v > 1.4 && x.v < 6).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  function aerobicTrend(acts, hr, rest, today) {
    rest = rest || 55;
    const ref = Math.round(rest + 0.65 * (hr.max - rest)), runs = easyRuns(acts, hr, rest).map(x => Object.assign(x, { sec: 1000 / (x.v * (ref - rest) / (x.hr - rest)) }));
    const wk = {}; runs.forEach(x => { const m = C.mondayOf(x.date); (wk[m] = wk[m] || []).push(x.sec); });
    const weeks = Object.keys(wk).sort().map(m => ({ monday: m, sec: med(wk[m]) }));
    let change = null;
    if (weeks.length >= 4) { const n = Math.max(2, Math.floor(weeks.length / 3)), a = med(weeks.slice(0, n).map(w => w.sec)), b = med(weeks.slice(-n).map(w => w.sec)); change = { sec: Math.round(b - a), weeks: Math.round(C.daysBetween(weeks[0].monday, weeks[weeks.length - 1].monday) / 7) }; }
    return { ref, runs, weeks, change };
  }
  /* Rough 5 km time from easy runs in the last 6 weeks: speed scaled to 87% of heart rate reserve. */
  function est5k(acts, hr, rest, today) {
    rest = rest || 55;
    const runs = easyRuns(acts, hr, rest).filter(x => C.daysBetween(x.date, today) <= 42);
    if (runs.length < 3) return null;
    const v = med(runs.map(x => x.v * 0.87 * (hr.max - rest) / (x.hr - rest)));
    return { sec: Math.round(5000 / v), runs: runs.length };
  }
  /* A run that looks like a 5 km time trial and isn't logged as a benchmark yet. */
  function find5k(acts, hr, benches, today) {
    const a = (acts || []).filter(x => C.catOf(x.type) === 'run' && x.distance >= 4900 && x.distance <= 5300 && C.daysBetween(day(x), today) <= 30 && C.daysBetween(day(x), today) >= 0 && (x.average_heartrate >= hr.max * 0.86 || /\b5 ?k\b|parkrun|time trial/i.test(x.name || '')))
      .filter(x => !(benches || []).some(b => b.key === '5k' && Math.abs(C.daysBetween(b.date, day(x))) <= 1)).sort((x, y) => (day(x) < day(y) ? 1 : -1))[0];
    return a ? { id: String(a.id), date: day(a), sec: Math.round(a.moving_time / a.distance * 5000), name: a.name || 'Run' } : null;
  }

  const PaceInsight = { activityFor, review, weekReview, observedMax, lthrFromStream, streams, aerobicTrend, est5k, find5k, med };
  if (typeof module !== 'undefined') module.exports = PaceInsight; else window.PaceInsight = PaceInsight;
})();
