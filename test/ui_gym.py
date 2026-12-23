"""Gym mode at iPhone size: a full strength workout, rest timer, resume after closing, history and next weights."""
import functools
import http.server
import json
import pathlib
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "shots" / "gym"
OUT.mkdir(parents=True, exist_ok=True)
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
errors, problems = [], []


def check(ok, msg):
    if not ok:
        problems.append(msg)


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, service_workers="block")
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.route("https://**", lambda r: r.abort())
    page.clock.install(time="2026-12-14T07:00:00")  # a Monday: HYROX strength & stations
    seed = {"planStart": "2026-12-07", "schedule": {"mon": "hxStations", "tue": "qualityRun", "wed": "zwiftEasy", "thu": "hxCompromised", "fri": "rest", "sat": "hxLong", "sun": "easyRun"},
            "hyrox": {"on": True, "date": "2027-05-16", "division": "doubles-men", "goal": 4800, "equip": {"kb": True, "wb": True, "bike": True}}}
    page.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('pace.v1'," + json.dumps(json.dumps(seed)) + ");sessionStorage.setItem('seeded','1')}")
    store = lambda: page.evaluate("JSON.parse(localStorage.getItem('pace.v1')).gym")
    txt = lambda: page.inner_text("#view")

    def shoot(name, full=False):
        page.clock.run_for(300)
        check(not page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"), "horizontal overflow on " + name)
        page.screenshot(path=str(OUT / f"{name}.png"), full_page=full)

    page.goto(URL); page.clock.run_for(800)
    shoot("01_today", True)
    page.click("[data-action=gym-start]"); page.clock.run_for(400)
    check(page.evaluate("getComputedStyle(document.querySelector('nav')).display") == "none", "tab bar should hide in gym mode")
    shoot("02_first_set")
    check("Goblet squat" in txt() and "Set 1 of" in txt(), "first set not shown")
    L = store()["live"]
    sets = sum(i["sets"] for i in L["items"])
    # weight typed in, then sets
    page.fill("[data-gym=w]", "35"); page.click("[data-action=gym-done]"); page.clock.run_for(300)
    check("REST" in txt() and "Set 2 of" in txt(), "rest did not start after a set")
    check(page.input_value("[data-gym=w]") == "35", "next set should start from the last weight")
    shoot("03_rest", True)
    before = page.inner_text("#gym-count")
    page.clock.run_for(10000)
    after = page.inner_text("#gym-count")
    check(before != after, f"timer stuck at {before}")
    page.click("[data-action=gym-more]"); page.clock.run_for(100)
    page.clock.run_for(95000)
    check("REST" not in txt(), "rest should end by itself")
    # steppers
    page.click("[data-action=gym-step][data-k=w][data-d='5']"); check(page.input_value("[data-gym=w]") == "40", "plus should add 5 lb")
    page.click("[data-action=gym-step][data-k=w][data-d='-5']")
    page.fill("[data-gym=w]", "37.5"); page.click("[data-action=gym-step][data-k=w][data-d='5']"); check(page.input_value("[data-gym=w]") == "40", "odd weights snap up, got " + page.input_value("[data-gym=w]"))
    page.fill("[data-gym=w]", "35")
    page.click("[data-action=gym-done]"); page.clock.run_for(200)
    # close the app mid-workout and come back
    page.reload(); page.clock.run_for(800)
    check("Workout in progress" in txt(), "no resume card after reopening")
    shoot("04_resume")
    page.click("[data-action=gym-resume]"); page.clock.run_for(300)
    check("2 of 17 sets" in txt() and "Romanian deadlift" in txt(), "resume lost its place: " + txt()[:300].replace("\n", " | "))
    n = 2
    while n < sets:
        if page.locator("[data-action=gym-skip]").count(): page.click("[data-action=gym-skip]")
        if page.locator("[data-gym=w]").count() and not page.input_value("[data-gym=w]"): page.fill("[data-gym=w]", "30")
        if n == 4: shoot("05_mid", True)
        page.clock.run_for(20000); page.click("[data-action=gym-done]"); page.clock.run_for(100); n += 1
    check("Workout saved" in txt(), "summary missing after the last set")
    check("GO UP NEXT TIME" in txt(), "no next weights in the summary")
    shoot("06_summary", True)
    g = store(); check(g["live"] is None and len(g["log"]) == 1 and sum(len(e["sets"]) for e in g["log"][0]["ex"]) == sets, "log is wrong")
    page.click("[data-action=gym-close]"); page.clock.run_for(200)
    check("Done" in txt() and not page.locator("[data-action=gym-start]").count(), "Today should show the session as done")
    # next Monday: suggestions
    page.clock.set_system_time("2026-12-28T07:00:00"); page.reload(); page.clock.run_for(800)
    page.click(".workout .sess"); page.clock.run_for(300)
    check("Last time" in txt() and "Try 40 lb" in txt(), "day view should show last time and the next weight")
    shoot("07_day_next_time", True)
    page.click("[data-action=gym-start]"); page.clock.run_for(300)
    check(page.input_value("[data-gym=w]") == "40", "gym mode should start at the suggested 40 lb, got " + page.input_value("[data-gym=w]"))
    shoot("08_suggested")
    for _ in range(3):
        if page.locator("[data-action=gym-skip]").count(): page.click("[data-action=gym-skip]")
        page.click("[data-action=gym-done]"); page.clock.run_for(100)
    # fix a logged set, then finish early
    page.click("[data-gym-list] summary"); page.click("[data-gym-list] [data-action=gym-goto][data-i='0']"); page.clock.run_for(100)
    page.click("[data-action=gym-goto][data-i='0'][data-r='1'] >> nth=0"); page.fill("[data-gym=r]", "8"); page.click("[data-action=gym-done]"); page.clock.run_for(100)
    check(store()["live"]["items"][0]["done"][1]["r"] == 8, "editing a set failed")
    page.click("[data-action=gym-exit]"); page.clock.run_for(200); page.click(".live-gym [data-action=gym-finish]"); page.clock.run_for(300)
    check("NEW BESTS" in txt() and "40 lb" in txt(), "new best missing")
    page.click("[data-action=gym-close]")
    # history
    page.click("nav [data-view=data]"); page.click("[data-action=data-tab][data-tab=strength]"); page.clock.run_for(200)
    check("best" in txt() and "40 lb" in txt(), "strength history missing")
    shoot("09_history", True)
    page.click("[data-action=gym-move][data-key=Goblet_Squat]"); page.clock.run_for(200)
    check("Heaviest set" in txt(), "progress chart missing")
    shoot("10_progress", True)
    page.click("[data-action=gym-move]"); page.click("[data-action=gym-delete] >> nth=0"); page.clock.run_for(200)
    check(len(store()["log"]) == 1, "delete failed")
    b.close()
srv.shutdown()
print("errors:", errors or "none")
print("problems:", problems or "none")
