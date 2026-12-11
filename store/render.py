"""Renders the extension icons and the store images with headless Chrome.

Run from the repo root:  python store/render.py
Needs Node (for the demo server), Google Chrome and Pillow.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "store", "images")
ICONS = os.path.join(ROOT, "icons")
BASE = "http://localhost:5280"

CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "google-chrome",
    "chromium",
]


def find_chrome():
    for c in CHROME_CANDIDATES:
        if os.path.isfile(c) or shutil.which(c):
            return c
    sys.exit("Google Chrome not found")


def shoot(chrome, url, path, width, height, transparent=False, wait_ms=3000):
    profile = tempfile.mkdtemp(prefix="tidyprices-shot-")
    args = [
        chrome,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--no-first-run",
        "--no-default-browser-check",
        f"--user-data-dir={profile}",
        f"--window-size={width},{height}",
        f"--virtual-time-budget={wait_ms}",
        f"--screenshot={path}",
    ]
    if transparent:
        args.append("--default-background-color=00000000")
    subprocess.run(args + [url], check=True, capture_output=True, timeout=90)
    shutil.rmtree(profile, ignore_errors=True)
    with Image.open(path) as im:
        if im.size != (width, height):
            im.crop((0, 0, width, height)).save(path)


def main():
    chrome = find_chrome()
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(ICONS, exist_ok=True)

    server = subprocess.Popen(["node", os.path.join(ROOT, "test", "serve.js")], cwd=ROOT,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(BASE + "/store/icon.html", timeout=1)
                break
            except OSError:
                time.sleep(0.1)

        # Icons: draw big, then scale down for crisp edges at every size.
        big = os.path.join(OUT, "icon-512.png")
        small = os.path.join(OUT, "icon-small-512.png")
        shoot(chrome, BASE + "/store/icon.html", big, 512, 512, transparent=True, wait_ms=500)
        shoot(chrome, BASE + "/store/icon.html?small", small, 512, 512, transparent=True, wait_ms=500)
        for size, src in ((128, big), (48, big), (32, small), (16, small)):
            with Image.open(src) as im:
                im.convert("RGBA").resize((size, size), Image.LANCZOS).save(os.path.join(ICONS, f"icon-{size}.png"))
        os.remove(small)

        for scene in (1, 2, 3):
            shoot(chrome, f"{BASE}/store/shot.html?scene={scene}", os.path.join(OUT, f"screenshot-{scene}.png"), 1280, 800)
        shoot(chrome, BASE + "/store/promo.html", os.path.join(OUT, "promo-440x280.png"), 440, 280)
        shoot(chrome, BASE + "/store/promo.html?marquee", os.path.join(OUT, "marquee-1400x560.png"), 1400, 560)

        # The store wants screenshots without transparency.
        for name in os.listdir(OUT):
            if name.startswith(("screenshot", "promo", "marquee")):
                p = os.path.join(OUT, name)
                with Image.open(p) as im:
                    im.convert("RGB").save(p)
    finally:
        server.terminate()
    print("Wrote", OUT, "and", ICONS)


if __name__ == "__main__":
    main()
