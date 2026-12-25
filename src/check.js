  /* ---------------- Morning updates: the watch stays current without opening Pace ----------------
     The app saves the plan (no keys, logs or results) as a note in your own Intervals.icu
     account. A scheduled job in the Pace repository reads it each morning with your
     sleep, HRV and resting heart rate, and re-sends what changed. See tools/morning.js. */
  var statePushed = '', stateTimer = null;
  const tzName = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } };
  const saveQuiet = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { /* full or private */ } };
  function queueState() { if (isDemo() || !(S.auto || S.autoWas)) return; clearTimeout(stateTimer); stateTimer = setTimeout(pushState, 2500); }
  async function pushState(force) {
    if (isDemo() || !(S.auto || S.autoWas)) return false;
    const text = JSON.stringify(S.auto ? C.snapshot(settings(), today(), tzName(), gymDates()) : { v: 1, off: true });
    if (!force && text === statePushed) return true;
    try {
      await api('/athlete/' + athleteId() + '/events/bulk?upsert=true', { method: 'POST', body: [{ category: 'NOTE', start_date_local: '2020-01-01T00:00:00', name: 'Pace plan (for morning updates)', description: text, external_id: 'pace-state' }] });
      statePushed = text; S.autoErr = ''; if (!S.auto) S.autoWas = false; saveQuiet();
      return true;
    } catch (e) { S.autoErr = e.message || 'could not reach Intervals.icu'; saveQuiet(); return false; }
  }
  const autoNotes = id => api('/athlete/' + id + '/events?oldest=2020-01-01&newest=2020-01-01').catch(() => null);
  function noteSeen(notes) { const n = (Array.isArray(notes) ? notes : []).find(e => e.external_id === 'pace-state'); if (n && !statePushed) statePushed = n.description || ''; }
  function jobFrom(notes) { const n = (Array.isArray(notes) ? notes : []).find(e => e.external_id === 'pace-job'); try { return n ? JSON.parse(n.description) : null; } catch (e) { return null; } }
  function autoStatus() {
    if (!S.auto) return 'Off';
    if (S.autoErr) return 'Can\'t save your plan: ' + S.autoErr;
    const j = D.job;
    if (!j || !j.ranAt) return 'On · hasn\'t run yet';
    const day = C.ymd(new Date(j.ranAt));
    return C.daysBetween(day, today()) > 2 ? 'Hasn\'t run since ' + fmtDate(day) : 'Last ran ' + timeAgo(j.ranAt) + (j.changed ? ' · updated ' + j.changed + (j.changed === 1 ? ' workout' : ' workouts') : ' · nothing needed changing');
  }
  const autoStale = () => { const j = D.job; return S.auto && (!j || !j.ranAt || C.daysBetween(C.ymd(new Date(j.ranAt)), today()) > 2); };
  function viewAuto(back) {
    const li = t => '<li>' + t + '</li>';
    return header('Morning updates', autoStatus(), back) +
      '<section class="card"><label class="toggle"><span><b>Update my watch each morning</b><span class="muted small">Between 3 and 11 am, Pace checks your sleep, HRV and resting heart rate and re-sends today\'s workout if it should change. You don\'t have to open the app.</span></span><input type="checkbox" data-setting="auto"' + (S.auto ? ' checked' : '') + (isDemo() ? ' disabled' : '') + '></label>' +
      (isDemo() ? '<div class="tiny">Connect Intervals.icu first.</div>' : '') + (S.auto && autoStale() && !S.autoErr ? '<div class="why">' + ICON.warn + '<span>' + (D.job && D.job.ranAt ? 'It hasn\'t run for a while. GitHub pauses scheduled jobs after 60 days without changes to the repository: open the repository\'s Actions tab and turn the workflow back on.' : 'It hasn\'t run yet. Add the key on GitHub (steps below); the first run comes the next morning.') + '</span></div>' : '') + '</section>' +
      '<section class="card"><span class="eyebrow">TURN IT ON</span><ol class="how">' +
      li('On GitHub, open your Pace repository, then <b>Settings</b>, <b>Secrets and variables</b>, <b>Actions</b>.') +
      li('Add a <b>repository secret</b> named <b>INTERVALS_API_KEY</b>. Its value is your Intervals.icu API key, the same one you gave Pace.') +
      li('Turn on the switch above. Pace saves your plan where the morning job can read it.') +
      li('To try it right away: in the repository, open <b>Actions</b>, <b>Morning update</b>, <b>Run workflow</b>. Open Pace again afterwards and this page shows when it last ran.') + '</ol></section>' +
      '<section class="card flat"><span class="eyebrow">GOOD TO KNOW</span>' +
      ['GitHub stores your key encrypted. Anyone who can change the repository could still use it, so keep the repository yours alone.',
        'Your plan is saved as a note in your own Intervals.icu account, dated January 1, 2020. It includes your schedule, race date and any sick or injury days you\'ve logged, so anyone you share that calendar with could read it. Nothing about your health is written to GitHub.',
        'The watch still gets the change when Garmin Connect next syncs.',
        'This runs for the owner of this copy of Pace. A friend using your link needs their own copy for it.'].map(x => '<div class="bullet info"><span>•</span><span>' + x + '</span></div>').join('') + '</section>';
  }

  /* ---------------- Check my setup: one tap against your real account ---------------- */
  const WATCH_CHECKS = () => [
    ['w1', 'After Garmin Connect syncs, today\'s workout is on the fenix'],
    ['w2', 'In a HYROX workout, a step marked Lap waits for the lap button'],
    ['w3', 'On an easy run, the watch alerts above ' + hrp().tops[1] + ' bpm'],
    ['w4', 'In gym mode, the rest timer beeps and the screen stays on'],
    ['w5', 'Pace opens with airplane mode on'],
  ];
  async function runChecks() {
    const rows = [], add = (name, state, text, report) => rows.push({ name, state, text, report: report || text });
    UI.check = { running: true, rows: [] }; render();
    const t = today(), id = athleteId();
    const tryApi = async path => { try { return { ok: true, data: await api(path) }; } catch (e) { return { ok: false, err: e.status ? 'error ' + e.status : 'no connection' }; } };
    const shape = d => { const list = Array.isArray(d) ? d : d && (d.icu_intervals || d.intervals); return Array.isArray(list) ? list.length + ' items' + (list[0] && typeof list[0] === 'object' ? ' with ' + Object.keys(list[0]).slice(0, 14).join(', ') : '') : d && typeof d === 'object' ? 'fields ' + Object.keys(d).slice(0, 14).join(', ') : typeof d; };
    if (isDemo()) add('Intervals.icu', 'skip', 'Not connected. Add your API key in Settings, then run this again.');
    else {
      const a = await tryApi('/athlete/' + id);
      add('Intervals.icu', a.ok ? 'ok' : 'fail', a.ok ? 'Connected' + (a.data && a.data.name ? ' as ' + a.data.name : '') + '.' : 'Could not connect (' + a.err + '). Check your API key.', a.ok ? 'Connected.' : 'Could not connect (' + a.err + ').');
      if (a.ok) {
        const w = await tryApi('/athlete/' + id + '/wellness?oldest=' + C.addDays(t, -3) + '&newest=' + t);
        const days = w.ok && Array.isArray(w.data) ? w.data.filter(x => x && x.id).sort((x, y) => (x.id < y.id ? -1 : 1)) : [], last = days[days.length - 1];
        const fields = [['hrv', 'HRV'], ['restingHR', 'resting heart rate'], ['sleepSecs', 'sleep']], got = last ? fields.filter(f => last[f[0]] > 0).map(f => f[1]) : [], miss = fields.map(f => f[1]).filter(n => !got.includes(n));
        add('Watch data', !w.ok || !got.length ? 'fail' : got.length === 3 && last.id === t ? 'ok' : 'warn',
          !w.ok ? 'Could not read your sleep and heart rate data (' + w.err + ').' : !got.length ? 'No HRV, resting heart rate or sleep in the last 3 days. Check that Garmin is connected in Intervals.icu, and wear the fenix overnight.'
            : (last.id === t ? 'This morning\'s ' : 'The latest is from ' + fmtDate(last.id) + ': ') + got.join(', ') + (last.id === t ? ' arrived' : '') + '.' + (miss.length ? ' Missing: ' + miss.join(', ') + '.' : ''),
          !w.ok ? 'Wellness failed (' + w.err + ').' : 'Fields present: ' + (got.join(', ') || 'none') + (last ? (last.id === t ? ', today' : ', not today') : '') + '.');
        await loadAll({ skipAuto: true });
        add('Heart rate zones', zonesMatch() ? 'ok' : 'warn', zonesMatch() ? 'Intervals.icu has the same zones as Pace.' : 'Intervals.icu has different zones from Pace. Open Heart rate & power zones and copy them over.');
        const ev = await tryApi('/athlete/' + id + '/events?oldest=' + t + '&newest=' + C.addDays(t, 6) + '&category=WORKOUT');
        const want = C.weekEvents(plan(t, 7)), mine = ev.ok && Array.isArray(ev.data) ? ev.data.filter(e => /^pace-\d{4}/.test(e.external_id || '')) : [];
        const onCal = x => mine.find(m => m.external_id === x.external_id), same = want.filter(x => C.sameEvent(onCal(x), x)).length, named = want.filter(x => onCal(x) && onCal(x).name === x.name && onCal(x).type === x.type).length;
        const all = same === want.length && mine.length === want.length, reworded = !all && named === want.length && mine.length === want.length, odd = reworded ? want.find(x => !C.sameEvent(onCal(x), x)) : null;
        const lines = t2 => String(t2 == null ? '' : t2).split('\n').filter(l => l.trim()).length;
        add('Workouts on your calendar', !ev.ok ? 'fail' : all ? 'ok' : 'warn',
          !ev.ok ? 'Could not read your calendar (' + ev.err + ').' : all ? (want.length ? 'All ' + want.length + ' workouts for the next 7 days are on your Intervals.icu calendar, exactly as planned.' : 'Nothing is planned for the next 7 days, and the calendar is clear.')
            : reworded ? 'All ' + want.length + ' workouts are on your calendar, but Intervals.icu stores the steps differently from how Pace wrote them. Tap Send on the Today tab and check again. If it stays like this, send Claude this report.'
              : same + ' of ' + want.length + ' planned workouts match your calendar. Tap Send on the Today tab.',
          ev.ok ? same + ' of ' + want.length + ' match exactly, ' + named + ' by name; ' + mine.length + ' Pace workouts on the calendar' + (odd ? '; first difference: wrote ' + lines(odd.description) + ' lines, stored ' + (onCal(odd).description == null ? 'no description' : lines(onCal(odd).description) + ' lines') : '') + '.' : 'Events failed (' + ev.err + ').');
        const run = (D.activities || []).filter(x => C.catOf(x.type) === 'run' && (x.moving_time || 0) >= 600).sort((x, y) => ((y.start_date_local || '') < (x.start_date_local || '') ? -1 : 1))[0];
        if (!run) add('Laps and heart rate detail', 'skip', 'No recorded run yet. Run this check again after your next run.');
        else {
          const rid = encodeURIComponent(run.id), on = fmtDate((run.start_date_local || '').slice(0, 10));
          let L = await tryApi('/activity/' + rid + '/intervals'), laps = L.ok ? HX.intervalsToLaps(L.data) : [], via = 'intervals';
          if (!laps.length) { const L2 = await tryApi('/activity/' + rid + '?intervals=true'), l2 = L2.ok ? HX.intervalsToLaps(L2.data) : []; if (l2.length) { laps = l2; via = 'activity'; } else if (!L.ok) L = L2; }
          add('Laps from your watch', laps.length ? 'ok' : 'fail', laps.length ? 'Read ' + laps.length + (laps.length === 1 ? ' lap' : ' laps') + ' from your run on ' + on + '. Importing a simulation will work.' : 'Could not read laps from your run on ' + on + '. Send Claude this report.', laps.length ? 'Read ' + laps.length + ' laps via ' + via + '.' : 'No laps. ' + (L.ok ? 'Answer had ' + shape(L.data) : L.err) + '.');
          const st = await tryApi('/activity/' + rid + '/streams.json?types=time,heartrate'), n = st.ok ? (I.streams(st.data).heartrate || []).length : 0;
          add('Heart rate detail', n > 60 ? 'ok' : 'fail', n > 60 ? 'Read second-by-second heart rate from that run. The threshold test will work.' : 'Could not read heart rate detail from that run. Send Claude this report.', n > 60 ? 'Read ' + n + ' samples.' : 'No stream. ' + (st.ok ? 'Answer had ' + shape(st.data) : st.err) + '.');
        }
        if (S.auto) { D.job = jobFrom(await autoNotes(id)); add('Morning updates', S.autoErr || autoStale() ? 'warn' : 'ok', autoStatus() + '.'); }
      }
    }
    if (!S.auto) add('Morning updates', 'skip', 'Off. Optional: it keeps the watch current on days you don\'t open Pace.');
    let sw = false, cached = false;
    try { sw = !!(navigator.serviceWorker && await navigator.serviceWorker.getRegistration()); cached = !!(window.caches && (await caches.keys()).some(k => k.indexOf('pace-shell-') === 0)); } catch (e) { /* not available */ }
    add('Works without signal', sw && cached ? 'ok' : 'warn', sw && cached ? 'Pace is saved on this phone and opens without signal.' : 'Not saved on this phone yet. Open Pace from your Home Screen once with signal.');
    const age = backupAge();
    add('Backup', isDemo() ? 'skip' : age == null || age > 30 ? 'warn' : 'ok', isDemo() ? 'Nothing to back up in demo mode.' : age == null ? 'Never backed up. Your results and gym log are only on this phone.' : age > 30 ? 'Last backup was ' + age + ' days ago.' : 'Backed up ' + (age === 0 ? 'today' : age + (age === 1 ? ' day ago' : ' days ago')) + '.');
    UI.check = { running: false, rows, at: new Date().toISOString() };
    S.lastCheck = { at: UI.check.at, bad: rows.filter(r => r.state === 'fail').length, warn: rows.filter(r => r.state === 'warn').length }; saveSettings(); render();
  }
  function checkReport() {
    const k = UI.check, ticks = WATCH_CHECKS().map(([key, label]) => (S.checks[key] ? '[x] ' : '[ ] ') + label);
    return ['Pace ' + VERSION + ' setup check, ' + today()].concat((k && k.rows || []).map(r => '[' + r.state + '] ' + r.name + ': ' + r.report), ['On the watch:'], ticks).join('\n');
  }
  const checkSummary = () => { const c = S.lastCheck; return !c ? 'Tests your real account in one tap' : (c.bad ? c.bad + (c.bad === 1 ? ' problem' : ' problems') : c.warn ? c.warn + ' to look at' : 'All good') + ' · ' + timeAgo(c.at); };
  function viewCheck(back) {
    const k = UI.check, icon = { ok: ICON.check, warn: ICON.warn, fail: ICON.warn, skip: ICON.info };
    let h = header('Check my setup', 'Tests Pace against your real account and watch', back) +
      '<button class="btn primary" data-action="check-run"' + (k && k.running ? ' disabled' : '') + '>' + (k && k.running ? spinLabel('Checking…') : k ? 'Run the check again' : 'Run the check') + '</button>';
    if (k && !k.running) h += '<section class="card flat">' + k.rows.map(r => '<div class="chk ' + r.state + '">' + icon[r.state] + '<span class="grow"><b>' + esc(r.name) + '</b><span class="muted small">' + esc(r.text) + '</span></span></div>').join('') + '</section>';
    h += '<span class="eyebrow">ONLY YOU CAN CHECK THESE</span><section class="card flat">' + WATCH_CHECKS().map(([key, label]) => '<label class="toggle"><span>' + esc(label) + '</span><input type="checkbox" data-check="' + key + '"' + (S.checks[key] ? ' checked' : '') + '></label>').join('') + '<div class="tiny">Tick each one after you\'ve seen it work.</div></section>';
    if (k && !k.running) h += '<button class="btn" data-action="check-copy">' + ICON.share + ' Copy the report</button><div class="tiny center">It has no health numbers, names or keys. Paste it to Claude if something failed.</div>';
    return h;
  }
  function checkField(el) { if (!el.dataset.check) return false; S.checks = Object.assign({}, S.checks, { [el.dataset.check]: el.checked }); saveSettings(); return true; }
  Object.assign(ACTIONS, {
    'check-run': () => runChecks(),
    'check-copy': async () => {
      const text = checkReport();
      try { await navigator.clipboard.writeText(text); toast('Report copied.'); }
      catch (e) { if (navigator.share) { try { await navigator.share({ text }); } catch (err) { /* canceled */ } } else toast('Couldn\'t copy on this browser.', true); }
    },
  });
