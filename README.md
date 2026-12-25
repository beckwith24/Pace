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
- **Sick or worn out**: tell Pace from the Today tab. *Sick* pauses everything until you tap I'm better, then eases back in (about one lighter day per sick day, 2 to 10). *Head cold* keeps sessions short and easy. *Worn out* lightens 3 days, *recovery week* 7. Race day is never changed. Pace also asks if this morning's resting heart rate and HRV look off (8+ bpm up, or 5+ with HRV down 20%), or if readiness was under 50 on 3 of the last 4 days. It suggests; you decide.
- **Something hurts**: also on the Today tab. *Legs or feet* moves runs and hikes to the bike and keeps strength to the upper body; *upper body or back* pauses lifting and stations and keeps the running. When it's better, running comes back in short, easy steps (20, 30, then 45 minutes). It tells you to see a doctor or physical therapist if the pain is sharp, swollen or not improving in a week.
- **Busy week**: Plan → *Busy week? Pick your days*. Choose the days you can train and Pace keeps the sessions that matter most, moves them onto your days without stacking hard days, and skips the rest. One tap undoes it.
- **Gym days**: on a HYROX day, switch on *At a gym for this one* to get real SkiErg, sled and rower steps instead of home swaps. Times from gym days and gym test times count toward the finish estimate, and the Race tab lists the stations that are still estimates.
- **Missed workouts**: once the day's sync is in, Pace offers the best remaining day for the sessions that matter, on a rest or easy day and never next to a hard one. Missed easy runs are let go. A missed simulation can replace the next long run.
- **Reviews**: each finished workout is scored on time done and effort (heart rate zones, or sets logged for strength). Past weeks get a summary with one thing to work on. Data → Trends shows running fitness as pace at a fixed heart rate.
- **Heart rate zones**: percent of max, resting + max (heart rate reserve), or threshold from the 30-minute test in the Library, which Pace reads from the activity's heart rate stream. Changing them updates Intervals.icu when you confirm. Race-effort steps go out as a narrow percent-of-max range.
- **Race timer**: time a simulation or the race on the phone with one tap per run and station, live ahead/behind, projected finish and undo. Splits save straight to Results.
- **Doubles**: choose who starts and how much each partner does at every station; it shows on the race card and timer. Enter your partner's test times (or let their share link bring them in): the slower 5 km sets the team's running pace, station times blend by who does how much, and Pace suggests who should start and take more of each station. Share the race plan with a link (race, goal, splits, split of work and test times; no health data or keys). The link's contents are checked field by field before use.
- **Finish estimate**: uses the best evidence there is: a recent race or full simulation, a 5 km test, shorter simulations, then easy-run heart rates. Timed home swaps never count as station times. It's logged weekly against your goal.
- **Gym mode**: on a strength day, tap Start gym mode for one set at a time with photos, a rest timer with countdown beeps, and a log of weight and reps. It keeps the screen on and picks up where you left off if the app closes. Hit every rep on every set and it suggests 5 lb (2.5 kg) more next time; fall two or more reps short twice running and it drops a step. History and bests are under Data → Strength.
- **Sync status**: a spinner and status chip whenever Pace is syncing or sending, step-by-step send progress, and cached data so the app opens instantly. After the first visit a service worker (`sw.js`) keeps the app, plan photos and exercise guide on the phone, so it opens with no signal.
- **Check my setup**: Settings → Check my setup tests the real account in one tap: connection, this morning's watch data, zones, the workouts on the calendar, laps and heart rate detail from your latest run, the offline copy and your backup. A short checklist covers what only you can see on the watch. *Copy the report* gives a summary with no health numbers, names or keys.
- **Morning updates** (optional): the watch gets today's adjusted workout even if you don't open Pace. See below.
- **Backup**: Settings → Backup saves one file (schedule, changes, race plan, benchmarks, results, gym log; never the API key) and restores it on any phone.

Zwift workouts use power targets (% FTP) and are marked Indoor, which Zwift requires. Treadmill workouts are run workouts you start from the Treadmill activity on the watch.

## How the plan works

