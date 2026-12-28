#!/usr/bin/env python3
"""Pré-résout les jaquettes et photos de consoles depuis Wikipédia, et contrôle les données.

Pour chaque jeu (champ `w`) et chaque console, on demande à l'API de en.wikipedia.org :
  - l'image principale de l'article (jaquette, photo de la machine) -> data/images.js
  - la description courte (« 1998 video game ») -> comparée à l'année saisie
  - l'existence de l'article et des catégories utilisées par les filtres de recherche

Usage : python3 tools/build_images.py            (écrit data/images.js + affiche le rapport)
"""
import json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "EternalGamingBuild/1.0 (static site build script)"
THUMB = 330


def get(url, tries=40):
    delay = 2.0
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503):
                raise
        except Exception:
            pass
        time.sleep(delay)
        delay = min(delay * 1.5, 45)
    raise RuntimeError("échec après plusieurs essais : " + url[:140])


def api(**params):
    p = dict(format="json", formatversion="2")
    p.update(params)
    return get("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(p))


def raw_intro(title):
    """Wikitexte de l'introduction (section 0) d'un article."""
    url = "https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode(dict(title=title, action="raw", section=0))
    delay = 2.0
    for _ in range(10):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            time.sleep(delay)
            delay = min(delay * 1.5, 30)
    return ""


def infobox_image(title):
    """Secours pour les articles sans « image principale » (logo seul, montage de photos…) :
    on lit le champ image de l'infobox et on demande sa vignette. Renvoie dict(u, w, h[, l]) ou None."""
    m = re.search(r"^\s*\|\s*image\s*=\s*(.+)$", raw_intro(title), re.M)
    if not m:
        return None
    names = re.findall(r"(?:File|Image):([^|\]]+)", m.group(1)) or [m.group(1).strip()]
    names = [n.strip() for n in names if re.search(r"\.(jpe?g|png|svg|webp|gif)$", n.strip(), re.I)]
    if not names:
        return None
    name = names[0]
    r = api(action="query", titles="File:" + name, prop="imageinfo", iiprop="url|size", iiurlwidth=THUMB)
    for p in r.get("query", {}).get("pages", []):
        ii = (p.get("imageinfo") or [None])[0]
        if ii and ii.get("thumburl"):
            img = dict(u=re.sub(r"\?utm_.*$", "", ii["thumburl"]), w=ii["thumbwidth"], h=ii["thumbheight"])
            if re.search(r"logo|text|\.svg$", name, re.I):
                img["l"] = 1          # logo sur fond transparent : l'appli l'affiche sur fond clair
            return img
    return None


def load_data():
    js = r"""
      global.window = global; global.localStorage = { getItem(){return null}, setItem(){} };
      const fs = require('fs'), path = require('path'), root = process.argv[1];
      require(path.join(root, 'js/core.js'));
      fs.readdirSync(path.join(root, 'data')).filter(f => /^(consoles|games-\d+)\.js$/.test(f)).sort()
        .forEach(f => require(path.join(root, 'data', f)));
      console.log(JSON.stringify({
        games: EG.games.map(g => ({ id: g.id, t: g.t, y: g.y, w: g.w })),
        consoles: EG.consoles.map(c => ({ id: c.id, n: c.n, w: c.w, cat: c.cat })),
        genres: EG.GENRES.map(g => ({ id: g.id, cats: (g.wq.match(/"[^"]+"/g) || []).map(x => x.slice(1, -1)) }))
      }));
    """
    out = subprocess.run(["node", "-e", js, ROOT], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def resolve(titles):
    """titre demandé -> dict(title, img, desc, missing, disambig)"""
    res = {}
    titles = sorted(set(t for t in titles if t))
    for i in range(0, len(titles), 50):
        chunk = titles[i:i + 50]
        r = api(action="query", titles="|".join(chunk), redirects=1,
                prop="pageimages|description|pageprops", piprop="thumbnail", pithumbsize=THUMB,
                pilicense="any", pilimit=50, ppprop="disambiguation")
        q = r.get("query", {})
        alias = {}
        for n in q.get("normalized", []) + q.get("redirects", []):
            alias[n["from"]] = n["to"]
        pages = {p["title"]: p for p in q.get("pages", [])}
        for t in chunk:
            to, hop = t, 0
            while to in alias and hop < 5:
                to, hop = alias[to], hop + 1
            p = pages.get(to, {"missing": True})
            th = p.get("thumbnail")
            res[t] = dict(
                title=to,
                img=dict(u=re.sub(r"\?utm_.*$", "", th["source"]), w=th["width"], h=th["height"]) if th else None,
                desc=p.get("description", ""),
                missing=bool(p.get("missing")),
                disambig="disambiguation" in (p.get("pageprops") or {}),
            )
        print(f"  … {min(i + 50, len(titles))}/{len(titles)} articles", file=sys.stderr, flush=True)
        time.sleep(2.5)
    return res


def main():
    data = load_data()
    games, consoles = data["games"], data["consoles"]
    info = resolve([g["w"] for g in games] + [c["w"] for c in consoles])

    images, report = {}, []
    for g in games:
        if not g["w"]:
            continue
        x = info[g["w"]]
        if x["missing"]:
            report.append(f"ARTICLE INTROUVABLE  {g['id']}: w=\"{g['w']}\"")
            continue
        if x["disambig"]:
            report.append(f"HOMONYMIE           {g['id']}: w=\"{g['w']}\" est une page d'homonymie")
        if x["title"] != g["w"]:
            report.append(f"redirection         {g['id']}: \"{g['w']}\" -> \"{x['title']}\"")
        if not x["img"]:
            x["img"] = infobox_image(x["title"])
            if x["img"]:
                report.append(f"image de secours    {g['id']}: {x['img']['u'].rsplit('/', 1)[-1]}")
        if x["img"]:
            images[g["w"]] = x["img"]
        else:
            report.append(f"sans image          {g['id']}: \"{x['title']}\"")
        m = re.search(r"\b(19[5-9]\d|20[0-4]\d)\b", x["desc"] or "")
        if m and int(m.group(1)) != g["y"]:
            report.append(f"année à vérifier    {g['id']}: saisi {g['y']}, Wikipédia « {x['desc']} »")
        if x["desc"] and not re.search(r"game|mod\b", x["desc"], re.I):
            report.append(f"est-ce un jeu ?     {g['id']}: « {x['desc']} »")
    for c in consoles:
        x = info[c["w"]]
        if x["missing"]:
            report.append(f"ARTICLE INTROUVABLE  console {c['id']}: w=\"{c['w']}\"")
        else:
            if not x["img"]:
                x["img"] = infobox_image(x["title"])
                if x["img"]:
                    report.append(f"image de secours    console {c['id']}: {x['img']['u'].rsplit('/', 1)[-1]}")
            if x["img"]:
                images[c["w"]] = x["img"]
            else:
                report.append(f"sans image          console {c['id']}")

    cats = ["Category:" + c["cat"] for c in consoles if c["cat"]] + ["Category:" + x for g in data["genres"] for x in g["cats"]]
    for i in range(0, len(cats), 50):
        r = api(action="query", titles="|".join(cats[i:i + 50]), prop="categoryinfo")
        for p in r.get("query", {}).get("pages", []):
            n = (p.get("categoryinfo") or {}).get("pages", 0)
            if p.get("missing") or not p.get("categoryinfo"):
                report.append(f"CATÉGORIE ABSENTE   {p['title']}")
            elif n == 0:
                report.append(f"catégorie-conteneur  {p['title']} (0 article direct, sous-catégories : {(p.get('categoryinfo') or {}).get('subcats')})")
        time.sleep(2.5)

    out = os.path.join(ROOT, "data", "images.js")
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* Eternal Gaming — images pré-résolues depuis Wikipédia (généré par tools/build_images.py, ne pas éditer à la main).\n"
                "   Les fichiers restent hébergés par Wikimedia ; si un lien change, l'appli le redemande à l'API. */\n")
        f.write("EG.setImages(" + json.dumps(images, ensure_ascii=False, separators=(",", ":"), sort_keys=True).replace('},"', '},\n"') + ");\n")
    print(f"{len(images)} images écrites dans data/images.js")
    print("\n".join(sorted(report)) or "aucune anomalie")


if __name__ == "__main__":
    main()
