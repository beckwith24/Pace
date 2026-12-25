  /* ---------------- Race (HYROX) ---------------- */
  const HX = PaceHyrox;
  const hx = () => HX.normalize(S.hyrox);
  function setHx(patch) { S.hyrox = Object.assign(hx(), patch); saveSettings(); }
  const clock = s => C.fmtClock(Math.round(s || 0));
  const signed = s => (Math.round(s) > 0 ? '+' : Math.round(s) < 0 ? '−' : '±') + C.fmtClock(Math.abs(Math.round(s)));
  const daysToRace = h => (h.date ? C.daysBetween(today(), h.date) : null);
  const ST_SHORT = ['Ski', 'Push', 'Pull', 'BBJ', 'Row', 'Farm', 'Lunge', 'WB'];
  const SEG_COLORS = { run: '#3987e5', station: '#d95926', rox: '#9085e9' };
  const PHASE_COLORS = { base: '#4EA8FF', build: '#3FD08A', specific: '#FF9F43', taper: '#C6F432', raceweek: '#C6F432', race: '#C6F432', after: '#2A303A' };
  const TIPS = {
    ski: { how: ['Hinge at the hips and drive the handles down to your knees; let your legs do half the work.', 'Settle into a pace you could hold for 5 minutes. Sprinting the first 200 m costs you later.'], dbl: 'Swap every 200–250 m. The fresher partner starts.' },
    push: { how: ['Low body angle, arms locked, short fast steps.', 'Keep it moving: restarting a stopped sled is the slowest part.'], dbl: 'Swap every length (12.5 m) or every two.' },
    pull: { how: ['Sit back low and pull hand over hand, stepping back as you go.', 'Keep the rope out of your feet so it doesn\'t tangle.'], dbl: 'One pulls while the other clears the rope; swap every length.' },
    bbj: { how: ['Jump for rhythm, not distance. Step back out of the burpee if your legs are fading.', 'Breathe at the top of every rep.'], dbl: 'Swap every 10–20 m (about 5–8 jumps).' },
    row: { how: ['Legs, then body, then arms. Around 26–30 strokes a minute.', 'Use it to settle your breathing, not to recover completely: 3 stations are left.'], dbl: 'Swap every 250 m.' },
    farm: { how: ['Stand tall and take short, quick steps.', 'Every time you set the bells down costs seconds. Plan one break at most.'], dbl: 'Split it by distance, for example 100 m each. Only one partner carries at a time.' },
    lunge: { how: ['Back knee touches the floor on every rep; keep the bag steady on your shoulders.', 'Even, steady rhythm. Stopping is what hurts.'], dbl: 'Swap every 20–25 m.' },
    wb: { how: ['Break it up early: sets of 10–15 with short rests beat one big set and a long rest.', 'Squat below parallel and hit the target, or the rep doesn\'t count.'], dbl: 'Alternate sets of 10–20 so neither partner fades.' },
  };

  function raceStrip() {
    const h = hx();
    if (!h.on || !h.date) return '';
    const d = daysToRace(h);
    if (d < -3) return '';
    const ph = HX.phaseOf(today(), h);
    const lead = d > 1 ? d + ' days to ' : d === 1 ? 'Tomorrow: ' : d === 0 ? 'Race day: ' : 'Done: ';
    return '<button class="race-strip" data-action="go" data-view="race"><span class="so-icon k-hyrox">' + ICON.flag + '</span><span class="grow"><b>' + esc(lead + (h.event || 'HYROX')) + '</b><span class="muted small">' +
      esc(HX.div(h).label + ' · ' + ph.phase + ' · goal ' + clock(HX.planTotal(HX.plan(h)))) + '</span></span>' + ICON.chev + '</button>';
  }

  function scheduleIsHyrox() { return C.DAY_KEYS.some(k => String(S.schedule[k]).indexOf('hx') === 0); }
  function applyHyroxWeek() {
    const h = hx();
    S.schedule = HX.TEMPLATE_WEEK(h.equip);
    if (!S.planStart) S.planStart = C.mondayOf(today());
    saveSettings();
  }

  function viewRace() {
    const h = hx();
    if (UI.race.setup || !h.on || !h.date) return viewRaceSetup(h);
    if (UI.race.res) return viewResult(h);
    if (UI.race.card) return viewRaceCard(h);
    let o = header(h.event || 'HYROX', HX.div(h).label + ' · ' + fmtDate(h.date, 'long'), { noChip: true, right: '<button class="icon-btn" data-action="race-setup" aria-label="Race settings">' + ICON.gear + '</button>' });
    o += '<div class="seg" role="tablist">' + [['overview', 'Overview'], ['plan', 'Race plan'], ['stations', 'Stations'], ['results', 'Results']].map(([k, l]) => '<button role="tab" aria-selected="' + (UI.race.tab === k) + '" data-action="race-tab" data-tab="' + k + '">' + l + '</button>').join('') + '</div>';
    if (UI.race.tab === 'plan') o += racePlanView(h);
    else if (UI.race.tab === 'stations') o += raceStationsView(h);
    else if (UI.race.tab === 'results') o += raceResultsView(h);
    else o += raceOverview(h);
    return o;
  }

  /* ----- setup ----- */
  function viewRaceSetup(h) {
    const editing = h.on && h.date;
    const divOpts = Object.keys(HX.DIVS).map(k => '<option value="' + k + '"' + (k === h.division ? ' selected' : '') + '>' + HX.DIVS[k].label + '</option>').join('');
    let o = header(editing ? 'Race settings' : 'HYROX race', editing ? (h.event || 'HYROX') : 'Set up your race and Pace builds the plan', { back: editing ? 'race-setup-close' : null, small: !!editing, noChip: true });
    if (!editing) o += '<section class="card tipcard"><b>What you get</b><span class="small">A plan counted back from race day (base, build, race-specific, taper), HYROX sessions on your watch with home swaps for missing equipment, simulations at 50, 75 and 100%, a goal-time race plan with every split, and split analysis after each sim.</span></section>';
    o += '<section class="card"><label class="field"><span>Event</span><input type="text" placeholder="e.g. HYROX Chicago" value="' + esc(h.event) + '" data-hx="event" maxlength="40"></label>' +
      '<div class="grid2"><label class="field"><span>Race date</span><input type="date" value="' + esc(h.date) + '" min="' + today() + '" data-hx="date"></label>' +
      '<label class="field"><span>Division</span><select data-hx="division">' + divOpts + '</select></label></div>' +
      (HX.isDoubles(h) ? '<div class="grid2"><label class="field"><span>Your name</span><input type="text" placeholder="For sharing" value="' + esc(h.me) + '" data-hx="me" maxlength="30"></label><label class="field"><span>Partner</span><input type="text" placeholder="Name (optional)" value="' + esc(h.partner) + '" data-hx="partner" maxlength="30"></label></div>' : '') +
      '<label class="field"><span>' + (HX.isDoubles(h) ? 'Team goal time' : 'Goal time') + ' <small class="muted">(h:mm:ss)</small></span><input type="text" inputmode="numeric" value="' + clock(h.goal) + '" data-hx="goal"></label>' +
      '<div class="tiny">Typical ' + esc(HX.div(h).label) + ' finish is around ' + clock(HX.div(h).goal) + '. You can change this any time on the Race plan.</div></section>';
    o += '<section class="card"><span class="eyebrow">WHAT YOU CAN TRAIN WITH</span>' + HX.EQUIP.map(e => '<label class="toggle"><span><b>' + esc(e.label) + '</b></span><input type="checkbox" data-hx-eq="' + e.key + '"' + (h.equip[e.key] ? ' checked' : '') + '></label>').join('') +
      '<div class="tiny">Missing equipment gets a home swap: KB swings for the SkiErg, heavy step-ups and rows for the sleds, ' + (h.equip.bike ? 'hard bike' : 'KB thrusters') + ' for the rower.</div></section>';
    o += '<section class="card"><label class="toggle"><span><b>Separate Roxzone laps</b><span class="muted small">Race-day watch workout with 4 lap presses per station (run, in, station, out) instead of 2. More detail, more buttons.</span></span><input type="checkbox" data-hx="roxLaps"' + (h.roxLaps ? ' checked' : '') + '></label></section>';
    if (!editing) {
      o += '<section class="card"><label class="toggle"><span><b>Switch to the HYROX training week</b><span class="muted small">Mon stations & strength · Tue run intervals · Wed ' + (h.equip.bike ? 'Zwift endurance' : 'easy run') + ' · Thu compromised run · Fri rest · Sat long run or simulation · Sun easy run. Change any day later.</span></span><input type="checkbox" data-race-tpl="1"' + (UI.race.tpl !== false ? ' checked' : '') + '></label></section>';
      o += '<button class="btn primary" data-action="race-start">Start my HYROX plan</button>';
      o += '<details class="card flat"><summary>Got a link from your partner?</summary><label class="field"><span>Paste it here</span><input type="text" data-paste="1" autocomplete="off" placeholder="https://…#race=…"></label><button class="btn" data-action="paste-plan">Load their race plan</button></details>';
    } else {
      if (!scheduleIsHyrox()) o += '<button class="btn" data-action="race-template">Switch to the HYROX training week</button>';
      o += '<button class="btn primary" data-action="race-setup-close">Done</button><button class="btn ghost" data-action="race-off">Turn off HYROX mode</button>';
    }
    return o;
  }

  /* ----- overview ----- */
  function timeline(h) {
    const weeks = HX.weeksPlan(h, today());
    if (!weeks.length) return '';
    const counts = {};
    weeks.forEach(w => { const k = w.ph.key === 'raceweek' || w.ph.key === 'race' ? 'taper' : w.ph.key; counts[k] = (counts[k] || 0) + 1; });
    return '<div class="tl" role="img" aria-label="Weeks to race day by phase">' + weeks.map((w, i) => '<span class="tl-w' + (i === 0 ? ' now' : '') + '" style="background:' + (PHASE_COLORS[w.ph.key] || '#2A303A') + '">' + (w.sim ? '<i class="tl-sim" title="' + w.sim + '% simulation"></i>' : '') + '</span>').join('') + '</div>' +
      '<div class="row-between tiny"><span>This week</span><span>Race week</span></div>' +
      '<div class="lg">' + HX.PHASES.filter(p => counts[p.key]).map(p => '<span><i class="sq" style="background:' + PHASE_COLORS[p.key] + '"></i>' + p.label + ' · ' + counts[p.key] + ' wk</span>').join('') + '<span><i class="tl-sim inline"></i>Simulation</span></div>';
  }
  function keySessions(h) {
    const t = today(), n = Math.min(Math.max(daysToRace(h) + 1, 1), 200);
    return plan(t, n).filter(s => s.type === 'hxSim' || s.type === 'hxRace');
  }
  function raceOverview(h) {
    const t = today(), d = daysToRace(h), ph = HX.phaseOf(t, h), p = HX.plan(h), goal = HX.planTotal(p);
    const about = (HX.PHASES.find(x => x.key === ph.key) || {}).about || (ph.key === 'raceweek' ? 'Short, sharp and rested. Trust the work.' : ph.key === 'after' ? 'Recover, then log your official splits under Results.' : '');
    let o = '<section class="card race-hero"><div class="row-between"><div><span class="rh-num">' + Math.max(0, d) + '</span><span class="rh-unit">' + (d === 1 ? 'day' : 'days') + ' to go</span></div>' +
      '<div class="rh-goal"><span class="ml">' + (HX.isDoubles(h) ? 'Team goal' : 'Goal') + '</span><b>' + clock(goal) + '</b>' + (h.partner ? '<span class="ms">with ' + esc(h.partner) + '</span>' : '') + '</div></div>' +
      '<div class="rh-phase"><span class="phase-pill" style="background:' + (PHASE_COLORS[ph.key] || '#2A303A') + '">' + esc(ph.phase) + '</span><span class="small muted">' + esc(about) + '</span></div>' + timeline(h) + '</section>';
    if (!scheduleIsHyrox()) o += '<section class="card warn-card"><b>No HYROX sessions in your week yet</b><span class="muted small">Your weekly schedule has no stations, compromised runs or simulations, so race-specific work won\'t show up.</span><button class="btn" data-action="race-template">Switch to the HYROX training week</button></section>';
    const est = HX.estimate(h, estCtx());
    if (est) {
      const gap = est.total - goal, runT = est.runKm * 8, stT = est.stations.reduce((a, b) => a + b, 0);
      o += '<section class="card dimmable"><span class="eyebrow">ESTIMATED FINISH TODAY</span><div class="row-between"><span class="big">' + clock(est.total) + '</span><span class="delta ' + (gap <= 60 ? 'up' : 'down') + '">' + (Math.abs(gap) <= 60 ? 'Right on goal' : gap < 0 ? '▲ ' + clock(-gap) + ' faster than goal' : '▼ ' + clock(gap) + ' slower than goal') + '</span></div>' +
        '<div class="split" role="img" aria-label="Estimated time by part"><div style="flex:' + runT + ';background:' + SEG_COLORS.run + '"></div><div style="flex:' + stT + ';background:' + SEG_COLORS.station + '"></div><div style="flex:' + est.rox + ';background:' + SEG_COLORS.rox + '"></div></div>' +
        '<div class="lg"><span><i class="sq" style="background:' + SEG_COLORS.run + '"></i>Runs ' + clock(runT) + ' (' + clock(est.runKm) + '/km)</span><span><i class="sq" style="background:' + SEG_COLORS.station + '"></i>Stations ' + clock(stT) + '</span><span><i class="sq" style="background:' + SEG_COLORS.rox + '"></i>Roxzone ' + clock(est.rox) + '</span></div>' +
        '<div class="small muted">Likely between ' + clock(est.lo) + ' and ' + clock(est.hi) + '. Running from your ' + esc(est.runSrc) + (est.fromSims.length ? ', ' + est.fromSims.length + ' stations from real splits' : '') + '.</div>' +
        teamPace(h, est) + guessLine(h) +
        '<details><summary>How this is estimated</summary><p class="small muted">' + ({ result: 'Running pace comes from your ' + est.runSrc + '.', '5k': 'Race kilometers usually run ' + (HX.isDoubles(h) ? '12' : '15') + '% slower than 5 km pace once stations are in your legs.', '1k': 'Race kilometers usually run ' + (HX.isDoubles(h) ? '27' : '30') + '% slower than an all-out kilometer.', runs: 'Pace guesses your 5 km speed from heart rate on recent easy runs, so this is rough. A 5 km test or a simulation makes it much better.', mate: 'Running pace comes from your partner\'s 5 km time until you have one of your own.' }[est.src]) + ' ' +
        (est.fromSims.length ? 'From simulations or races: ' + esc(est.fromSims.join(', ')) + '. ' : '') + (est.mateUsed.length ? 'Blended with your partner\'s tests by who does how much: ' + esc(est.mateUsed.join(', ')) + '. ' : '') + (est.used.length ? 'From tests: ' + esc(est.used.join(', ')) + ', with 10% added for race fatigue' + (HX.isDoubles(h) ? ' and shared with your partner' : '') + '. ' : '') + 'Everything else comes from typical splits. Home swaps never count as station times.</p></details>' + estChart(h) + '</section>';
    } else {
      o += '<section class="card note-card">' + ICON.info + '<span>After three easy runs with heart rate, Pace estimates your finish here. For a sharper number sooner, log a 5 km time under Stations.</span></section>';
    }
    const keys = keySessions(h).slice(0, 6);
    if (keys.length) {
      o += '<span class="eyebrow">KEY DAYS</span><div class="list">' + keys.map(s => '<button class="li" data-action="open" data-date="' + s.date + '"><span class="li-day"><b>' + C.DAY_SHORT[C.dayIndex(s.date)] + '</b>' + C.parseYmd(s.date).getDate() + '</span><span class="li-icon k-hyrox">' + ICON.flag + '</span><span class="li-main"><span class="li-name">' + esc(s.name) + '</span><span class="muted small">' + esc(fmtDate(s.date) + ' · ' + s.summary) + '</span></span>' + ICON.chev + '</button>').join('') + '</div>';
    }
    const res = h.results.slice().sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (res) {
      const pl = planFor(res, h), tot = HX.resultTotal(res), ptot = HX.planTotal(pl);
      o += '<span class="eyebrow">LATEST RESULT</span><button class="li" data-action="res-open" data-id="' + esc(res.id) + '"><span class="li-icon k-hyrox">' + ICON.chart + '</span><span class="li-main"><span class="li-name">' + esc(res.name) + '</span><span class="muted small">' + esc(fmtDate(res.date) + ' · ' + clock(tot) + ' · ' + signed(tot - ptot) + ' vs plan') + '</span></span>' + ICON.chev + '</button>';
    }
    return o;
  }

  function teamPace(h, est) {
    if (!HX.isDoubles(h)) return '';
    const p = est.pace, other = esc(h.partner || 'your partner'), Other = esc(h.partner || 'Your partner');
    if (!p.mate) return '<div class="why">' + ICON.info + '<span>This assumes ' + other + ' runs as fast as you. You run together, so the slower runner sets the pace. <button class="link" data-action="race-tab" data-tab="stations">Add their 5 km time</button></span></div>';
    if (p.limiter === 'mate') return '<div class="why">' + ICON.info + '<span>' + Other + ' sets the running pace: ' + clock(p.mate) + '/km. You could run ' + clock(p.me) + ', so you can take more of the stations.</span></div>';
    if (p.limiter === 'me') return '<div class="why">' + ICON.info + '<span>You set the running pace: ' + clock(p.me) + '/km. ' + Other + ' could run ' + clock(p.mate) + ', so they can take more of the stations.</span></div>';
    return p.limiter === 'even' ? '<div class="small muted">You and ' + other + ' are matched on the runs.</div>' : '';
  }
  function guessLine(h) {
    const g = HX.guessed(h, today());
    if (!g.length) return '';
    const names = g.map(i => HX.STATIONS[i].name), gymOnly = g.filter(i => [0, 1, 2, 4].includes(i));
    return '<div class="small muted">Still on typical times: ' + esc(names.join(', ')) + '.' + (gymOnly.length && missingKit() ? ' One gym visit covers the SkiErg, sleds and rower: test them, or do a simulation there.' : '') + '</div>';
  }
  function estChart(h) {
    const log = h.estLog.filter(x => x && x.sec > 0);
    if (log.length < 2) return '';
    return CH.line({ labels: log.map(x => CH.shortDate(x.date)), series: [{ name: 'Estimate', color: C1, values: log.map(x => x.sec) }, { name: 'Goal', color: '#9AA4B2', values: log.map(() => h.goal) }], fmt: clock, tick: clock, aria: 'Finish estimate over time against the goal' });
  }

  /* ----- race plan ----- */
  function racePlanView(h) {
    const p = HX.plan(h), tot = HX.planTotal(p), segs = HX.segments(p, h.roxLaps);
    const runT = p.runs.reduce((a, b) => a + b, 0), stT = p.st.reduce((a, b) => a + b, 0), roxT = p.rox.reduce((a, b) => a + b, 0);
    let o = '<section class="card"><span class="eyebrow">' + (HX.isDoubles(h) ? 'TEAM GOAL' : 'GOAL') + '</span><div class="goal-row"><button class="mini lg" data-action="goal-step" data-d="-60" aria-label="One minute faster">' + ICON.minus + '</button>' +
      '<input class="goal-input" type="text" inputmode="numeric" value="' + clock(h.goal) + '" data-hx="goal" aria-label="Goal time"><button class="mini lg" data-action="goal-step" data-d="60" aria-label="One minute slower">' + ICON.plus + '</button></div>' +
      '<div class="split" role="img" aria-label="Plan by part"><div style="flex:' + runT + ';background:' + SEG_COLORS.run + '"></div><div style="flex:' + stT + ';background:' + SEG_COLORS.station + '"></div><div style="flex:' + roxT + ';background:' + SEG_COLORS.rox + '"></div></div>' +
      '<div class="lg"><span><i class="sq" style="background:' + SEG_COLORS.run + '"></i>Runs ' + clock(runT) + ' · ' + clock(runT / 8) + '/km</span><span><i class="sq" style="background:' + SEG_COLORS.station + '"></i>Stations ' + clock(stT) + '</span><span><i class="sq" style="background:' + SEG_COLORS.rox + '"></i>Roxzone ' + clock(roxT) + '</span></div>';
    if (p.custom && tot !== h.goal) o += '<div class="why">' + ICON.info + '<span>Your splits add up to ' + clock(tot) + ', ' + signed(tot - h.goal) + ' vs the goal.</span></div><button class="btn small-btn" data-action="plan-fit">Fit splits to ' + clock(h.goal) + '</button>';
    o += '</section>';
    o += '<div class="grid2"><button class="btn' + (UI.race.edit ? ' on' : '') + '" data-action="plan-edit">' + ICON.edit + (UI.race.edit ? ' Done adjusting' : ' Adjust splits') + '</button><button class="btn" data-action="race-card">' + ICON.card + ' Race card</button></div>';
    if (UI.race.edit) {
      const row = (label, k, i, val, color) => '<div class="adj"><span class="bar" style="background:' + color + '"></span><span class="grow">' + esc(label) + '</span><button class="mini" data-action="seg-adj" data-k="' + k + '" data-i="' + i + '" data-d="-5" aria-label="5 seconds faster">' + ICON.minus + '</button><b class="adj-v">' + clock(val) + '</b><button class="mini" data-action="seg-adj" data-k="' + k + '" data-i="' + i + '" data-d="5" aria-label="5 seconds slower">' + ICON.plus + '</button></div>';
      o += '<section class="card flat">' + p.runs.map((_, i) => row('Run ' + (i + 1), 'runs', i, p.runs[i], SEG_COLORS.run) + row(HX.STATIONS[i].name, 'st', i, p.st[i], SEG_COLORS.station) + row('Roxzone ' + (i + 1), 'rox', i, p.rox[i], SEG_COLORS.rox)).join('') +
        '<div class="tiny">Total ' + clock(tot) + ' · goal ' + clock(h.goal) + '. ±5 seconds per tap.</div>' + (p.custom ? '<button class="btn ghost" data-action="plan-reset">Reset to the model</button>' : '') + '</section>';
    } else {
      o += '<section class="card flat"><div class="tbl-wrap"><table class="tbl race-tbl"><thead><tr><th>Lap</th><th>Segment</th><th class="num">Target</th><th class="num">Clock</th></tr></thead><tbody>' +
        segs.map((s, n) => '<tr class="seg-' + s.type + '"><td class="num muted">' + (n + 1) + '</td><td><span class="dotc" style="background:' + SEG_COLORS[s.type] + '"></span>' + esc(s.label) + (s.type === 'run' && s.roxIncluded ? ' <span class="muted tiny">incl. Roxzone</span>' : '') + '</td><td class="num">' + clock(s.sec) + '</td><td class="num">' + clock(s.by) + '</td></tr>').join('') +
        '</tbody></table></div><div class="tiny">"Clock" is the race time you want to see when each lap ends. Runs are ' + clock(runT / 8) + '/km on average and fade slightly, like most racers.</div></section>';
    }
    o += '<details class="card flat"><summary>How the split is calculated</summary><p class="small muted">Starts from what racers at your goal time actually do: ' + (HX.isDoubles(h) ? 'Doubles teams spend about 56% of their time running, 8% in the Roxzone and the rest on stations' : 'about 48% running, 8% in the Roxzone and 44% on stations') +
      ' (HYROX Rotterdam medians, April 2026). Station times scale between a ~1:00 finisher and the average Open man (about 490,000 results), so faster goals put relatively more time on the ergs and less on wall balls and sleds. Adjust any split to match your strengths.</p></details>';
    o += '<section class="card"><span class="eyebrow">ON RACE DAY</span><span class="small">This plan becomes your race-day watch workout automatically: ' + (h.roxLaps ? '32' : '16') + ' laps, each showing its target and the clock to hit. It goes to the fenix the week of the race.</span>' +
      '<span class="small muted">Practice it first: schedule the race workout on any day in the next two weeks.</span><div class="datechips" role="group" aria-label="Pick a day">' + plan(today(), 14).map(d => '<button aria-pressed="' + (d.date === UI.race.practice) + '" data-action="practice-date" data-date="' + d.date + '"><b>' + esc(fmtDate(d.date, 'day')) + '</b><span>' + esc(d.sport ? d.name : 'Rest') + '</span></button>').join('') + '</div>' +
      '<button class="btn" data-action="practice"' + (UI.race.practice ? '' : ' disabled') + '>Schedule a race rehearsal' + (UI.race.practice ? ' on ' + esc(fmtDate(UI.race.practice, 'day')) : '') + '</button></section>';
    return o;
  }
  function viewRaceCard(h) {
    const p = HX.plan(h), segs = HX.segments(p, h.roxLaps);
    return '<div class="card-view">' + header('Race card', (h.event || 'HYROX') + ' · goal ' + clock(HX.planTotal(p)), { back: 'race-card-close', small: true, noChip: true }) +
      '<div class="rcard">' + segs.map(s => '<div class="rc-row rc-' + s.type + '"><span class="rc-name">' + esc(s.type === 'station' ? HX.STATIONS[s.i].short : s.label) + (s.type === 'station' && HX.isDoubles(h) ? '<small>' + esc(pairCue(h, s.i)) + '</small>' : '') + '</span><span class="rc-t">' + clock(s.sec) + '</span><span class="rc-by">' + clock(s.by) + '</span></div>').join('') + '</div>' +
      '<div class="tiny center">Screenshot this, or write the clock times on tape for your wrist.</div></div>';
  }

  /* ----- stations & benchmarks ----- */
  function benchRow(bm, h, mate) {
    const hist = mate ? [] : h.benchmarks.filter(b => b.key === bm.key).sort((a, b) => (a.date < b.date ? 1 : -1));
    const last = mate ? h.mate.bench[bm.key] : hist[0], prev = hist[1];
    const delta = last && prev ? last.sec - prev.sec : null;
    return '<div class="bench"><div class="grow"><b>' + esc(bm.label) + '</b><span class="muted small">' + (last ? clock(last.sec) + (last.date ? ' on ' + esc(fmtDate(last.date)) : '') + (delta != null ? ' · <span class="delta ' + (delta <= 0 ? 'up' : 'down') + '">' + signed(delta) + '</span>' : '') : esc(bm.hint)) + '</span></div>' +
      '<input type="text" inputmode="numeric" placeholder="m:ss" data-bench="' + bm.key + '"' + (mate ? ' data-who="mate"' : '') + ' aria-label="' + esc((mate ? 'Partner, ' : '') + bm.label) + ' time"><button class="mini wide" data-action="bench-save" data-key="' + bm.key + '"' + (mate ? ' data-who="mate"' : '') + '>Save</button></div>';
  }
  function benchCards(h) {
    const home = HX.BENCH.filter(b => !b.gym), gym = HX.BENCH.filter(b => b.gym), other = h.partner || 'Your partner';
    let o = '<span class="eyebrow" id="bench">YOUR TEST TIMES</span><section class="card flat">' + home.map(b => benchRow(b, h)).join('') +
      '<details' + (gym.some(b => h.benchmarks.some(x => x.key === b.key)) || !missingKit() ? ' open' : '') + '><summary>At a gym: SkiErg, sleds and rower</summary>' + gym.map(b => benchRow(b, h)).join('') + '</details>' +
      '<div class="tiny">Fresh, solo tests at race weight. Redo them every 4–6 weeks; the estimate on Overview updates as you log.</div></section>';
    if (HX.isDoubles(h)) o += '<span class="eyebrow">' + esc(other.toUpperCase()) + '\'S TEST TIMES</span><section class="card flat">' + HX.BENCH.filter(b => b.key === '5k' || (b.station != null && !b.gym)).map(b => benchRow(b, h, true)).join('') +
      '<details' + (gym.some(b => h.mate.bench[b.key]) ? ' open' : '') + '><summary>At a gym: SkiErg, sleds and rower</summary>' + gym.map(b => benchRow(b, h, true)).join('') + '</details>' +
      '<div class="tiny">You run every kilometer together, so the slower 5 km sets the team\'s pace. If ' + esc(other) + ' uses Pace too, their share link brings these in for you.</div></section>';
    return o;
  }
  function raceStationsView(h) {
    const p = HX.plan(h), dv = HX.div(h), dbl = dv.doubles;
    let o = '';
    if (dbl) o += pairCard(h);
    o += HX.STATIONS.map((st, i) => {
      const tip = TIPS[st.key], w = dv.w[st.key], task = HX.stationTask(h, i, HX.share(h)), ex = st.ex;
      return '<section class="card st-card"><div class="row-between"><div class="grow"><span class="eyebrow">STATION ' + (i + 1) + '</span><div class="st-name">' + esc(st.name) + ' <span class="muted nowrap">' + HX.vol(st) + '</span></div>' + (w ? '<div class="small">' + esc(w) + '</div>' : '') + '</div><div class="st-goal"><span class="ml">Target</span><b>' + clock(p.st[i]) + '</b></div></div>' +
        (ex ? '<div class="pics"><figure><img src="' + esc(C.exImage(ex, 0)) + '" alt="' + esc(st.name) + '" loading="lazy" onerror="this.closest(\'.pics\').remove()"></figure><figure><img src="' + esc(C.exImage(ex, 1)) + '" alt="" loading="lazy" onerror="this.closest(\'.pics\').remove()"></figure></div>' : '') +
        tip.how.map(x => '<div class="bullet info"><span>•</span><span>' + esc(x) + '</span></div>').join('') +
        (dbl ? '<div class="kv"><b>Your split</b><span class="muted small">' + esc(pairCue(h, i)) + '</span></div>' : '') +
        (!task.real ? '<div class="kv"><b>Training at home</b><span class="muted small">' + esc(task.label.replace(/ \(.*\)$/, '')) + (task.note ? ': ' + esc(task.note) : '') + '</span></div>' : '') + '</section>';
    }).join('');
    o += benchCards(h);
    return o;
  }

  /* ----- results ----- */
  const atGym = r => (r.gym != null ? !!r.gym : !!(S.kit && r.date && S.kit[r.date]));
  function planFor(r, h) {
    const p = HX.plan(h);
    if (r.kind === 'race') return p;
    const k = (r.pct || 100) / 100, stK = HX.simScale(r, h); // a solo sim covers your share of each station
    const swap = Array.isArray(r.swaps) ? r.swaps : HX.swapsOf(r, atGym(r) ? HX.withKit(h) : h); // home swaps are timed, so their plan is the timer itself
    return { runs: p.runs.map(x => Math.round(x * k)), st: p.st.map((x, i) => (swap.includes(i) ? HX.stationTask(h, i, HX.share(h) * k).sec : Math.round(x * stK))), rox: p.rox.map(x => Math.round(x * k)) };
  }
  async function fetchLaps(id) {
    if (isDemo()) return (D.demoLaps || {})[id] || [];
    let laps = [];
    try { laps = HX.intervalsToLaps(await api('/activity/' + encodeURIComponent(id) + '/intervals')); } catch (e) { if (e.status === 401 || e.status === 403) throw e; }
    if (laps.length < 8) { try { laps = HX.intervalsToLaps(await api('/activity/' + encodeURIComponent(id) + '?intervals=true')); } catch (e) { if (!laps.length) throw e; } }
    return laps;
  }
  function raceResultsView(h) {
    let o = '<button class="btn primary" data-action="tm-new" data-kind="' + (h.date === today() ? 'race' : 'sim') + '" data-pct="50">' + ICON.lap + ' Time a simulation on your phone</button><div class="grid2"><button class="btn' + (UI.race.add && UI.race.add.mode === 'import' ? ' on' : '') + '" data-action="res-add" data-mode="import">' + ICON.download + ' From your watch</button><button class="btn' + (UI.race.add && UI.race.add.mode === 'manual' ? ' on' : '') + '" data-action="res-add" data-mode="manual">' + ICON.edit + ' Type splits</button></div>';
    const A = UI.race.add;
    if (A && A.mode === 'import') o += importPanel(h, A);
    if (A && A.mode === 'manual') o += manualPanel(h, A);
    const list = h.results.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!list.length && !A) o += '<section class="card note-card">' + ICON.info + '<span>Do a simulation (or the race) with the Pace workout on your fenix, pressing lap at each run and station. Then import it here to compare every split with your plan. Official race splits can be typed in.</span></section>';
    if (list.length) {
      o += '<span class="eyebrow">YOUR RESULTS</span><div class="list">' + list.map(r => {
        const pl = planFor(r, h), tot = HX.resultTotal(r), ptot = HX.planTotal(pl);
        return '<button class="li" data-action="res-open" data-id="' + esc(r.id) + '"><span class="li-icon k-hyrox">' + ICON.chart + '</span><span class="li-main"><span class="li-name">' + esc(r.name) + '</span><span class="muted small">' + esc(fmtDate(r.date) + ' · ' + (r.kind === 'race' ? 'Race' : r.pct + '% sim') + ' · ' + clock(tot)) + '</span></span><span class="delta ' + (tot <= ptot ? 'up' : 'down') + '">' + signed(tot - ptot) + '</span></button>';
      }).join('') + '</div>';
    }
    if (list.length > 1) {
      const runs = list.slice().reverse();
      o += chartCard('Average run vs plan', 'Seconds per km, per result. Below zero is faster than plan.', CH.columns({ labels: runs.map(r => CH.shortDate(r.date)), every: runs.length <= 8, values: runs.map(r => { const c = HX.compare(r, planFor(r, h)); return Math.round(c.runs.reduce((a, x) => a + x.delta, 0) / 8 / ((r.pct || 100) / 100)); }), colorFn: v => (v <= 0 ? C1 : C2), name: 'Run vs plan', fmt: v => signed(v) + '/km', legend: [{ name: 'Faster than plan', color: C1 }, { name: 'Slower than plan', color: C2 }], aria: 'Average run split against plan for each result' }));
    }
    return o;
  }
  function importPanel(h, A) {
    if (A.laps) {
      const sp = HX.lapsToSplits(A.laps, h.roxLaps, planFor({ kind: A.kind || 'sim', pct: A.pct || 100, gym: A.gym, date: A.date }, h));
      if (sp.error) {
        UI.race.pending = null;
        return '<section class="card warn-card"><b>Those laps don\'t match a race</b><span class="muted small">' + esc(sp.error) + ' Check that Intervals.icu shows the activity split by your watch laps, or type the splits in.</span><div class="tiny">Laps found: ' + A.laps.map(clock).join(', ') + '</div><button class="btn" data-action="res-manual-from">Type them in instead</button></section>';
      }
      UI.race.pending = Object.assign({ id: 'r' + Date.now(), date: A.date, name: A.name, kind: A.kind || 'sim', pct: A.pct || 100, gym: A.gym, source: 'intervals', activityId: A.id }, sp);
      const r = UI.race.pending, isEst = k => sp.est.includes(k);
      const cell = (sec, key) => '<td class="num' + (isEst(key) ? ' est' : '') + '">' + (isEst(key) ? '~' : '') + clock(sec) + '</td>';
      return '<section class="card"><span class="eyebrow">FOUND ' + A.laps.length + ' LAPS</span><b>' + esc(A.name) + '</b><span class="muted small">' + esc(fmtDate(A.date)) + ' · ' + clock(HX.resultTotal(r)) + '</span>' +
        (sp.fixes.length ? '<div class="why">' + ICON.warn + '<span><b>Check these first.</b> Your laps didn\'t line up exactly, so Pace repaired them:</span></div>' + sp.fixes.map(f => '<div class="bullet warn"><span>•</span><span>' + esc(f.text) + '</span></div>').join('') : '') + kindPctFields(r) +
        '<div class="tbl-wrap"><table class="tbl"><tbody>' + r.runs.map((x, i) => '<tr><td>Run ' + (i + 1) + '</td>' + cell(x, 'run' + (i + 1)) + '<td>' + esc(HX.STATIONS[i].short) + '</td>' + cell(r.st[i], 'st' + (i + 1)) + '</tr>').join('') + '</tbody></table></div>' +
        '<button class="btn primary" data-action="res-save-pending">' + (sp.fixes.length ? 'Looks right, save it' : 'Save result') + '</button><button class="btn" data-action="res-manual-from">' + ICON.edit + ' Edit splits first</button></section>';
    }
    const from = C.addDays(today(), -90);
    const acts = (D.activities || []).filter(a => (a.start_date_local || '').slice(0, 10) >= from && C.catOf(a.type) === 'run').sort((a, b) => (b.start_date_local || '').localeCompare(a.start_date_local || '')).slice(0, 15);
    if (!acts.length) return '<section class="card note-card">' + ICON.info + '<span>No runs in the last 90 days from Intervals.icu yet.</span></section>';
    const looksLike = a => /hyrox|sim|race/i.test(a.name || '');
    return '<section class="card flat"><span class="eyebrow">PICK THE ACTIVITY</span><span class="tiny">Pace reads its laps from Intervals.icu.</span><div class="list">' + acts.map(a => '<button class="li" data-action="res-import" data-id="' + esc(a.id) + '"' + (A.loading === String(a.id) ? ' disabled' : '') + '><span class="li-icon">' + (A.loading === String(a.id) ? '<span class="spin"></span>' : ICON.run) + '</span><span class="li-main"><span class="li-name">' + esc(a.name || a.type) + (looksLike(a) ? ' <span class="pill blue">HYROX?</span>' : '') + '</span><span class="muted small">' + esc(fmtDate((a.start_date_local || '').slice(0, 10)) + ' · ' + C.fmtDur(a.moving_time || 0)) + '</span></span>' + ICON.chev + '</button>').join('') + '</div></section>';
  }
  function kindPctFields(r) {
    return '<div class="grid2"><label class="field"><span>Type</span><select data-res="kind"><option value="sim"' + (r.kind !== 'race' ? ' selected' : '') + '>Simulation</option><option value="race"' + (r.kind === 'race' ? ' selected' : '') + '>Race</option></select></label>' +
      '<label class="field"><span>Distance</span><select data-res="pct"' + (r.kind === 'race' ? ' disabled' : '') + '>' + [25, 50, 75, 100].map(v => '<option value="' + v + '"' + (Number(r.pct) === v ? ' selected' : '') + '>' + v + '%</option>').join('') + '</select></label></div>' +
      (r.kind === 'race' || !missingKit() ? '' : '<label class="toggle"><span><b>Done at a gym</b><span class="muted small">On a real SkiErg, sleds and rower, so every station time counts.</span></span><input type="checkbox" data-res="gym"' + (atGym(r) ? ' checked' : '') + '></label>');
  }
  function manualPanel(h, A) {
    const f = A.form;
    const inp = (k, i, val, label) => '<label class="mfield"><span>' + label + '</span><input type="text" inputmode="numeric" placeholder="m:ss" value="' + esc(val || '') + '" data-res="' + k + '" data-i="' + i + '"></label>';
    return '<section class="card"><span class="eyebrow">TYPE YOUR SPLITS</span><div class="grid2"><label class="field"><span>Date</span><input type="date" value="' + esc(f.date) + '" data-res="date"></label><label class="field"><span>Name</span><input type="text" value="' + esc(f.name) + '" data-res="name" maxlength="40"></label></div>' + kindPctFields(f) +
      '<div class="mgrid">' + f.runs.map((v, i) => inp('runs', i, v, 'Run ' + (i + 1)) + inp('st', i, f.st[i], HX.STATIONS[i].short)).join('') + '</div>' +
      '<label class="field"><span>Roxzone total <small class="muted">(optional, from official results)</small></span><input type="text" inputmode="numeric" placeholder="m:ss" value="' + esc(f.roxTotal || '') + '" data-res="roxTotal"></label>' +
      '<div class="tiny">Official results list each run and station plus a Roxzone total. From your watch, runs include the Roxzone unless you used separate Roxzone laps.</div><button class="btn primary" data-action="res-save-manual">Save result</button></section>';
  }
  function emptyForm(h) { return { date: today(), name: 'HYROX simulation', kind: 'sim', pct: 100, runs: Array(8).fill(''), st: Array(8).fill(''), roxTotal: '' }; }
  function viewResult(h) {
    const r = h.results.find(x => x.id === UI.race.res);
    if (!r) { UI.race.res = null; return viewRace(); }
    const swaps = HX.swapsOf(r, h), realSt = HX.STATIONS.map((_, i) => i).filter(i => !swaps.includes(i));
    const pl = planFor(r, h), c = HX.compare(r, pl), tot = HX.resultTotal(r), ptot = HX.planTotal(pl);
    let o = header(r.name, fmtDate(r.date, 'long') + ' · ' + (r.kind === 'race' ? 'Race' : r.pct + '% simulation'), { back: 'res-close', small: true, noChip: true });
    o += '<div class="grid2"><div class="card stat-tile"><span class="ml">Total</span><span class="sv">' + clock(tot) + '</span><span class="delta ' + (tot <= ptot ? 'up' : 'down') + '">' + signed(tot - ptot) + ' vs plan</span></div>' +
      '<div class="card stat-tile"><span class="ml">Plan' + (r.kind === 'race' ? '' : ' (scaled)') + '</span><span class="sv">' + clock(ptot) + '</span><span class="ms">' + (r.kind === 'race' ? 'goal ' + clock(h.goal) : (HX.isDoubles(h) ? 'your half of each station' : r.pct + '% of race volume')) + '</span></div></div>';
    const runs = c.runs.map(x => x.actual), pruns = c.runs.map(x => x.plan);
    o += chartCard('Runs', r.roxIncluded ? 'Each run lap, Roxzone included. Watch for the fade after the sleds and lunges.' : 'Each 1 km split. Watch for the fade after the sleds and lunges.', CH.line({ labels: runs.map((_, i) => 'R' + (i + 1)), every: true, series: [{ name: 'You', color: C1, values: runs }, { name: 'Plan', color: '#9AA4B2', values: pruns }], fmt: clock, tick: v => clock(v), aria: 'Run splits against plan' }));
    if (realSt.length > 1) o += chartCard('Stations vs plan', 'Time gained (below zero) or lost (above zero) at each station.' + (swaps.length ? ' Home swaps are left out: they run on a timer.' : ''), CH.columns({ labels: realSt.map(i => ST_SHORT[i]), every: true, values: realSt.map(i => c.st[i].delta), colorFn: v => (v <= 0 ? C1 : C2), name: 'vs plan', fmt: signed, tick: v => (v > 0 ? '+' : '') + v + 's', legend: [{ name: 'Faster than plan', color: C1 }, { name: 'Slower than plan', color: C2 }], aria: 'Station time against plan' }));
    const all = c.runs.map((x, i) => ({ name: 'Run ' + (i + 1), d: x.delta })).concat(realSt.map(i => ({ name: HX.STATIONS[i].name, d: c.st[i].delta })));
    if (c.rox) all.push({ name: 'Roxzone', d: c.rox.delta });
    const worst = all.filter(x => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 3);
    if (worst.length) o += '<section class="card"><span class="eyebrow">WHERE THE TIME WENT</span>' + worst.map(x => '<div class="row-between"><span>' + esc(x.name) + '</span><span class="delta down">' + signed(x.d) + '</span></div>').join('') + '<div class="tiny">Biggest losses against plan. Train these first, or move the time into the plan if it was too ambitious.</div></section>';
    o += '<section class="card flat"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Segment</th><th class="num">You</th><th class="num">Plan</th><th class="num">±</th></tr></thead><tbody>' +
      c.runs.map((x, i) => '<tr><td>Run ' + (i + 1) + '</td><td class="num">' + clock(x.actual) + '</td><td class="num">' + clock(x.plan) + '</td><td class="num ' + (x.delta <= 0 ? 'good' : 'bad') + '">' + signed(x.delta) + '</td></tr><tr' + (swaps.includes(i) ? ' class="swap"' : '') + '><td>' + esc(HX.STATIONS[i].name) + (swaps.includes(i) ? ' <span class="tiny">swap</span>' : '') + '</td><td class="num">' + clock(c.st[i].actual) + '</td><td class="num">' + clock(c.st[i].plan) + '</td><td class="num ' + (c.st[i].delta <= 0 ? 'good' : 'bad') + '">' + signed(c.st[i].delta) + '</td></tr>').join('') +
      (c.rox ? '<tr><td>Roxzone</td><td class="num">' + clock(c.rox.actual) + '</td><td class="num">' + clock(c.rox.plan) + '</td><td class="num ' + (c.rox.delta <= 0 ? 'good' : 'bad') + '">' + signed(c.rox.delta) + '</td></tr>' : '') +
      '</tbody><tfoot><tr><td>Total</td><td class="num">' + clock(tot) + '</td><td class="num">' + clock(ptot) + '</td><td class="num">' + signed(tot - ptot) + '</td></tr></tfoot></table></div></section>';
    o += '<button class="btn ghost danger" data-action="res-delete" data-id="' + esc(r.id) + '">Delete this result</button>';
    return o;
  }

  /* ----- race actions ----- */
  Object.assign(ACTIONS, {
    'race-tab': el => { UI.race.tab = el.dataset.tab; UI.race.add = null; UI.race.pair = null; render(); goTop(); },
    'race-setup': () => { UI.race.setup = true; render(); goTop(); },
    'race-setup-close': () => { UI.race.setup = false; render(); goTop(); },
    'race-start': () => {
      const h = hx();
      if (!h.date || h.date <= today()) { toast('Pick a race date in the future first.', true); return; }
      setHx({ on: true });
      if (UI.race.tpl !== false) applyHyroxWeek();
      UI.race.setup = false; UI.race.tab = 'overview'; render(); goTop();
      afterChange(today(), 'HYROX plan started.');
    },
    'race-template': () => {
      if (!confirm('Replace your weekly schedule with the HYROX training week? You can change any day afterwards.')) return;
      applyHyroxWeek(); render(); afterChange(today(), 'Switched to the HYROX training week.');
    },
    'race-off': () => {
      if (!confirm('Turn off HYROX mode? Your race settings and results stay saved; race-day and taper changes stop.')) return;
      setHx({ on: false }); UI.race.setup = false; render(); afterChange(today(), 'HYROX mode is off.');
    },
    'goal-step': el => { const h = hx(), g = Math.max(30 * 60, h.goal + Number(el.dataset.d)); setHx({ goal: g, custom: h.custom ? HX.fitToGoal(HX.plan(h), g) : null }); render(); },
    'plan-edit': () => { UI.race.edit = !UI.race.edit; render(); },
    'plan-fit': () => { const h = hx(); setHx({ custom: HX.fitToGoal(HX.plan(h), h.goal) }); render(); },
    'plan-reset': () => { setHx({ custom: null }); render(); },
    'seg-adj': el => {
      const h = hx(), p = HX.plan(h), k = el.dataset.k, i = Number(el.dataset.i);
      p[k][i] = Math.max(5, p[k][i] + Number(el.dataset.d));
      setHx({ custom: { runs: p.runs, st: p.st, rox: p.rox }, goal: HX.planTotal(p) }); render();
    },
    'race-card': () => { UI.race.card = true; render(); goTop(); },
    'race-card-close': () => { UI.race.card = false; render(); },
    'practice-date': el => { UI.race.practice = el.dataset.date; render(); },
    practice: () => {
      const date = UI.race.practice; if (!date) return;
      const s = HX.buildRace(date, hx());
      s.name = 'Race rehearsal · goal ' + clock(HX.planTotal(HX.plan(hx())));
      S.overrides[date] = pickFields(s); saveSettings(); UI.race.practice = null;
      UI.detail = date; render(); goTop(); afterChange(date, 'Race rehearsal scheduled.');
    },
    'bench-save': el => {
      const key = el.dataset.key, mate = el.dataset.who === 'mate', inp = document.querySelector('[data-bench="' + key + '"]' + (mate ? '[data-who="mate"]' : ':not([data-who])')), sec = HX.parseClock(inp && inp.value);
      if (!sec) { toast('Type the time as m:ss, for example 24:30.', true); return; }
      const h = hx(), label = (HX.BENCH.find(b => b.key === key) || {}).label;
      if (mate) setHx({ mate: { bench: Object.assign({}, h.mate.bench, { [key]: { sec, date: today() } }) } });
      else { h.benchmarks.push({ key, sec, date: today() }); setHx({ benchmarks: h.benchmarks }); }
      logEstimate(); render();
      toast('Saved ' + (mate ? (h.partner || 'partner') + '\'s ' : '') + label + ': ' + clock(sec) + '.');
    },
    'res-add': el => { const m = el.dataset.mode; UI.race.add = UI.race.add && UI.race.add.mode === m ? null : (m === 'manual' ? { mode: m, form: emptyForm(hx()) } : { mode: m }); render(); },
    'res-import': async el => {
      const id = el.dataset.id, a = (D.activities || []).find(x => String(x.id) === id);
      UI.race.add = { mode: 'import', loading: id }; render();
      try {
        const laps = await fetchLaps(id);
        const d = (a.start_date_local || '').slice(0, 10);
        UI.race.add = { mode: 'import', id, laps, name: a.name || 'HYROX simulation', date: d, kind: /race/i.test(a.name || '') || d === hx().date ? 'race' : 'sim', pct: (/(\d+)\s*%/.exec(a.name || '') || [])[1] ? Number(/(\d+)\s*%/.exec(a.name)[1]) : 100 };
      } catch (err) { UI.race.add = { mode: 'import' }; toast(err.message, true); }
      render();
    },
    'res-manual-from': () => {
      const A = UI.race.add, f = emptyForm(hx());
      const r = UI.race.pending; // already lined up and repaired; otherwise start from the raw laps
      if (r && r.activityId === A.id) { f.runs = r.runs.map(clock); f.st = r.st.map(clock); f.kind = r.kind; f.pct = r.pct; if (r.rox) f.roxTotal = clock(r.rox.reduce((a, b) => a + b, 0)); }
      else (A.laps || []).slice(0, 16).forEach((s, n) => { (n % 2 ? f.st : f.runs)[Math.floor(n / 2)] = clock(s); });
      f.date = A.date || f.date; f.name = A.name || f.name;
      UI.race.add = { mode: 'manual', form: f }; render();
    },
    'res-save-pending': () => {
      const r = UI.race.pending; if (!r) return;
      const h = hx(); r.swaps = atGym(r) ? [] : HX.swapsOf(r, h); h.results.push(r); setHx({ results: h.results }); logEstimate(); UI.race.add = null; UI.race.pending = null; UI.race.res = r.id; render(); goTop();
    },
    'res-save-manual': () => {
      const f = UI.race.add.form, runs = f.runs.map(HX.parseClock), st = f.st.map(HX.parseClock);
      if (runs.some(x => !x) || st.some(x => !x)) { toast('Fill in all 8 runs and 8 stations as m:ss.', true); return; }
      const rox = HX.parseClock(f.roxTotal);
      const r = { id: 'r' + Date.now(), date: f.date || today(), name: f.name || (f.kind === 'race' ? 'HYROX race' : 'HYROX simulation'), kind: f.kind, pct: f.kind === 'race' ? 100 : Number(f.pct) || 100, runs, st, rox: null, roxTotal: rox || 0, roxIncluded: !rox && f.kind !== 'race', source: 'manual' };
      const h = hx(); r.swaps = atGym(r) ? [] : HX.swapsOf(r, h); h.results.push(r); setHx({ results: h.results }); logEstimate(); UI.race.add = null; UI.race.res = r.id; render(); goTop();
    },
    'res-open': el => { UI.view = 'race'; UI.race.tab = 'results'; UI.race.res = el.dataset.id; UI.detail = null; render(); goTop(); },
    'res-close': () => { UI.race.res = null; render(); },
    'res-delete': el => {
      if (!confirm('Delete this result? This can\'t be undone.')) return;
      const h = hx(); setHx({ results: h.results.filter(r => r.id !== el.dataset.id) }); UI.race.res = null; render();
    },
  });
  function raceField(el) {
    if (el.dataset.raceTpl) { UI.race.tpl = el.checked; return true; }
    if (el.dataset.hxEq) { const h = hx(); h.equip[el.dataset.hxEq] = el.checked; setHx({ equip: h.equip }); render(); return true; }
    if (el.dataset.hx) {
      const k = el.dataset.hx, h = hx();
      if (k === 'goal') {
        const g = HX.parseClock(el.value);
        if (!g || g < 30 * 60 || g > 4 * 3600) { toast('Type the goal as h:mm:ss, for example 1:20:00.', true); render(); return true; }
        setHx({ goal: g, custom: h.custom ? HX.fitToGoal(HX.plan(h), g) : null });
      } else if (k === 'roxLaps') setHx({ roxLaps: el.checked });
      else if (k === 'division') { const wasDefault = h.goal === HX.div(h).goal; setHx({ division: el.value, goal: wasDefault ? HX.DIVS[el.value].goal : h.goal }); }
      else setHx({ [k]: el.value.trim() });
      render(); return true;
    }
    if (el.dataset.res && UI.race.add) {
      const k = el.dataset.res, tgt = UI.race.add.form || UI.race.pending;
      if (!tgt) return true;
      if (k === 'gym') { tgt.gym = el.checked; if (!UI.race.add.form) UI.race.add.gym = el.checked; render(); return true; }
      if (k === 'runs' || k === 'st') tgt[k][Number(el.dataset.i)] = el.value.trim();
      else if (k === 'pct') tgt.pct = Number(el.value);
      else tgt[k] = el.value;
      if (k === 'kind' && el.value === 'race') tgt.pct = 100;
      if (!UI.race.add.form) { UI.race.add.kind = tgt.kind; UI.race.add.pct = tgt.pct; } // imported laps are matched again for the new size
      if (k === 'kind' || (k === 'pct' && !UI.race.add.form)) render();
      return true;
    }
    return false;
  }
