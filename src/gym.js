  /* ---------------- Gym mode ---------------- */
  const G = PaceGym;
  const wu = () => (IMP() ? 'lb' : 'kg');
  const wStep = () => (IMP() ? 5 : 2.5);
  const wTxt = w => (w == null ? '' : +(+w).toFixed(1) + ' ' + wu());
  const gym = () => S.gym;
  const gymDates = () => gym().log.map(w => w.date);
  const eqOf = id => (id && EXMAP[id] ? EXMAP[id].eq : undefined);
  const uName = (u, n) => (n === 1 ? u.replace(/s$/, '') : u);
  const setsLeft = L => L.items.reduce((a, it) => a + it.sets, 0), setsDone = L => L.items.reduce((a, it) => a + it.done.filter(Boolean).length, 0);
  const canGym = s => s.date === today() && s.sport === 'WeightTraining' && (s.blocks || []).some(b => b.kind === 'lift') && !s.done;
  /* "35 lb × 10, 10, 9" or "3 sets of 30 seconds" */
  function histTxt(h) {
    const ws = h.sets.map(s => s[0]).filter(w => w);
    if (!ws.length) return h.sets.map(s => s[1]).join(', ') + ' ' + h.unit;
    if (new Set(ws).size === 1 && ws.length === h.sets.length) return wTxt(ws[0]) + ' × ' + h.sets.map(s => s[1]).join(', ');
    return h.sets.map(s => (s[0] ? +s[0].toFixed(1) : 'body') + '×' + s[1]).join(', ') + ' ' + wu();
  }
  function lastLine(b) {
    const it = G.makeItems({ blocks: [Object.assign({ kind: 'lift' }, b)] }, eqOf)[0], sg = G.suggest(it, gym().log, wu());
    if (!sg.last) return '';
    return '<div class="last-line"><span>Last time (' + esc(fmtDate(sg.last.date)) + '): <b>' + esc(histTxt(sg.last)) + '</b></span>' + (sg.w && (sg.up || sg.down) ? '<span class="try ' + (sg.up ? 'up' : '') + '">Try ' + wTxt(sg.w) + '</span>' : '') + '</div>';
  }

  /* ----- sound, screen, timer ----- */
  let audio = null, wake = null, tick = null, lastBeep = '';
  function unlockAudio() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) { audio = null; } }
  function beep(freq, ms) {
    if (!audio || S.gymSound === false) return;
    try {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
    } catch (e) { /* no sound, the countdown still shows */ }
  }
  async function keepAwake(on) {
    try {
      if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
      else if (!on && wake) { const w = wake; wake = null; await w.release(); }
    } catch (e) { wake = null; }
  }
  function gymTick() {
    const L = gym().live;
    if (!UI.gym || !L) { clearInterval(tick); tick = null; return; }
    const el = document.getElementById('gym-clock');
    if (el) el.textContent = C.fmtClock((Date.now() - L.startedAt) / 1000);
    const until = L.restUntil || UI.gym.hold;
    if (!until) return;
    const left = Math.ceil((until - Date.now()) / 1000), t = document.getElementById('gym-count');
    if (left <= 0) {
      if (left > -20) { beep(1040, 350); if (navigator.vibrate) navigator.vibrate(300); }
      if (L.restUntil) L.restUntil = 0; else UI.gym.hold = 0;
      lastBeep = ''; saveSettings();
      const ae = document.activeElement; // don't pull the keyboard away while a weight is being typed
      if (ae && ae.dataset && ae.dataset.gym) { const c = document.querySelector('.gym-rest'); if (c) c.remove(); } else render();
      return;
    }
    if (t) t.textContent = C.fmtClock(left);
    const ring = document.getElementById('gym-ring'), tot = L.restUntil ? L.restTotal : UI.gym.holdTotal;
    if (ring) ring.style.background = 'conic-gradient(var(--lime) ' + Math.max(0, Math.min(100, left / tot * 100)) + '%, var(--line) 0)';
    if (left <= 3 && lastBeep !== until + ':' + left) { lastBeep = until + ':' + left; beep(660, 120); }
  }

  /* ----- flow ----- */
  function setDraft(L) {
    const [i, r] = L.pos, it = L.items[i], had = it.done[r];
    if (had) { L.draft = { w: had.w, r: had.r }; return; }
    const prev = it.done.slice(0, r).filter(Boolean).pop() || it.done.filter(Boolean).pop(), sg = G.suggest(it, gym().log, wu());
    const named = /(\d+(?:\.\d+)?) kg/.exec(it.move), byName = named ? (IMP() ? Math.round(named[1] * 2.20462 / 5) * 5 : Number(named[1])) : null;
    L.draft = { w: it.weighted ? (prev ? prev.w : sg.w != null ? sg.w : byName) : null, r: prev && prev.r && it.unit !== 'reps' ? prev.r : it.target || 10 };
  }
  function startGym(date) {
    const s = sessionFor(date), items = G.makeItems(s, eqOf);
    if (!items.length) return;
    const L = { id: 'g' + Date.now(), date, name: s.name, circuit: s.type === 'hxStations' && /circuit|primer/i.test(s.name), items, pos: [0, 0], startedAt: Date.now(), restUntil: 0, restTotal: 0, u: wu() };
    gym().live = L; setDraft(L); saveSettings();
    openGym();
  }
  function openGym() { UI.gym = { hold: 0 }; UI.detail = null; UI.sheet = null; renderSheet(); unlockAudio(); keepAwake(true); loadExLib(); render(); goTop(); if (!tick) tick = setInterval(gymTick, 250); }
  function closeGym() { UI.gym = null; keepAwake(false); clearInterval(tick); tick = null; render(); goTop(); }
  function goSet(pos) { const L = gym().live; L.pos = pos; L.restUntil = 0; UI.gym.hold = 0; setDraft(L); saveSettings(); render(); }
  function finishGym() {
    const L = gym().live, entry = G.toEntry(L, L.u || wu());
    if (!entry.ex.length) { gym().live = null; saveSettings(); closeGym(); toast('No sets logged, so nothing was saved.'); return; }
    gym().log.push(entry); gym().live = null;
    const ok = saveSettings();
    UI.gym = { summary: entry.id }; keepAwake(false); render(); goTop();
    if (!ok) toast('Your phone\'s storage is full, so this workout may not be kept.', true);
  }

  /* ----- screens ----- */
  function gymHead(L) {
    const done = setsDone(L), all = setsLeft(L);
    return '<div class="gym-head"><button class="icon-btn" data-action="gym-exit" aria-label="Leave gym mode">' + ICON.close + '</button><div class="grow"><b>' + esc(L.name) + '</b><span class="muted small">' + done + ' of ' + all + ' sets · <span id="gym-clock">' + C.fmtClock((Date.now() - L.startedAt) / 1000) + '</span></span></div>' +
      '<button class="icon-btn" data-action="gym-sound" aria-pressed="' + (S.gymSound !== false) + '" aria-label="Countdown sound">' + (S.gymSound !== false ? ICON.sound : ICON.mute) + '</button></div>' +
      '<div class="gym-prog" role="img" aria-label="' + done + ' of ' + all + ' sets done">' + L.items.map((it, i) => '<span style="flex:' + it.sets + '" class="' + (i === L.pos[0] ? 'on' : '') + '"><i style="width:' + Math.round(it.done.filter(Boolean).length / it.sets * 100) + '%"></i></span>').join('') + '</div>';
  }
  function stepper(kind, label, val, step, unit) {
    return '<div class="gstep"><span class="ml">' + esc(label) + '</span><div class="gstep-row"><button class="mini lg" data-action="gym-step" data-k="' + kind + '" data-d="-' + step + '" aria-label="Less ' + esc(label.toLowerCase()) + '">' + ICON.minus + '</button>' +
      '<input type="text" inputmode="decimal" value="' + (val == null ? '' : +(+val).toFixed(1)) + '" placeholder="—" data-gym="' + kind + '" aria-label="' + esc(label) + '"><button class="mini lg" data-action="gym-step" data-k="' + kind + '" data-d="' + step + '" aria-label="More ' + esc(label.toLowerCase()) + '">' + ICON.plus + '</button></div><span class="ms">' + esc(unit) + '</span></div>';
  }
  const targetTxt = it => it.reps + (it.unit === 'reps' && !/rep/i.test(it.reps) ? ' reps' : '');
  function gymPlayer(L) {
    const [i, r] = L.pos, it = L.items[i], sg = G.suggest(it, gym().log, wu()), info = EXMAP[it.ex], d = L.draft;
    let h = gymHead(L);
    if (L.restUntil > Date.now()) {
      const left = Math.ceil((L.restUntil - Date.now()) / 1000);
      h += '<section class="card gym-rest"><span class="eyebrow">REST</span><div class="gring" id="gym-ring" style="background:conic-gradient(var(--lime) ' + left / L.restTotal * 100 + '%, var(--line) 0)"><div><b id="gym-count" role="timer" aria-live="off">' + C.fmtClock(left) + '</b></div></div>' +
        '<div class="grid2"><button class="btn" data-action="gym-more">+15 sec</button><button class="btn primary" data-action="gym-skip">Start next set</button></div></section>' +
        '<span class="eyebrow">NEXT</span>';
    }
    h += '<section class="card gym-card">' + exPics({ ex: it.ex, move: it.move }) +
      '<div><div class="gym-move">' + esc(it.move) + '</div><div class="gym-set">' + (L.circuit ? 'Round ' : 'Set ') + (r + 1) + ' of ' + it.sets + ' · target ' + esc(targetTxt(it)) + '</div></div>' +
      (sg.last || sg.why ? '<div class="last-line"><span>' + (sg.last ? 'Last time: <b>' + esc(histTxt(sg.last)) + '</b>. ' : '') + esc(sg.why) + '</span>' + (sg.w && (sg.up || sg.down) ? '<span class="try ' + (sg.up ? 'up' : '') + '">Try ' + wTxt(sg.w) + '</span>' : '') + '</div>' : '') +
      '<div class="gsteps' + (it.weighted ? '' : ' one') + '">' + (it.weighted ? stepper('w', it.wl, d.w, wStep(), wu()) : '') + stepper('r', cap(it.unit), d.r, it.unit === 'seconds' || it.unit === 'meters' ? 5 : 1, it.side || '\u00a0') + '</div>' +
      (it.unit === 'seconds' ? (UI.gym.hold ? '<div class="hold"><b id="gym-count" role="timer" aria-live="off">' + C.fmtClock(Math.max(0, Math.ceil((UI.gym.hold - Date.now()) / 1000))) + '</b></div>' : '<button class="btn" data-action="gym-hold">' + ICON.lap + ' Start a ' + (d.r || it.target) + ' second timer</button>') : '') +
      '<button class="btn primary big-btn" data-action="gym-done">' + ICON.check + (it.done[r] ? ' Update this set' : ' Set done') + '</button>' +
      '<div class="gchips" role="group" aria-label="Sets">' + Array.from({ length: it.sets }, (_, k) => { const x = it.done[k]; return '<button data-action="gym-goto" data-i="' + i + '" data-r="' + k + '" aria-pressed="' + (k === r) + '" class="' + (x ? 'ok' : '') + '">' + (x ? (x.w ? +(+x.w).toFixed(1) + '×' : '') + x.r : 'Set ' + (k + 1)) + '</button>'; }).join('') + '</div>' +
      (info && info.how && info.how.length ? '<details><summary>How to do it</summary><ol class="how">' + info.how.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol></details>' : '') + '</section>';
    h += '<details class="card flat"' + (UI.gym.list ? ' open' : '') + ' data-gym-list="1"><summary>All exercises</summary><div class="list">' + L.items.map((x, k) => { const n = x.done.filter(Boolean).length, open = Array.from({ length: x.sets }, (_, q) => q).find(q => !x.done[q]); return '<button class="li' + (k === i ? ' on' : '') + '" data-action="gym-goto" data-i="' + k + '" data-r="' + (open == null ? 0 : open) + '"><span class="li-main"><span class="li-name">' + esc(x.move) + '</span><span class="muted small">' + x.sets + ' × ' + esc(targetTxt(x)) + '</span></span><span class="' + (n >= x.sets ? 'delta up' : 'muted small') + '">' + n + '/' + x.sets + '</span></button>'; }).join('') + '</div></details>';
    h += '<button class="btn ghost" data-action="gym-finish">Finish workout</button>';
    return h;
  }
  function gymSummary(e) {
    const rec = G.records(e, gym().log), n = e.ex.reduce((a, x) => a + x.sets.length, 0);
    const next = e.ex.map(x => { const sg = G.suggest({ key: x.key, weighted: x.sets.some(s => s[0]), fixed: /wall ball|^sled|20 kg|sandbag/i.test(x.name), target: x.target, unit: x.unit, sets: x.planned }, gym().log, wu()); return sg.up ? { name: x.name, w: sg.w } : null; }).filter(Boolean);
    return header('Workout saved', e.name, { noChip: true }) +
      '<div class="grid2"><div class="card stat-tile"><span class="ml">Time</span><span class="sv">' + C.fmtMin(Math.max(60, e.sec)) + '</span></div><div class="card stat-tile"><span class="ml">Sets</span><span class="sv">' + n + '</span></div></div>' +
      (rec.length ? '<section class="card"><span class="eyebrow">NEW BESTS</span>' + rec.map(x => '<div class="row-between"><span>' + esc(x.name) + '</span><span class="delta up">' + wTxt(x.to) + ' <span class="muted">was ' + wTxt(x.from) + '</span></span></div>').join('') + '</section>' : '') +
      (next.length ? '<section class="card"><span class="eyebrow">GO UP NEXT TIME</span>' + next.map(x => '<div class="row-between"><span>' + esc(x.name) + '</span><b>' + wTxt(x.w) + '</b></div>').join('') + '<div class="tiny">You hit the target on every set. Gym mode will suggest these weights.</div></section>' : '') +
      '<section class="card flat"><span class="eyebrow">WHAT YOU DID</span>' + e.ex.map(x => '<div class="kv"><b>' + esc(x.name) + '</b><span class="muted small">' + esc(histTxt({ sets: x.sets, unit: x.unit })) + '</span></div>').join('') + '</section>' +
      '<button class="btn primary" data-action="gym-close">Done</button>';
  }
  function viewGym() {
    if (UI.gym.summary) { const e = gym().log.find(x => x.id === UI.gym.summary); if (e) return gymSummary(e); }
    const L = gym().live;
    return L ? gymPlayer(L) : '';
  }
  function gymStrip() {
    const L = gym().live;
    if (!L) return '';
    return '<section class="card note-card live-gym">' + ICON.strength + '<div class="grow"><b>Workout in progress</b><div class="muted small">' + esc(L.name) + ' · ' + setsDone(L) + ' of ' + setsLeft(L) + ' sets</div><div class="note-actions"><button class="link" data-action="gym-resume">Resume</button><button class="link quiet" data-action="gym-finish">Finish and save</button></div></div></section>';
  }

  /* ----- history (Data tab) ----- */
  function dataStrength() {
    const log = gym().log, mv = G.movements(log, wu());
    if (UI.data.move) { const m = mv.find(x => x.key === UI.data.move); if (m) return strengthMove(m); UI.data.move = null; }
    if (!mv.length) return '<section class="card note-card">' + ICON.strength + '<span>No gym workouts yet. On a strength day, tap <b>Start gym mode</b> on the Today tab. Your weights and reps show up here.</span></section>';
    return '<span class="eyebrow">EXERCISES</span><div class="list">' + mv.map(m => '<button class="li" data-action="gym-move" data-key="' + esc(m.key) + '"><span class="li-main"><span class="li-name">' + esc(m.name.replace(/ \(.*\)$/, '')) + '</span><span class="muted small">' + esc(histTxt(m.hist[0])) + ' · ' + esc(fmtDate(m.date)) + '</span></span>' + (m.best ? '<span class="small nowrap"><span class="muted">best</span> <b>' + wTxt(m.best) + '</b></span>' : '') + ICON.chev + '</button>').join('') + '</div>' +
      '<span class="eyebrow">WORKOUTS</span><div class="list">' + log.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 30).map(w => '<div class="li"><span class="li-main"><span class="li-name">' + esc(w.name) + '</span><span class="muted small">' + esc(fmtDate(w.date)) + ' · ' + w.ex.reduce((a, x) => a + x.sets.length, 0) + ' sets · ' + C.fmtMin(Math.max(60, w.sec || 0)) + '</span></span><button class="icon-btn" data-action="gym-delete" data-id="' + esc(w.id) + '" aria-label="Delete ' + esc(w.name) + '">' + ICON.trash + '</button></div>').join('') + '</div>';
  }
  function strengthMove(m) {
    const H = m.hist.slice().reverse(), kg = H.some(h => G.top(h));
    const vals = H.map(h => (kg ? G.top(h) : Math.max.apply(null, h.sets.map(s => s[1]))));
    return '<button class="btn ghost" data-action="gym-move" data-key="">' + ICON.back + ' All exercises</button><h2 class="gym-move flush">' + esc(m.name.replace(/ \(.*\)$/, '')) + '</h2>' +
      (H.length > 1 ? chartCard(kg ? 'Heaviest set' : 'Best set', kg ? 'Top weight each time, in ' + wu() + '.' : 'Most ' + H[0].unit + ' in one set.', CH.line({ labels: H.map(h => CH.shortDate(h.date)), every: H.length <= 6, series: [{ name: kg ? 'Heaviest set' : 'Best set', color: C1, values: vals }], fmt: v => (kg ? wTxt(v) : v + ' ' + H[0].unit), aria: 'Progress for ' + m.name })) : '') +
      '<section class="card flat"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Sets</th></tr></thead><tbody>' + m.hist.map(h => '<tr><td>' + esc(fmtDate(h.date)) + '</td><td>' + esc(histTxt(h)) + '</td></tr>').join('') + '</tbody></table></div></section>';
  }

  /* ----- actions ----- */
  const readNum = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n >= 0 && n < 2000 ? n : null; };
  Object.assign(ACTIONS, {
    'gym-start': el => {
      const L = gym().live;
      if (L && L.date === el.dataset.date) { openGym(); return; }
      if (L && setsDone(L) && !confirm('You have an unfinished workout (' + L.name + '). Save it and start this one?')) return;
      if (L && setsDone(L)) gym().log.push(G.toEntry(L, L.u || wu()));
      startGym(el.dataset.date);
    },
    'gym-resume': () => openGym(),
    'gym-exit': () => { closeGym(); toast('Saved. Resume it from Today.'); },
    'gym-close': () => { UI.view = 'today'; closeGym(); },
    'gym-sound': () => { S.gymSound = S.gymSound === false; saveSettings(); if (S.gymSound) { unlockAudio(); beep(880, 150); } render(); },
    'gym-step': el => {
      const L = gym().live, k = el.dataset.k, by = Number(el.dataset.d), cur = L.draft[k];
      let v = cur == null ? (by > 0 ? by : 0) : cur + by;
      if (k === 'w' && cur != null && Math.abs(cur / by - Math.round(cur / by)) > 0.01) v = by > 0 ? Math.ceil(cur / by) * by : Math.floor(cur / -by) * -by; // snap odd weights to the next plate
      L.draft[k] = Math.max(0, v); saveSettings();
      const inp = document.querySelector('[data-gym="' + k + '"]'); if (inp) inp.value = +L.draft[k].toFixed(1);
    },
    'gym-done': () => {
      const L = gym().live, [i, r] = L.pos, it = L.items[i], edit = !!it.done[r];
      if (!L.draft.r) { toast('Enter how many ' + it.unit + ' you did.', true); return; }
      unlockAudio();
      it.done[r] = { w: it.weighted && L.draft.w ? L.draft.w : null, r: L.draft.r, t: Date.now() };
      const nx = G.nextOpen(L.items, L.circuit, [i, r]);
      UI.gym.hold = 0;
      if (!nx) { saveSettings(); finishGym(); return; }
      const rest = edit ? 0 : L.circuit ? (nx[1] !== r ? 90 : 0) : it.rest;
      L.pos = nx; setDraft(L); L.restTotal = rest; L.restUntil = rest ? Date.now() + rest * 1000 : 0;
      saveSettings(); render(); goTop();
    },
    'gym-more': () => { const L = gym().live; L.restUntil += 15000; L.restTotal += 15; saveSettings(); gymTick(); },
    'gym-skip': () => { gym().live.restUntil = 0; saveSettings(); render(); },
    'gym-hold': () => { const L = gym().live; unlockAudio(); UI.gym.holdTotal = L.draft.r || 30; UI.gym.hold = Date.now() + UI.gym.holdTotal * 1000; render(); },
    'gym-goto': el => { goSet([Number(el.dataset.i), Number(el.dataset.r)]); goTop(); },
    'gym-finish': () => {
      const L = gym().live, left = setsLeft(L) - setsDone(L);
      if (left && !confirm(setsDone(L) ? 'Finish with ' + left + (left === 1 ? ' set' : ' sets') + ' left? What you\'ve logged is saved.' : 'Nothing is logged yet. End this workout?')) return;
      if (!UI.gym) UI.gym = {};
      finishGym();
    },
    'gym-move': el => { UI.data.move = el.dataset.key || null; render(); goTop(); },
    'gym-delete': el => { if (!confirm('Delete this gym workout? Its weights stop counting toward suggestions.')) return; gym().log = gym().log.filter(w => w.id !== el.dataset.id); saveSettings(); render(); },
  });
  function gymField(el) {
    if (!el.dataset.gym) return false;
    const L = gym().live; if (L) { L.draft[el.dataset.gym] = readNum(el.value); saveSettings(); }
    return true;
  }
  document.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.gymList && UI.gym) UI.gym.list = e.target.open; }, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && UI.gym && gym().live) { keepAwake(true); gymTick(); } });
