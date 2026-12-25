/* Pace HYROX: race settings, goal-time split model, race-relative training
   phases, HYROX sessions with home substitutes, the race-day watch workout,
   lap parsing and a finish-time estimate. Pure functions, hooks into PaceCore. */
(function () {
  const C = typeof PaceCore !== 'undefined' ? PaceCore : require('./core.js');
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const sum = a => a.reduce((x, y) => x + y, 0);
  const r5 = s => Math.max(5, Math.round(s / 5) * 5);

  /* ---------- the race ---------- */
  const STATIONS = [
    { key: 'ski', name: 'SkiErg', short: 'SkiErg', amount: 1000, unit: 'm', eq: 'ski', ex: null },
    { key: 'push', name: 'Sled push', short: 'Sled push', amount: 50, unit: 'm', eq: 'sled', ex: 'Sled_Push' },
    { key: 'pull', name: 'Sled pull', short: 'Sled pull', amount: 50, unit: 'm', eq: 'sled', ex: 'Sled_Row' },
    { key: 'bbj', name: 'Burpee broad jumps', short: 'Burpee BJ', amount: 80, unit: 'm', eq: null, ex: 'Standing_Long_Jump' },
    { key: 'row', name: 'Rowing', short: 'Row', amount: 1000, unit: 'm', eq: 'row', ex: 'Rowing_Stationary' },
    { key: 'farm', name: 'Farmers carry', short: 'Farmers', amount: 200, unit: 'm', eq: 'kb', ex: 'Farmers_Walk' },
    { key: 'lunge', name: 'Sandbag lunges', short: 'Lunges', amount: 100, unit: 'm', eq: 'sandbag', ex: 'Dumbbell_Lunges' },
    { key: 'wb', name: 'Wall balls', short: 'Wall balls', amount: 100, unit: 'reps', eq: 'wb', ex: null },
  ];
  const vol = st => st.amount + (st.unit === 'm' ? ' m' : ' reps');

  // Weights from the 2026/27 rulebook as reported by Red Bull and others; check your event's rulebook.
  const W_OPEN_M = { push: '152 kg incl. sled', pull: '103 kg incl. sled', farm: '2 × 24 kg', lunge: '20 kg sandbag', wb: '6 kg ball to 3 m' };
  const W_OPEN_F = { push: '102 kg incl. sled', pull: '78 kg incl. sled', farm: '2 × 16 kg', lunge: '10 kg sandbag', wb: '4 kg ball to 2.7 m' };
  const W_PRO_M = { push: '202 kg incl. sled', pull: '153 kg incl. sled', farm: '2 × 32 kg', lunge: '30 kg sandbag', wb: '9 kg ball to 3 m' };
  const W_PRO_F = Object.assign({}, W_OPEN_M, { wb: '6 kg ball to 2.7 m' });
  const DIVS = {
    'doubles-men': { label: 'Doubles Men', doubles: true, w: W_OPEN_M, goal: 80 * 60 },
    'doubles-mixed': { label: 'Doubles Mixed', doubles: true, w: Object.assign({}, W_OPEN_M, { wb: 'each partner: men 6 kg to 3 m, women 4 kg to 2.7 m' }), goal: 85 * 60 },
    'doubles-women': { label: 'Doubles Women', doubles: true, w: W_OPEN_F, goal: 90 * 60 },
    'open-men': { label: 'Open Men', doubles: false, w: W_OPEN_M, goal: 90 * 60 },
    'open-women': { label: 'Open Women', doubles: false, w: W_OPEN_F, goal: 100 * 60 },
    'pro-men': { label: 'Pro Men', doubles: false, w: W_PRO_M, goal: 85 * 60 },
    'pro-women': { label: 'Pro Women', doubles: false, w: W_PRO_F, goal: 92 * 60 },
  };
  const div = hx => DIVS[(hx && hx.division) || 'doubles-men'] || DIVS['doubles-men'];
  const isDoubles = hx => div(hx).doubles;
  const share = hx => (isDoubles(hx) ? 0.5 : 1); // your part of each station's volume

  const EQUIP = [
    { key: 'kb', label: 'Kettlebells or heavy dumbbells' },
    { key: 'wb', label: 'Wall ball + a target' },
    { key: 'sandbag', label: 'Sandbag' },
    { key: 'ski', label: 'SkiErg' },
    { key: 'row', label: 'Rower' },
    { key: 'sled', label: 'Sled (push & pull)' },
    { key: 'bike', label: 'Bike trainer (Zwift)' },
    { key: 'treadmill', label: 'Treadmill' },
  ];
  const DEFAULT_HX = {
    on: false, date: '', event: '', division: 'doubles-men', partner: '', goal: 0, roxLaps: false,
    equip: { kb: true, wb: true, sandbag: false, ski: false, row: false, sled: false, bike: true, treadmill: false },
    custom: null, pair: null, me: '', estLog: [], mate: null, benchmarks: [], results: [],
  };
  function normalize(hx) {
    const o = Object.assign({}, DEFAULT_HX, hx || {});
    o.equip = Object.assign({}, DEFAULT_HX.equip, (hx && hx.equip) || {});
    if (!DIVS[o.division]) o.division = 'doubles-men';
    if (!(o.goal > 0)) o.goal = DIVS[o.division].goal;
    o.benchmarks = Array.isArray(o.benchmarks) ? o.benchmarks : [];
    o.results = Array.isArray(o.results) ? o.results : [];
    o.estLog = Array.isArray(o.estLog) ? o.estLog : [];
    o.mate = o.mate && typeof o.mate === 'object' && o.mate.bench && typeof o.mate.bench === 'object' ? o.mate : { bench: {} };
    return o;
  }

  /* ---------- goal-time split model ----------
     Station profiles: a ~1:00 finisher (target-split guides) and the average Open
     man (sport-buddy.com, ~490k results). Station times are interpolated between
     them by how much total station time the goal leaves. Doubles: runs ~56% and
     Roxzone ~8% of the clock, stations take ~71% of the singles station time
     (HYROX Rotterdam medians, April 2026). Runs fade a little through the race. */
  const FAST = [240, 100, 170, 180, 240, 90, 170, 220];
  const AVG = [281, 208, 318, 365, 302, 142, 350, 489];
  const FADE = [0.95, 0.99, 1.01, 1.02, 1.0, 1.0, 1.01, 1.02];
  const DOUBLES_WORK = 0.71;
  function shares(hx) { return isDoubles(hx) ? { run: 0.556, rox: 0.084 } : { run: 0.48, rox: 0.079 }; }
  function stationProfile(singlesWork) {
    const t = clamp((singlesWork - sum(FAST)) / (sum(AVG) - sum(FAST)), -0.4, 2.2);
    return FAST.map((f, i) => f + t * (AVG[i] - f));
  }
  function modelPlan(goal, hx) {
    const sh = shares(hx);
    const runTot = goal * sh.run, roxTot = goal * sh.rox, work = goal - runTot - roxTot;
    const prof = stationProfile(work / (isDoubles(hx) ? DOUBLES_WORK : 1)), ps = sum(prof);
    const st = prof.map(p => r5(work * p / ps));
    const runs = FADE.map(f => r5(runTot / 8 * f));
    const rox = Array(8).fill(r5(roxTot / 8));
    const diff = goal - (sum(st) + sum(runs) + sum(rox));
    runs[7] += diff; // land exactly on the goal
    return { runs, st, rox };
  }
  function plan(hx) {
    hx = normalize(hx);
    const c = hx.custom;
    if (c && c.runs && c.runs.length === 8 && c.st && c.st.length === 8 && c.rox && c.rox.length === 8) return { runs: c.runs.slice(), st: c.st.slice(), rox: c.rox.slice(), custom: true };
    return Object.assign(modelPlan(hx.goal, hx), { custom: false });
  }
  function planTotal(p) { return sum(p.runs) + sum(p.st) + sum(p.rox); }
  function fitToGoal(p, goal) {
    const tot = planTotal(p), k = goal / tot;
    const out = { runs: p.runs.map(x => r5(x * k)), st: p.st.map(x => r5(x * k)), rox: p.rox.map(x => r5(x * k)) };
    out.runs[7] += goal - planTotal(out);
    return out;
  }
  /* Ordered watch laps. Simple: Run i (includes the Roxzone) then Station i.
     Roxzone laps: Run i, Roxzone in, Station i, Roxzone out (the last one runs to the finish). */
  function segments(p, roxLaps) {
    const out = [];
    let cum = 0;
    const push = (o) => { cum += o.sec; o.by = cum; out.push(o); };
    for (let i = 0; i < 8; i++) {
      if (roxLaps) {
        push({ key: 'run' + (i + 1), type: 'run', i, label: 'Run ' + (i + 1), sec: p.runs[i] });
        push({ key: 'in' + (i + 1), type: 'rox', i, label: 'Roxzone in', sec: r5(p.rox[i] / 2) });
        push({ key: 'st' + (i + 1), type: 'station', i, label: STATIONS[i].name, sec: p.st[i] });
        push({ key: 'out' + (i + 1), type: 'rox', i, label: i === 7 ? 'To the finish' : 'Roxzone out', sec: p.rox[i] - r5(p.rox[i] / 2) });
      } else {
        push({ key: 'run' + (i + 1), type: 'run', i, label: 'Run ' + (i + 1), sec: p.runs[i] + p.rox[i], roxIncluded: true });
        push({ key: 'st' + (i + 1), type: 'station', i, label: STATIONS[i].name, sec: p.st[i] });
      }
    }
    return out;
  }

  /* ---------- training phases, counted back from race day ---------- */
  /* Weeks are calendar weeks (Mon–Sun) before race week: 0 = race week, 1 = the week before. */
  const SIM_WEEKS = { 10: 50, 7: 50, 5: 75, 3: 100 };
  function phaseOf(date, hx) {
    if (!hx || !hx.date) return null;
    const daysOut = C.daysBetween(date, hx.date);
    const weeksOut = Math.round(C.daysBetween(C.mondayOf(date), C.mondayOf(hx.date)) / 7);
    let phase, key;
    if (daysOut < 0) { phase = 'After the race'; key = 'after'; }
    else if (daysOut === 0) { phase = 'Race day'; key = 'race'; }
    else if (weeksOut === 0) { phase = 'Race week'; key = 'raceweek'; }
    else if (weeksOut === 1) { phase = 'Taper'; key = 'taper'; }
    else if (weeksOut <= 7) { phase = 'Race-specific'; key = 'specific'; }
    else if (weeksOut <= 15) { phase = 'Build'; key = 'build'; }
    else { phase = 'Base'; key = 'base'; }
    return { daysOut, weeksOut, phase, key, deload: weeksOut >= 4 && weeksOut % 4 === 0, sim: SIM_WEEKS[weeksOut] || 0 };
  }
  const PHASES = [
    { key: 'base', label: 'Base', about: 'Aerobic running, strength and learning every station.' },
    { key: 'build', label: 'Build', about: 'More compromised running and station volume, threshold runs.' },
    { key: 'specific', label: 'Race-specific', about: 'Race pace, simulations at 50%, 75% and 100%.' },
    { key: 'taper', label: 'Taper', about: 'Volume drops, intensity stays. Arrive fresh.' },
  ];

  /* Race plan for the core planner: volume climbs 8% per building week to a
     75-minute long run and stays there, easing every 4th week counted back from
     race day, a little two weeks out, then the taper (see raceDay). */
  const PEAK_FACTOR = 1.9;
  function raceWeek(wi, date, settings) {
    const raw = settings.hyrox;
    if (!raw || !raw.on || !raw.date) return null;
    const mon = wi.monday, ph = phaseOf(mon, raw), w = ph.weeksOut;
    if (w < 0) {
      return Object.assign(wi, { race: { key: 'after', weeksOut: w }, phase: 'After the race', target: 1.2, deload: w === -1, load: w === -1 ? 0.6 : 1, nextDeload: false,
        note: w === -1 ? { tone: 'info', text: 'Recovery week after the race: keep it light and see how your legs feel.' } : null });
    }
    let building = 0;
    for (let m = C.mondayOf(settings.planStart || date); m <= mon; m = C.addDays(m, 7)) if (!phaseOf(m, raw).deload) building++;
    const prog = Math.max(0, building - 1);
    const note = w === 0 ? { tone: 'good', text: 'Race week: short, sharp and rested.' }
      : w === 1 ? { tone: 'good', text: 'Taper: about half the usual endurance time, with a little race-pace work so you stay sharp.' }
        : w === 2 ? { tone: 'info', text: 'Last solid week. Volume eases about 15% ahead of the taper.' } : null;
    return Object.assign(wi, { race: { key: ph.key, weeksOut: w }, phase: ph.phase, prog, target: Math.min(PEAK_FACTOR, Math.pow(1.08, prog)),
      deload: ph.deload, load: ph.deload ? 0.7 : w === 2 ? 0.85 : 1, nextDeload: !ph.deload && w - 1 >= 4 && (w - 1) % 4 === 0, note });
  }

  /* ---------- stations in training: real or substitute ---------- */
  function singlesStationSec(hx, i) {
    const p = plan(hx);
    return p.st[i] / (isDoubles(hx) ? DOUBLES_WORK : 1);
  }
  /* One station block at a fraction of race volume. Real equipment: open-ended,
     press lap when done. Substitute: a timed step matched to the expected time. */
  function stationTask(hx, i, frac, opts) {
    opts = opts || {};
    const st = STATIONS[i], eq = hx.equip || {};
    const est = r5(singlesStationSec(hx, i) * frac * 1.05);
    const step = st.amount >= 1000 ? 50 : 5;
    const amount = Math.max(step, Math.round(st.amount * frac / step) * step);
    const qty = amount + (st.unit === 'm' ? ' meters' : ' reps');
    const real = (label, ex) => ({ label, sec: est, lap: true, kind: 'station', station: st.key, ex: ex || st.ex, real: true });
    const sub = (label, ex, note) => ({ label: label + ' (' + st.short + ' sub)', sec: est, lap: false, kind: 'station', station: st.key, ex, real: false, note });
    switch (st.key) {
      case 'ski': return eq.ski ? real('SkiErg ' + qty) : sub('KB swings', 'One-Arm_Kettlebell_Swings', 'Two hands, hips snap, arms drive down like a ski pull.');
      case 'push': return eq.sled ? real('Sled push ' + qty) : sub('Heavy DB step-ups', 'Dumbbell_Step_Ups', 'Drive through the front foot. Lean forward like pushing a sled.');
      case 'pull': return eq.sled ? real('Sled pull ' + qty) : sub('Heavy DB rows', 'Bent_Over_Two-Dumbbell_Row', 'Pull fast and keep the hinge, like hand-over-hand on the rope.');
      case 'bbj': return real('Burpee broad jumps ' + qty);
      case 'row': return eq.row ? real('Row ' + qty) : eq.bike ? sub('Bike hard', null, 'High cadence, hard but steady, about 85% effort.') : sub('KB thrusters', 'Kettlebell_Thruster', 'Steady rhythm, squat deep and press.');
      case 'farm': return eq.kb ? real('Farmers carry ' + qty) : sub('DB farmers carry', 'Farmers_Walk', 'Heaviest dumbbells you have.');
      case 'lunge': return eq.sandbag ? real('Sandbag lunges ' + qty) : real('Walking lunges with a 20 kg DB ' + qty, 'Dumbbell_Lunges');
      case 'wb': return eq.wb ? real('Wall balls ' + qty) : sub('DB thrusters', 'Kettlebell_Thruster', 'No wall ball: squat and press in one move.');
    }
    return real(st.name);
  }
  const stepFromTask = (t) => ({ label: t.label, sec: t.sec, lap: t.lap, kind: 'station', station: t.station, ex: t.ex, zone: null });

  function runStep(hx, frac, zone, label) {
    const p = plan(hx), runSec = sum(p.runs) / 8;
    const dist = Math.round(1000 * frac / 250) * 250 || 250;
    return { label: label || 'Run', sec: r5(runSec * dist / 1000), dist, zone: zone || C.RACE_ZONE.slice(), kind: 'work' };
  }
  function subsNote(hx) {
    const eq = hx.equip || {}, miss = [];
    if (!eq.ski) miss.push('SkiErg → KB swings');
    if (!eq.sled) miss.push('sleds → heavy step-ups and rows');
    if (!eq.row) miss.push('rower → ' + (eq.bike ? 'hard bike' : 'KB thrusters'));
    return miss.length ? 'Home swaps: ' + miss.join(', ') + '. Book a session or two on real sleds before race day.' : '';
  }

  /* ---------- sessions ---------- */
  function hxSession(date, type, sport, name, blocks, notes, extra) {
    return Object.assign({ date, type, sport, name, blocks, notes: notes.filter(Boolean), hyrox: true, hard: false, phased: true }, extra || {});
  }
  function liftB(move, sets, reps, ex, perSet) {
    const b = { label: '', sec: sets * (perSet || 120), zone: null, kind: 'lift', move, sets, reps, ex: ex || null, perSet: perSet || 120 };
    b.label = C.liftLabel(b);
    return b;
  }
  function buildStations(date, hx, ph) {
    const k = ph ? ph.key : 'base', eq = hx.equip || {};
    let sets = k === 'base' ? 3 : k === 'build' ? 4 : 3;
    if (ph && ph.deload) sets -= 1;
    if (k === 'taper' || k === 'raceweek') sets = 2;
    const lunge = eq.sandbag ? 'Sandbag lunges' : 'Walking lunges, 20 kg DB';
    const ski = eq.ski ? ['SkiErg', '250 meters', null] : ['KB swings (SkiErg sub)', '20', 'One-Arm_Kettlebell_Swings'];
    const push = eq.sled ? ['Sled push', '25 meters', 'Sled_Push'] : ['Heavy DB step-ups (sled push sub)', '10 each leg', 'Dumbbell_Step_Ups'];
    const pull = eq.sled ? ['Sled pull', '25 meters', 'Sled_Row'] : ['Heavy DB rows (sled pull sub)', '12', 'Bent_Over_Two-Dumbbell_Row'];
    let blocks, name, notes;
    if (k === 'base') {
      name = 'HYROX strength & stations';
      blocks = [liftB('Goblet squat', sets, '10', 'Goblet_Squat'), liftB('Dumbbell Romanian deadlift', sets, '10', 'Stiff-Legged_Dumbbell_Deadlift'),
        liftB(lunge, sets, '20 steps', 'Dumbbell_Lunges'), liftB(push[0], sets, push[1], push[2]), liftB(pull[0], sets, pull[1], pull[2]),
        liftB('Farmers carry', 4, '50 meters', 'Farmers_Walk', 90), liftB(eq.wb ? 'Wall balls' : 'DB thrusters', sets, '15', eq.wb ? null : 'Kettlebell_Thruster', 90),
        liftB('Burpee broad jumps', sets, '8 jumps', 'Standing_Long_Jump', 90)];
      notes = ['Strength first. Leave 1–2 reps in the tank and rest 60–90 seconds between sets.'];
    } else if (k === 'build') {
      name = 'HYROX station endurance';
      blocks = [liftB(eq.wb ? 'Wall balls' : 'DB thrusters', sets, '20', eq.wb ? null : 'Kettlebell_Thruster', 100), liftB(lunge, sets, '20 meters', 'Dumbbell_Lunges', 100),
        liftB('Farmers carry', sets, '100 meters', 'Farmers_Walk', 90), liftB('Burpee broad jumps', sets, '10 jumps', 'Standing_Long_Jump', 100),
        liftB(ski[0], 3, ski[1], ski[2], 90), liftB(push[0], 3, push[1], push[2]), liftB(pull[0], 3, pull[1], pull[2])];
      notes = ['Short rests (45–60 seconds). The goal is moving well while tired.'];
    } else {
      name = k === 'specific' ? 'HYROX station circuit' : 'HYROX station primer';
      const s = share(hx);
      blocks = [liftB(eq.wb ? 'Wall balls' : 'DB thrusters', sets, String(Math.round(50 * s / 5) * 5 || 25), eq.wb ? null : 'Kettlebell_Thruster', 120),
        liftB(lunge, sets, Math.round(50 * s) + ' meters', 'Dumbbell_Lunges', 110), liftB('Farmers carry', sets, Math.round(200 * s) + ' meters', 'Farmers_Walk', 90),
        liftB('Burpee broad jumps', sets, Math.round(40 * s) + ' meters', 'Standing_Long_Jump', 110), liftB(ski[0], sets, eq.ski ? Math.round(500 * s) + ' meters' : '25', ski[2], 90)];
      notes = ['Do it as a circuit: one set of each exercise, then go again. Rest only between rounds.',
        isDoubles(hx) ? 'Doubles: these are your halves of each station. Practice switching cues with your partner if you can train together.' : ''];
    }
    return hxSession(date, 'hxStations', 'WeightTraining', name, [{ label: 'Warm up: easy movement', sec: 300, zone: null, kind: 'warm' }].concat(blocks), notes.concat([subsNote(hx)]), { focus: 'HYROX stations' });
  }

  /* Tuesday's hard run, counted back from race day: short repeats in the base,
     threshold blocks in the build, 1 km repeats at race pace from 7 weeks out. */
  function buildQuality(date, hx, ph, wi, treadmill) {
    const light = ph.deload || wi.easeIn, w = ph.weeksOut, n = wi.prog || 0;
    const paceSec = r5(sum(plan(hx).runs) / 8);
    const easy = C.hr(treadmill ? 'Flat, easy' : 'Easy', 120, [1, 2], 'rec');
    let reps, work, what, notes = [];
    const timed = (r, min, zone, label, text) => { reps = r; work = C.hr(label, min * 60, zone, 'work'); what = r + ' × ' + min + ' min' + (text ? ' ' + text : ''); };
    const km = r => {
      reps = r; what = r + ' × 1 km race pace';
      work = Object.assign(C.hr('Race pace', paceSec, C.RACE_ZONE.slice(), 'work'), treadmill ? {} : { dist: 1000 });
      notes.push('Race pace is ' + C.fmtClock(paceSec) + ' per km (' + C.fmtClock(paceSec * 1.609344) + ' per mile), from your race plan.');
    };
    if (light) timed(4, 1, [3, 3], 'Pick up', 'pickups');
    else if (ph.key === 'raceweek') km(2);
    else if (ph.key === 'taper') km(3);
    else if (ph.key === 'specific') km(ph.sim ? 4 : w === 2 ? 5 : 6);
    else if (ph.key === 'build') {
      const [r, min] = { 15: [3, 6], 14: [3, 7], 13: [4, 6], 11: [3, 8], 10: [3, 8], 9: [3, 10] }[w] || [3, 6];
      timed(r, min, [4, 4], 'Threshold', 'threshold');
      notes.push('Threshold is comfortably hard: you could say a short sentence, not hold a conversation.');
    } else if (n < 2) timed(4 + n, 1, [3, 3], 'Pick up', 'pickups');
    else timed(Math.min(5, 1 + n), 3, [4, 4], 'Work');
    if (treadmill) notes.unshift('Start it from the Treadmill activity on your watch. Set 1% incline.');
    return { date, type: treadmill ? 'tmQuality' : 'qualityRun', sport: 'Run', treadmill: !!treadmill, hard: true, phased: true,
      name: (treadmill ? 'Treadmill · ' : 'Run · ') + what,
      blocks: [C.hr('Warm up', 600, [1, 2], 'warm'), { repeat: reps, label: 'Intervals', steps: [work, easy] }, C.hr('Cool down', 480, [1, 1], 'cool')], notes };
  }

  function buildCompromised(date, hx, ph) {
    const k = ph ? ph.key : 'base';
    let rounds = { base: 3, build: 4, specific: 5, taper: 2, raceweek: 2, after: 3 }[k] || 3;
    if (ph && ph.deload) rounds -= 1;
    const frac = Math.min({ base: 0.25, build: 0.35, specific: 0.5, taper: 0.4, raceweek: 0.3 }[k] || 0.3, share(hx));
    const weekIdx = Math.floor(C.daysBetween('2026-01-05', C.mondayOf(date)) / 7);
    const start = ((weekIdx * rounds) % 8 + 8) % 8;
    const blocks = [C.hr('Warm up', 600, [1, 2], 'warm')];
    for (let r = 0; r < rounds; r++) {
      const i = (start + r) % 8;
      blocks.push(runStep(hx, 1, C.RACE_ZONE.slice(), 'Run ' + (r + 1) + ', race effort'));
      blocks.push(stepFromTask(stationTask(hx, i, frac)));
    }
    blocks.push(C.hr('Cool down', 300, [1, 1], 'cool'));
    return hxSession(date, 'hxCompromised', 'Run', 'Compromised run · ' + rounds + ' × (1 km + station)', blocks, [
      'Run each kilometer at race effort and go straight into the station. Real stations end when you press lap; swaps are timed.',
      subsNote(hx)], { hard: true });
  }

  function buildSim(date, hx, pct, opts) {
    opts = opts || {};
    const frac = pct / 100, sfrac = share(hx) * frac;
    const blocks = [C.hr('Warm up', 600, [1, 2], 'warm')];
    for (let i = 0; i < 8; i++) {
      blocks.push(runStep(hx, frac, C.RACE_ZONE.slice(), 'Run ' + (i + 1)));
      blocks.push(stepFromTask(stationTask(hx, i, sfrac)));
    }
    blocks.push(C.hr('Cool down', 300, [1, 1], 'cool'));
    const runM = blocks[1].dist;
    return hxSession(date, 'hxSim', 'Run', 'HYROX simulation · ' + pct + '%', blocks, [
      pct + '% simulation: 8 × ' + (runM >= 1000 ? '1 km' : runM + ' m') + ' runs, every station in race order' + (isDoubles(hx) ? ', your half of each station.' : '.'),
      'Pace it like race day. Log the result on the Race tab to compare against your plan.',
      subsNote(hx)], { hard: true, simPct: pct });
  }

  function buildRace(date, hx) {
    const p = plan(hx), segs = segments(p, hx.roxLaps);
    const blocks = segs.map(s => {
      const tgt = ' · ' + C.fmtClock(s.sec) + ' · by ' + C.fmtClock(s.by);
      const name = s.type === 'station' ? STATIONS[s.i].short : s.label;
      return { label: name + tgt, sec: s.sec, lap: true, kind: s.type === 'run' ? 'work' : s.type === 'station' ? 'station' : 'rox', zone: null, seg: s.key, station: s.type === 'station' ? STATIONS[s.i].key : undefined };
    });
    return hxSession(date, 'hxRace', 'Run', (hx.event ? hx.event : 'HYROX race') + ' · goal ' + C.fmtClock(planTotal(p)), blocks, [
      'Start the workout on the start line. Press lap at the end of every ' + (hx.roxLaps ? 'run, Roxzone entry, station and Roxzone exit.' : 'run and every station.'),
      'Each step shows its target and the race clock you want to see when it ends ("by").',
      'Start Indoor Run on the fenix (no GPS indoors), then pick this workout.'], { hard: true, race: true });
  }
  function buildShakeout(date) {
    return hxSession(date, 'hxShakeout', 'Run', 'Race-eve shakeout', [C.hr('Easy', 900, [1, 2], 'easy'),
      { repeat: 4, label: 'Strides', steps: [Object.assign(C.hr('Stride, quick and relaxed', 20, null), { kind: 'work' }), C.hr('Walk', 60, [1, 1], 'rec')] }],
    ['Keep it light. Lay out your kit, check the start time and eat a normal dinner.']);
  }
  function buildRecovery(date, daysAfter) {
    if (daysAfter === 1) return Object.assign(C.restSession(date), { name: 'Rest after the race', notes: ['Walk, eat, sleep. Log your official splits on the Race tab.'] });
    return hxSession(date, 'hxRecovery', 'Run', 'Recovery jog or walk', [C.hr('Very easy', 1200, [1, 1], 'easy')], ['Only if your legs feel okay. Rest is fine too.']);
  }

  /* A day at a gym: every station is the real thing, whatever you have at home. */
  const FULL_KIT = { kb: true, wb: true, sandbag: true, ski: true, row: true, sled: true };
  const withKit = hx => Object.assign({}, hx, { equip: Object.assign({}, hx.equip, FULL_KIT) });
  function kitFor(settings, date) { const hx = normalize(settings.hyrox); return settings.kit && settings.kit[date] ? withKit(hx) : hx; }
  function build(type, date, settings, opts) {
    const isHx = type.indexOf('hx') === 0, quality = type === 'qualityRun' || type === 'tmQuality';
    if (!isHx && !quality) return null;
    const hx = kitFor(settings, date), wi = (opts && opts.state && opts.state.wi) || C.planWeek(settings, date);
    if (quality) {
      if (!hx.on || !hx.date) return null;
      const p = phaseOf(date, hx);
      return p.daysOut > 0 ? buildQuality(date, hx, p, wi, type === 'tmQuality') : null;
    }
    let ph = phaseOf(date, hx);
    if (ph && wi.easeIn) ph = Object.assign({}, ph, { deload: true });
    if (type === 'hxStations') return buildStations(date, hx, ph);
    if (type === 'hxCompromised') return buildCompromised(date, hx, ph);
    if (type === 'hxLong') {
      const sim = ph && ph.daysOut > 6 ? ph.sim : 0;
      if (sim && !wi.easeIn) return buildSim(date, hx, sim);
      const s = C.buildSession('longRun', date, settings, opts);
      s.name = 'Long run';
      if (sim) s.notes = ['This was a ' + sim + '% simulation. You\'re easing back in, so it\'s a long run instead.'].concat(s.notes || []);
      return s;
    }
    if (type === 'hxSim') return buildSim(date, hx, 100);
    return null;
  }

  /* Race-day logic, applied to whatever the schedule says for a day. */
  function scaleSession(s, k, note) {
    const o = C.clone(s);
    o.blocks.forEach(b => {
      if (b.repeat) { const was = b.repeat; b.repeat = Math.max(1, Math.round(b.repeat * k)); o.name = o.name.replace(new RegExp('\\b' + was + ' ×'), b.repeat + ' ×'); return; }
      if (b.kind === 'lift') { b.sets = Math.max(1, Math.min(b.sets, k < 0.7 ? 2 : 3)); b.sec = b.sets * (b.perSet || 120); b.label = C.liftLabel(b); return; }
      if (!b.dist && !b.lap && (b.kind === 'easy' || b.kind === 'warm')) b.sec = Math.max(300, Math.round(b.sec * k / 300) * 300);
    });
    if (o.type === 'hxCompromised') {
      const first = o.blocks.findIndex(b => b.kind === 'work');
      const n = o.blocks.filter(b => b.kind === 'work').length;
      const pairs = Math.min(n, Math.max(2, Math.round(n * k)));
      const keep = o.blocks.slice(0, first).concat(o.blocks.slice(first, first + pairs * 2)).concat(o.blocks.slice(-1));
      o.blocks = keep;
      o.name = 'Compromised run · ' + pairs + ' × (1 km + station)';
    }
    o.notes = [note].concat(o.notes || []);
    o.summary = C.summarize(o);
    o.tapered = true;
    return o;
  }
  function raceDay(s, date, settings) {
    const hx = settings.hyrox;
    if (!hx || !hx.on || !hx.date) return s;
    const h = normalize(hx);
    const d = C.daysBetween(date, h.date);
    let out = s;
    if (d === 0) out = buildRace(date, h);
    else if (d === 1) out = buildShakeout(date);
    else if (d === 2) out = Object.assign(C.restSession(date), { name: 'Rest', notes: ['Two days out: rest so your legs are fresh.'] });
    else if (d >= 3 && s.sport) {
      const ph = phaseOf(date, h), key = ph.key;
      if (key === 'raceweek' || key === 'taper') {
        // Stations, compromised runs and race-pace runs already have taper versions; everything else is halved here.
        const note = key === 'raceweek' ? 'Race week: about half the usual time, so your legs arrive fresh.' : 'Taper: about half the usual time, so your legs arrive fresh.';
        if (s.type === 'hxSim') out = Object.assign(buildCompromised(date, h, ph), { notes: ['Too close to the race for a simulation, so this is a short compromised run.'] });
        else if (!s.phased) out = scaleSession(s, 0.5, note);
      }
    }
    else if (d < 0 && d >= -3) out = buildRecovery(date, -d);
    if (out !== s) {
      out.summary = out.summary || C.summarize(out);
      out.week = s.week;
      out.adjusted = false;
    }
    return out;
  }

  const TEMPLATE_WEEK = eq => ({ mon: 'hxStations', tue: 'qualityRun', wed: eq && eq.bike ? 'zwiftEasy' : 'easyRun', thu: 'hxCompromised', fri: 'rest', sat: 'hxLong', sun: 'easyRun' });

  /* ---------- lap parsing (watch laps or typed splits) ---------- */
  function parseClock(str) {
    const s = String(str || '').trim();
    if (!s) return null;
    const parts = s.split(':').map(x => x.trim());
    if (parts.some(x => !/^\d+(\.\d+)?$/.test(x))) return null;
    const n = parts.map(Number);
    if (n.length === 1) return Math.round(n[0]);
    if (n.length === 2) return Math.round(n[0] * 60 + n[1]);
    if (n.length === 3) return Math.round(n[0] * 3600 + n[1] * 60 + n[2]);
    return null;
  }
  /* Line up watch laps with the race. Handles a warm-up or cool-down lap, double
     presses (a stray short lap) and missed presses (one lap covering two parts),
     by finding the cheapest match against the plan at any overall speed. Every
     repair is reported in `fixes`, and split times are marked as estimates. */
  function alignLaps(L, segs) {
    const n = L.length, M = segs.length, INF = 1e9;
    let best = null;
    for (let k = 0.55; k <= 1.85; k *= 1.06) {
      const c = (x, e) => Math.abs(Math.log(x / (k * e)));
      const D = [], B = [];
      for (let i = 0; i <= n; i++) { D.push(new Array(M + 1).fill(INF)); B.push(new Array(M + 1).fill(null)); }
      for (let i = 0; i <= Math.min(2, n); i++) D[i][0] = 0.25 * i; // laps before Run 1
      for (let i = 0; i <= n; i++) for (let j = 0; j <= M; j++) {
        if (D[i][j] >= INF) continue;
        const go = (di, dj, cost) => { if (i + di <= n && j + dj <= M && D[i][j] + cost < D[i + di][j + dj]) { D[i + di][j + dj] = D[i][j] + cost; B[i + di][j + dj] = [di, dj]; } };
        if (i < n && j < M) go(1, 1, c(L[i], segs[j].sec));
        for (let m = 2; m <= 3; m++) {
          if (i + m <= n && j < M) { const part = L.slice(i, i + m), tiny = Math.min.apply(null, part) < 15; go(m, 1, (tiny ? 0.2 : 0.9) * (m - 1) + c(sum(part), segs[j].sec)); }
          if (i < n && j + m <= M) go(1, m, 0.9 * (m - 1) + c(L[i], sum(segs.slice(j, j + m).map(s => s.sec))));
        }
      }
      for (let t = 0; t <= Math.min(2, n); t++) {
        const cost = D[n - t][M] + 0.25 * t;
        if (best && cost >= best.cost) continue;
        const ops = [];
        let i = n - t, j = M;
        while (j > 0) { const [di, dj] = B[i][j] || [0, 0]; if (!dj) break; ops.unshift({ i: i - di, j: j - dj, di, dj }); i -= di; j -= dj; }
        if (j === 0 && cost < INF) best = { cost, ops, skipped: i, trailing: t, k };
      }
    }
    return best;
  }
  /* laps: seconds in order. Returns {runs, st, rox|null, roxIncluded, fixes, est} or {error}. */
  function lapsToSplits(laps, roxLaps, p) {
    laps = (laps || []).filter(x => x > 0);
    p = p || plan(normalize({}));
    const wants = roxLaps ? 32 : 16;
    if (laps.length < 12 || laps.length > 40) return { error: 'Found ' + laps.length + ' laps; a full race needs ' + wants + (roxLaps ? ' (run, Roxzone in, station, Roxzone out × 8).' : ' (a run and a station × 8).') };
    const rox = laps.length >= 25, segs = segments(p, rox), M = segs.length;
    const m = alignLaps(laps, segs);
    const repairs = m ? m.ops.filter(o => o.di !== 1 || o.dj !== 1) : [];
    const fit = m ? (m.cost - 0.25 * (m.skipped + m.trailing) - repairs.reduce((t, o) => t + (o.di > 1 ? (Math.min.apply(null, laps.slice(o.i, o.i + o.di)) < 15 ? 0.2 : 0.9) * (o.di - 1) : 0.9 * (o.dj - 1)), 0)) / M : 9;
    if (!m || fit > 0.42 || repairs.length > 4) return { error: 'Found ' + laps.length + ' laps, but they don\'t line up with 8 runs and 8 stations.' };
    const secs = new Array(M), est = [], fixes = [];
    m.ops.forEach(o => {
      const part = laps.slice(o.i, o.i + o.di), names = segs.slice(o.j, o.j + o.dj).map(s => s.label);
      if (o.dj === 1) {
        secs[o.j] = sum(part);
        if (o.di > 1) fixes.push({ kind: 'merge', text: 'Extra press: joined laps ' + (o.i + 1) + '–' + (o.i + o.di) + ' (' + part.map(C.fmtClock).join(' + ') + ') into ' + names[0] + '.' });
      } else {
        const tot = sum(segs.slice(o.j, o.j + o.dj).map(s => s.sec));
        let left = part[0];
        for (let q = 0; q < o.dj; q++) { const v = q === o.dj - 1 ? left : Math.round(part[0] * segs[o.j + q].sec / tot); secs[o.j + q] = v; left -= v; est.push(segs[o.j + q].key); }
        fixes.push({ kind: 'split', text: 'Missed press: lap ' + (o.i + 1) + ' (' + C.fmtClock(part[0]) + ') covered ' + names.join(' and ') + '. Split in the same ratio as your plan, so those times are estimates.' });
      }
    });
    const runs = [], st = [], rx = [];
    for (let i = 0; i < 8; i++) {
      if (rox) { runs.push(secs[i * 4]); rx.push(secs[i * 4 + 1] + secs[i * 4 + 3]); st.push(secs[i * 4 + 2]); }
      else { runs.push(secs[i * 2]); st.push(secs[i * 2 + 1]); }
    }
    return { runs, st, rox: rox ? rx : null, roxIncluded: !rox, fixes, est };
  }
  function intervalsToLaps(resp) {
    const arr = Array.isArray(resp) ? resp : resp && (resp.icu_intervals || resp.intervals || resp.laps);
    if (!Array.isArray(arr)) return [];
    return arr.map(x => Number(x.elapsed_time || x.moving_time || (x.end_time != null && x.start_time != null ? x.end_time - x.start_time : 0)) || 0);
  }
  function resultTotal(r) { return sum(r.runs) + sum(r.st) + (r.rox ? sum(r.rox) : 0) + (r.roxTotal || 0); }
  /* Compare a result with the plan, segment by segment (negative = faster). */
  function compare(r, p) {
    const runPlan = p.runs.map((x, i) => x + (r.roxIncluded ? p.rox[i] : 0));
    return {
      runs: r.runs.map((x, i) => ({ actual: x, plan: runPlan[i], delta: x - runPlan[i] })),
      st: r.st.map((x, i) => ({ actual: x, plan: p.st[i], delta: x - p.st[i] })),
      rox: r.rox ? { actual: sum(r.rox), plan: sum(p.rox), delta: sum(r.rox) - sum(p.rox) } : (r.roxTotal ? { actual: r.roxTotal, plan: sum(p.rox), delta: r.roxTotal - sum(p.rox) } : null),
    };
  }
  /* Scale a partial simulation up to full-race equivalents so it can sit next to the plan. */
  function fullEquivalent(r) {
    const pct = r.pct || 100;
    if (pct === 100) return r;
    const k = 100 / pct;
    return Object.assign({}, r, { runs: r.runs.map(x => Math.round(x * k)), st: r.st.map(x => Math.round(x * k)), rox: r.rox ? r.rox.map(x => Math.round(x * k)) : null, scaled: true });
  }

  /* ---------- benchmarks and a finish estimate ---------- */
  const BENCH = [
    { key: '5k', label: '5 km run', hint: 'Time trial or recent race' },
    { key: '1k', label: '1 km run, all out', hint: 'Fresh, on a track or flat road' },
    { key: 'wb', label: '100 wall balls', hint: 'For time, race ball and target', station: 7 },
    { key: 'bbj', label: '80 m burpee broad jumps', hint: 'For time', station: 3 },
    { key: 'farm', label: '200 m farmers carry', hint: 'Race weight', station: 5 },
    { key: 'lunge', label: '100 m lunges', hint: '20 kg sandbag or dumbbell', station: 6 },
    { key: 'ski', label: '1000 m SkiErg', hint: 'At a gym', station: 0, gym: true },
    { key: 'push', label: '50 m sled push', hint: 'Race weight, at a gym', station: 1, gym: true },
    { key: 'pull', label: '50 m sled pull', hint: 'Race weight, at a gym', station: 2, gym: true },
    { key: 'row', label: '1000 m row', hint: 'At a gym', station: 4, gym: true },
  ];
  function latestBench(hx) {
    const m = {};
    (hx.benchmarks || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach(b => { m[b.key] = b; });
    return m;
  }
  /* Fresh solo tests get race penalties: runs slow ~13% vs a 5k (~30% vs a 1k
     all-out) once stations are in the legs; a fresh station test is ~10% slower
     inside the race, and Doubles teams cover a station in ~62% of one athlete's time. */
  /* Your part of each station in a solo simulation, as a share of the race split. */
  function simScale(r, hx) { return r.kind === 'race' ? 1 : (r.pct || 100) / 100 * (isDoubles(hx) ? share(hx) / DOUBLES_WORK : 1); }
  /* Stations done as a timed home swap: the clock says nothing about race speed there. */
  function swapsOf(r, hx) {
    if (r.kind === 'race') return [];
    return Array.isArray(r.swaps) ? r.swaps : STATIONS.map((_, i) => i).filter(i => !stationTask(hx, i, 1).real);
  }
  /* Finish estimate from the best evidence there is. Running: a recent race or full
     simulation, a 5 km test, a shorter simulation, a 1 km test, then easy-run heart
     rates (ctx.est5k). Stations: race or simulation splits, then tests, then the model. */
  function estimate(hx, ctx) {
    hx = normalize(hx); ctx = ctx || {};
    const today = ctx.today || null, dbl = isDoubles(hx), b = latestBench(hx), age = d => (today ? C.daysBetween(d, today) : 0);
    const recent = hx.results.filter(r => age(r.date) >= 0 && age(r.date) <= 90 && (r.kind === 'race' || (r.pct || 100) >= 50)).sort((x, y) => (x.date < y.date ? 1 : -1));
    const full = recent.find(r => r.kind === 'race' || (r.pct || 100) === 100), part = recent.find(r => r !== full);
    const runOf = r => { // one race kilometer without the Roxzone; shorter simulations flatter you a little
      const k = r.kind === 'race' ? 1 : (r.pct || 100) / 100, rox = r.roxIncluded ? sum(plan(hx).rox) * k : 0;
      return (sum(r.runs) - rox) / 8 / k * (k <= 0.5 ? 1.03 : k < 1 ? 1.015 : 1);
    };
    let runKm = null, runSrc = '', src = '', margin = 0.05;
    const use = (sec, key, label, m) => { runKm = sec; src = key; runSrc = label; margin = m; };
    const fiveK = dbl ? 1.12 : 1.15, oneK = dbl ? 1.27 : 1.3;
    if (full) use(runOf(full), 'result', full.kind === 'race' ? 'last race' : 'last full simulation', 0.025);
    else if (b['5k'] && age(b['5k'].date) <= 90) use(b['5k'].sec / 5 * fiveK, '5k', '5 km', 0.04);
    else if (part) use(runOf(part), 'result', 'last ' + part.pct + '% simulation', 0.04);
    else if (b['1k'] && age(b['1k'].date) <= 90) use(b['1k'].sec * oneK, '1k', '1 km', 0.06);
    else if (ctx.est5k) use(ctx.est5k.sec / 5 * fiveK, 'runs', 'easy runs', 0.08);
    else if (b['5k']) use(b['5k'].sec / 5 * fiveK, '5k', '5 km', 0.08);
    else if (b['1k']) use(b['1k'].sec * oneK, '1k', '1 km', 0.08);
    // Doubles run every kilometer together, so the slower runner sets the pace.
    const mb = dbl ? mateBench(hx) : {}, mateKm = mb['5k'] ? mb['5k'] / 5 * fiveK : mb['1k'] ? mb['1k'] * oneK : null;
    if (!runKm && mateKm) use(mateKm, 'mate', 'partner\'s 5 km', 0.08);
    if (!runKm) return null;
    const myKm = src === 'mate' ? null : runKm;
    const limiter = mateKm && myKm ? (mateKm > myKm + 2 ? 'mate' : myKm > mateKm + 2 ? 'me' : 'even') : null;
    if (mateKm && mateKm > runKm) runKm = mateKm;
    const sh = shares(hx);
    let total = runKm * 8 / sh.run; // first guess from running alone
    const st = modelPlan(total, hx).st.slice(), used = [], fromSims = [], mateUsed = [], pp = dbl ? pairPlan(hx) : null;
    STATIONS.forEach((x, i) => {
      const r = recent.find(q => age(q.date) <= 75 && !swapsOf(q, hx).includes(i)), t = BENCH.find(q => q.station === i), bm = t && b[t.key];
      if (r && (!bm || r.date >= bm.date)) { st[i] = Math.round(r.st[i] / simScale(r, hx)); fromSims.push(x.name); }
      else if (bm) { st[i] = Math.round(bm.sec * 1.1 * (dbl ? 0.62 : 1)); used.push(t.label); }
      // With your partner's test: blend the two of you by who does how much.
      if (dbl && t && mb[t.key]) { const share = pairSeq(i, pp[x.key]).pct / 100; st[i] = Math.round(share * st[i] + (1 - share) * mb[t.key] * 1.1 * 0.62); mateUsed.push(x.name); }
    });
    const runs = FADE.map(f => Math.round(runKm * f)), rox = total * sh.rox;
    total = sum(runs) + sum(st) + rox;
    if (used.length + fromSims.length >= 4) margin = Math.max(0.02, margin - 0.01);
    return { total: Math.round(total), lo: Math.round(total * (1 - margin)), hi: Math.round(total * (1 + margin)), margin, runKm: Math.round(runKm), runSrc, src, stations: st, rox: Math.round(rox), used, fromSims, mateUsed,
      pace: { me: myKm ? Math.round(myKm) : null, mate: mateKm ? Math.round(mateKm) : null, limiter } };
  }

  /* Your partner's latest test times as {key: seconds}. */
  function mateBench(hx) { const o = {}, b = (hx.mate && hx.mate.bench) || {}; Object.keys(b).forEach(k => { const v = b[k] && Number(b[k].sec); if (v > 0) o[k] = v; }); return o; }
  /* Stations still running on typical times: no test, no real split. */
  function guessed(hx, today) {
    hx = normalize(hx);
    const b = latestBench(hx), real = hx.results.filter(r => !today || (C.daysBetween(r.date, today) >= 0 && C.daysBetween(r.date, today) <= 90));
    return STATIONS.map((s, i) => i).filter(i => { const t = BENCH.find(q => q.station === i); return !(t && b[t.key]) && !real.some(r => !swapsOf(r, hx).includes(i)); });
  }

  /* ---------- Doubles: who does what ----------
     Each station alternates {me} and {them} units from `first` until it's done. */
  const PAIR_AMOUNTS = { ski: [100, 200, 250, 300, 400, 500, 1000], push: [12.5, 25, 50], pull: [12.5, 25, 50], bbj: [10, 20, 30, 40, 80], row: [100, 200, 250, 300, 400, 500, 1000], farm: [25, 50, 100, 200], lunge: [10, 12.5, 20, 25, 50, 100], wb: [5, 8, 10, 12, 15, 20, 25, 30, 50, 100] };
  const PAIR_DEFAULT = { ski: 250, push: 12.5, pull: 12.5, bbj: 20, row: 250, farm: 100, lunge: 25, wb: 15 };
  function pairPlan(hx) {
    const p = (hx && hx.pair) || {}, out = {};
    STATIONS.forEach((s, i) => {
      const c = p[s.key] || {}, ok = v => PAIR_AMOUNTS[s.key].includes(Number(v)), d = PAIR_DEFAULT[s.key];
      out[s.key] = { first: c.first === 'me' || c.first === 'them' ? c.first : i % 2 ? 'them' : 'me', me: ok(c.me) ? Number(c.me) : d, them: ok(c.them) ? Number(c.them) : d };
    });
    return out;
  }
  function pairSeq(i, cfg) {
    const total = STATIONS[i].amount, seq = [];
    let left = total, who = cfg.first;
    while (left > 1e-6 && seq.length < 60) { const n = Math.min(left, cfg[who]); seq.push([who, +n.toFixed(1)]); left -= n; who = who === 'me' ? 'them' : 'me'; }
    const mine = sum(seq.filter(x => x[0] === 'me').map(x => x[1]));
    return { seq, mine, theirs: total - mine, pct: Math.round(mine / total * 100), swaps: seq.length - 1 };
  }
  /* Where both of you have a test for a station and one is 10%+ faster, that partner starts and takes the bigger share. */
  function suggestPair(hx) {
    hx = normalize(hx);
    const mine = latestBench(hx), mb = mateBench(hx), cur = pairPlan(hx), out = {}, notes = [];
    STATIONS.forEach((s, i) => {
      const t = BENCH.find(q => q.station === i);
      if (!t || !mine[t.key] || !mb[t.key]) return;
      const r = mine[t.key].sec / mb[t.key], A = PAIR_AMOUNTS[s.key], j = A.indexOf(PAIR_DEFAULT[s.key]);
      if (r > 1.1 || r < 1 / 1.1) {
        const fast = r > 1 ? 'them' : 'me', slow = fast === 'me' ? 'them' : 'me';
        out[s.key] = { first: fast, [fast]: A[j + 1] && A[j + 1] < s.amount ? A[j + 1] : A[j], [slow]: A[j - 1] || A[j] };
        notes.push({ key: s.key, name: s.name, fast, pct: Math.round((1 - Math.min(r, 1 / r)) * 100) });
      } else out[s.key] = { first: cur[s.key].first, me: PAIR_DEFAULT[s.key], them: PAIR_DEFAULT[s.key] };
    });
    const differs = Object.keys(out).some(k => ['first', 'me', 'them'].some(f => out[k][f] !== cur[k][f]));
    return { pair: Object.assign({}, cur, out), notes, differs };
  }
  /* A race plan small enough for a link. The reader checks every field, since a link can come from anyone. */
  function packShare(hx) {
    hx = normalize(hx);
    return { v: 1, from: String(hx.me || '').slice(0, 30), event: String(hx.event || '').slice(0, 40), date: hx.date, division: hx.division, goal: hx.goal, custom: hx.custom || null, pair: isDoubles(hx) ? pairPlan(hx) : null,
      bench: (b => { const o = {}; Object.keys(b).forEach(k => { o[k] = b[k].sec; }); return o; })(latestBench(hx)) };
  }
  function readShare(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !/^20\d\d-\d\d-\d\d$/.test(o.date || '') || !DIVS[o.division]) return null;
    const goal = Number(o.goal), txt = (v, n) => (typeof v === 'string' ? v.replace(/[<>]/g, '').trim().slice(0, n) : '');
    if (!(goal >= 1800 && goal <= 14400)) return null;
    const secs = (a, lo, hi) => Array.isArray(a) && a.length === 8 && a.every(x => Number.isFinite(x) && x >= lo && x <= hi);
    const c = o.custom && secs(o.custom.runs, 60, 1800) && secs(o.custom.st, 5, 3600) && secs(o.custom.rox, 0, 900) ? { runs: o.custom.runs.map(Math.round), st: o.custom.st.map(Math.round), rox: o.custom.rox.map(Math.round) } : null;
    let pair = null;
    if (o.pair && typeof o.pair === 'object') { // their "me" is your "them"
      pair = {}; const flip = { me: 'them', them: 'me' };
      STATIONS.forEach(s => { const x = o.pair[s.key]; if (x && typeof x === 'object') pair[s.key] = { first: flip[x.first], me: Number(x.them), them: Number(x.me) }; });
      pair = pairPlan({ pair });
    }
    const bench = {};
    if (o.bench && typeof o.bench === 'object') BENCH.forEach(t => { const v = Number(o.bench[t.key]); if (Number.isFinite(v) && v >= 20 && v <= 7200) bench[t.key] = Math.round(v); });
    return { partner: txt(o.from, 30), event: txt(o.event, 40), date: o.date, division: o.division, goal, custom: c, pair, bench };
  }

  /* ---------- weeks for the overview timeline ---------- */
  function weeksPlan(hx, today) {
    hx = normalize(hx);
    if (!hx.date) return [];
    const out = [], end = hx.date;
    let m = C.mondayOf(today);
    while (m <= end && out.length < 40) {
      const ph = phaseOf(m < today ? today : m, hx);
      const satSim = phaseOf(C.addDays(m, 5), hx);
      out.push({ monday: m, ph, sim: satSim && satSim.sim && satSim.daysOut > 6 ? satSim.sim : 0 });
      m = C.addDays(m, 7);
    }
    return out;
  }

  // Photos shipped with the app for the stations and their home swaps.
  const HX_PHOTOS = ['Sled_Push', 'Sled_Row', 'Standing_Long_Jump', 'Rowing_Stationary', 'Farmers_Walk', 'One-Arm_Kettlebell_Swings',
    'Straight-Arm_Dumbbell_Pullover', 'Kettlebell_Thruster', 'Dumbbell_Step_Ups', 'Bent_Over_Two-Dumbbell_Row', 'Dumbbell_Lunges'];
  HX_PHOTOS.forEach(id => { if (!C.BUNDLED_EX.includes(id)) C.BUNDLED_EX.push(id); });

  // Register the HYROX session types and hooks with the core planner.
  Object.assign(C.SESSION_TYPES, {
    hxStations: { label: 'HYROX stations & strength', sport: 'WeightTraining', group: 'HYROX' },
    hxCompromised: { label: 'Compromised run (run + station)', sport: 'Run', group: 'HYROX' },
    hxLong: { label: 'Long run / simulation', sport: 'Run', group: 'HYROX' },
    hxSim: { label: 'Full HYROX simulation', sport: 'Run', group: 'HYROX' },
  });
  if (!C.TYPE_GROUPS.includes('HYROX')) C.TYPE_GROUPS.splice(C.TYPE_GROUPS.length - 1, 0, 'HYROX');
  C.HOOKS.build = build;
  C.HOOKS.raceDay = raceDay;
  C.HOOKS.week = raceWeek;

  const PaceHyrox = {
    STATIONS, DIVS, EQUIP, BENCH, PHASES, SIM_WEEKS, DEFAULT_HX, vol,
    normalize, div, isDoubles, share, modelPlan, plan, planTotal, fitToGoal, segments, phaseOf, weeksPlan,
    stationTask, buildStations, buildCompromised, buildSim, buildRace, build, raceDay, TEMPLATE_WEEK,
    parseClock, lapsToSplits, intervalsToLaps, resultTotal, compare, fullEquivalent, latestBench, estimate, simScale, swapsOf,
    PAIR_AMOUNTS, pairPlan, pairSeq, packShare, readShare, suggestPair, mateBench, guessed, withKit, kitFor,
  };
  if (typeof module !== 'undefined') module.exports = PaceHyrox; else window.PaceHyrox = PaceHyrox;
})();
