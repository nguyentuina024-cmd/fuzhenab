#!/usr/bin/env python3
"""Contrôle des faits de la bibliothèque face à Wikipédia (démarche : on vérifie, on ne suppose pas).

Pour chaque jeu, on lit l'infobox de l'article anglais (wikitexte brut) et on compare :
  - l'année saisie avec la première année de sortie indiquée ;
  - les créateurs cités dans notre texte avec le studio et les personnes de l'infobox.
Le script ne corrige rien : il liste ce qu'un humain doit relire.

Usage : python3 tools/verify_facts.py [id ...]     (sans argument : tous les jeux)
"""
import json, os, re, subprocess, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "EternalGamingBuild/1.0 (static site build script)"
PEOPLE = ["director", "producer", "designer", "programmer", "artist", "writer", "composer"]


def raw(title, tries=14):
    url = "https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": title, "action": "raw", "section": 0})
    delay = 2.0
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code not in (429, 500, 502, 503):
                raise
        except Exception:
            pass
        time.sleep(delay)
        delay = min(delay * 1.5, 40)
    return None


def infobox(text):
    m = re.search(r"\{\{\s*Infobox video game", text or "", re.I)
    if not m:
        return {}
    depth, cur, parts, i = 0, "", [], m.start()
    while i < len(text):
        two = text[i:i + 2]
        if two in ("{{", "[["):
            depth += 1; cur += two; i += 2; continue
        if two in ("}}", "]]"):
            depth -= 1
            if depth == 0:
                parts.append(cur); break
            cur += two; i += 2; continue
        if text[i] == "|" and depth == 1:
            parts.append(cur); cur = ""; i += 1; continue
        cur += text[i]; i += 1
    out = {}
    for p in parts[1:]:
        if "=" in p:
            k, v = p.split("=", 1)
            out[k.strip().lower()] = v.strip()
    return out


def clean(v):
    v = re.sub(r"<!--.*?-->", "", v or "", flags=re.S)
    v = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", v, flags=re.S | re.I)
    v = re.sub(r"<br\s*/?>", ", ", v, flags=re.I)
    for _ in range(6):
        v2 = re.sub(r"\{\{([^{}]*)\}\}", lambda m: ", ".join(a for a in m.group(1).split("|")[1:] if "=" not in a or "[[" in a), v)
        if v2 == v:
            break
        v = v2
    v = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", v)
    v = re.sub(r"'{2,}|<[^>]+>", "", v)
    v = re.sub(r"[\n*]+", ", ", v)
    return re.sub(r"\s+", " ", re.sub(r"(,\s*)+", ", ", v)).strip(" ,")


def flat(s):
    s = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()


def load():
    js = r"""
      global.window = global; global.localStorage = { getItem(){return null}, setItem(){} };
      const fs = require('fs'), path = require('path'), root = process.argv[1];
      require(path.join(root, 'js/core.js'));
      fs.readdirSync(path.join(root, 'data')).filter(f => /^(consoles|games-\d+)\.js$/.test(f)).sort()
        .forEach(f => require(path.join(root, 'data', f)));
      console.log(JSON.stringify(EG.games.map(g => ({ id: g.id, t: g.t, y: g.y, w: g.w, createurs: g.createurs }))));
    """
    return json.loads(subprocess.run(["node", "-e", js, ROOT], capture_output=True, text=True, check=True).stdout)


def main():
    only = set(sys.argv[1:])
    games = [g for g in load() if g["w"] and (not only or g["id"] in only)]
    flags = 0
    for n, g in enumerate(games, 1):
        text = raw(g["w"])
        if text is None:
            print(f"?? {g['id']}: article illisible ({g['w']})", flush=True); flags += 1; continue
        box = infobox(text)
        if not box:
            print(f"?? {g['id']}: pas d'infobox de jeu dans « {g['w']} »", flush=True); flags += 1; continue
        years = sorted(set(int(y) for y in re.findall(r"\b(19[5-9]\d|20[0-4]\d)\b", clean(box.get("released", box.get("release", ""))))))
        dev = clean(box.get("developer", ""))
        people = [p.strip() for k in PEOPLE for p in clean(box.get(k, "")).split(",") if len(p.strip()) > 3]
        txt = flat(g["createurs"])
        hit_people = [p for p in people if flat(p.split()[-1]) in txt]
        hit_dev = [d.strip() for d in dev.split(",") if d.strip() and flat(d.strip().split()[0]) in txt]
        notes = []
        if years and years[0] != g["y"]:
            notes.append(f"année saisie {g['y']} ≠ première sortie {years[0]} (infobox : {years[:4]})")
        if not hit_people and not hit_dev:
            notes.append("aucun créateur ni studio de l'infobox n'apparaît dans notre texte")
        if notes:
            flags += 1
            print(f"-- {g['id']} [{g['w']}]\n   " + "\n   ".join(notes) +
                  f"\n   infobox · studio : {dev[:90]} · personnes : {', '.join(people[:8])[:160]}\n   notre texte : {g['createurs'][:230]}", flush=True)
        if n % 20 == 0:
            print(f"   … {n}/{len(games)} jeux contrôlés", file=sys.stderr, flush=True)
        time.sleep(1.2)
    print(f"\n{len(games)} jeux contrôlés, {flags} à relire", flush=True)


if __name__ == "__main__":
    main()
