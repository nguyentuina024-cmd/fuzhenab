#!/usr/bin/env python3
"""Fabrique les polices embarquées (assets/fonts/*.woff2), réduites aux seuls caractères utilisés par l'appli.

Polices (licence libre SIL Open Font License, Google Fonts) :
  - Shippori Mincho B1  -> titres élégants + kanji        (display-500 / display-700)
  - Zen Kaku Gothic New -> texte courant                    (body-400 / body-500 / body-700)
  - Dela Gothic One     -> chiffres et touches « arcade »   (fun-400)

À relancer dès qu'un nouveau caractère japonais est ajouté dans l'appli ou les données.
Usage : python3 tools/build_fonts.py
"""
import glob, os, re, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"  # pour recevoir du woff2
FONTS = [
    ("Shippori Mincho B1", 500, "display-500"), ("Shippori Mincho B1", 700, "display-700"),
    ("Zen Kaku Gothic New", 400, "body-400"), ("Zen Kaku Gothic New", 500, "body-500"), ("Zen Kaku Gothic New", 700, "body-700"),
    ("Dela Gothic One", 400, "fun-400"),
]


def used_chars():
    chars = set(chr(c) for c in range(0x20, 0x7F))
    chars |= set("àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŒÆ«»’‘“”…–—·•°×→←↑↓⇅♥★◆▶‹›")
    files = [os.path.join(ROOT, "index.html")] + glob.glob(os.path.join(ROOT, "js", "*.js")) + glob.glob(os.path.join(ROOT, "data", "*.js"))
    for f in files:
        if f.endswith("images.js"):
            continue
        with open(f, encoding="utf-8") as fh:
            chars |= set(fh.read())
    return "".join(sorted(c for c in chars if ord(c) >= 0x20 and not 0xE000 <= ord(c) <= 0xF8FF))


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main():
    text = used_chars()
    cjk = [c for c in text if ord(c) > 0x2E7F]
    print(f"{len(text)} caractères distincts, dont {len(cjk)} japonais")
    out_dir = os.path.join(ROOT, "assets", "fonts")
    os.makedirs(out_dir, exist_ok=True)
    for family, weight, name in FONTS:
        css = fetch("https://fonts.googleapis.com/css2?family=%s:wght@%d&text=%s" % (
            family.replace(" ", "+"), weight, urllib.parse.quote(text))).decode("utf-8")
        urls = re.findall(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", css)
        if len(urls) != 1:
            raise SystemExit(f"{family} {weight} : {len(urls)} fichiers reçus au lieu d'un seul")
        data = fetch(urls[0])
        with open(os.path.join(out_dir, name + ".woff2"), "wb") as f:
            f.write(data)
        print(f"  {name}.woff2  {len(data) / 1024:.0f} Ko  ({family} {weight})")


if __name__ == "__main__":
    main()
