"""Opens the live 3.0 build with saved data, then the new build on the same phone storage:
nothing may be lost and nothing may break. Then checks that the morning job and the app
agree, event for event, so the job never rewrites a workout the app just sent."""
import functools
import http.server
import json
import pathlib
import subprocess
import tempfile
import threading
import urllib.parse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
tmp = pathlib.Path(tempfile.mkdtemp())
subprocess.check_call(["git", "-C", str(ROOT), "worktree", "add", "-q", "--detach", str(tmp / "old"), "origin/main"])
(tmp / "new").symlink_to(ROOT)
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
TODAY = "2027-02-09"  # Tuesday: a threshold run
errors, problems = [], []
check = lambda ok, msg: None if ok else problems.append(msg)
fx = json.loads(subprocess.check_output(["node", str(ROOT / "test/fixture.js"), TODAY, "", ""]))
db = {"wellness": fx["wellness"], "activities": fx["activities"], "sport": [{"id": 2, "types": ["Run"], "max_hr": 184, "hr_zones": [110, 129, 147, 166, 184]}], "events": []}
posts = []


def api(route):
    q, u = route.request, route.request.url
    qs = urllib.parse.parse_qs(urllib.parse.urlparse(u).query); body = []
    if "/wellness" in u: body = db["wellness"]
    elif "/activities" in u: body = db["activities"]
    elif "/sport-settings" in u: body = db["sport"]
    elif "/events/bulk" in u and q.method == "POST":
        evs = json.loads(q.post_data); posts.append(evs); keep = {e["external_id"] for e in evs}
        db["events"] = [e for e in db["events"] if e["external_id"] not in keep] + [dict(e, id=500 + len(posts) * 10 + i) for i, e in enumerate(evs)]; body = evs
    elif "/events/" in u and q.method == "DELETE": db["events"] = [e for e in db["events"] if not u.endswith("/" + str(e["id"]))]; body = {}
    elif "/events" in u:
        lo, hi, cat = qs.get("oldest", [""])[0], qs.get("newest", ["9999"])[0], qs.get("category", [""])[0]
        body = [e for e in db["events"] if lo <= e["start_date_local"][:10] <= hi and (not cat or e.get("category", "WORKOUT") == cat)]
    elif u.rstrip("/").endswith("/athlete/0"): body = {"name": "Test", "id": "i0"}
    route.fulfill(status=200, body=json.dumps(body), headers={"content-type": "application/json", "access-control-allow-origin": "*"})


def job(now):
    f = tmp / "db.json"; f.write_text(json.dumps(db))
    return json.loads(subprocess.check_output(["node", str(ROOT / "test/job_agree.js"), str(f), now]))


def cal(): return {e["external_id"]: e for e in db["events"] if e.get("category", "WORKOUT") != "NOTE"}
def strip(e): return {k: e.get(k) for k in ("name", "type", "description", "start_date_local", "moving_time", "indoor")}


