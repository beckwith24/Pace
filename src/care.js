  /* ---------------- Sick, worn out, missed workouts ---------------- */
  const HL = PaceHealth;
  const healthNow = () => HL.on(S.health, today(), today());
  const nth = d => 'day ' + d;
  function setHealth(kind, since, part) {
    const t = today(), all = HL.normalize(S.health), log = all.filter(e => e.to && e.to < t), cur = all.find(e => !e.to || e.to >= t);
    const ill = k => k === 'sick' || k === 'cold', open = ill(kind) || kind === 'hurt';
    const same = !!cur && ((ill(kind) && ill(cur.kind)) || (kind === 'hurt' && cur.kind === 'hurt'));
    if (cur && cur.from < t && !same) log.push(Object.assign({}, cur, { to: C.addDays(t, -1) }));
    log.push(Object.assign({ kind, from: same ? cur.from : C.addDays(t, ill(kind) ? -(since || 0) : 0), to: open ? null : C.addDays(t, kind === 'worn' ? 2 : 6) }, kind === 'hurt' ? { part: part === 'upper' ? 'upper' : 'legs' } : {}));
    S.health = log.slice(-40); S.healthSkip = {}; S.nudges = Object.assign({}, S.nudges, { body: C.addDays(t, 3) });
    saveSettings(); UI.sheet = null; renderSheet(); render(); goTop();
    afterHealth({ sick: 'Training is paused. Rest up.', cold: 'Only short, easy sessions until you\'re better.', worn: 'The next 3 days are short and easy.', recovery: 'The next 7 days are a recovery week.',
      hurt: part === 'upper' ? 'Lifting and stations are paused. Running continues.' : 'Runs move to the bike until your legs are better.' }[kind]);
  }
  const afterHealth = msg => { if (isDemo()) toast(msg); else sendWeek({ prefix: msg }); };
  function healthBanner() {
    const h = healthNow(), card = (cls, title, text, btns) => '<section class="card health ' + cls + '"><b>' + title + '</b><span class="small">' + text + '</span><div class="note-actions">' + btns + '</div></section>';
    if (!h) return '';
    const change = '<button class="link quiet" data-action="health-open">Change</button>', undo = '<button class="link quiet" data-action="health-undo">Undo</button>';
    if (h.kind === 'hurt') {
      const legs = h.entry.part !== 'upper';
      if (h.phase === 'ramp') return card('ramp', (legs ? 'Back to running' : 'Back to lifting') + ': day ' + h.day + ' of ' + h.of, (legs ? 'Runs are short and easy' : 'Lifting is lighter') + ' until ' + fmtDate(C.addDays(h.entry.to, h.of), 'day') + '. Stop if the pain comes back.', '<button class="link" data-action="health-relapse">It still hurts</button><button class="link quiet" data-action="health-skip">Skip the easing</button>');
      return card('sick', (legs ? 'Protecting your legs' : 'Protecting your upper body') + ': ' + nth(h.day), (legs ? 'Runs are on the bike and strength is upper body only.' : 'Lifting and stations are paused. Running continues.') + ' If it\'s sharp, swollen or no better in a week, see a doctor or physical therapist.', '<button class="link" data-action="health-better">It\'s better</button>' + change + undo);
    }
    if (h.phase === 'ramp') return card('ramp', 'Easing back in: day ' + h.day + ' of ' + h.of, 'Sessions are shorter and easy until ' + fmtDate(C.addDays(h.entry.to, h.of), 'day') + ', then the full plan returns.', '<button class="link" data-action="health-relapse">Not better after all</button><button class="link quiet" data-action="health-skip">Skip the easing</button>');
    if (h.kind === 'sick') return card('sick', 'Training paused: sick, ' + nth(h.day), (h.day >= 7 ? 'It\'s been a week, so it\'s worth checking in with your doctor. ' : 'Rest until the fever, aches or chest symptoms are gone. ') + 'Get medical help for chest pain, trouble breathing, or a fever that won\'t come down.', '<button class="link" data-action="health-better">I\'m better</button>' + change + undo);
    if (h.kind === 'cold') return card('cold', 'Taking it easy: head cold, ' + nth(h.day), 'Short, easy sessions only. If it moves to your chest or you get a fever, tap Change and pause.', '<button class="link" data-action="health-better">I\'m better</button>' + change + undo);
    return card('worn', h.kind === 'worn' ? 'Lighter days: ' + h.day + ' of ' + h.of : 'Recovery week: day ' + h.day + ' of ' + h.of, h.kind === 'worn' ? 'Short and easy so you can recover. Sleep does more than training right now.' : 'About 40% less, nothing hard. The plan picks up again on ' + fmtDate(C.addDays(h.entry.to, 1), 'day') + '.', '<button class="link" data-action="health-better">I feel good again</button>' + change + undo);
  }
  const healthHeadline = () => { const h = healthNow(); return !h ? '' : h.kind === 'hurt' ? (h.phase === 'ramp' ? 'Ease back in' : 'Train around it') : h.phase === 'ramp' ? 'Easing back in, keep it light' : h.kind === 'sick' ? 'Rest until you\'re better' : 'Keep it short and easy'; };
  const healthLink = () => (healthNow() ? '' : '<button class="btn quiet-btn" data-action="health-open">' + ICON.heart + ' Sick, hurt or worn out? Adjust the plan</button>');
  function renderHealthSheet(el) {
    const since = UI.sheet.since || 0, opt = (k, t, d, part) => '<button class="sheet-opt" data-action="health-set" data-k="' + k + '"' + (part ? ' data-part="' + part + '"' : '') + '><span class="grow"><b>' + t + '</b><span class="muted small">' + d + '</span></span></button>';
    el.innerHTML = '<div class="sheet-backdrop" data-action="sheet-close"></div><div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="grab"></div><h2 id="sheet-title">How are you feeling?</h2>' +
      '<div class="sheet-list">' + opt('sick', 'Sick', 'Fever, body aches, chest or stomach. Pauses everything until you\'re better, then eases you back in.') + opt('cold', 'Just a head cold', 'Runny nose, congestion, mild sore throat. Short and easy only.') +
      opt('worn', 'Worn out', 'Tired, sore or sleeping badly. The next 3 days go short and easy.') + opt('recovery', 'I need a recovery week', '7 days with about 40% less and nothing hard.') + '</div>' +
      '<div class="since"><span class="ml">If you\'re sick, when did it start?</span><div class="chips" role="group">' + ['Today', 'Yesterday', '2 days ago', '3 days ago'].map((l, i) => '<button aria-pressed="' + (since === i) + '" data-action="health-since" data-n="' + i + '">' + l + '</button>').join('') + '</div></div>' +
      '<span class="eyebrow">SOMETHING HURTS</span><div class="sheet-list">' + opt('hurt', 'Legs or feet', 'Knee, shin, ankle, foot or hip. Runs move to the bike until it\'s better, then come back in short steps.', 'legs') + opt('hurt', 'Upper body or back', 'Shoulder, arm or back. Lifting and stations pause. Running continues.', 'upper') + '</div>' +
      '<div class="tiny">Illness follows Mayo Clinic\'s general advice: easy exercise is usually fine when symptoms are all above the neck, and rest is best when they\'re below it or you have a fever. For pain that is sharp, swollen or not improving, see a doctor or physical therapist.</div><button class="btn ghost" data-action="sheet-close">Cancel</button></div>';
    el.hidden = false; document.body.classList.add('sheet-open');
  }
  /* The watch looks off: offer, don't decide. */
  function bodyNudge() {
    if (!D.loaded || healthNow() || snoozed('body')) return '';
    const b = HL.bodyCheck(D.wellness, today());
    if (!b) return '';
    return '<section class="card note-card nudge">' + ICON.heart + '<div class="grow"><b>' + (b.kind === 'sick' ? 'Are you coming down with something?' : 'You look worn down') + '</b><div class="muted small">' + (b.kind === 'sick' ? 'This morning your ' + esc(b.facts) + ' against your last month. That can come before an illness, or after alcohol, travel or a bad night.' : 'Your readiness has been low on ' + b.low + ' of the last 4 days.') + '</div><div class="note-actions">' +
      (b.kind === 'sick' ? '<button class="link" data-action="health-open">Adjust the plan</button>' : '<button class="link" data-action="health-set" data-k="worn">Take 3 easy days</button><button class="link" data-action="health-set" data-k="recovery">Recovery week</button>') + '<button class="link quiet" data-action="nudge-later" data-key="body">I\'m fine</button></div></div></section>';
  }
  /* Missed sessions, only once today's sync is in, so an unsynced watch isn't called a miss. */
  function makeupList() {
    const t = today();
    if (!D.loaded || healthNow() || !D.syncedAt || C.ymd(new Date(D.syncedAt)) !== t) return null;
    const days = plan(C.addDays(t, -9), 24).map(d => (S.letGo && S.letGo[d.date] ? Object.assign({}, d, { status: 'let go' }) : d));
    const r = ready(), tired = r && (r.band === 'rest' || r.band === 'easy'); // not on a morning the watch says to back off
    return HL.makeups(days, t, d => nearRace(d) || (tired && d === t));
  }
  function makeupCard() {
    const m = makeupList();
    if (!m || (!m.fits.length && !m.drop.length)) return '';
    const n = m.fits.length + m.drop.length, name = s => s.name.replace(/ · .*$/, '').toLowerCase().replace('hyrox', 'HYROX');
    if (!m.fits.length) return '<section class="card note-card nudge">' + ICON.move + '<div class="grow"><b>Let ' + (n === 1 ? DAY_LONG(m.drop[0].date) + '\'s ' + esc(name(m.drop[0])) : 'the missed sessions') + ' go</b><div class="muted small">Nothing left this week fits without stacking hard days. The plan carries on from here.</div><div class="note-actions"><button class="link quiet" data-action="let-go" data-days="' + m.drop.map(s => s.date).join() + '">OK</button></div></div></section>';
    return '<section class="card nudge makeup"><b>' + (n === 1 ? 'You missed ' + DAY_LONG(m.fits[0].s.date) + '\'s ' + esc(name(m.fits[0].s)) : 'You missed ' + n + ' sessions') + '</b><span class="muted small">' + (n === 1 ? 'Here\'s where it still fits:' : 'These matter most, and here\'s where they fit:') + '</span>' +
      m.fits.map(f => '<div class="fit"><span class="grow"><b class="small">' + esc(f.s.name) + '</b><span class="muted small">' + DAY_LONG(f.to) + ', ' + (f.over ? 'instead of ' + esc(f.over.toLowerCase()) : 'a rest day') + '</span></span><button class="mini wide" data-action="move-to" data-date="' + f.s.date + '" data-to="' + f.to + '">Move</button></div>').join('') +
      (m.drop.length ? '<span class="muted small">Let ' + (m.drop.length === 1 ? 'the ' + esc(name(m.drop[0])) : 'the other ' + m.drop.length) + ' go.</span>' : '') + '<div class="note-actions"><button class="link quiet" data-action="let-go" data-days="' + m.fits.map(f => f.s).concat(m.drop).map(s => s.date).join() + '">Let ' + (n === 1 ? 'it' : 'them all') + ' go</button></div></section>';
  }
  const DAY_LONG = d => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][C.dayIndex(d)];
  Object.assign(ACTIONS, {
    'health-open': () => { UI.sheet = { health: true, since: 0 }; renderSheet(); },
    'health-since': el => { UI.sheet.since = Number(el.dataset.n); renderSheet(); },
    'health-set': el => setHealth(el.dataset.k, UI.sheet ? UI.sheet.since : 0, el.dataset.part),
    'health-better': () => {
      const y = C.addDays(today(), -1), h = healthNow(); if (!h) return;
      S.health = HL.normalize(S.health).map(e => (e.from === h.entry.from && e.kind === h.entry.kind ? (e.from > y ? null : Object.assign(e, { to: y })) : e)).filter(Boolean);
      saveSettings(); render(); const n = healthNow();
      afterHealth(n && n.phase === 'ramp' ? 'Glad you\'re better. ' + n.of + ' easier day' + (n.of > 1 ? 's' : '') + ' first.' : 'Back to the full plan.');
    },
    'health-undo': () => { const h = healthNow(); if (!h) return; S.health = HL.normalize(S.health).filter(e => !(e.from === h.entry.from && e.kind === h.entry.kind)); saveSettings(); render(); afterHealth('Back to the full plan.'); },
    'health-relapse': () => { const h = healthNow(); if (!h) return; S.health = HL.normalize(S.health).map(e => (e.from === h.entry.from && e.kind === h.entry.kind ? Object.assign(e, { to: null }) : e)); saveSettings(); render(); afterHealth('Paused again. Rest up.'); },
    'health-skip': () => { const h = healthNow(); if (!h || !confirm('Go straight back to the full plan? Easing in for a few days is the safer choice.')) return; S.healthSkip = S.healthSkip || {}; C.dateRange(today(), C.addDays(h.entry.to, h.of)).forEach(d => { S.healthSkip[d] = true; }); saveSettings(); render(); afterHealth('Back to the full plan.'); },
    'let-go': el => { S.letGo = Object.assign({}, S.letGo); el.dataset.days.split(',').forEach(d => { S.letGo[d] = true; }); saveSettings(); render(); },
  });

  /* ---------------- Busy week: pick your days ---------------- */
  const busyOf = mon => (S.busy && S.busy[mon]) || null;
  const dayList = ds => { const n = ds.map(d => C.DAY_SHORT[C.dayIndex(d)]); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || 'no days'; };
  function basePlan(mon) { // the week as planned, without an earlier busy-week choice
    const b = busyOf(mon), ov = Object.assign({}, S.overrides);
    if (b) b.touched.forEach(d => { if (ov[d] && ov[d].busy) delete ov[d]; });
    return C.planDays(settings(), mon, 7, { today: today(), readiness: ready(), activities: D.loaded ? D.activities : null, overrides: ov, gymDates: gymDates() });
  }
  function busyBanner(mon) {
    const b = busyOf(mon);
    if (!b) return '';
    return '<section class="card health ramp"><b>Busy week: training on ' + esc(dayList(b.avail)) + '</b><span class="small">Pace kept the sessions that matter most and skipped the rest.</span><div class="note-actions"><button class="link" data-action="busy-open" data-mon="' + mon + '">Change days</button><button class="link quiet" data-action="busy-undo" data-mon="' + mon + '">Undo</button></div></section>';
  }
  function renderBusySheet(el) {
    const mon = UI.sheet.mon, t = today(), week = basePlan(mon), open = week.filter(d => d.date >= t && !d.done && !d.race && !nearRace(d.date)), avail = UI.sheet.avail;
    const p = HL.busyPlan(week, avail, t, nearRace);
    el.innerHTML = '<div class="sheet-backdrop" data-action="sheet-close"></div><div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="grab"></div><h2 id="sheet-title">Which days can you train?</h2><div class="sub">Tap the days you can train, rest days included. Pace keeps the sessions that matter most and moves them onto your days.</div>' +
      '<div class="chips wrap" role="group" aria-label="Days you can train">' + open.map(d => '<button aria-pressed="' + avail.includes(d.date) + '" data-action="busy-day" data-date="' + d.date + '">' + C.DAY_SHORT[C.dayIndex(d.date)] + ' ' + C.parseYmd(d.date).getDate() + '</button>').join('') + '</div>' +
      '<span class="eyebrow">YOU\'LL DO</span>' + (p.keep.length ? p.keep.map(k => '<div class="fit"><span class="li-day"><b>' + C.DAY_SHORT[C.dayIndex(k.to)] + '</b>' + C.parseYmd(k.to).getDate() + '</span><span class="grow"><b class="small">' + esc(k.s.name) + '</b><span class="muted small">' + esc(k.s.summary) + (k.to !== k.s.date ? ' · moved from ' + C.DAY_SHORT[C.dayIndex(k.s.date)] : '') + '</span></span></div>').join('') : '<span class="muted small">Nothing. Pick at least one day.</span>') +
      (p.drop.length ? '<span class="eyebrow">SKIPPED</span><span class="muted small">' + esc(p.drop.map(s => s.name).join(', ')) + '</span>' : '') +
      '<button class="btn primary" data-action="busy-apply"' + (p.drop.length || p.keep.some(k => k.to !== k.s.date) ? '' : ' disabled') + '>' + (p.drop.length || p.keep.some(k => k.to !== k.s.date) ? 'Set this week' : 'Nothing to change') + '</button><button class="btn ghost" data-action="sheet-close">Cancel</button></div>';
    el.hidden = false; document.body.classList.add('sheet-open');
  }
  function clearBusy(mon) { const b = busyOf(mon); if (!b) return; b.touched.forEach(d => { if (S.overrides[d] && S.overrides[d].busy) delete S.overrides[d]; }); delete S.busy[mon]; }
  function applyBusy(mon, avail) {
    const p = HL.busyPlan(basePlan(mon), avail, today(), nearRace), touched = [], moved = p.keep.filter(k => k.to !== k.s.date);
    clearBusy(mon);
    const rest = (d, to) => { S.overrides[d] = Object.assign({ type: 'rest', sport: null, name: 'Rest', blocks: [], notes: [], busy: true }, to ? { movedTo: to } : {}); touched.push(d); };
    p.drop.forEach(s => rest(s.date));
    moved.forEach(k => rest(k.s.date, k.to));
    moved.forEach(k => { S.overrides[k.to] = { moved: true, from: k.s.date, type: scheduled(k.s.date), busy: true }; if (!touched.includes(k.to)) touched.push(k.to); });
    S.busy = Object.assign({}, S.busy, { [mon]: { avail: avail.slice().sort(), touched } });
    saveSettings(); UI.sheet = null; renderSheet(); render();
    afterChange(touched.find(within7) || touched[0], 'Busy week set: ' + p.keep.length + (p.keep.length === 1 ? ' session' : ' sessions') + ' kept.');
  }
  Object.assign(ACTIONS, {
    'busy-open': el => {
      const mon = el.dataset.mon, b = busyOf(mon), t = today();
      UI.sheet = { busy: true, mon, avail: b ? b.avail.slice() : basePlan(mon).filter(d => d.date >= t && d.sport && !d.done).map(d => d.date) }; renderSheet();
    },
    'busy-day': el => { const a = UI.sheet.avail, d = el.dataset.date, i = a.indexOf(d); if (i >= 0) a.splice(i, 1); else a.push(d); renderSheet(); },
    'busy-apply': () => applyBusy(UI.sheet.mon, UI.sheet.avail),
    'busy-undo': el => { const mon = el.dataset.mon, b = busyOf(mon), first = b && (b.touched.find(within7) || b.touched[0]); clearBusy(mon); saveSettings(); render(); if (first) afterChange(first, 'Back to the full week.'); },
  });
