  /* ---------------- Race timer on the phone ----------------
     One big button per segment, live ahead/behind, undo, and splits saved straight
     to Results. Times come from the clock, so locking the phone doesn't stop it. */
  const canTime = s => s.date === today() && (s.type === 'hxSim' || s.type === 'hxRace') && hx().on;
  function timerSegs(h, kind, pct) {
    const pl = planFor({ kind, pct }, h), frac = pct / 100;
    let by = 0;
    return HX.segments(pl, false).map(g => {
      const o = { key: g.key, type: g.type, i: g.i, label: g.label, sec: g.sec, amt: '' };
      if (g.type === 'run') o.amt = distLabel(Math.round(1000 * frac / 250) * 250 || 250) + (kind === 'race' ? ', Roxzone included' : '');
      else if (kind === 'race') o.amt = HX.vol(HX.STATIONS[g.i]);
      else {
        const t = HX.stationTask(h, g.i, HX.share(h) * frac);
        o.label = t.label.replace(/ \(.*\)$/, ''); o.swap = !t.real;
        if (o.swap) { o.sec = t.sec; o.amt = 'Home swap for ' + (HX.STATIONS[g.i].key === 'ski' ? 'the SkiErg' : HX.STATIONS[g.i].name.toLowerCase()) + ', by time'; }
      }
      by += o.sec; o.by = by;
      return o;
    });
  }
  /* Your race setup as it applies on a given day: a gym day has every station for real. */
  const hxFor = d => (S.kit && S.kit[d] ? HX.withKit(hx()) : hx());
  const missingKit = () => { const e = hx().equip; return !e.ski || !e.row || !e.sled; };
  function kitToggle(s) {
    if (!s.hyrox || !s.sport || s.race || s.done || s.date < today() || !missingKit()) return '';
    const key = s.from || s.date;
    return '<label class="toggle card kit"><span><b>At a gym for this one</b><span class="muted small">Real SkiErg, sleds and rower instead of home swaps. Every station ends on the lap button, and the times count toward your finish estimate.</span></span><input type="checkbox" data-kit="' + key + '"' + (S.kit[key] ? ' checked' : '') + '></label>';
  }
  function kitField(el) {
    if (!el.dataset.kit) return false;
    S.kit = Object.assign({}, S.kit); if (el.checked) S.kit[el.dataset.kit] = true; else delete S.kit[el.dataset.kit];
    saveSettings(); render(); afterChange(UI.detail || el.dataset.kit, el.checked ? 'Set for a gym day.' : 'Back to your home equipment.');
    return true;
  }
  const T = () => S.timer;
  const cum = (t, n) => (n < 0 ? 0 : (t.marks[n] - t.t0) / 1000);
  /* Where you stand right now. Late only counts once a segment runs past its target. */
  function timerNow(t, now) {
    const n = t.marks.length, g = t.segs[n], total = (now - t.t0) / 1000, before = cum(t, n - 1), seg = total - before;
    const delta = g ? before + Math.max(seg, g.sec) - g.by : before - t.segs[t.segs.length - 1].by;
    return { n, g, total, seg, delta, finish: t.segs[t.segs.length - 1].by + delta };
  }
  function openTimer() { UI.timer = true; UI.detail = null; UI.sheet = null; renderSheet(); unlockAudio(); keepAwake(true); render(); goTop(); if (!UI.timerTick) UI.timerTick = setInterval(timerTick, 200); }
  function closeTimer() { UI.timer = null; clearInterval(UI.timerTick); UI.timerTick = null; keepAwake(false); render(); goTop(); }
  let timerBeep = '';
  function timerTick() {
    const t = T(); if (!UI.timer || !t || !t.t0) return;
    const x = timerNow(t, Date.now()); if (!x.g) return;
    const put = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    put('tm-seg', clock(x.seg)); put('tm-total', clock(x.total)); put('tm-fin', clock(x.finish)); put('tm-delta', deltaTxt(x.delta));
    const d = document.getElementById('tm-dbox'); if (d) d.className = 'tm-delta ' + (x.delta <= 0 ? 'up' : 'down');
    const bar = document.getElementById('tm-bar'); if (bar) bar.style.width = Math.min(100, x.seg / x.g.sec * 100) + '%';
    const left = Math.ceil(x.g.sec - x.seg), k = x.n + ':' + left;
    if (timerBeep !== k && x.g.type === 'station' && (left === 10 || (left <= 0 && left > -2 && timerBeep !== x.n + ':end'))) { if (left === 10) { timerBeep = k; beep(660, 150); } else { timerBeep = x.n + ':end'; beep(1040, 400); } }
  }
  const deltaTxt = d => (Math.abs(d) < 1 ? 'On plan' : clock(Math.abs(d)) + (d < 0 ? ' ahead' : ' behind'));
  function pairCue(h, i) {
    if (!HX.isDoubles(h)) return '';
    const c = HX.pairPlan(h)[HX.STATIONS[i].key], other = h.partner || 'Partner', nm = w => (w === 'me' ? 'You' : other), sec = c.first === 'me' ? 'them' : 'me', u = HX.STATIONS[i].unit === 'm' ? ' m' : ' reps';
    const q = HX.pairSeq(i, c);
    if (!q.swaps) return nm(c.first) + ' ' + (c.first === 'me' ? 'do' : 'does') + ' all of it';
    return c.me === c.them ? nm(c.first) + ' first, swap every ' + c.me + u : nm(c.first) + ' ' + c[c.first] + ', ' + nm(sec) + ' ' + c[sec] + ', repeat';
  }
  function viewTimer() {
    const t = T(), h = hx();
    if (!t) return '';
    if (!t.t0) {
      const tot = t.segs[t.segs.length - 1].by;
      const chip = (v, l) => { const on = v === 'race' ? t.kind === 'race' : t.kind === 'sim' && t.pct === v; return '<button aria-pressed="' + on + '" data-action="tm-size" data-v="' + v + '">' + l + '</button>'; };
      return header('Race timer', 'Tap once at the end of every run and station', { back: 'tm-discard', small: true, noChip: true }) +
        '<div class="chips" role="group" aria-label="What are you doing?">' + chip(50, '50% sim') + chip(75, '75% sim') + chip(100, '100% sim') + chip('race', 'Race') + '</div>' +
        '<section class="card"><div class="row-between"><span class="muted">Plan</span><span class="big">' + clock(tot) + '</span></div><div class="tbl-wrap"><table class="tbl"><tbody>' + t.segs.map((g, n) => '<tr><td class="muted num">' + (n + 1) + '</td><td class="wrap">' + esc(g.label) + ' <span class="muted tiny">' + esc(g.amt) + '</span></td><td class="num">' + clock(g.sec) + '</td></tr>').join('') + '</tbody></table></div></section>' +
        '<button class="btn primary big-btn" data-action="tm-start">Start the clock</button><div class="tiny center">Warm up first. It beeps 10 seconds before a station\'s target time, and again when you reach it. It keeps time if the phone locks.</div>';
    }
    const x = timerNow(t, Date.now()), g = x.g, nx = t.segs[x.n + 1], col = SEG_COLORS[g.type], cue = g.type === 'station' && t.kind === 'race' ? pairCue(h, g.i) : '';
    return '<div class="gym-head"><button class="icon-btn" data-action="tm-exit" aria-label="Leave the timer running">' + ICON.close + '</button><div class="grow"><b>' + esc(t.name) + '</b><span class="muted small">' + (x.n + 1) + ' of ' + t.segs.length + ' · clock <span id="tm-total">' + clock(x.total) + '</span></span></div><button class="icon-btn" data-action="gym-sound" aria-pressed="' + (S.gymSound !== false) + '" aria-label="Sounds">' + (S.gymSound !== false ? ICON.sound : ICON.mute) + '</button></div>' +
      '<div class="gym-prog" role="img" aria-label="' + x.n + ' of ' + t.segs.length + ' done">' + t.segs.map((s, n) => '<span style="flex:' + s.sec + '" class="' + (n === x.n ? 'on' : '') + '"><i style="width:' + (n < x.n ? 100 : 0) + '%;background:' + SEG_COLORS[s.type] + '"></i></span>').join('') + '</div>' +
      '<section class="card tm-card" style="--c:' + col + '"><div class="tm-name">' + esc(g.label) + '</div><div class="muted">' + esc(cue || g.amt) + '</div>' +
      '<div class="tm-clock" role="timer" aria-live="off" id="tm-seg">' + clock(x.seg) + '</div><div class="tm-track"><i id="tm-bar" style="width:' + Math.min(100, x.seg / g.sec * 100) + '%"></i></div><div class="row-between small"><span class="muted">Target ' + clock(g.sec) + '</span><span class="muted">Finish <b id="tm-fin">' + clock(x.finish) + '</b></span></div></section>' +
      '<div class="tm-delta ' + (x.delta <= 0 ? 'up' : 'down') + '" id="tm-dbox"><span id="tm-delta">' + deltaTxt(x.delta) + '</span></div>' +
      '<button class="btn primary tm-done" data-action="tm-done">' + (nx ? 'Done, next: ' + esc(nx.label) : 'Finish') + '</button>' +
      '<button class="btn" data-action="tm-undo"' + (x.n ? '' : ' disabled') + '>' + ICON.swap + ' Undo last tap</button>' +
      (x.n ? '<details class="card flat"><summary>Splits so far</summary><div class="tbl-wrap"><table class="tbl"><tbody>' + t.segs.slice(0, x.n).map((s, n) => { const v = cum(t, n) - cum(t, n - 1); return '<tr><td>' + esc(s.label) + '</td><td class="num">' + clock(v) + '</td><td class="num ' + (v <= s.sec ? 'good' : 'bad') + '">' + signed(v - s.sec) + '</td></tr>'; }).reverse().join('') + '</tbody></table></div></details>' : '');
  }
  function timerStrip() {
    const t = T(); if (!t || !t.t0) return '';
    const n = t.marks.length;
    return '<section class="card note-card live-gym">' + ICON.lap + '<div class="grow"><b>' + esc(t.name) + ' is running</b><div class="muted small">' + clock((Date.now() - t.t0) / 1000) + ' · on ' + esc(t.segs[n].label) + '</div><div class="note-actions"><button class="link" data-action="tm-open">Open the timer</button><button class="link quiet" data-action="tm-discard">Discard</button></div></div></section>';
  }
  function newTimer(kind, pct) {
    const h = hx();
    S.timer = { id: 'r' + Date.now(), kind, pct: kind === 'race' ? 100 : pct, name: kind === 'race' ? (h.event || 'HYROX race') : 'HYROX simulation · ' + pct + '%', date: today(), segs: timerSegs(hxFor(today()), kind, kind === 'race' ? 100 : pct), t0: 0, marks: [] };
    saveSettings();
  }
  function finishTimer() {
    const t = T(), h = hx(), v = t.segs.map((_, n) => Math.round(cum(t, n)) - Math.round(cum(t, n - 1)));
    const r = { id: t.id, date: t.date, name: t.name, kind: t.kind, pct: t.pct, runs: v.filter((_, n) => n % 2 === 0), st: v.filter((_, n) => n % 2), rox: null, roxTotal: 0, roxIncluded: true, source: 'phone', swaps: t.segs.filter(g => g.swap).map(g => g.i) };
    h.results.push(r); S.timer = null; setHx({ results: h.results });
    UI.view = 'race'; UI.race.tab = 'results'; UI.race.res = r.id; UI.race.add = null; closeTimer(); logEstimate();
    toast('Saved. Total ' + clock(HX.resultTotal(r)) + '.');
  }
  Object.assign(ACTIONS, {
    'tm-new': el => { const t = T(); if (t && t.t0) { openTimer(); return; } newTimer(el.dataset.kind || 'sim', Number(el.dataset.pct) || 100); openTimer(); },
    'tm-open': () => openTimer(),
    'tm-size': el => { const v = el.dataset.v; newTimer(v === 'race' ? 'race' : 'sim', v === 'race' ? 100 : Number(v)); render(); },
    'tm-start': () => { unlockAudio(); keepAwake(true); T().t0 = Date.now(); T().marks = []; saveSettings(); beep(1040, 300); render(); goTop(); },
    'tm-done': () => {
      const t = T(), now = Date.now(), last = t.marks.length ? t.marks[t.marks.length - 1] : t.t0;
      if (now - last < 2000) return; // a double tap isn't a new segment
      unlockAudio(); t.marks.push(now); saveSettings();
      if (t.marks.length === t.segs.length) { finishTimer(); return; }
      beep(880, 120); render();
    },
    'tm-undo': () => { const t = T(); if (t.marks.length) { t.marks.pop(); saveSettings(); render(); } },
    'tm-exit': () => { closeTimer(); toast('Still running. Open it again from Today.'); },
    'tm-discard': () => { const t = T(); if (t && t.t0 && !confirm('Discard this timing? The splits so far are lost.')) return; S.timer = null; saveSettings(); closeTimer(); },
  });

  /* ---------------- Doubles: who does what, and sharing the plan ---------------- */
  const PAIR_COL = { me: '#C6F432', them: '#4EA8FF' };
  function pairCard(h) {
    const P = HX.pairPlan(h), other = h.partner || 'Partner';
    const rows = HX.STATIONS.map((s, i) => {
      const c = P[s.key], q = HX.pairSeq(i, c), open = UI.race.pair === s.key, u = s.unit === 'm' ? ' m' : ' reps';
      const sel = who => '<label class="field"><span>' + esc(who === 'me' ? 'You do' : other + ' does') + '</span><select data-pair="' + s.key + '" data-w="' + who + '">' + HX.PAIR_AMOUNTS[s.key].map(v => '<option value="' + v + '"' + (v === c[who] ? ' selected' : '') + '>' + v + u + '</option>').join('') + '</select></label>';
      return '<div class="pair' + (open ? ' open' : '') + '"><button class="pair-row" data-action="pair-open" data-k="' + s.key + '" aria-expanded="' + open + '"><span class="grow"><b>' + esc(s.name) + '</b><span class="muted small">' + esc(pairCue(h, i)) + '</span></span><span class="pair-pct">' + q.pct + '%</span></button>' +
        '<div class="pair-bar" role="img" aria-label="' + esc('You ' + q.mine + u + ', ' + other + ' ' + q.theirs + u) + '">' + q.seq.map(x => '<i style="flex:' + x[1] + ';background:' + PAIR_COL[x[0]] + '"></i>').join('') + '</div>' +
        (open ? '<div class="pair-edit"><div class="seg" role="group" aria-label="Who starts">' + ['me', 'them'].map(w => '<button aria-selected="' + (c.first === w) + '" data-action="pair-first" data-k="' + s.key + '" data-w="' + w + '">' + esc(w === 'me' ? 'You start' : other + ' starts') + '</button>').join('') + '</div><div class="grid2">' + sel('me') + sel('them') + '</div><div class="tiny">' + q.swaps + (q.swaps === 1 ? ' swap. ' : ' swaps. ') + esc(TIPS[s.key].dbl) + '</div></div>' : '') + '</div>';
    }).join('');
    const sg = HX.suggestPair(h), who = f => (f === 'me' ? 'you\'re' : esc(other) + ' is');
    const hint = sg.notes.length ? '<div class="why">' + ICON.info + '<span>From your test times: ' + sg.notes.map(n => who(n.fast) + ' ' + n.pct + '% faster at ' + esc(n.name.toLowerCase())).join(', ') + '.</span></div>' + (sg.differs ? '<button class="btn small-btn" data-action="pair-suggest">Use the suggested splits</button>' : '') : '';
    return '<section class="card"><span class="eyebrow">WHO DOES WHAT</span><div class="lg"><span><i class="sq" style="background:' + PAIR_COL.me + '"></i>You</span><span><i class="sq" style="background:' + PAIR_COL.them + '"></i>' + esc(other) + '</span><span class="muted">% is your share</span></div>' + hint + rows +
      '<button class="btn" data-action="share-plan">' + ICON.share + ' Share the plan with ' + esc(h.partner || 'your partner') + '</button><div class="tiny">They get the race, goal, splits, who does what and your test times. No health data. Ask for their link back and Pace uses their times too.</div></section>';
  }
  const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  const shareUrl = () => location.origin + location.pathname.replace(/index\.html$/, '') + '#race=' + b64(JSON.stringify(HX.packShare(hx())));
  function parseShare(text) {
    const m = /#race=([A-Za-z0-9_-]{10,4000})/.exec(String(text || ''));
    if (!m) return null;
    try { return HX.readShare(JSON.parse(unb64(m[1]))); } catch (e) { return null; }
  }
  function viewInvite() {
    const v = UI.invite, d = HX.DIVS[v.division], alone = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches), mine = hx(), nb = Object.keys(v.bench || {}).length, same = mine.on && mine.date === v.date && mine.division === v.division;
    return header(v.partner ? v.partner + '\'s race plan' : 'A race plan for you', 'Shared from Pace', { noChip: true }) +
      '<section class="card"><div class="kv"><b>Race</b><span>' + esc(v.event || 'HYROX') + '</span></div><div class="kv"><b>Date</b><span>' + esc(fmtDate(v.date, 'long')) + '</span></div><div class="kv"><b>Division</b><span>' + esc(d.label) + '</span></div><div class="kv"><b>Goal</b><span>' + clock(v.goal) + '</span></div></section>' +
      (alone ? '' : '<section class="card note-card">' + ICON.info + '<span class="small">On iPhone, add Pace to your Home Screen first (Share, then Add to Home Screen) and open it there. If the plan isn\'t waiting, open the Race tab and paste this link.</span></section>') +
      (mine.on && mine.date && !same ? '<section class="card warn-card"><span class="small">This replaces your current race, ' + esc(mine.event || 'HYROX') + ' on ' + esc(fmtDate(mine.date)) + '. Your results and benchmarks stay.</span></section>' : '') +
      (same && nb ? '<button class="btn primary" data-action="invite-times">Add ' + esc(v.partner || 'their') + (v.partner ? '\'s' : '') + ' ' + nb + ' test time' + (nb > 1 ? 's' : '') + '</button>' : '') +
      '<button class="btn' + (same && nb ? '' : ' primary') + '" data-action="invite-use">Use this race plan</button><button class="btn ghost" data-action="invite-no">No thanks</button>';
  }
  function takeTimes(v) { const h = hx(), b = Object.assign({}, h.mate.bench); Object.keys(v.bench || {}).forEach(k => { b[k] = { sec: v.bench[k], date: today() }; }); setHx({ mate: { bench: b } }); }
  const clearHash = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ } };
  Object.assign(ACTIONS, {
    'pair-open': el => { UI.race.pair = UI.race.pair === el.dataset.k ? null : el.dataset.k; render(); },
    'pair-first': el => { const h = hx(), P = HX.pairPlan(h); P[el.dataset.k].first = el.dataset.w; setHx({ pair: P }); render(); },
    'share-plan': async () => {
      const h = hx(), url = shareUrl();
      if (navigator.share) { try { await navigator.share({ title: (h.event || 'HYROX') + ' race plan', text: 'Our HYROX plan: goal ' + clock(h.goal), url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it in a message to your partner.'); } catch (e) { toast('Couldn\'t copy the link on this browser.', true); }
    },
    'invite-use': () => {
      const v = UI.invite, was = hx();
      takeTimes(v);
      setHx({ event: v.event, date: v.date, division: v.division, goal: v.goal, custom: v.custom, pair: v.pair || was.pair, partner: v.partner || was.partner });
      UI.invite = null; clearHash(); UI.view = 'race'; UI.race.setup = true; render(); goTop(); toast('Race plan loaded. Check your equipment, then start.');
    },
    'invite-times': () => { const v = UI.invite; takeTimes(v); if (v.partner) setHx({ partner: v.partner }); UI.invite = null; clearHash(); UI.view = 'race'; UI.race.tab = 'overview'; render(); goTop(); toast('Added. Your estimate now uses both of you.'); },
    'pair-suggest': () => { setHx({ pair: HX.suggestPair(hx()).pair }); render(); toast('Splits updated.'); },
    'invite-no': () => { UI.invite = null; clearHash(); render(); goTop(); },
    'paste-plan': () => { const el = document.querySelector('[data-paste]'), v = parseShare(el && el.value); if (!v) { toast('That isn\'t a Pace race link.', true); return; } UI.invite = v; render(); goTop(); },
  });
  function pairField(el) {
    if (!el.dataset.pair) return false;
    const P = HX.pairPlan(hx()); P[el.dataset.pair][el.dataset.w] = Number(el.value); setHx({ pair: P }); render(); return true;
  }
