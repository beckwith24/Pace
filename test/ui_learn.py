"""Pace 3.0 at iPhone size against a mocked Intervals.icu: missed-workout fit, zones, sick and
back again, reviews, fitness trend, Doubles planner, partner link, race timer, threshold test."""
import functools
import http.server
import json
import pathlib
import subprocess
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "shots" / "learn"
OUT.mkdir(parents=True, exist_ok=True)
for f in OUT.glob("*.png"):
    f.unlink()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
errors, problems = [], []


def check(ok, msg):
    if not ok:
        problems.append(msg)


class App:
    def __init__(self, browser, today, skip="", mode=""):
        fx = json.loads(subprocess.check_output(["node", str(ROOT / "test/fixture.js"), today, skip, mode]))
        self.acts, self.sport = fx["activities"], [{"id": 2, "types": ["Run"], "max_hr": 184, "hr_zones": [110, 129, 147, 166, 184]}]
        self.sent, self.puts, self.events, self.asked = [], [], [], []
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, service_workers="block")
        ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE.rstrip("/"))
        self.page = page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        page.route("https://**", lambda r: r.abort())
        page.route("https://intervals.icu/**", self.api)
        self.wellness = fx["wellness"]
        page.clock.install(time=today + "T07:30:00")
        page.add_init_script("if(!sessionStorage.getItem('s')){localStorage.setItem('pace.v1'," + json.dumps(json.dumps(fx["settings"])) + ");sessionStorage.setItem('s','1')}")
        page.goto(BASE + "index.html"); self.run(1500)

    def api(self, route):
        q, u = route.request, route.request.url
        self.asked.append(u)
        body = []
        if "/streams" in u:
            hr = [125 if i < 720 else min(168, 140 + (i - 720) // 20) if i < 2520 else 120 for i in range(3000)]
            body = [{"type": "time", "data": list(range(3000))}, {"type": "heartrate", "data": hr}]
        elif "/wellness" in u: body = self.wellness
        elif "/activities" in u: body = self.acts
        elif "/sport-settings" in u:
            if q.method == "PUT":
                b = json.loads(q.post_data); self.puts.append(b); self.sport[0].update(b); body = self.sport[0]
            else: body = self.sport
        elif "/events/bulk" in u and q.method == "POST":
            evs = json.loads(q.post_data); self.sent.append(evs); keep = {e["external_id"] for e in evs}
            self.events = [e for e in self.events if e["external_id"] not in keep] + [dict(e, id=900 + i) for i, e in enumerate(evs)]; body = evs
        elif "/events" in u and q.method in ("DELETE", "PUT"):
            if q.method == "PUT":
                ids = {x.get("id") for x in json.loads(q.post_data or "[]")} | {x.get("external_id") for x in json.loads(q.post_data or "[]")}
                self.events = [e for e in self.events if e["id"] not in ids and e["external_id"] not in ids]
            else: self.events = [e for e in self.events if str(e["id"]) not in u]
            body = {}
        elif "/events" in u: body = self.events
        elif u.rstrip("/").endswith("/athlete/0"): body = {"name": "Test", "id": "i0"}
        route.fulfill(status=200, body=json.dumps(body), headers={"content-type": "application/json", "access-control-allow-origin": "*"})

    def run(self, ms=400):
        self.page.clock.run_for(ms); self.page.wait_for_timeout(150); self.page.clock.run_for(100)

    def click(self, sel, ms=400): self.page.click(sel); self.run(ms)
    def txt(self): return self.page.inner_text("#view")
    def store(self): return self.page.evaluate("JSON.parse(localStorage.getItem('pace.v1'))")

    def shoot(self, name, full=True):
        self.run(200)
        check(not self.page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"), "horizontal overflow on " + name)
        self.page.screenshot(path=str(OUT / f"{name}.png"), full_page=full)


with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- Friday, Thursday's compromised run missed ----
    a = App(b, "2027-02-12", "2027-02-11")
    check("You missed Thursday" in a.txt() and "Friday, a rest day" in a.txt(), "no make-up suggestion")
    a.shoot("01_missed")
    a.click(".makeup [data-action=move-to]", 1500)
    ov = a.store()["overrides"]
    check(ov.get("2027-02-12", {}).get("moved") and ov.get("2027-02-11", {}).get("movedTo") == "2027-02-12", f"make-up did not move: {ov}")
    check(any(e["external_id"] == "pace-2027-02-12" for e in a.sent[-1]), "make-up was not sent to the watch")
    # ---- zones ----
    check("may be capped too low" in a.txt() and "145" in a.txt(), "no zone suggestion")
    a.shoot("02_zones_nudge")
    a.click("[data-action=zones-hrr]", 2500)
    check(a.puts and a.puts[-1]["hr_zones"] == [132, 145, 158, 171, 184], f"zones sent: {a.puts}")
    descs = "\n".join(e.get("description", "") for e in a.sent[-1])
    check("83-93% HR" in descs, "race effort should be a narrow range: " + descs[:300])
    check("New max heart rate: 187" in a.txt(), "observed max not offered")
    a.click("[data-action=nudge-later]")
    a.click("nav [data-view=settings]"); a.click("[data-action=go-sub][data-sub=zones]"); a.shoot("03_zones_page")
    check("Intervals.icu matches" in a.txt(), "zones page should show a match")
    # ---- reviews and trend ----
    a.click("nav [data-view=plan]"); a.click("[data-action=week][data-d='-1']")
    check("HOW THE WEEK WENT" in a.txt() and "Work on next" in a.txt(), "no week review"); a.shoot("04_week_review")
    a.click(".li[data-date='2027-02-07']"); check("HOW IT WENT" in a.txt() and "over the 145" in a.txt(), "hot easy run not flagged"); a.shoot("05_day_review")
    a.click("nav [data-view=data]"); a.click("[data-action=data-tab][data-tab=trends]"); check("Running fitness" in a.txt() and "faster" in a.txt(), "no fitness trend"); a.shoot("06_trends")
    # ---- sick ----
    a.click("nav [data-view=today]"); a.click("[data-action=health-open]"); a.click("[data-action=health-since][data-n='1']"); a.shoot("07_sheet", False)
    a.click("#sheet [data-k=sick]", 2000)
    check("Training paused: sick, day 2" in a.txt() and "Rest until you're better" in a.txt() and "go as planned" not in a.txt(), "sick banner missing"); a.shoot("08_sick_today")
    check(not [e for e in a.events if e["start_date_local"][:10] >= "2027-02-12"], f"workouts still on the calendar while sick: {[e['external_id'] for e in a.events]}")
    a.click("nav [data-view=plan]"); a.shoot("09_sick_plan")
    # three days later, better
    a.page.clock.set_system_time("2027-02-15T07:30:00"); a.wellness.append(dict(a.wellness[-1], id="2027-02-15")); a.page.reload(); a.run(1500)
    check("day 5" in a.txt(), "sick day count")
    a.click("[data-action=health-better]", 2000)
    check("Easing back in: day 1 of 4" in a.txt(), "no easing-in banner: " + a.txt()[:200]); a.shoot("10_easing_today")
    a.click("nav [data-view=plan]"); a.shoot("11_easing_plan")
    sent = {e["external_id"][5:]: e for e in a.sent[-1]}
    check("Easy run" in sent.get("2027-02-16", {}).get("name", ""), f"Tuesday should be easy: {[(k, v['name']) for k, v in sent.items()]}")
    # a day changed by hand stays
    a.click(".li[data-date='2027-02-16']"); a.click("[data-action=change]"); a.click("#sheet [data-action=ch-library]"); a.page.locator("[data-action=open-tpl]").first.click(); a.run(); a.click("[data-action=tpl-use]", 1500)
    check(a.store()["healthSkip"].get("2027-02-16"), "own change should override easing")
    # ---- race tab ----
    a.click("nav [data-view=race]"); a.click("[data-action=race-tab][data-tab=overview]"); check("ESTIMATED FINISH TODAY" in a.txt() and "easy runs" in a.txt() and "Likely between" in a.txt(), "estimate from easy runs missing"); a.shoot("12_race_overview")
    a.click("[data-action=race-tab][data-tab=stations]"); a.click("[data-action=pair-open][data-k=wb]"); a.click("[data-action=pair-first][data-w=me]")
    a.page.select_option("[data-pair=wb][data-w=me]", "20"); a.run(); a.page.select_option("[data-pair=wb][data-w=them]", "10"); a.run()
    check("You 20, Jake 10, repeat" in a.txt() and "70%" in a.txt(), "wall ball split"); a.page.screenshot(path=str(OUT / "13_pairs.png"), clip={"x": 0, "y": 0, "width": 390, "height": 1500}, full_page=True)
    a.click("[data-action=share-plan]"); url = a.page.evaluate("navigator.clipboard.readText()"); check("#race=" in url and "abc123" not in url, "share link: " + url[:80])
    a.click("[data-action=race-tab][data-tab=plan]"); a.click("[data-action=race-card]"); check("You 20, Jake 10" in a.txt(), "race card has no split cues"); a.shoot("14_race_card"); a.click("[data-action=race-card-close]")
    # ---- race timer ----
    a.click("[data-action=race-tab][data-tab=results]"); a.click("[data-action=tm-new]"); a.shoot("15_timer_setup")
    a.click("[data-action=tm-start]"); a.page.clock.run_for(150000); a.click("[data-action=tm-done]")
    check("ahead" in a.txt(), "should be ahead: " + a.txt()[:200]); a.shoot("16_timer")
    n = len(a.store()["timer"]["marks"]); a.click("[data-action=tm-undo]"); check(len(a.store()["timer"]["marks"]) == n - 1, "undo"); a.click("[data-action=tm-done]")
    a.page.evaluate("document.querySelector('[data-action=tm-done]').click()"); check(len(a.store()["timer"]["marks"]) == 1, "a double tap counted twice")
    # leave and come back mid-way
    a.click("[data-action=tm-exit]"); a.click("nav [data-view=today]"); check("is running" in a.txt(), "no running strip"); a.page.reload(); a.run(1500); a.click("[data-action=tm-open]")
    for i in range(15):
        a.page.clock.run_for(170000 if i % 2 else 110000); a.click("[data-action=tm-done]", 100)
    check("Saved. Total" in a.page.inner_text("body") and "Runs" in a.txt(), "timer result missing"); r = a.store()["hyrox"]["results"][-1]
    check(len(r["runs"]) == 8 and r["swaps"] == [0, 1, 2, 4] and r["source"] == "phone", f"timer result {r}"); a.shoot("17_timer_result")
    check("Home swaps are left out" in a.txt(), "swaps should be marked"); a.click("[data-action=res-close]"); a.click("[data-action=race-tab][data-tab=overview]")
    check("last 50% simulation" in a.txt(), "estimate should now use the simulation")
    # ---- threshold from an activity ----
    a.click("nav [data-view=data]"); a.click("[data-action=data-tab][data-tab=activities]"); a.page.locator("[data-action=open-act]", has_text="Long run").first.click(); a.run(); a.click("[data-action=lthr-read]", 1200)
    check("168 bpm" in a.txt(), "threshold not read"); a.shoot("18_threshold"); a.click("[data-action=lthr-use]", 2500); check(a.puts[-1].get("lthr") == 168 and a.puts[-1]["hr_zones"][1] == 151, f"lthr zones {a.puts[-1]}")

    # ---- partner opens the link ----
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, service_workers="block"); g = ctx.new_page(); g.on("pageerror", lambda e: errors.append("partner: " + str(e))); g.on("dialog", lambda d: d.accept()); g.route("https://**", lambda r: r.abort())
    g.goto(url); g.wait_for_timeout(400); t = g.inner_text("#view"); check("Luke's race plan" in t and "1:20:00" in t, "invite: " + t[:200]); g.screenshot(path=str(OUT / "19_invite.png"))
    g.click("[data-action=invite-use]"); g.wait_for_timeout(300); check(g.input_value("[data-hx=event]") == "HYROX Chicago" and g.input_value("[data-hx=partner]") == "Luke", "invite not applied"); g.screenshot(path=str(OUT / "20_invite_setup.png"), full_page=True)
    g.goto(BASE + "index.html#race=" + "A" * 60); g.wait_for_timeout(300); check("Demo" in g.inner_text("#view") or "Today" in g.inner_text("#view"), "a broken link should just open Pace")

    # ---- the watch looks off ----
    s = App(b, "2027-02-10", "", "sick"); check("Are you coming down with something?" in s.txt(), "no early warning: " + s.txt()[:200]); s.shoot("21_warning")
    s.click("[data-action=nudge-later]"); check("coming down" not in s.txt(), "I'm fine should hide it")
    s.click("[data-action=health-open]"); s.click("#sheet [data-k=worn]", 1500); check("Lighter days: 1 of 3" in s.txt(), "worn out"); s.click("[data-action=health-undo]", 1200); check("Lighter days" not in s.txt(), "undo")
    b.close()
srv.shutdown()
print("errors:", errors or "none")
print("problems:", problems or "none")
