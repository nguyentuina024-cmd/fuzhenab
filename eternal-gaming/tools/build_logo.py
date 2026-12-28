#!/usr/bin/env python3
"""Génère le logo Eternal Gaming (SVG) : rond blanc sur bleu dégradé vers le noir, lettres E et G noires, style « gaming ».

Usage : python3 tools/build_logo.py   (écrit assets/logo.svg et assets/icons/logo-maskable.svg ; mark() donne la version compacte collée dans l'en-tête de index.html ;
les PNG de assets/icons/ sont ensuite tirés de ces SVG, aux tailles 512, 192 et 64 px)
"""
E = "M14,0 H120 L108,36 H36 V72 H98 L86,108 H36 V144 H120 L108,180 H14 L0,166 V14 Z"
G = "M22,0 H120 L108,36 H44 L36,44 V136 L44,144 H84 V112 H60 L72,78 H120 V158 L98,180 H22 L0,158 V22 Z"
WAVE = ("<pattern id='w' width='96' height='48' patternUnits='userSpaceOnUse'><g fill='none' stroke='#fff' stroke-width='1.6' opacity='.06'>"
        + "".join(f"<circle cx='{x}' cy='{y}' r='{r}'/>" for (x, y) in [(48, 0), (0, 24), (96, 24), (48, 48)] for r in (46, 34, 22, 10))
        + "</g></pattern>")

def letters(cx, cy, scale, fill="#04060d", cut=True):
    w, h, gap = 120, 180, 24
    tot = 2 * w + gap
    g = (f"<g transform='translate({cx} {cy}) scale({scale}) skewX(-10) translate({-tot/2} {-h/2})' fill='{fill}'>"
         f"<path d='{E}'/><path transform='translate({w+gap} 0)' d='{G}'/></g>")
    return g

def icon(radius=112, circle=182, scale=0.93, waves=True):
    return f"""<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512' width='512' height='512'>
<defs>
<linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#1b5ef7'/><stop offset='.28' stop-color='#0a3fd0'/><stop offset='.56' stop-color='#041c78'/><stop offset='.82' stop-color='#020b33'/><stop offset='1' stop-color='#000209'/></linearGradient>
<radialGradient id='gl' cx='.5' cy='-.05' r='.75'><stop offset='0' stop-color='#6fa0ff' stop-opacity='.85'/><stop offset='1' stop-color='#6fa0ff' stop-opacity='0'/></radialGradient>
<radialGradient id='halo' cx='.5' cy='.5' r='.5'><stop offset='.86' stop-color='#9cc0ff' stop-opacity='.55'/><stop offset='1' stop-color='#9cc0ff' stop-opacity='0'/></radialGradient>
{WAVE if waves else ''}
</defs>
<rect width='512' height='512' rx='{radius}' fill='url(#bg)'/>
<rect width='512' height='512' rx='{radius}' fill='url(#gl)'/>
{"<rect width='512' height='512' rx='%d' fill='url(#w)'/>" % radius if waves else ''}
<circle cx='256' cy='256' r='{circle + 26}' fill='url(#halo)'/>
<circle cx='256' cy='256' r='{circle}' fill='#fff'/>
{letters(256, 256, scale)}
</svg>"""

def mark():
    # version compacte pour l'en-tête : rond blanc + lettres, sans fond (le fond est celui de l'appli)
    return f"""<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='50' fill='#fff'/>{letters(50, 50, 0.255)}</svg>"""

if __name__ == "__main__":
    import sys
    import os
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")
    os.makedirs(out + "/icons", exist_ok=True)
    open(out + "/logo.svg", "w").write(icon())
    open(out + "/icons/logo-maskable.svg", "w").write(icon(radius=0, circle=150, scale=0.77))
    print("logo.svg et icons/logo-maskable.svg écrits dans", out)
