"""Pace 3.1 at iPhone size against a mocked Intervals.icu: an injury and the way back, a busy
week, a gym day, partner times and suggested splits, morning updates, and the setup check."""
import base64
import functools
import http.server
import json
import pathlib
import re
import subprocess
import threading
import urllib.parse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "shots" / "more"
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
    def __init__(self, browser, today, skip="", patch=None, hash=""):
        fx = json.loads(subprocess.check_output(["node", str(ROOT / "test/fixture.js"), today, skip, ""]))
        fx["settings"].update(patch or {})
        self.acts, self.sport = fx["activities"], [{"id": 2, "types": ["Run"], "max_hr": 184, "hr_zones": [110, 129, 147, 166, 184]}]
        self.sent, self.notes, self.events, self.asked, self.fail, self.mangle = [], [], [], [], "", False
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
        page.goto(BASE + "index.html" + hash); self.run(1500)

    def api(self, route):
        q, u = route.request, route.request.url
        self.asked.append(q.method + " " + u)
        if self.fail and re.search(self.fail, u):
            route.fulfill(status=500, body="{}", headers={"access-control-allow-origin": "*"}); return
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(u).query)
        body = []
        if "/streams" in u:
            body = [{"type": "time", "data": list(range(3000))}, {"type": "heartrate", "data": [130 + i % 20 for i in range(3000)]}]
        elif "/activity/" in u and "/intervals" in u:
            body = {"icu_intervals": [{"elapsed_time": 300 + i, "type": "WORK"} for i in range(9)]}
        elif "/wellness" in u: body = self.wellness
        elif "/activities" in u: body = self.acts
        elif "/sport-settings" in u: body = self.sport
        elif "/events/bulk" in u and q.method == "POST":
            evs = json.loads(q.post_data); keep = {e["external_id"] for e in evs}
            if self.mangle: evs = [dict(e, description=e.get("description", "") + "\n\nStored by the server") for e in evs]
            (self.notes if evs and evs[0].get("category") == "NOTE" else self.sent).append(evs)
            self.events = [e for e in self.events if e["external_id"] not in keep] + [dict(e, id=900 + len(self.events) + i) for i, e in enumerate(evs)]; body = evs
        elif "/events/" in u and q.method == "DELETE":
            self.events = [e for e in self.events if not u.endswith("/" + str(e["id"]))]; body = {}
        elif "/events" in u:
            lo, hi, cat = qs.get("oldest", [""])[0], qs.get("newest", ["9999"])[0], qs.get("category", [""])[0]
            body = [e for e in self.events if lo <= e["start_date_local"][:10] <= hi and (not cat or e.get("category", "WORKOUT") == cat)]
        elif u.rstrip("/").endswith("/athlete/0"): body = {"name": "Test", "id": "i0"}
        route.fulfill(status=200, body=json.dumps(body), headers={"content-type": "application/json", "access-control-allow-origin": "*"})

    def run(self, ms=400):
        self.page.clock.run_for(ms); self.page.wait_for_timeout(150); self.page.clock.run_for(100)

    def click(self, sel, ms=400): self.page.click(sel); self.run(ms)
    def txt(self): return self.page.inner_text("#view")
    def sheet(self): return self.page.inner_text("#sheet")
    def store(self): return self.page.evaluate("JSON.parse(localStorage.getItem('pace.v1'))")
    def last(self): return {e["external_id"][5:]: e for e in self.sent[-1]} if self.sent else {}
    def cal(self): return {e["external_id"][5:]: e for e in self.events if re.match(r"pace-\d{4}", e["external_id"])}

    def shoot(self, name, full=True):
        self.run(200)
        check(not self.page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"), "horizontal overflow on " + name)
        self.page.screenshot(path=str(OUT / f"{name}.png"), full_page=full)


with sync_playwright() as p:
    b = p.chromium.launch()

    # ================= 1. Something hurts: legs =================
    a = App(b, "2027-02-08")  # Monday
    check("Sick, hurt or worn out?" in a.txt(), "check-in link should mention hurt")
    a.click("[data-action=health-open]"); check("SOMETHING HURTS" in a.sheet() and "Legs or feet" in a.sheet() and "Upper body or back" in a.sheet(), "injury options missing"); a.shoot("01_sheet", False)
    a.click("#sheet [data-k=hurt][data-part=legs]", 2500)
    t = a.txt()
    check("Protecting your legs: day 1" in t and "doctor or physical therapist" in t, "legs banner missing: " + t[:300]); a.shoot("02_legs_today")
    cal = a.cal()
    check(cal and not [k for k, e in cal.items() if e["type"] == "Run"], f"runs still on the calendar: {[(k, e['type'], e['name']) for k, e in cal.items()]}")
    check(cal.get("2027-02-09", {}).get("type") in ("VirtualRide", "Ride") and "Bike intervals" in cal["2027-02-09"]["name"], f"Tuesday's threshold run should be bike intervals: {cal.get('2027-02-09', {}).get('name')}")
    check("Upper body" in cal.get("2027-02-08", {}).get("name", ""), f"Monday should be upper body: {cal.get('2027-02-08', {}).get('name')}")
    a.click("nav [data-view=plan]"); check("Adjusted" in a.txt(), "no pill on plan days"); a.shoot("03_legs_plan")
    # eight days on, it's better: a staged way back
    a.page.clock.set_system_time("2027-02-16T07:30:00"); a.wellness.append(dict(a.wellness[-1], id="2027-02-16")); a.page.reload(); a.run(1500)
    check("day 9" in a.txt(), "day count while hurt: " + a.txt()[:200])
    a.click("[data-action=health-better]", 2500)
    t = a.txt(); check(re.search(r"Back to running: day 1 of \d+", t) and "Stop if the pain comes back" in t, "no way-back banner: " + t[:300]); a.shoot("04_back_today")
    cal = a.cal(); runs = [e for e in cal.values() if e["type"] == "Run"]
    check(runs and all("Easy" in e["name"] or "easy" in e["description"] for e in runs[:2]), f"first runs back should be easy: {[(k, e['name']) for k, e in cal.items()]}")
    a.click("nav [data-view=plan]"); check("Easing in" in a.txt(), "no ease-back pill"); a.shoot("05_back_plan")
    a.click("nav [data-view=today]"); a.click("[data-action=health-relapse]", 2500); check("Protecting your legs" in a.txt(), "'It still hurts' should go back to protecting")
    a.page.close()

    # ================= 2. Something hurts: upper body =================
    a = App(b, "2027-02-08")
    a.click("[data-action=health-open]"); a.click("#sheet [data-k=hurt][data-part=upper]", 2500)
    check("Protecting your upper body" in a.txt() and "Running continues" in a.txt(), "upper banner missing")
    cal = a.cal()
    check("2027-02-08" not in cal and not [e for e in cal.values() if e["type"] == "WeightTraining"], f"lifting should be off: {[(k, e['name']) for k, e in cal.items()]}")
    check(cal.get("2027-02-09", {}).get("type") == "Run" and "threshold" in cal["2027-02-09"]["name"], "the threshold run should stay")
    thu = cal.get("2027-02-11", {}); check(thu.get("type") == "Run" and "Wall ball" not in thu.get("description", "") and "race effort" in thu.get("name", ""), f"Thursday should keep only its runs: {thu.get('name')} / {thu.get('description', '')[:200]}")
    a.shoot("06_upper_today")
    a.click("[data-action=health-undo]", 2500) if a.page.locator("[data-action=health-undo]").count() else a.click("[data-action=health-better]", 2500)
    a.page.close()

    # ================= 3. Busy week =================
    a = App(b, "2027-02-08")
    a.click("nav [data-view=plan]"); check("Busy week? Pick your days" in a.txt(), "no busy-week button")
    a.click("[data-action=busy-open]"); check("Which days can you train?" in a.sheet(), "busy sheet did not open")
    check(a.page.locator("#sheet [data-action=busy-apply]").is_disabled(), "nothing changed yet, so the button should be off")
    check(a.page.locator("#sheet [data-action=busy-day][data-date='2027-02-12']").get_attribute("aria-pressed") == "false", "a rest day should start unselected")
    for d in ("2027-02-08", "2027-02-10", "2027-02-11", "2027-02-14", "2027-02-12"):  # leaves Tue and Sat, adds Friday
        a.click(f"#sheet [data-action=busy-day][data-date='{d}']")
    s = a.sheet(); check("YOU'LL DO" in s and "SKIPPED" in s and "moved from" in s, "preview incomplete: " + s); a.shoot("07_busy_sheet", False)
    a.click("#sheet [data-action=busy-apply]", 2500)
    t = a.txt(); check("Busy week: training on Tue, Fri and Sat" in t and "Skipped" in t, "no busy banner: " + t[:300]); a.shoot("08_busy_plan")
    cal = a.cal(); check(sorted(cal) == ["2027-02-09", "2027-02-12", "2027-02-13"], f"watch should only have the three days: {sorted(cal)}")
    names = " | ".join(e["name"] for e in cal.values()); check("threshold" in names and "Compromised" in names and "Long run" in names, "kept the wrong sessions: " + names)
    st = a.store(); check(st["busy"]["2027-02-08"]["avail"] == ["2027-02-09", "2027-02-12", "2027-02-13"], f"busy record: {st['busy']}")
    # change the days: the plan is rebuilt from the full week, not from the trimmed one
    a.click("[data-action=busy-open]"); check(a.page.locator("#sheet [data-action=busy-day][aria-pressed=true]").count() == 3, "sheet should open on the saved days")
    a.click("#sheet [data-action=busy-day][data-date='2027-02-14']"); a.click("#sheet [data-action=busy-apply]", 2500)
    check(sorted(a.cal()) == ["2027-02-09", "2027-02-12", "2027-02-13", "2027-02-14"], f"after adding Sunday: {sorted(a.cal())}")
    a.click("[data-action=busy-undo]", 2500)
    st = a.store(); check(not st["busy"] and not [k for k, v in st["overrides"].items() if v.get("busy")], f"undo left something: {st['busy']} {st['overrides']}")
    check(len(a.cal()) == 6 and "Busy week?" in a.txt(), f"full week should be back: {sorted(a.cal())}")
    a.page.close()

    # ================= 4. Gym day =================
    a = App(b, "2027-02-08")
    a.click("nav [data-view=plan]"); a.click(".li[data-date='2027-02-11']")
    before = a.txt(); check("At a gym for this one" in before, "no gym toggle on a HYROX day")
    check("SkiErg" not in before.split("At a gym for this one")[1].split("ends on the lap button")[1][:2000] or "swap" in before.lower(), "sanity")
    a.shoot("09_gym_off")
    a.page.check("[data-kit='2027-02-11']"); a.run(2500)
    after = a.txt(); a.shoot("10_gym_on")
    check(a.store()["kit"].get("2027-02-11") is True, "gym day not saved")
    d0, d1 = before, after
    check(d0 != d1, "the workout did not change for a gym day")
    ev = a.cal().get("2027-02-11", {}); check("Press lap" in ev.get("description", ""), "gym day should end stations on the lap button: " + ev.get("description", "")[:400])
    home_desc = None
    a.page.uncheck("[data-kit='2027-02-11']"); a.run(2500)
    home_desc = a.cal().get("2027-02-11", {}).get("description", ""); check(home_desc != ev.get("description"), "watch text should differ between home and gym"); check(not a.store()["kit"], "gym day not cleared")
    a.click("nav [data-view=plan]"); a.click(".li[data-date='2027-02-09']"); check("At a gym for this one" not in a.txt(), "plain runs should not offer a gym day")

    # ================= 5. Partner times =================
    a.click("nav [data-view=race]"); a.click("[data-action=race-tab][data-tab=overview]")
    t = a.txt(); check("assumes Jake runs as fast as you" in t and "Still on typical times" in t and "One gym visit" in t, "overview should say what is assumed: " + t[:600]); a.shoot("11_overview_before")
    a.click("[data-action=race-tab][data-tab=stations]"); t = a.txt()
    check("YOUR TEST TIMES" in t and "JAKE'S TEST TIMES" in t and "At a gym: SkiErg, sleds and rower" in t, "test time sections missing")
    a.page.fill("[data-bench='5k']:not([data-who])", "24:00"); a.click("[data-action=bench-save][data-key='5k']:not([data-who])")
    a.page.fill("[data-bench='5k'][data-who=mate]", "27:30"); a.click("[data-action=bench-save][data-key='5k'][data-who=mate]")
    a.page.fill("[data-bench='wb']:not([data-who])", "5:00"); a.click("[data-action=bench-save][data-key=wb]:not([data-who])")
    a.page.fill("[data-bench='wb'][data-who=mate]", "4:00"); a.click("[data-action=bench-save][data-key=wb][data-who=mate]")
    a.page.fill("[data-bench='bbj'][data-who=mate]", "abc"); a.click("[data-action=bench-save][data-key=bbj][data-who=mate]")
    hxs = a.store()["hyrox"]; check(hxs["mate"]["bench"]["5k"]["sec"] == 1650 and hxs["mate"]["bench"]["wb"]["sec"] == 240 and "bbj" not in hxs["mate"]["bench"], f"partner times: {hxs['mate']}")
    check(len([x for x in hxs["benchmarks"] if x["key"] == "5k"]) == 1, "my 5 km saved wrongly")
    t = a.txt(); check("Jake is 20% faster at wall balls" in t and "Use the suggested splits" in t, "no suggestion from test times: " + t[:900]); a.shoot("12_stations")
    a.click("[data-action=pair-suggest]"); pr = a.store()["hyrox"]["pair"]; check(pr.get("wb", {}).get("first") == "them" and pr["wb"]["them"] > pr["wb"]["me"], f"suggested split: {pr}")
    check("Use the suggested splits" not in a.txt(), "button should go once applied")
    a.click("[data-action=race-tab][data-tab=overview]"); t = a.txt()
    check("Jake sets the running pace: 6:10/km" in t and "You could run 5:23" in t and "Wall balls" not in t.split("Still on typical times")[1][:200], "team pace line: " + t[:700]); a.shoot("13_overview_after")
    a.page.click("details:has-text('How this is estimated') summary"); a.run(); check("Blended with your partner" in a.txt(), "estimate should say it blends partner tests")
    # share link carries my test times, and never anything else
    a.click("[data-action=race-tab][data-tab=stations]")
    a.click("[data-action=share-plan]")
    link = a.page.evaluate("navigator.clipboard.readText()")
    a.page.close()
    m = re.search(r"#race=([\w-]+)", link or ""); check(m, "no share link copied: " + str(link)[:200])
    if m:
        raw = json.loads(base64.urlsafe_b64decode(m.group(1) + "=" * (-len(m.group(1)) % 4)))
        check(raw.get("bench", {}).get("5k") == 1440 and raw["bench"].get("wb") == 300, f"link should carry my times: {raw}")
        check(not any(k in json.dumps(raw) for k in ("abc123", "apiKey", "health", "hrv", "restHr")), "link carries something private")
        # Jake opens it: same race already set up, so he only takes the times
        jake = App(b, "2027-02-08", patch={}, hash="#race=" + m.group(1))
        t = jake.txt(); check("test time" in t and jake.page.locator("[data-action=invite-times]").count() == 1, "invite should offer the times: " + t[:500]); jake.shoot("14_invite")
        jake.click("[data-action=invite-times]", 800)
        hj = jake.store()["hyrox"]; check(hj["mate"]["bench"].get("5k", {}).get("sec") == 1440 and hj["goal"] == 4800, f"times not taken: {hj['mate']}")
        check("#race=" not in jake.page.url, "link should be cleared after use")
        jake.page.close()

    # ================= 6. Morning updates =================
    a = App(b, "2027-02-08")
    a.click("nav [data-view=settings]"); t = a.txt(); check("Check my setup" in t and "Morning updates" in t and "Off" in t, "settings rows missing"); a.shoot("15_settings")
    a.click("[data-action=go-sub][data-sub=auto]"); t = a.txt(); check("INTERVALS_API_KEY" in t and "repository secret" in t, "steps missing"); a.shoot("16_auto_off")
    check(not a.notes, "nothing should be saved while off")
    a.page.check("[data-setting=auto]"); a.run(4000)
    check(len(a.notes) == 1 and a.notes[0][0]["external_id"] == "pace-state" and a.notes[0][0]["start_date_local"].startswith("2020-01-01"), f"plan note not saved: {a.notes}")
    snap = json.loads(a.notes[0][0]["description"]); flat = json.dumps(snap)
    check(snap["v"] == 1 and snap["plan"]["schedule"] and snap["plan"]["hyrox"]["date"] == "2027-05-16" and snap["tz"], "snapshot incomplete")
    check("abc123" not in flat and "apiKey" not in flat and "results" not in snap["plan"]["hyrox"] and "partner" not in snap["plan"]["hyrox"], "snapshot holds something it shouldn't")
    check("hasn't run yet" in a.txt(), "status before the first run: " + a.txt()[:200]); a.shoot("17_auto_on")
    # a change to the plan updates the note; an unrelated tap does not
    n0 = len(a.notes); a.click("nav [data-view=today]"); a.click("nav [data-view=plan]"); a.run(4000); check(len(a.notes) == n0, "note rewritten with no change")
    a.click("[data-action=busy-open]"); a.click("#sheet [data-action=busy-day][data-date='2027-02-14']"); a.click("#sheet [data-action=busy-apply]", 5000)
    check(len(a.notes) > n0 and "2027-02-14" in a.notes[-1][0]["description"], "note not updated after a plan change")
    # the job has run
    a.events.append({"id": 77, "category": "NOTE", "start_date_local": "2020-01-01T00:00:00", "external_id": "pace-job", "name": "Pace morning update", "description": json.dumps({"v": 1, "ranAt": "2027-02-08T11:07:00Z", "day": "2027-02-08", "changed": 1})})
    a.page.reload(); a.run(2500); a.click("nav [data-view=settings]"); check("updated 1 workout" in a.txt(), "job status not shown: " + a.txt()[-400:])
    a.click("[data-action=go-sub][data-sub=auto]"); a.page.uncheck("[data-setting=auto]"); a.run(4000)
    check(json.loads(a.notes[-1][0]["description"]) == {"v": 1, "off": True}, f"turning off should tell the job: {a.notes[-1][0]['description'][:80]}")
    n1 = len(a.notes); a.click("nav [data-view=plan]"); a.click("[data-action=busy-undo]", 5000); check(len(a.notes) == n1, "still saving the plan after turning off")
    a.page.close()

    # ================= 7. Check my setup =================
    a = App(b, "2027-02-08")
    a.click("nav [data-view=today]"); a.click("[data-action=send]", 2500) if a.page.locator("[data-action=send]").count() else None
    a.click("nav [data-view=settings]"); a.click("[data-action=go-sub][data-sub=check]"); check("ONLY YOU CAN CHECK THESE" in a.txt(), "watch checklist missing"); a.shoot("18_check_before")
    a.click("[data-action=check-run]", 4000); t = a.txt(); a.shoot("19_check_done")
    for want in ("Connected as Test", "This morning's HRV, resting heart rate, sleep arrived", "workouts for the next 7 days are on your Intervals.icu calendar", "Read 9 laps", "second-by-second heart rate", "Never backed up"):
        check(want in t, "check should report: " + want + " | got: " + t[:1500])
    check("same zones as Pace" in t, "zones match in this fixture, so it should say so")
    a.page.check("[data-check=w1]"); a.run(); check(a.store()["checks"].get("w1") is True, "tick not saved")
    a.click("[data-action=check-copy]"); rep = a.page.evaluate("navigator.clipboard.readText()")
    check(rep.startswith("Pace 3.1 setup check") and "[ok] Intervals.icu: Connected." in rep and "[x] After Garmin Connect syncs" in rep and "Test" not in rep.replace("test", ""), "report: " + rep)
    check(not re.search(r"\b(5\d|6\d) ?bpm|hrv: ?\d|abc123", rep), "report leaks numbers: " + rep)
    # Intervals.icu keeps the workouts but words them differently: say so, and don't claim a mismatch that Send can't fix
    def to_check():
        a.click("nav [data-view=settings]")
        if a.page.locator("[data-action=go-sub][data-sub=check]").count(): a.click("[data-action=go-sub][data-sub=check]")
    a.mangle = True; a.click("nav [data-view=today]"); a.click("[data-action=send]", 2500); to_check(); a.click("[data-action=check-run]", 4000)
    t = a.txt(); check("stores the steps differently" in t, "reworded calendar not explained: " + t[:900])
    a.click("[data-action=check-copy]"); rep2 = a.page.evaluate("navigator.clipboard.readText()"); check("0 of 6 match exactly, 6 by name" in rep2 and "first difference: wrote" in rep2, "report should show the difference: " + rep2)
    a.mangle = False; a.click("nav [data-view=today]"); a.click("[data-action=send]", 2500); to_check()
    # a broken piece shows up as a failure with the shape of the answer, not a crash
    a.fail = r"/activity/[^/]+/intervals|intervals=true"; a.click("[data-action=check-run]", 4000); t = a.txt()
    check("Could not read laps" in t and "Send Claude this report" in t, "lap failure not reported: " + t[:800]); a.shoot("20_check_fail")
    a.click("nav [data-view=settings]") if "Settings" not in a.txt()[:40] else None
    a.page.close()

    # not connected: says so, checks the phone-side things only
    d = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block").new_page(); d.on("pageerror", lambda e: errors.append(str(e)))
    d.route("https://**", lambda r: r.abort()); d.goto(BASE + "index.html"); d.wait_for_timeout(600)
    d.click("nav [data-view=settings]"); d.click("[data-action=go-sub][data-sub=check]"); d.click("[data-action=check-run]"); d.wait_for_timeout(800)
    check("Not connected" in d.inner_text("#view"), "demo mode check: " + d.inner_text("#view")[:300])
    d.click("[data-action=sub-back]"); d.click("[data-action=go-sub][data-sub=auto]"); check(d.locator("[data-setting=auto]").is_disabled(), "morning updates should need a connection")
    b.close()

print("errors:", errors or "none")
print("problems:", problems or "none")
raise SystemExit(1 if errors or problems else 0)
