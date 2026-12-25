/* Pace health: pausing for illness, easing back, lighter days when worn out, early
   warnings from the watch, and where a missed workout still fits. Pure functions,
   hooked into the planner. */
(function () {
  const C = typeof PaceCore !== 'undefined' ? PaceCore : require('./core.js');
  const KINDS = { sick: 'Sick', cold: 'Head cold', worn: 'Worn out', recovery: 'Recovery week', hurt: 'Something hurts' };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function normalize(log) {
    const ok = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
    return (Array.isArray(log) ? log : []).filter(e => e && KINDS[e.kind] && ok(e.from) && (!e.to || (ok(e.to) && e.to >= e.from))).map(e => Object.assign({ kind: e.kind, from: e.from, to: e.to || null }, e.kind === 'hurt' ? { part: e.part === 'upper' ? 'upper' : 'legs' } : {}));
  }
  /* Easier days after an illness: about one per sick day (2 to 10), or half that for a head cold. */
  function rampDays(e) { const n = C.daysBetween(e.from, e.to) + 1; return e.kind === 'hurt' ? (e.part === 'upper' ? clamp(Math.ceil(n / 3), 1, 4) : clamp(n, 3, 14)) : e.kind === 'sick' ? clamp(n, 2, 10) : e.kind === 'cold' ? clamp(Math.ceil(n / 2), 1, 4) : 0; }
  /* What applies on `date`: {phase:'on'|'ramp', kind, day, of, entry} or null. An open
     illness covers the coming week, and is checked again every time Pace opens. */
  function on(log, date, today) {
    let ramp = null;
    for (const e of normalize(log).slice().reverse()) {
      const end = e.to || C.addDays(today, 6);
      if (date >= e.from && date <= end) return { phase: 'on', kind: e.kind, day: C.daysBetween(e.from, date) + 1, of: e.to ? C.daysBetween(e.from, e.to) + 1 : null, entry: e };
      if (e.to && !ramp) { const d = C.daysBetween(e.to, date), len = rampDays(e); if (d >= 1 && d <= len) ramp = { phase: 'ramp', kind: e.kind, day: d, of: len, entry: e }; }
    }
    return ramp;
  }

  function soften(s, k, cap, tag, why) {
    const o = C.clone(s), was = s.name;
    o.health = tag; o.notes = [why].concat((s.notes || []).filter(n => /home swap|treadmill activity/i.test(n)));
    if (s.sport === 'WeightTraining') {
      o.blocks.forEach(b => { if (b.kind === 'lift' && b.sets > 2) { b.sets = 2; b.sec = 2 * (b.perSet || 120); b.label = b.move + ' · 2 × ' + b.reps; } });
      o.notes.push('Use lighter weights than usual and stop well short of failure.');
    } else {
      const min = clamp(Math.round(C.totalSec(s.blocks) / 60 * k / 5) * 5, 15, cap);
      const vr = s.sport === 'VirtualRide', name = vr ? 'Easy spin' : s.sport === 'Ride' ? 'Easy ride' : s.sport === 'Hike' ? 'Easy walk' : (s.treadmill ? 'Easy treadmill run' : 'Easy run');
      Object.assign(o, { type: 'easy', name, hyrox: false, hard: false, race: undefined, simPct: undefined, focus: '', blocks: [vr ? C.pw('Easy spin', min * 60, 50, 60, { rpm: [85, 95] }) : C.hr('Easy', min * 60, [1, 2])] });
      if (was !== name) o.notes.push('In place of ' + was + '.');
    }
    o.hard = false; o.summary = C.summarize(o);
    return o;
  }
  /* ----- something hurts ----- */
  const hasBike = settings => !(settings.hyrox && settings.hyrox.equip && settings.hyrox.equip.bike === false);
  const isHard = s => !!s.hard || s.type === 'hxSim' || s.type === 'hxCompromised';
  function toBike(s, why) {
    const hard = isHard(s), min = clamp(Math.round(C.totalSec(s.blocks) / 300) * 5, 20, 75), reps = clamp(Math.round(min / 12), 3, 5);
    const blocks = hard ? [C.pw('Warm up', 600, 50, 70, { ramp: true, kind: 'warm' }), { repeat: reps, label: 'Intervals', steps: [C.pw('Hard', 240, 90, 100, { kind: 'work', rpm: [85, 95] }), C.pw('Easy', 180, 50, 55, { kind: 'rec' })] }, C.pw('Cool down', 300, 50, 50, { kind: 'cool' })]
      : [C.pw('Endurance', min * 60, 60, 70, { rpm: [85, 95] })];
    const o = { date: s.date, type: hard ? 'zwiftQuality' : 'zwiftEasy', sport: 'VirtualRide', indoor: true, hard, name: hard ? 'Bike intervals · ' + reps + ' × 4 min' : 'Endurance spin', blocks, health: 'hurt',
      notes: [why, 'In place of ' + s.name + '. Skip it if pedaling hurts too.'], week: s.week, held: s.held, adjusted: false };
    o.summary = C.summarize(o);
    return o;
  }
  const restFor = (s, summary, note) => ({ date: s.date, type: 'rest', sport: null, hard: false, name: 'Rest', blocks: [], health: 'hurt', summary, notes: [note + ' This was ' + s.name + '.'], week: s.week, held: s.held });
  function hurt(s, h, settings) {
    const legs = h.entry.part !== 'upper';
    if (h.phase === 'ramp') {
      if (legs && (s.sport === 'Run' || s.sport === 'Hike')) return soften(s, 1, [20, 30, 45][Math.min(2, Math.ceil(3 * h.day / h.of) - 1)], 'ramp', 'Back to running, day ' + h.day + ' of ' + h.of + ': short and easy. Stop if the pain comes back.');
      if (!legs && s.sport === 'WeightTraining') return soften(s, 1, 60, 'ramp', 'Back to lifting, day ' + h.day + ' of ' + h.of + ': lighter, and stop if the pain comes back.');
      return s;
    }
    if (legs) {
      if (s.sport === 'Run' || s.sport === 'Hike') return hasBike(settings) ? toBike(s, 'No running while your legs heal, so this is on the bike.') : restFor(s, 'No running while your legs heal', 'No running while your legs heal. Swimming or an upper-body session is fine if it\'s pain-free.');
      if (s.sport === 'WeightTraining') {
        const o = C.clone(s); Object.assign(o, { type: 'liftB', name: 'Upper body strength', hyrox: false, hard: false, focus: 'Upper body + core', blocks: C.liftBlocks('liftB', 3), health: 'hurt', notes: ['Upper body only while your legs heal. In place of ' + s.name + '.'] });
        o.summary = C.summarize(o); return o;
      }
      return s;
    }
    if (s.sport === 'WeightTraining') return restFor(s, 'No lifting while you heal', 'No lifting while your upper body heals. A walk or an easy spin is fine.');
    if (s.hyrox && s.sport === 'Run') { // keep the runs, drop the stations
      const runs = s.blocks.filter(b => b.kind === 'work' && !b.repeat), o = C.clone(s);
      if (!runs.length) return s;
      const blocks = [C.hr('Warm up', 600, [1, 2], 'warm')];
      runs.forEach((r, i) => { blocks.push(C.clone(r)); if (i < runs.length - 1) blocks.push(C.hr('Easy jog', 120, [1, 2], 'rec')); });
      blocks.push(C.hr('Cool down', 300, [1, 1], 'cool'));
      Object.assign(o, { type: 'qualityRun', name: 'Run · ' + runs.length + ' × ' + (runs[0].dist >= 1000 ? runs[0].dist / 1000 + ' km' : (runs[0].dist || 500) + ' m') + ' race effort', hyrox: false, simPct: undefined, blocks, health: 'hurt', notes: ['Runs only while your upper body heals: no stations. In place of ' + s.name + '.'] });
      o.summary = C.summarize(o); return o;
    }
    return s;
  }

  /* Rewrites one planned day. Race day itself is never changed. */
  function apply(s, date, today, settings) {
    if (!s || !s.sport || s.race || (settings.healthSkip && settings.healthSkip[date])) return s;
    const h = on(settings.health, date, today);
    if (!h) return s;
    if (h.kind === 'hurt') return hurt(s, h, settings);
    if (h.phase === 'on') {
      if (h.kind === 'sick') return { date, type: 'rest', sport: null, hard: false, name: 'Rest', blocks: [], health: 'sick', summary: 'Paused while you\'re sick', notes: ['Training is paused while you\'re sick. This was ' + s.name + '.'], week: s.week, held: s.held };
      if (h.kind === 'cold') return soften(s, 0.6, 30, 'cold', 'Short and easy while you have a cold. Stop if it makes you feel worse.');
      if (h.kind === 'worn') return soften(s, 0.6, 40, 'worn', 'You said you\'re worn out, so this is a short, easy version.');
      return soften(s, s.hard ? 0.7 : 0.6, 45, 'recovery', 'Recovery week: easy, and shorter than usual.');
    }
    const early = h.day <= h.of / 2;
    return soften(s, early ? 0.5 : 0.75, early ? 30 : 60, 'ramp', 'Easing back after being sick, day ' + h.day + ' of ' + h.of + '. Take another rest day if you still feel rough.');
  }

  /* ---------- early warnings ---------- */
  /* Compares this morning with your last month. Suggests, never decides. */
  function bodyCheck(wellness, today) {
    const rows = (wellness || []).filter(w => w && w.id && w.id <= today).sort((a, b) => (a.id < b.id ? -1 : 1)), now = rows[rows.length - 1];
    if (!now || now.id !== today) return null;
    const base = rows.filter(w => C.daysBetween(w.id, today) >= 2 && C.daysBetween(w.id, today) <= 30), avg = k => { const v = base.map(w => w[k]).filter(x => x > 0); return v.length >= 7 ? C.mean(v) : null; };
    const r0 = avg('restingHR'), h0 = avg('hrv'), up = r0 && now.restingHR > 0 ? Math.round(now.restingHR - r0) : 0, down = h0 && now.hrv > 0 ? Math.round((1 - now.hrv / h0) * 100) : 0;
    const facts = [up >= 3 ? 'resting heart rate is up ' + up + ' bpm' : '', down >= 10 ? 'HRV is down ' + down + '%' : ''].filter(Boolean).join(' and ');
    if (up >= 8 || (up >= 5 && down >= 20)) return { kind: 'sick', facts };
    const days = C.dateRange(C.addDays(today, -3), today), low = C.readinessSeries(wellness, days).filter(x => x != null && x < 50).length;
    if (low >= 3) return { kind: 'worn', low };
    return null;
  }

  /* ---------- missed workouts ---------- */
  function worth(s) {
    if (s.type === 'hxSim') return 5;
    if (/^(hxCompromised|hxLong|longRun|longRide|tmLong|zwiftLong|hike)$/.test(s.type)) return 4;
    if (s.hard) return 3;
    if (s.sport === 'WeightTraining') return 2;
    return 0; // easy sessions aren't worth chasing
  }
  /* Best way to fit missed sessions into the days left: the most useful ones first, on
     rest or easy days, never next to another hard day. `days` runs from 9 days ago to
     at least 8 days ahead. Returns {fits:[{s, to, over}], drop:[s]}. */
  function makeups(days, today, blocked) {
    const mon = C.mondayOf(today), sun = C.addDays(mon, 6), at = {}; days.forEach(d => { at[d.date] = d; });
    const missed = days.filter(d => d.status === 'missed' && worth(d) && (d.date >= mon || (d.type === 'hxSim' && C.daysBetween(d.date, today) <= 9))).sort((a, b) => worth(b) - worth(a) || (a.date < b.date ? 1 : -1));
    const fits = [], drop = [], used = {};
    const hardOn = d => !!((at[d] && at[d].hard && at[d].status !== 'missed') || (used[d] && used[d].hard));
    missed.forEach(m => {
      const last = m.type === 'hxSim' ? C.addDays(sun, 7) : sun;
      const slots = days.filter(d => d.date >= today && d.date <= last && !d.done && !used[d.date] && !d.race && !d.health && !d.moved && !d.edited && !(blocked && blocked(d.date)))
        .filter(d => !d.sport || (!d.hard && worth(d) === 0) || (m.type === 'hxSim' && d.name === 'Long run'))
        .filter(d => !(m.hard && (hardOn(C.addDays(d.date, -1)) || hardOn(C.addDays(d.date, 1)))));
      const cost = d => (m.type === 'hxSim' && d.name === 'Long run' ? 0 : d.sport ? 1 : 0.5) + C.daysBetween(today, d.date) * 0.1;
      const best = slots.sort((a, b) => cost(a) - cost(b))[0];
      if (best && fits.length < 2) { used[best.date] = m; fits.push({ s: m, to: best.date, over: best.sport ? best.name : '' }); } else drop.push(m);
    });
    return { fits, drop };
  }

  /* ---------- a busy week ----------
     You pick the days you can train. The sessions that matter most are kept, moved
     onto your days if needed, and hard days are kept apart where possible.
     `days` = the week as planned. Returns {keep:[{s, to}], drop:[s]}. */
  function busyPlan(days, avail, today, blocked) {
    const open = days.filter(d => d.date >= today && !d.done && !d.race && !(blocked && blocked(d.date)));
    const fixed = open.filter(d => d.edited || d.moved), cand = open.filter(d => d.sport && !d.edited && !d.moved);
    const slots = open.filter(d => avail.includes(d.date) && !fixed.includes(d)).map(d => d.date);
    const ranked = cand.slice().sort((a, b) => worth(b) - worth(a) || (a.date < b.date ? -1 : 1));
    const stay = [], movers = [];
    ranked.forEach(s => {
      if (stay.length + movers.length >= slots.length) return;
      if (slots.includes(s.date)) stay.push(s); else if (worth(s) > 0) movers.push(s);
    });
    // Easy sessions never push out a place: they stay only where their own day is free.
    const free = slots.filter(d => !stay.some(s => s.date === d));
    let best = null;
    const hardAt = map => d => { const s = map[d]; return !!(s && (s.hard || worth(s) >= 4)); };
    const tryOrder = (order, left) => {
      if (order.length === movers.length) {
        const map = {}; stay.concat(fixed.filter(f => f.sport)).forEach(s => { map[s.date] = s; }); order.forEach((d, i) => { map[d] = movers[i]; });
        const h = hardAt(map); let cost = 0;
        Object.keys(map).forEach(d => { if (h(d) && h(C.addDays(d, 1))) cost += 10; });
        order.forEach((d, i) => { cost += Math.abs(C.daysBetween(movers[i].date, d)) * 0.1; });
        if (!best || cost < best.cost) best = { cost, order: order.slice() };
        return;
      }
      left.forEach((d, k) => tryOrder(order.concat([d]), left.filter((_, q) => q !== k)));
    };
    tryOrder([], free);
    const keep = stay.map(s => ({ s, to: s.date })).concat(movers.map((s, i) => ({ s, to: best.order[i] }))).sort((a, b) => (a.to < b.to ? -1 : 1));
    return { keep, drop: cand.filter(s => !keep.some(k => k.s === s)) };
  }

  C.HOOKS.health = apply;
  const PaceHealth = { KINDS, normalize, rampDays, on, apply, bodyCheck, worth, makeups, busyPlan };
  if (typeof module !== 'undefined') module.exports = PaceHealth; else window.PaceHealth = PaceHealth;
})();
