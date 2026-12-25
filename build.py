"""Inline the scripts (core, hyrox, library, charts, app + race) and the home-screen icon into one index.html, and write the offline worker (sw.js)."""
import base64
import hashlib
import io
import json
import pathlib

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).parent


def icon_data_url() -> str:
    size = 180
    img = Image.new("RGB", (size, size), "#0E1116")
    d = ImageDraw.Draw(img)
    # stylised heart-rate line in lime
    pts = [(28, 96), (64, 96), (80, 56), (102, 132), (118, 84), (152, 84)]
    d.line(pts, fill="#C6F432", width=14, joint="curve")
    for x, y in (pts[0], pts[-1]):
        d.ellipse((x - 7, y - 7, x + 7, y + 7), fill="#C6F432")
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def main() -> None:
    html = (ROOT / "src/template.html").read_text()
    html = html.replace("__ICON__", icon_data_url())
    html = html.replace("/*__CORE__*/", (ROOT / "src/core.js").read_text())
    html = html.replace("/*__HYROX__*/", (ROOT / "src/hyrox.js").read_text())
    html = html.replace("/*__INSIGHT__*/", (ROOT / "src/insight.js").read_text())
    html = html.replace("/*__HEALTH__*/", (ROOT / "src/health.js").read_text())
    html = html.replace("/*__GYMCORE__*/", (ROOT / "src/gymcore.js").read_text())
    html = html.replace("/*__LIBRARY__*/", (ROOT / "src/library.js").read_text())
    html = html.replace("/*__CHARTS__*/", (ROOT / "src/charts.js").read_text())
    app = (ROOT / "src/app.js").read_text().replace("/*__RACE__*/", (ROOT / "src/race.js").read_text())
    for part in ("gym", "learn", "care", "timer", "check"):
        app = app.replace(f"/*__{part.upper()}__*/", (ROOT / f"src/{part}.js").read_text())
    html = html.replace("/*__APP__*/", app)
    out = ROOT / "index.html"
    out.write_text(html)
    # Offline copy: the hash changes with every build, so phones pick up the new page.
    photos = sorted(f"./{f.relative_to(ROOT).as_posix()}" for f in (ROOT / "img/ex").rglob("*.jpg"))
    digest = hashlib.sha256((html + (ROOT / "lib/exercises.json").read_text()).encode()).hexdigest()[:12]
    sw = (ROOT / "src/sw.js").read_text().replace("__HASH__", digest).replace("__PHOTOS__", json.dumps(photos))
    (ROOT / "sw.js").write_text(sw)
    print(f"wrote {out} ({len(html) // 1024} KB) and sw.js ({len(photos)} photos)")


if __name__ == "__main__":
    main()
