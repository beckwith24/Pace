"""HYROX Race tab check at iPhone size, demo mode, today pinned to 2026-12-12.

Sets up a Doubles race, walks Overview, Race plan (adjust, race card, rehearsal),
Stations (benchmarks), Results (import demo laps, manual entry, result view),
the Today strip, a simulation day and the editor on a HYROX day.
"""
import functools
import http.server
import json
import pathlib
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "shots" / "race"
OUT.mkdir(parents=True, exist_ok=True)
for f in OUT.glob("*.png"):
    f.unlink()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
FIXED = "const RealDate=Date,fixed=new RealDate(2026,11,12,7,55).getTime();class FakeDate extends RealDate{constructor(...a){super(...(a.length?a:[fixed]))}static now(){return fixed}};window.Date=FakeDate;"
errors, problems = [], []


def shoot(page, name):
    page.wait_for_timeout(300)
    if page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"):
        problems.append(f"horizontal overflow on {name}")
    page.screenshot(path=str(OUT / f"{name}.png"), full_page=True)


def expect(page, text, where):
    if text not in page.inner_text("#view"):
        problems.append(f"{where}: expected '{text}'")


def change(page, sel, value):
    page.fill(sel, value)
    page.locator(sel).dispatch_event("change")
    page.wait_for_timeout(120)


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
    page.route("https://raw.githubusercontent.com/**", lambda r: r.abort())
    page.add_init_script(FIXED)
    page.goto(URL)
    page.wait_for_timeout(600)

    # setup
    page.click("nav [data-view=race]"); page.wait_for_timeout(200)
    shoot(page, "01_setup_empty")
    change(page, "[data-hx=event]", "HYROX Chicago")
    change(page, "[data-hx=date]", "2027-05-16")
    page.select_option("[data-hx=division]", "doubles-men"); page.wait_for_timeout(120)
    change(page, "[data-hx=partner]", "Jake")
    change(page, "[data-hx=goal]", "1:20:00")
    shoot(page, "02_setup_filled")
    page.click("[data-action=race-start]"); page.wait_for_timeout(400)

    # overview
    expect(page, "155", "overview countdown")
    expect(page, "1:20:00", "overview goal")
    expect(page, "Base", "overview phase")
    shoot(page, "03_overview")

    # race plan
    page.click("[data-action=race-tab][data-tab=plan]")
    expect(page, "1:20:00", "plan total")
    shoot(page, "04_plan")
    page.click("[data-action=goal-step][data-d='60']")
    if page.input_value(".goal-input") != "1:21:00":
        problems.append("goal stepper did not move to 1:21:00: " + page.input_value(".goal-input"))
    page.click("[data-action=goal-step][data-d='-60']")
    page.click("[data-action=plan-edit]")
    page.click("[data-action=seg-adj][data-k=st][data-i='7'][data-d='5']")
    page.click("[data-action=seg-adj][data-k=st][data-i='7'][data-d='5']")
    if page.input_value(".goal-input") != "1:20:10":
        problems.append("adjusting a split should move the total to 1:20:10, got " + page.input_value(".goal-input"))
    shoot(page, "05_plan_adjust")
    change(page, ".goal-input", "1:20:00")
    page.click("[data-action=plan-edit]")
    page.click("[data-action=race-card]")
    shoot(page, "06_race_card")
    expect(page, "1:20:00", "race card ends on goal")
    page.click("[data-action=race-card-close]")
    page.click("[data-action=practice-date] >> nth=7")
    page.click("[data-action=practice]"); page.wait_for_timeout(300)
    expect(page, "Race rehearsal", "rehearsal day")
    expect(page, "Press lap", "rehearsal steps")
    shoot(page, "07_rehearsal_day")
    page.click("[data-action=back]")

    # stations + benchmarks
    page.click("nav [data-view=race]"); page.wait_for_timeout(200)
    page.click("[data-action=race-tab][data-tab=stations]")
    shoot(page, "08_stations")
    page.fill("[data-bench='5k']", "24:00")
    page.click("[data-action=bench-save][data-key='5k']")
    page.fill("[data-bench=wb]", "7:00")
    page.click("[data-action=bench-save][data-key=wb]")
    page.click("[data-action=race-tab][data-tab=overview]")
    expect(page, "1:16:", "estimate from benchmarks")
    shoot(page, "09_overview_estimate")

    # results: import the demo simulation
    page.click("[data-action=race-tab][data-tab=results]")
    shoot(page, "10_results_empty")
    page.click("[data-action=res-add][data-mode=import]")
    page.click("[data-action=res-import][data-id=demohx]"); page.wait_for_timeout(300)
    shoot(page, "11_import_found")
    expect(page, "FOUND 18 LAPS", "import lap count")
    page.click("[data-action=res-save-pending]"); page.wait_for_timeout(300)
    shoot(page, "12_result")
    expect(page, "WHERE THE TIME WENT", "result analysis")
    page.click("[data-action=res-close]")

    # manual result
    page.click("[data-action=res-add][data-mode=manual]")
    runs = ["5:20", "5:35", "5:40", "5:45", "5:40", "5:42", "5:45", "5:50"]
    st = ["3:30", "2:20", "3:50", "4:20", "3:40", "1:40", "4:10", "6:00"]
    page.select_option("[data-res=kind]", "race"); page.wait_for_timeout(150)
    for i in range(8):
        change(page, f"[data-res=runs][data-i='{i}']", runs[i])
        change(page, f"[data-res=st][data-i='{i}']", st[i])
    change(page, "[data-res=roxTotal]", "6:30")
    change(page, "[data-res=name]", "Practice race")
    shoot(page, "13_manual")
    page.click("[data-action=res-save-manual]"); page.wait_for_timeout(300)
    shoot(page, "14_manual_result")
    expect(page, "Roxzone", "manual result has Roxzone row")
    page.click("[data-action=res-close]")
    shoot(page, "15_results_list")

    # today strip + a HYROX day + editor
    page.click("nav [data-view=today]"); page.wait_for_timeout(200)
    if not page.locator(".race-strip").count():
        problems.append("Today has no race strip")
    shoot(page, "16_today")
    page.click("nav [data-view=plan]"); page.wait_for_timeout(200)
    shoot(page, "17_plan_week")
    page.click("nav [data-view=race]"); page.wait_for_timeout(200)
    page.click("[data-action=race-tab][data-tab=overview]")
    page.locator(".list [data-action=open]", has_text="simulation").first.click(); page.wait_for_timeout(300)
    expect(page, "simulation", "first key day is a simulation")
    shoot(page, "18_sim_day")
    page.click("[data-action=edit]"); page.wait_for_timeout(300)
    if not page.locator("[data-ef=dist]").count():
        problems.append("editor has no distance input for run steps")
    shoot(page, "19_editor")
    page.click("[data-action=ed-cancel]")

    # settings row and race settings
    page.click("nav [data-view=settings]"); page.wait_for_timeout(200)
    expect(page, "HYROX Chicago", "settings row")
    page.click("[data-action=race-open-setup]"); page.wait_for_timeout(200)
    shoot(page, "20_race_settings")
    # ---------------- connected: mocked Intervals.icu ----------------
    sent, asked = [], []
    laps = [{"elapsed_time": x} for x in [600, 262, 101, 268, 88, 272, 140, 275, 150, 270, 113, 273, 50, 284, 152, 288, 215, 300]]

    def respond(route):
        req = route.request
        url, m = req.url, req.method
        asked.append(url)
        body = None
        if "/activity/hx1/intervals" in url:
            return route.fulfill(status=404, body="not here")
        if "/activity/hx1" in url and "intervals=true" in url:
            body = {"id": "hx1", "icu_intervals": laps}
        elif "/wellness" in url:
            body = [{"id": "2026-12-%02d" % d, "hrv": 52, "restingHR": 54, "sleepSecs": 27000, "ctl": 30, "atl": 31} for d in range(1, 13)]
        elif "/activities" in url:
            body = [{"id": "hx1", "start_date_local": "2026-12-10T07:00:00", "type": "Run", "name": "HYROX sim 75%", "moving_time": 3800, "distance": 7000, "icu_training_load": 95}]
        elif "/events/bulk" in url and m == "POST":
            evs = json.loads(req.post_data); sent.append(evs); body = [dict(e, id=100 + i) for i, e in enumerate(evs)]
        elif "/events" in url:
            body = []
        elif "/sport-settings" in url:
            body = [{"id": 2, "types": ["Run"], "max_hr": 184, "hr_zones": [110, 129, 147, 166, 184]}]
        elif url.rstrip("/").endswith("/athlete/0"):
            body = {"name": "Test Athlete", "id": "i0"}
        else:
            return route.fulfill(status=404, body="unknown " + url)
        route.fulfill(status=200, body=json.dumps(body), headers={"content-type": "application/json", "access-control-allow-origin": "*"})

    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append("live: " + str(e)))
    page.on("dialog", lambda d: d.accept())
    page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
    page.route("https://raw.githubusercontent.com/**", lambda r: r.abort())
    page.route("https://intervals.icu/**", respond)
    seed = {"apiKey": "abc123", "planStart": "2026-12-07", "autoSend": True,
            "schedule": {"mon": "hxStations", "tue": "qualityRun", "wed": "zwiftEasy", "thu": "hxCompromised", "fri": "rest", "sat": "hxLong", "sun": "easyRun"},
            "hyrox": {"on": True, "date": "2027-05-16", "event": "HYROX Chicago", "division": "doubles-men", "goal": 4800, "equip": {"kb": True, "wb": True, "bike": True}}}
    page.add_init_script(FIXED + "if(!sessionStorage.getItem('seeded')){localStorage.setItem('pace.v1',JSON.stringify(" + json.dumps(seed) + "));sessionStorage.setItem('seeded','1')}")
    page.goto(URL)
    page.wait_for_timeout(1500)
    descs = [e.get("description", "") for batch in sent for e in batch]
    if not sent:
        problems.append("auto-send did not send the week")
    elif not any("Press lap" in d for d in descs):
        problems.append("no Press lap step in the sent week: " + str([d[:60] for d in descs]))
    elif not any("km Z3-Z4 HR" in d for d in descs):
        problems.append("no distance run step in the sent week")
    print("sent", len(descs), "events; compromised run text:\n" + next((d for d in descs if "Press lap" in d), ""))
    page.click("nav [data-view=race]"); page.wait_for_timeout(200)
    page.click("[data-action=race-tab][data-tab=results]")
    page.click("[data-action=res-add][data-mode=import]")
    page.click("[data-action=res-import][data-id=hx1]"); page.wait_for_timeout(600)
    if not any("/activity/hx1/intervals" in u for u in asked) or not any("intervals=true" in u for u in asked):
        problems.append("import did not try both lap endpoints")
    expect(page, "FOUND 18 LAPS", "live import")
    if page.input_value("[data-res=pct]") != "75":
        problems.append("75% not read from the activity name")
    page.click("[data-action=res-save-pending]"); page.wait_for_timeout(300)
    expect(page, "75% simulation", "live result")
    shoot(page, "21_live_result")
    b.close()

srv.shutdown()
print("errors:", errors or "none")
print("problems:", problems or "none")
