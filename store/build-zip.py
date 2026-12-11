"""Builds the ZIP to upload to the Chrome Web Store, Edge Add-ons and Firefox Add-ons.

Run from anywhere:  python store/build-zip.py
Writes dist/tidy-prices-<version>.zip with only the files the extension needs.
"""
import json
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INCLUDE = ["manifest.json", "src", "popup", "icons"]


def main():
    with open(os.path.join(ROOT, "manifest.json"), encoding="utf-8") as f:
        version = json.load(f)["version"]
    os.makedirs(os.path.join(ROOT, "dist"), exist_ok=True)
    out = os.path.join(ROOT, "dist", f"tidy-prices-{version}.zip")

    count = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for item in INCLUDE:
            path = os.path.join(ROOT, item)
            if os.path.isfile(path):
                z.write(path, item)
                count += 1
                continue
            for folder, _, files in os.walk(path):
                for name in sorted(files):
                    full = os.path.join(folder, name)
                    z.write(full, os.path.relpath(full, ROOT).replace(os.sep, "/"))
                    count += 1
    print(f"Wrote {out} ({count} files, {os.path.getsize(out) // 1024} KB)")


if __name__ == "__main__":
    main()
