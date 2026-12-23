# Pace

A personal training app for iPhone + Garmin fenix 7. Pace plans running, cycling and dumbbell sessions, adjusts each day to your readiness (HRV, resting HR, sleep, fatigue from Intervals.icu), and sends heart-rate-zone workouts to the watch through Intervals.icu → Garmin Connect.

## Use it

1. Open the GitHub Pages address in Safari on your iPhone, tap Share → **Add to Home Screen**.
2. In Intervals.icu: connect Garmin and enable **Upload planned workouts**; create an API key under Settings → Developer Settings.
3. In Pace → Settings: paste the API key (it is stored only on your phone).

## What's in the app

- **Today**: readiness score with HRV, resting HR, sleep and form; today's workout with one-tap changes (easier, move to treadmill or Zwift, swap from the library, move to another day, edit steps, rest).
- **Plan**: any week from 8 back to 6 ahead, planned time by sport, easy/hard split, done and missed sessions, and why the plan changed.
- **Library**: 46 ready-made workouts (run, treadmill, outdoor ride, Zwift power workouts, hikes, dumbbell strength, mobility) to schedule on any day or customize first.
- **Data**: everything pulled from Intervals.icu. Readiness math line by line, 7-day vs 4-week averages, charts (readiness, HRV with normal range, resting HR, sleep, fitness/fatigue, form, weekly time by sport), every activity with all its raw fields, a daily wellness log, and CSV export.
- **Race (HYROX)**: set a race date, division (Doubles or singles), goal time and your equipment. Pace counts the plan back from race day (base, build, race-specific, taper), adds HYROX sessions (stations & strength, compromised runs, simulations at 50/75/100%), swaps in home exercises for missing equipment, and tapers race week. The race plan splits your goal into every run, station and Roxzone, with a race card of clock times, and becomes a lap-button watch workout on race day. Log benchmarks for a finish estimate, then import a simulation's watch laps from Intervals.icu (or type official splits) to see where the time went. Stray and missed lap presses are lined up against the plan, listed, and saved only after you check them.
- **Gym mode**: on a strength day, tap Start gym mode for one set at a time with photos, a rest timer with countdown beeps, and a log of weight and reps. It keeps the screen on and picks up where you left off if the app closes. Hit every rep on every set and it suggests 5 lb (2.5 kg) more next time; fall two or more reps short twice running and it drops a step. History and bests are under Data → Strength.
- **Sync status**: a spinner and status chip whenever Pace is syncing or sending, step-by-step send progress, and cached data so the app opens instantly. After the first visit a service worker (`sw.js`) keeps the app, plan photos and exercise guide on the phone, so it opens with no signal.
- **Backup**: Settings → Backup saves one file (schedule, changes, race plan, benchmarks, results, gym log; never the API key) and restores it on any phone.

Zwift workouts use power targets (% FTP) and are marked Indoor, which Zwift requires. Treadmill workouts are run workouts you start from the Treadmill activity on the watch.

## How the plan works

- With a race date set, the plan counts weeks back from race day: base, threshold work from 15 weeks out, 1 km race-pace repeats from 7 weeks out, recovery weeks every 4th week, about 15% less two weeks out, then a taper (about 40% less in total, half the endurance time) and race week.
- Without a race: 12-week blocks, three building weeks then a recovery week (about 30% less volume). A new block starts at about three quarters of the last peak.
- Endurance time grows about 8% a week and follows what you really did, counting sessions on any day. 60% or more of last week's sessions: grow. 40–60%: hold. Under 40%: step back 15% for each quiet week, then rebuild about 10% a week. After two or more quiet weeks, hard sessions are lighter for a week or two and simulations become long runs.
- Each morning readiness decides today's session: as planned (65+), fewer repeats with longer recoveries (55–64), an easy Zone 2 swap (40–54), or optional recovery (under 40).
- Every run and ride step carries a heart rate zone target, so the watch alerts at step changes and when you leave the zone.

## HYROX on the watch

HYROX steps that end on the lap button use Intervals.icu's `Press lap` steps; runs are distance steps. Start the race workout as an Indoor Run and press lap at the end of each run and station (or at each Roxzone too, if you turn on separate Roxzone laps). Garmin drops pace targets from Intervals.icu workouts, so each step's name carries its target time and the race clock to hit. Pace can't show a live ahead/behind gauge on the watch; a Connect IQ app (Roxzone, ROXTRACK) does that.

Split model sources: HYROX Rotterdam 2026 medians (run, work and Roxzone shares by division) and average Open Men station times across about 490,000 results.

## Exercise photos

Strength exercises, photos and how-to steps come from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), released into the public domain (Unlicense). `lib/exercises.json` is a slimmed copy (home-gym equipment only); photos for the plan's own moves are bundled in `img/ex/`, and others load from the Free Exercise DB repository.

## Develop

- `src/core.js`: plan, readiness, zones and Intervals.icu workout text (pure functions).
- `src/hyrox.js`: HYROX race settings, split model, race-relative phases, HYROX sessions, lap parsing and the finish estimate (pure functions, hooks into core).
- `src/gymcore.js`: sets, targets, lifting history and the next-weight rule (pure functions).
- `src/app.js`: UI and Intervals.icu API calls; `src/race.js` (Race tab) and `src/gym.js` (gym mode) are inlined into it. `src/template.html`: markup and styles.
- `python3 build.py` inlines everything into `index.html`, the file GitHub Pages serves, and writes `sw.js` from `src/sw.js`.
- `node test/core.test.js`, `node test/hyrox.test.js` and `node test/gym.test.js` check the logic; `python3 test/ui_check.py`, `python3 test/ui_race.py` and `python3 test/ui_gym.py` render the app with Playwright (mocked API, demo mode); `python3 test/offline_check.py` opens it with no connection.
