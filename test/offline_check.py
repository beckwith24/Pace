"""Opens Pace once, then again with no signal: the page, photos and exercise guide must still load."""
import functools
import http.server
import pathlib
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "max-age=1")
        super().end_headers()


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_address[1]}/"
bad = []
with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 390, "height": 844})
    pg = c.new_page()
    pg.goto(base)
    pg.evaluate("navigator.serviceWorker.ready")
    pg.wait_for_timeout(3000)
    names = pg.evaluate("caches.keys()")
    n = pg.evaluate("caches.open('pace-photos-v1').then(c=>c.keys()).then(k=>k.length)")
    print("saved:", names, n, "photos")
    c.set_offline(True)
    srv.shutdown(); srv.server_close()
    for path in ("", "index.html"):
        try:
            pg.goto(base + path, timeout=8000)
        except Exception as e:
            bad.append(f"offline open of /{path} failed: {str(e).splitlines()[0]}")
    pg.wait_for_timeout(500)
    if "Today" not in pg.inner_text("#view"):
        bad.append("Today did not render offline")
    ok = pg.evaluate("fetch('./img/ex/Goblet_Squat/0.jpg').then(r=>r.ok).catch(()=>false)")
    lib = pg.evaluate("fetch('./lib/exercises.json').then(r=>r.json()).then(j=>Object.keys(j).length>0).catch(()=>false)")
    if not ok: bad.append("photo missing offline")
    if not lib: bad.append("exercise guide missing offline")
    b.close()
print("problems:", bad or "none")
