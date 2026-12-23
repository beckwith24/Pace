/* Pace gym mode, the pure parts: turn a strength session into sets, read targets,
   remember what you lifted and suggest the next weight. */
(function () {
  const C = typeof PaceCore !== 'undefined' ? PaceCore : require('./core.js');

  /* "10 each leg" -> {n:10, unit:'reps', side:'each leg'}; "50 meters" -> meters; "30–45 sec hold" -> 45 seconds. */
  function parseReps(text) {
    const t = String(text || '').trim();
    const nums = (t.match(/\d+/g) || []).map(Number);
    const range = /^\d+\s*[–-]\s*\d+/.test(t);
    const lo = nums.length ? nums[0] : null, n = nums.length ? (range ? nums[1] : nums[0]) : null;
    const unit = /\bsec/i.test(t) ? 'seconds' : /meter/i.test(t) ? 'meters' : /step/i.test(t) ? 'steps' : /jump/i.test(t) ? 'jumps' : /hold/i.test(t) ? 'holds' : 'reps';
    const side = (/each \w+/i.exec(t) || [''])[0];
    return { n, lo, unit, side, text: t };
  }
  const slug = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  /* One history per movement, whatever the plan calls it that week. */
  function moveKey(b) {
    if (/wall ball/i.test(b.move)) return 'wall-balls';
    if (/burpee/i.test(b.move)) return 'burpee-broad-jumps';
    if (/farmers/i.test(b.move)) return 'farmers-carry';
    if (/lunge/i.test(b.move) && /20 kg|sandbag/i.test(b.move)) return 'race-lunges';
    return b.ex || slug(b.move);
  }
  const NO_WEIGHT = /burpee|plank|push-?up|stretch|pose|dead bug|superman|bridge|mobility|skierg \d|child|cat |bird dog|hollow|mountain climber|jump/i;
  const FIXED = /wall ball|^sled|20 kg|sandbag/i; // same ball, sled or race weight every time: progress is reps, not weight
  function usesWeight(b, eq) {
    if (/^skierg/i.test(b.move)) return false;
    if (/wall ball/i.test(b.move)) return true;
    if (NO_WEIGHT.test(b.move) && !/dumbbell|weighted|goblet/i.test(b.move)) return false;
    if (eq === 'body only' || eq === 'none') return /dumbbell|DB|KB|kettlebell|weighted|farmers|lunge/i.test(b.move);
    return true;
  }
  function weightLabel(move) {
    if (/wall ball/i.test(move)) return 'Ball';
    if (/goblet|russian|one-arm|single-arm|KB swing|kettlebell swing|thruster|pullover|20 kg DB|sandbag|sled/i.test(move)) return 'Weight';
    return 'Each hand';
  }
  /* Rest that fits the plan's time per set. Circuits rest between rounds instead. */
  function restSec(b, unit) {
    if (unit === 'seconds' || unit === 'holds') return 20;
    return Math.max(30, Math.min(90, Math.round(((b.perSet || 120) - 45) / 5) * 5));
  }

  function makeItems(session, eqOf) {
    return (session.blocks || []).filter(b => b.kind === 'lift').map(b => {
      const t = parseReps(b.reps);
      return { move: b.move, key: moveKey(b), ex: b.ex || null, reps: b.reps, target: t.n, low: t.lo, unit: t.unit, side: t.side, sets: b.sets,
        weighted: usesWeight(b, eqOf ? eqOf(b.ex) : undefined), fixed: FIXED.test(b.move), wl: weightLabel(b.move), rest: restSec(b, t.unit), done: [] };
    });
  }
  /* Order of sets: exercise by exercise, or round by round for circuits. */
  function order(items, circuit) {
    const out = [];
    if (circuit) { const rounds = Math.max.apply(null, items.map(i => i.sets).concat([0])); for (let r = 0; r < rounds; r++) items.forEach((it, i) => { if (r < it.sets) out.push([i, r]); }); }
    else items.forEach((it, i) => { for (let r = 0; r < it.sets; r++) out.push([i, r]); });
    return out;
  }
  /* First set not logged yet, looking forward from `from` and then from the top. */
  function nextOpen(items, circuit, from) {
    const seq = order(items, circuit), open = ([i, r]) => !items[i].done[r];
    const at = from ? seq.findIndex(([i, r]) => i === from[0] && r === from[1]) : -1;
    return seq.slice(at + 1).find(open) || seq.find(open) || null;
  }

  /* ---------- history ---------- */
  const conv = (w, from, to) => (w == null || from === to ? w : from === 'kg' ? w * 2.20462 : w / 2.20462);
  const roundTo = (w, step) => Math.round(w / step) * step;
  function normalizeGym(g) {
    g = g && typeof g === 'object' ? g : {};
    const okSet = s => Array.isArray(s) && s.length >= 2 && (s[0] == null || isFinite(s[0])) && isFinite(s[1]);
    const log = (Array.isArray(g.log) ? g.log : []).filter(w => w && /^\d{4}-\d\d-\d\d$/.test(w.date) && Array.isArray(w.ex))
      .map(w => Object.assign({}, w, { ex: w.ex.filter(e => e && e.key && Array.isArray(e.sets)).map(e => Object.assign({}, e, { sets: e.sets.filter(okSet) })) }));
    return { log, live: g.live && Array.isArray(g.live.items) && g.live.items.length ? g.live : null };
  }
  /* Every past session of one movement, newest first, weights in `unit`. */
  function history(log, key, unit) {
    return (log || []).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.id > a.id ? 1 : -1))).map(w => {
      const e = w.ex.find(x => x.key === key);
      if (!e || !e.sets.length) return null;
      return { date: w.date, id: w.id, target: e.target, unit: e.unit || 'reps', planned: e.planned || e.sets.length, sets: e.sets.map(([kg, r]) => [kg == null ? null : roundTo(conv(kg, w.u || 'lb', unit), 0.5), r]) };
    }).filter(Boolean);
  }
  const top = h => Math.max.apply(null, h.sets.map(s => s[0] || 0));
  /* Next weight. Hit every rep on every set -> one step up. Miss by 2+ reps twice
     running -> one step down. A new rep target is converted with the Epley formula,
     rounded down. Moves with a fixed load only suggest reps. */
  function suggest(item, log, unit) {
    const step = unit === 'kg' ? 2.5 : 5, H = history(log, item.key, unit), last = H[0];
    if (!last) return { w: null, last: null, why: item.weighted ? (item.fixed ? 'First time logging this one.' : 'First time: pick a weight you could lift 2–3 more times than the target.') : '' };
    const w = top(last), work = last.sets.filter(s => (s[0] || 0) === w);
    if (!item.weighted || !w) return { w: null, last, why: '' };
    if (item.fixed) return { w, last, why: '' };
    if (last.unit !== item.unit) return { w: null, last, why: 'Last time was ' + last.target + ' ' + last.unit + ', so go by feel today.' };
    const goal = item.target || last.target;
    if (item.unit === 'reps' && last.target && Math.abs(last.target - goal) > 3) {
      const best = Math.max.apply(null, work.map(s => w * (1 + Math.min(s[1], 20) / 30)));
      const conv2 = Math.max(step, Math.floor(best / (1 + Math.min(goal, 25) / 30) * 0.95 / step) * step);
      return { w: conv2, last, why: 'Adjusted from ' + last.target + ' reps to ' + goal + '.' };
    }
    const hit = h => { const t = top(h), s = h.sets.filter(x => (x[0] || 0) === t); return s.length >= Math.min(h.planned, item.sets) && s.every(x => x[1] >= (h.target || goal)); };
    const missed = h => h.sets.some(x => x[1] <= (h.target || goal) - 2);
    if (hit(last)) return { w: w + step, last, up: true, why: 'You hit every ' + (item.unit === 'reps' ? 'rep' : 'set') + ' last time.' };
    if (missed(last) && H[1] && missed(H[1]) && top(H[1]) >= w) return { w: Math.max(step, w - step), last, down: true, why: 'Short two sessions running, so drop a step and build back.' };
    return { w, last, why: 'Get every ' + (item.unit === 'reps' ? 'rep' : 'set') + ' at this weight first.' };
  }
  /* The finished workout as a compact log entry: sets are [weight or null, reps]. */
  function toEntry(live, unit) {
    const last = Math.max.apply(null, live.items.map(it => Math.max.apply(null, it.done.filter(Boolean).map(s => s.t || 0).concat([0])))); // time of the last set, so a forgotten workout isn't hours long
    const ex = live.items.map(it => ({ key: it.key, name: it.move, target: it.target, unit: it.unit, planned: it.sets, sets: it.done.filter(Boolean).map(s => [s.w == null ? null : s.w, s.r]) })).filter(e => e.sets.length);
    return { id: live.id, date: live.date, name: live.name, sec: Math.max(0, Math.round((last - live.startedAt) / 1000)), u: unit, ex };
  }
  /* New heaviest sets in this entry compared with everything logged before it. */
  function records(entry, log) {
    return entry.ex.map(e => {
      const w = Math.max.apply(null, e.sets.map(s => s[0] || 0));
      if (!w) return null;
      const past = history(log.filter(x => x.id !== entry.id), e.key, entry.u);
      if (!past.length) return null;
      const best = Math.max.apply(null, past.map(top));
      return best && w > best ? { name: e.name, from: best, to: w } : null;
    }).filter(Boolean);
  }
  function movements(log, unit) {
    const seen = {};
    (log || []).forEach(w => w.ex.forEach(e => { if (e.sets.length && (!seen[e.key] || w.date >= seen[e.key].date)) seen[e.key] = { key: e.key, name: e.name, date: w.date }; }));
    return Object.keys(seen).map(k => { const h = history(log, k, unit); return Object.assign(seen[k], { hist: h, best: Math.max.apply(null, h.map(top)), times: h.length }); }).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name < b.name ? -1 : 1));
  }

  const PaceGym = { parseReps, moveKey, usesWeight, weightLabel, restSec, makeItems, order, nextOpen, normalizeGym, history, top, suggest, toEntry, records, movements };
  if (typeof module !== 'undefined') module.exports = PaceGym; else window.PaceGym = PaceGym;
})();