- With a race date set, the plan counts weeks back from race day: base, threshold work from 15 weeks out, 1 km race-pace repeats from 7 weeks out, recovery weeks every 4th week, about 15% less two weeks out, then a taper (about 40% less in total, half the endurance time) and race week.
- Without a race: 12-week blocks, three building weeks then a recovery week (about 30% less volume). A new block starts at about three quarters of the last peak.
- Endurance time grows about 8% a week and follows what you really did, counting sessions on any day. 60% or more of last week's sessions: grow. 40–60%: hold. Under 40%: step back 15% for each quiet week, then rebuild about 10% a week. After two or more quiet weeks, hard sessions are lighter for a week or two and simulations become long runs.
- Each morning readiness decides today's session: as planned (65+), fewer repeats with longer recoveries (55–64), an easy Zone 2 swap (40–54), or optional recovery (under 40).
- Every run and ride step carries a heart rate zone target, so the watch alerts at step changes and when you leave the zone.

## Morning updates

Off unless you turn it on. A scheduled GitHub Action (`.github/workflows/morning.yml`) runs `tools/morning.js` each hour through the morning. Between 3 and 11 am your time it reads your sleep, HRV and resting heart rate from Intervals.icu, rebuilds the next 7 days with the same code as the app, and updates only the workouts that changed.

1. In your copy of this repository: Settings → Secrets and variables → Actions → **New repository secret**, named `INTERVALS_API_KEY`, with your Intervals.icu API key as the value.
2. In Pace: Settings → Morning updates → turn it on. Pace saves the plan (schedule, race date, changes, sick and injury days; never the key, results or gym log) as a note in your own Intervals.icu account, dated January 1, 2020.
3. To try it straight away: the repository's Actions tab → Morning update → Run workflow.

Things to know: the job's log is public on a public repository, so it prints counts only. Anyone who can change the repository could use the secret, so keep the repository yours alone. GitHub pauses scheduled workflows after 60 days without a commit; turn it back on from the Actions tab. The watch still needs Garmin Connect to sync.

## HYROX on the watch

HYROX steps that end on the lap button use Intervals.icu's `Press lap` steps; runs are distance steps. Start the race workout as an Indoor Run and press lap at the end of each run and station (or at each Roxzone too, if you turn on separate Roxzone laps). Garmin drops pace targets from Intervals.icu workouts, so each step's name carries its target time and the race clock to hit. Pace can't show a live ahead/behind gauge on the watch; a Connect IQ app (Roxzone, ROXTRACK) does that.

Split model sources: HYROX Rotterdam 2026 medians (run, work and Roxzone shares by division) and average Open Men station times across about 490,000 results.

## Exercise photos

Strength exercises, photos and how-to steps come from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), released into the public domain (Unlicense). `lib/exercises.json` is a slimmed copy (home-gym equipment only); photos for the plan's own moves are bundled in `img/ex/`, and others load from the Free Exercise DB repository.

## Develop

- `src/core.js`: plan, readiness, zones and Intervals.icu workout text (pure functions).
- `src/hyrox.js`: HYROX race settings, split model, race-relative phases, HYROX sessions, lap parsing and the finish estimate (pure functions, hooks into core).
- `src/gymcore.js`: sets, targets, lifting history and the next-weight rule (pure functions).
- `src/insight.js`: workout and week reviews, fitness trend, max and threshold heart rate. `src/health.js`: illness, tiredness, early warnings, make-up days (pure functions).
- `src/app.js`: UI and Intervals.icu API calls; `src/race.js` (Race tab), `src/gym.js` (gym mode), `src/learn.js` (zones, reviews), `src/care.js` (sick, hurt, missed, busy weeks), `src/timer.js` (race timer, Doubles, gym days) and `src/check.js` (setup check, morning updates) are inlined into it. `tools/morning.js` is the scheduled morning job. `src/template.html`: markup and styles.
- `python3 build.py` inlines everything into `index.html`, the file GitHub Pages serves, and writes `sw.js` from `src/sw.js`.
- `node test/core.test.js`, `node test/hyrox.test.js`, `node test/gym.test.js`, `node test/learn.test.js` and `node test/more.test.js` check the logic and the morning job; `python3 test/ui_check.py`, `python3 test/ui_race.py`, `python3 test/ui_gym.py`, `python3 test/ui_lift.py`, `python3 test/ui_learn.py` and `python3 test/ui_more.py` render the app with Playwright (mocked API, demo mode); `python3 test/offline_check.py` opens it with no connection.