try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block", timezone_id="America/Chicago")
        page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e))); page.on("dialog", lambda d: d.accept())
        page.route("https://**", lambda r: r.abort()); page.route("https://intervals.icu/**", api)
        page.clock.install(time=TODAY + "T07:30:00")
        run = lambda ms=600: (page.clock.run_for(ms), page.wait_for_timeout(150), page.clock.run_for(100))
        click = lambda sel, ms=600: (page.click(sel), run(ms))
        store = lambda: page.evaluate("JSON.parse(localStorage.getItem('pace.v1'))")
        page.add_init_script("if(!sessionStorage.getItem('s')){localStorage.setItem('pace.v1'," + json.dumps(json.dumps(fx["settings"])) + ");sessionStorage.setItem('s','1')}")
        # ---- on 3.0: a test time, a split, a worn-out check-in ----
        page.goto(BASE + "old/index.html"); run(1500)
        click("nav [data-view=settings]"); check("Pace 3.0" in page.inner_text("#view"), "the old build should be 3.0")
        click("nav [data-view=race]"); click("[data-action=race-tab][data-tab=stations]")
        page.fill("[data-bench='5k']", "24:30"); click("[data-action=bench-save][data-key='5k']")
        click("[data-action=pair-open][data-k=wb]"); click("[data-action=pair-first][data-w=me]")
        click("nav [data-view=today]"); click("[data-action=health-open]"); click("#sheet [data-k=worn]", 2500)
        old = store(); check(old["health"] and old["hyrox"]["benchmarks"], "setup on 3.0 failed")
        # ---- the same phone opens 3.1 ----
        page.goto(BASE + "new/index.html"); run(2500)
        new = store()
        check(new["hyrox"]["benchmarks"] == old["hyrox"]["benchmarks"] and new["hyrox"]["pair"] == old["hyrox"]["pair"] and new["health"] == old["health"] and new["hyrox"]["partner"] == "Jake" and new["schedule"] == old["schedule"], "saved data changed in the upgrade")
        check("Lighter days" in page.inner_text("#view"), "the worn-out days should carry over")
        for view in ("plan", "library", "data", "race", "settings", "today"):
            click(f"nav [data-view={view}]"); check(len(page.inner_text("#view")) > 80, view + " is empty")
        click("nav [data-view=race]")
        for tab in ("overview", "plan", "stations", "results"): click(f"[data-action=race-tab][data-tab={tab}]"); check(len(page.inner_text("#view")) > 200, "race " + tab + " is empty")
        click("nav [data-view=settings]"); check("Pace 3.1" in page.inner_text("#view"), "should now be 3.1")
        for sub in ("connection", "indoor", "schedule", "zones", "watch", "check", "auto", "backup", "about"):
            click(f"[data-action=go-sub][data-sub={sub}]"); check(len(page.inner_text("#view")) > 80, sub + " page is empty"); click("[data-action=sub-back]")
        # ---- the app and the morning job must agree ----
        click("[data-action=go-sub][data-sub=auto]"); page.check("[data-setting=auto]"); run(4000)
        new = store(); check(new.get("kit") == {} and new.get("busy") == {} and new.get("checks") == {} and new.get("auto") is True, f"new settings not added cleanly: {[new.get(k) for k in ('kit', 'busy', 'checks', 'auto')]}")
        click("nav [data-view=today]"); click("[data-action=send]", 3000)
        app_week = {k: strip(v) for k, v in cal().items()}
        check(len(app_week) >= 4 and any(e["external_id"] == "pace-state" for e in db["events"]), f"app did not send the week and the plan note: {sorted(app_week)}")
        r = job(TODAY + "T13:45:00Z")  # 7:45 am in Chicago
        check(r["result"].get("status") == "ok" and not r["sent"] and not r["removed"], f"the job should find nothing to change right after the app sent: {r['result']} {[e['name'] for e in r['sent']]}")
        r2 = job(TODAY + "T23:30:00Z"); check(r2["result"].get("status") == "not-morning", f"evening run should do nothing: {r2['result']}")
        # a rough night: the job changes today, and it writes exactly what the app would
        db["wellness"][-1].update(hrv=33, restingHR=64, sleepSecs=16000)
        r3 = job(TODAY + "T14:07:00Z"); names = [e["name"] for e in r3["sent"]]
        check(r3["sent"] and r3["sent"][0]["external_id"] == "pace-" + TODAY, f"a bad night should change today: {r3['result']} {names}")
        check(not any(w in " ".join(r3["log"]) for w in ("33", "64", "Run", "threshold", "sick", "worn")), f"the public log says too much: {r3['log']}")
        page.reload(); run(2500); click("nav [data-view=today]"); click("[data-action=send]", 3000)
        app_bad = {k: strip(v) for k, v in cal().items()}; job_bad = {e["external_id"]: strip(e) for e in r3["sent"]}
        diff = [k for k in job_bad if app_bad.get(k) != job_bad[k]]
        check(not diff, f"job and app disagree on {diff}: job={[job_bad[k]['name'] for k in diff]} app={[app_bad.get(k, {}).get('name') for k in diff]}")
        check(app_bad != app_week, "the rough night should have changed the app's week too")
        r4 = job(TODAY + "T15:07:00Z"); check(not r4["sent"] and not r4["removed"], f"after the app re-sent, the job should be quiet again: {[e['name'] for e in r4['sent']]}")
        print("today after a rough night:", names[:1], "| job log:", r3["log"])
        b.close()
finally:
    subprocess.call(["git", "-C", str(ROOT), "worktree", "remove", "--force", str(tmp / "old")])
print("errors:", errors or "none")
print("problems:", problems or "none")
raise SystemExit(1 if errors or problems else 0)
