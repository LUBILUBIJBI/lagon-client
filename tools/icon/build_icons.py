#!/usr/bin/env python3
"""Builds every Lagon icon asset from the A2 dragon geometry.

Icon generation 3 ("Neuneck"):
  * transparent background, no tile / no filled backdrop
  * the emblem (dragon + L) sits inside a bold golden NONAGON outline frame
    ("Neuneck", pointy top, rounded joins) - the Lunar-Client-style framed icon,
    just with 9 corners instead of 6
  * dragon body cyan, dorsal spikes gold (front AND behind pieces, no light-blue
    spikes any more), L gold, head in a distinct electric-blue gradient
    (no longer pale white)
  * real transparent gaps between overlapping pieces; engraved scale / face
    detail lines are dark ink
  * spikes that would sit on the golden L are suppressed in
    generate_concepts.py (letter_test=in_l_a2), behind spikes that are swallowed
    by the L are dropped there as well

Run after changing the dragon geometry:  python tools/icon/build_icons.py
"""
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import generate_concepts as gc  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ICON = os.path.join(ROOT, "assets", "branding", "icon")
COLORS = os.path.join(ROOT, "assets", "branding", "colors")
BADGE = os.path.join(ROOT, "assets", "branding", "badge")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
for d in (ICON, COLORS, BADGE):
    os.makedirs(d, exist_ok=True)

# raw emblem placement inside the unframed 512 tile (unchanged from before)
RAW_TF = "translate(254,272) scale(1.12) translate(-256,-256)"

# ---- nonagon frame geometry (512 tile user units) ----
C = 256.0
N_SIDES = 9
FRAME_RC = 233.0      # centre-line circumradius (1st vertex straight up)
FRAME_W = 28.0        # stroke width of the frame
FRAME_GAP = 8.0       # breathing room between emblem and inner frame edge
FRAME_RO = FRAME_RC + FRAME_W / 2.0
FRAME_RI = FRAME_RC * math.cos(math.pi / N_SIDES) - FRAME_W / 2.0
GENEROUS = 'x="-90" y="-90" width="692" height="692"'

# ---- palettes (Blitz is the shipped one) ----
PALETTES = {
    "blitz": {
        "name": "Blitz – Cyan + Gold + Sonnengelb",
        "desc": "Cyan-Körper, goldene Stacheln, goldenes L, Kopf in leuchtendem "
                "Sonnengelb, goldener Neuneck-Rahmen – auf transparentem Grund.",
        "dragon": ("#dff9ff", "#56dcff", "#1a74f0"),
        "head": ("#fff7b0", "#ffdc3c", "#ff9f1c"),
        "spikes": ("#fff6cc", "#ffd257", "#f09a1a"),
        "l": ("#fff2c0", "#f7c14f", "#b87512"),
        "frame": ("#fff2c0", "#f7c14f", "#c6861a"),
        "ink": "#081731",
        "pupil": "#ffffff",
    },
    "karmin": {
        "name": "Karmin – Rot + Gold",
        "desc": "Feuriges Karminrot mit goldenen Stacheln und goldenem L, "
                "Kopf in Bernstein-Orange, goldener Neuneck-Rahmen.",
        "dragon": ("#ffe2d4", "#ff5c4d", "#c2132b"),
        "head": ("#ffd58a", "#ff8a1e", "#b8430a"),
        "spikes": ("#fff0b8", "#f7c14f", "#e08914"),
        "l": ("#fff2c0", "#f7c14f", "#a8660f"),
        "frame": ("#fff0b8", "#f7c14f", "#b9770f"),
        "ink": "#210810",
        "pupil": "#fff6e8",
    },
    "violett": {
        "name": "Violett – Mystisch",
        "desc": "Violetter Blitzdrache mit hellem L, Kopf in Magenta-Violett, "
                "heller Neuneck-Rahmen.",
        "dragon": ("#f1e3ff", "#b388ff", "#5b2ce6"),
        "head": ("#ffb8f0", "#c04cff", "#5b1fd0"),
        "spikes": ("#ffffff", "#e2d4ff", "#a98cff"),
        "l": ("#ffffff", "#efe8ff", "#b9a5f2"),
        "frame": ("#ffffff", "#e2d4ff", "#a98cff"),
        "ink": "#120a28",
        "pupil": "#ffffff",
    },
    "jade": {
        "name": "Jade – Grün + Gold",
        "desc": "Jadedrache mit goldenen Stacheln und goldenem L, Kopf in "
                "tiefem Smaragd, goldener Neuneck-Rahmen.",
        "dragon": ("#e2fff4", "#45e0ad", "#0e9a74"),
        "head": ("#8ff5d6", "#1fb894", "#0b6e62"),
        "spikes": ("#fff3c4", "#f7c14f", "#d98b12"),
        "l": ("#fff2c0", "#f7c14f", "#a8660f"),
        "frame": ("#fff3c4", "#f7c14f", "#bd7c12"),
        "ink": "#04170f",
        "pupil": "#ffffff",
    },
}

SIZES = [16, 24, 32, 48, 64, 128, 256, 512]
ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]


# --------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------
def stops(colors, positions=(0.0, 0.5, 1.0)):
    return "".join(f'<stop offset="{p}" stop-color="{c}"/>' for c, p in zip(colors, positions))


def local_grad(gid, colors, x1, y1, x2, y2):
    return (f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" '
            f'x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{stops(colors)}</linearGradient>')


def nonagon_points(rc=FRAME_RC, cx=C, cy=C, n=N_SIDES, start=-90.0):
    pts = []
    for k in range(n):
        a = math.radians(start + 360.0 * k / n)
        pts.append((cx + rc * math.cos(a), cy + rc * math.sin(a)))
    return " ".join(f"{x:.2f},{y:.2f}" for x, y in pts)


def frame_svg(white=False):
    stroke = "#ffffff" if white else "url(#frameGrad)"
    return (f'<polygon points="{nonagon_points()}" fill="none" stroke="{stroke}" '
            f'stroke-width="{FRAME_W:g}" stroke-linejoin="round"/>')


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    print("wrote", path, len(text))


# --------------------------------------------------------------------------
# parts from the concept generator
# --------------------------------------------------------------------------
def get_parts():
    gc.concept_a2()
    p = dict(gc.LAST_PARTS)
    for k in ("behind_ribbons", "behind_spikes", "front_ribbons", "front_spikes",
              "sides", "cuts_front", "cuts_behind", "head_parts", "head_cuts", "bolts"):
        p[k] = list(p[k])
    # the lightning bolt of the tail is part of the front silhouette
    p["front_ribbons"] = p["front_ribbons"] + [gc.bolt_path(*b) for b in p["bolts"]]
    return p


def sides_d(p):
    return " ".join(p["sides"])


def head_group_svg(p):
    return (f'<g id="head" transform="{p["head_tf"]}">' + "".join(p["head_parts"]) + "</g>")


def mask_under(p, H=gc.HALO_FRONT):
    return f'''<mask id="underMask" maskUnits="userSpaceOnUse" {GENEROUS}>
      <rect {GENEROUS} fill="#fff"/>
      <path d="{sides_d(p)}" fill="none" stroke="#000" stroke-width="{H}" stroke-linejoin="round" stroke-linecap="butt"/>
      <use href="#head" fill="#000" stroke="#000" stroke-width="{H}" stroke-linejoin="round" stroke-linecap="round"/>
      <use href="#spikes" fill="#000" stroke="#000" stroke-width="{H}" stroke-linejoin="round" stroke-linecap="round"/>
    </mask>'''


def mask_behind(p):
    return f'''<mask id="behindMask" maskUnits="userSpaceOnUse" {GENEROUS}>
      <rect {GENEROUS} fill="#fff"/>
      <path d="{p["l_path"]}" fill="#000" stroke="#000" stroke-width="{gc.HALO_L}" stroke-linejoin="round"/>
    </mask>'''


def mask_head_gap(p, H=gc.HALO_FRONT):
    return f'''<mask id="headGapMask" maskUnits="userSpaceOnUse" {GENEROUS}>
      <rect {GENEROUS} fill="#fff"/>
      <use href="#head" fill="#000" stroke="#000" stroke-width="{H}" stroke-linejoin="round" stroke-linecap="round"/>
    </mask>'''


# --------------------------------------------------------------------------
# white variants (badge / monochrome client icon)
# --------------------------------------------------------------------------
def build_white_svg(p, tf, framed=True, cut_mask=True):
    htx = p["head_tf"]
    cw = p["cut_width"]
    head = "".join(p["head_parts"])
    spikes = "".join(f'<path d="{d}"/>' for d in p["front_spikes"])
    fronts = "".join(f'<path d="{d}"/>' for d in p["front_ribbons"])
    behind = "".join(f'<path d="{d}"/>' for d in p["behind_ribbons"] + p["behind_spikes"])
    cuts = "".join(f'<path d="{c}"/>' for c in p["cuts_front"] + p["cuts_behind"])
    head_cuts = "".join(f'<path d="{c}"/>' for c in p["head_cuts"])
    label = ("Lagon Client Logo (weiß, Neuneck-Rahmen)" if framed
             else "Lagon Client Logo (weiß, ohne Rahmen)")
    frame = frame_svg(white=True) if framed else ""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512" role="img" aria-label="{label}">
  <defs>
    <g id="head" transform="{htx}">{head}</g>
    <g id="spikes">{spikes}</g>
    <g id="front">{fronts}<use href="#spikes"/><g transform="{htx}">{head}</g></g>
    <mask id="cut" maskUnits="userSpaceOnUse" {GENEROUS}>
      <rect {GENEROUS} fill="#fff"/>
      <g fill="none" stroke="#000" stroke-width="{cw}" stroke-linecap="round">{cuts}</g>
      <g transform="{htx}"><path d="{p["eye"]}" fill="#000"/></g>
      <g transform="{htx}" fill="none" stroke="#000" stroke-width="{cw}" stroke-linecap="round">{head_cuts}</g>
    </mask>
    {mask_under(p)}
    {mask_behind(p)}
  </defs>
  {frame}
  <g transform="{tf}">
    <g mask="url(#underMask)">
      <g mask="url(#behindMask)"><g fill="#ffffff">{behind}</g></g>
    </g>
      <path d="{p["l_path"]}" fill="#ffffff" mask="url(#underMask)"/>
    <g mask="url(#cut)"><use href="#front" fill="#ffffff"/></g>
    <g transform="{htx}"><path d="{p["pupil"]}" fill="#ffffff"/></g>
  </g>
</svg>
'''


# --------------------------------------------------------------------------
# coloured variants
# --------------------------------------------------------------------------
def build_colored_svg(p, tf, pal):
    htx = p["head_tf"]
    cw = p["cut_width"]
    iw = round(cw + 0.2, 2)
    ink = pal["ink"]
    head = "".join(p["head_parts"])
    spikes = "".join(f'<path d="{d}"/>' for d in p["front_spikes"])
    fronts = "".join(f'<path d="{d}"/>' for d in p["front_ribbons"])
    behind_r = "".join(f'<path d="{d}"/>' for d in p["behind_ribbons"])
    behind_s = "".join(f'<path d="{d}"/>' for d in p["behind_spikes"])
    scale_cuts = "".join(f'<path d="{c}"/>' for c in p["cuts_front"])
    head_cuts = "".join(f'<path d="{c}"/>' for c in p["head_cuts"])

    grads = (
        local_grad("dragonGrad", pal["dragon"], 90, 90, 420, 460)
        # the head lives in its own local coordinate system (origin = base of
        # the skull, snout up-right): light at the snout, deeper toward the jaw
        + local_grad("headGrad", pal["head"], 118, -58, -40, 44)
        + local_grad("spikeGrad", pal["spikes"], 120, 60, 360, 470)
        + local_grad("lGrad", pal["l"], 180, 130, 420, 400)
        + f'<linearGradient id="frameGrad" gradientUnits="userSpaceOnUse" x1="70" y1="36" x2="450" y2="486">{stops(pal["frame"])}</linearGradient>'
    )
    front_clip = "".join(f'<path d="{d}"/>' for d in p["front_ribbons"])
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512" role="img" aria-label="Lagon Client Icon – {pal["name"]}">
  <defs>
    {grads}
    <g id="head" transform="{htx}">{head}</g>
    <g id="spikes">{spikes}</g>
    {mask_under(p)}
    {mask_behind(p)}
    {mask_head_gap(p)}
    <clipPath id="frontClip">{front_clip}</clipPath>
    <clipPath id="headClip">{head}</clipPath>
  </defs>
  {frame_svg()}
  <g transform="{tf}">
    <g mask="url(#underMask)">
      <g mask="url(#behindMask)">
        <g fill="url(#dragonGrad)">{behind_r}</g>
        <g fill="url(#spikeGrad)">{behind_s}</g>
      </g>
    </g>
    <path d="{p["l_path"]}" fill="url(#lGrad)" mask="url(#underMask)"/>
    <g mask="url(#headGapMask)">
      <g fill="url(#dragonGrad)">{fronts}</g>
      <g fill="url(#spikeGrad)">{spikes}</g>
      <g clip-path="url(#frontClip)" fill="none" stroke="{ink}" stroke-width="{iw}" stroke-linecap="round">{scale_cuts}</g>
    </g>
    <g transform="{htx}">
      <g fill="url(#headGrad)">{head}</g>
      <g clip-path="url(#headClip)">
        <path d="{p["eye"]}" fill="{ink}"/>
        <g fill="none" stroke="{ink}" stroke-width="{iw}" stroke-linecap="round">{head_cuts}</g>
      </g>
      <path d="{p["pupil"]}" fill="{pal["pupil"]}"/>
    </g>
  </g>
</svg>
'''


# --------------------------------------------------------------------------
# rendering
# --------------------------------------------------------------------------
def _url(path):
    return "file:///" + path.replace("\\", "/").replace(" ", "%20")


def render_svg_png(svg_path, png_path, size, bg="transparent"):
    """Renders an SVG file through headless Chrome at size x size pixels."""
    tmp = tempfile.mkdtemp(prefix="lagonr")
    html = os.path.join(tmp, "r.html")
    bg_css = "transparent" if bg == "transparent" else bg
    with open(html, "w", encoding="utf-8") as f:
        f.write("<!doctype html><html><head><style>"
                f"html,body{{margin:0;background:{bg_css};overflow:hidden}}"
                f"img{{display:block;width:{size}px;height:{size}px}}"
                f"</style></head><body><img src=\"{_url(svg_path)}\"></body></html>")
    args = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
            "--force-device-scale-factor=1",
            f"--user-data-dir={os.path.join(tempfile.gettempdir(), 'lagon-chrome')}"]
    if bg == "transparent":
        args.append("--default-background-color=00000000")
    args += [f"--window-size={size},{size}", f"--screenshot={png_path}", _url(html)]
    subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)


def render_html_png(html_path, png_path, w, h, transparent=False):
    args = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
            "--force-device-scale-factor=1",
            f"--user-data-dir={os.path.join(tempfile.gettempdir(), 'lagon-chrome')}"]
    if transparent:
        args.append("--default-background-color=00000000")
    args += [f"--window-size={w},{h}", f"--screenshot={png_path}", _url(html_path)]
    subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)


# --------------------------------------------------------------------------
# emblem fit inside the nonagon
# --------------------------------------------------------------------------
def fit_emblem(p, tmp):
    """Finds scale + centre so the emblem sits evenly inside the nonagon.

    The unframed white emblem is rendered once; its support values in the 9
    edge normals give the smallest max-distance centre and the largest scale
    that keeps FRAME_GAP units of padding to every inner frame edge.
    """
    raw_svg = os.path.join(tmp, "fit-plain.svg")
    raw_png = os.path.join(tmp, "fit-plain.png")
    write(raw_svg, build_white_svg(p, RAW_TF, framed=False))
    render_svg_png(raw_svg, raw_png, 1024)
    im = np.array(Image.open(raw_png).convert("RGBA"))
    ys, xs = np.nonzero(im[:, :, 3] > 128)
    pts = np.stack([(xs + 0.5) / 2.0, (ys + 0.5) / 2.0], axis=1)   # 512 tile coords
    normals = [(math.cos(math.radians(-70.0 + 40.0 * k)),
                math.sin(math.radians(-70.0 + 40.0 * k))) for k in range(N_SIDES)]
    h = [float(np.max(pts[:, 0] * nx + pts[:, 1] * ny)) for nx, ny in normals]
    bx = (float(pts[:, 0].min()) + float(pts[:, 0].max())) / 2.0
    by = (float(pts[:, 1].min()) + float(pts[:, 1].max())) / 2.0

    def max_support(cx, cy):
        return max(hi - (nx * cx + ny * cy) for hi, (nx, ny) in zip(h, normals))

    best = None
    for dx in np.arange(-16.0, 16.01, 0.25):
        for dy in np.arange(-16.0, 16.01, 0.25):
            cx, cy = bx + dx, by + dy
            m = max_support(cx, cy)
            if best is None or m < best[0]:
                best = (m, cx, cy)
    ms, cx, cy = best
    k = (FRAME_RI - FRAME_GAP) / ms
    fit_tf = (f"translate({C:g},{C:g}) scale({k:.5f}) "
              f"translate({-cx:.2f},{-cy:.2f})")
    print(f"emblem fit: centre=({cx:.1f},{cy:.1f}) max-support={ms:.1f} "
          f"scale={k:.4f} frame inner radius={FRAME_RI:.1f}")
    return fit_tf + " " + RAW_TF, (cx, cy, k, ms)


# --------------------------------------------------------------------------
# preview pages
# --------------------------------------------------------------------------
def write_colors_index():
    cards = []
    for key, p in PALETTES.items():
        cards.append(f'''
    <div class="card">
      <div class="stage"><img src="lagon-{key}.svg" alt="{p["name"]}"></div>
      <div class="name">{p["name"]}</div>
      <p class="desc">{p["desc"]}</p>
    </div>''')
    html = f'''<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Lagon Client – Farbvarianten</title>
<style>
  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; background: #080b13; color: #e9edf6; font-family: "Segoe UI", system-ui, sans-serif; overflow: hidden; }}
  .wrap {{ width: 1600px; height: 592px; padding: 26px 36px 24px; }}
  h1 {{ font-size: 25px; font-weight: 600; margin: 0 0 4px; }}
  .sub {{ margin: 0 0 18px; color: #8b94a8; font-size: 13.5px; }}
  .grid {{ display: flex; gap: 18px; }}
  .card {{ flex: 1; background: #111a2d; border: 1px solid #ffffff10; border-radius: 22px; padding: 14px 14px 14px; }}
  .stage {{ background: radial-gradient(circle at 50% 38%, #172a4d, #0a1324 78%); border-radius: 16px; padding: 10px; }}
  .stage img {{ width: 100%; height: auto; display: block; }}
  .name {{ font-size: 17px; font-weight: 600; margin: 12px 2px 4px; }}
  .desc {{ font-size: 12.5px; line-height: 1.45; color: #aab3c5; margin: 0 2px; min-height: 54px; }}
</style></head>
<body><div class="wrap">
  <h1>Lagon Client – Farbvarianten</h1>
  <p class="sub">Vier Paletten mit goldenem Neuneck-Rahmen (9 Ecken, Spitze oben). Der Hintergrund der Icons ist transparent – die Kartenfläche ist nur die Vorschau.</p>
  <div class="grid">{"".join(cards)}
  </div>
</div></body></html>
'''
    path = os.path.join(COLORS, "index.html")
    write(path, html)
    return path


def showcase_html():
    return r'''<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Lagon Client – Icon</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;background:#080b13;color:#e9edf6;font-family:"Segoe UI",system-ui,sans-serif;overflow:hidden}
  .wrap{width:1500px;height:720px;display:flex;gap:34px;align-items:center;padding:28px 38px}
  .hero{width:450px;height:450px;border-radius:34px;background:radial-gradient(circle at 50% 38%,#16294d,#091222 76%);border:1px solid #ffffff12;display:flex;align-items:center;justify-content:center;flex:none}
  .hero img{width:410px;height:410px;display:block}
  .right{display:flex;flex-direction:column;gap:14px;flex:1}
  h1{font-size:30px;margin:0;font-weight:600}
  .sub{color:#8b94a8;font-size:14.5px;margin:0;line-height:1.45}
  h2{font-size:11.5px;letter-spacing:1.4px;color:#5fe3ff;margin:4px 0 0;font-weight:600}
  .row{display:flex;align-items:flex-end;gap:20px;background:#0d1526;border:1px solid #ffffff10;border-radius:16px;padding:14px 18px}
  .row span{display:block;text-align:center;color:#6f7a90;font-size:11px;margin-top:6px}
  .bgs{display:flex;gap:12px}
  .bg{width:104px;height:104px;border-radius:16px;display:flex;align-items:center;justify-content:center;border:1px solid #ffffff18;position:relative}
  .bg img{width:84px;height:84px;display:block}
  .bg i{position:absolute;left:8px;bottom:6px;font-style:normal;font-size:10px;color:#7b879c}
  .pal{display:flex;gap:10px}
  .sw{width:92px;height:40px;border-radius:10px;border:1px solid #ffffff22}
  .cap{font-size:11px;color:#8b94a8;text-align:center;margin-top:3px}
  .files{font-size:13px;color:#aab3c5;line-height:1.55}
  .files code{color:#5fe3ff;background:#101624;padding:1px 6px;border-radius:6px}
</style></head>
<body><div class="wrap">
  <div class="hero"><img src="lagon-icon.svg" alt="Lagon Client Icon"></div>
  <div class="right">
    <h1>Lagon Client – finales Icon</h1>
    <p class="sub">Palette „Blitz“: Cyan-Blitzdrache, goldene Stacheln, goldenes L, Kopf in Sonnengelb – eingefasst von einem goldenen <b>Neuneck-Rahmen</b> (9 Ecken, Spitze oben). Hintergrund: transparent.</p>
    <h2>GRÖSSEN (TRANSPARENTE PNGs)</h2>
    <div class="row">
      <div><img src="lagon-icon-128.png" width="128" height="128"><span>128</span></div>
      <div><img src="lagon-icon-64.png" width="64" height="64"><span>64</span></div>
      <div><img src="lagon-icon-48.png" width="48" height="48"><span>48</span></div>
      <div><img src="lagon-icon-32.png" width="32" height="32"><span>32</span></div>
      <div><img src="lagon-icon-24.png" width="24" height="24"><span>24</span></div>
      <div><img src="lagon-icon-16.png" width="16" height="16"><span>16</span></div>
    </div>
    <h2>TRANSPARENZ (Icon auf verschiedenen Untergründen)</h2>
    <div class="bgs">
      <div class="bg" style="background:#0b1e3a"><img src="lagon-icon.svg"></div>
      <div class="bg" style="background:#000"><img src="lagon-icon.svg"></div>
      <div class="bg" style="background:linear-gradient(135deg,#16305e,#0a1324)"><img src="lagon-icon.svg"></div>
      <div class="bg" style="background:#e9edf6"><img src="lagon-icon.svg"></div>
      <div class="bg" style="background:linear-gradient(135deg,#1b8cff,#5fe3ff)"><img src="lagon-icon.svg"></div>
    </div>
    <div class="pal">
      <div><div class="sw" style="background:linear-gradient(135deg,#fff2c0,#f7c14f,#c6861a)"></div><div class="cap">Rahmen Gold</div></div>
      <div><div class="sw" style="background:linear-gradient(135deg,#dff9ff,#56dcff,#1a74f0)"></div><div class="cap">Drache Cyan</div></div>
      <div><div class="sw" style="background:linear-gradient(135deg,#fff7b0,#ffdc3c,#ff9f1c)"></div><div class="cap">Kopf Sonnengelb</div></div>
      <div><div class="sw" style="background:linear-gradient(135deg,#fff6cc,#ffd257,#f09a1a)"></div><div class="cap">Stacheln Gold</div></div>
      <div><div class="sw" style="background:linear-gradient(135deg,#fff2c0,#f7c14f,#b87512)"></div><div class="cap">L Gold</div></div>
    </div>
    <div class="files">
      Dateien in <code>assets\branding\icon\</code>:
      <code>lagon-icon.svg</code> · <code>lagon-icon.ico</code> (16–256 px) · <code>lagon-icon-16…512.png</code>
    </div>
  </div>
</div></body></html>
'''


def white_sheet_html():
    return r'''<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Lagon Client – weißes Client-Icon</title>
<style>
  *{box-sizing:border-box} html,body{margin:0;background:#080b13;color:#e9edf6;font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden}
  .wrap{width:1180px;height:650px;padding:28px 36px;display:flex;gap:32px}
  .left{display:flex;flex-direction:column;gap:12px;align-items:center}
  .big{width:420px;height:420px;border-radius:28px;background:radial-gradient(circle at 50% 40%,#12264a,#081426 70%);border:1px solid #ffffff14;display:flex;align-items:center;justify-content:center}
  .big img{width:370px;height:370px;display:block}
  .cap{font-size:12.5px;color:#8b94a8}
  .right{flex:1;display:flex;flex-direction:column;gap:12px;padding-top:2px}
  h1{font-size:25px;margin:0;font-weight:600}
  .sub{margin:0;color:#9aa5b8;font-size:13.5px;line-height:1.5}
  h2{font-size:12px;letter-spacing:1.4px;color:#5fe3ff;margin:6px 0 0;font-weight:600}
  .sizes{display:flex;align-items:flex-end;gap:16px;background:#0d1526;border:1px solid #ffffff10;border-radius:14px;padding:14px 18px}
  .sizes span{display:block;text-align:center;font-size:11px;color:#6f7a90;margin-top:6px}
  .bgs{display:flex;gap:12px}
  .bg{width:112px;height:104px;border-radius:16px;display:flex;align-items:center;justify-content:center;border:1px solid #ffffff18}
  .bg img{width:80px;height:80px;display:block}
  .files{font-size:12.5px;color:#aab3c5;line-height:1.6}
  .code{color:#5fe3ff;background:#101624;padding:1px 6px;border-radius:6px}
  .note{font-size:12px;color:#f7c14f;background:#f7c14f14;border:1px solid #f7c14f33;border-radius:10px;padding:8px 11px;line-height:1.45}
</style></head>
<body><div class="wrap">
  <div class="left"><div class="big"><img src="lagon-icon-white.svg"></div><div class="cap">Vorschau auf Nachtblau (Hintergrund im Bild ist nur die Vorschau)</div></div>
  <div class="right">
    <h1>Weißes Client-Icon – mit Neuneck-Rahmen</h1>
    <p class="sub">Reinweißes Emblem + <b>weißer Neuneck-Rahmen</b> (9 Ecken, Spitze oben – wie der Lunar-Rahmen um das Logo, nur als Neuneck), <b>komplett transparenter Hintergrund</b> – nur Rahmen und Emblem sind sichtbar.</p>
    <h2>GRÖSSEN (transparente PNGs)</h2>
    <div class="sizes">
      <div><img src="lagon-icon-white-128.png" width="128" height="128"><span>128</span></div>
      <div><img src="lagon-icon-white-64.png" width="64" height="64"><span>64</span></div>
      <div><img src="lagon-icon-white-48.png" width="48" height="48"><span>48</span></div>
      <div><img src="lagon-icon-white-32.png" width="32" height="32"><span>32</span></div>
      <div><img src="lagon-icon-white-24.png" width="24" height="24"><span>24</span></div>
      <div><img src="lagon-icon-white-16.png" width="16" height="16"><span>16</span></div>
    </div>
    <h2>TRANSPARENZ (Icon auf verschiedenen Untergründen)</h2>
    <div class="bgs">
      <div class="bg" style="background:#0b1e3a"><img src="lagon-icon-white.svg"></div>
      <div class="bg" style="background:#000"><img src="lagon-icon-white.svg"></div>
      <div class="bg" style="background:linear-gradient(135deg,#1b8cff,#5fe3ff)"><img src="lagon-icon-white.svg"></div>
      <div class="bg" style="background:linear-gradient(135deg,#b87512,#ffd257)"><img src="lagon-icon-white.svg"></div>
      <div class="bg" style="background:#e9edf6"><img src="lagon-icon-white.svg"></div>
    </div>
    <div class="files"><span class="code">lagon-icon-white.svg</span> · <span class="code">lagon-icon-white-16…512.png</span> (transparent) · <span class="code">lagon-icon-white-plain.svg</span> (ohne Rahmen)</div>
    <div class="note">Reinweiß heißt: auf weißen Flächen ist es unsichtbar – gedacht für die dunkle Launcher-/HUD-Oberfläche und als Badge vor Spielernamen.</div>
  </div>
</div></body></html>
'''


def redesign_html():
    bullets = [
        ("Hintergrund weg", "Keine Nachtblau-Kachel mehr – außen und in allen Zwischenräumen ist das Icon transparent."),
        ("Neuneck-Rahmen", "Goldener Rahmen mit 9 Ecken (Spitze oben, runde Ecken) wie der Lunar-Hexagon-Rahmen – nur als Neuneck."),
        ("Kopf nicht mehr weiß", "Der Drachenkopf leuchtet jetzt in einem eigenen Sonnengelb-Verlauf (#fff7b0 → #ffdc3c → #ff9f1c) und hebt sich klar vom hellen Cyan-Hals ab."),
        ("Stacheln alle gold", "Die zwei hellblauen Stacheln rechts am Stamm sind jetzt gold; die 5 unsichtbaren/verkümmerten Stacheln auf der Rückseite und der blaue Stachel in der Schweifrolle sind entfernt."),
        ("Stacheln auf dem L – mit klarer Kante", "Die 10 Stacheln auf Stamm (4) und Fußbalken (6) sind wieder drin. Rund um jeden Stachel schneidet eine transparente Lücke ins L – so bleibt jeder Stachel ein eigener goldener Stachel und verschmilzt nicht mit dem L."),
        ("Saubere Linien", "Die Schuppenlinien laufen jetzt als dunkle Tusche-Linien exakt im Körper weiter (vorher waren sie über dem L als goldene Schlitze zu sehen)."),
    ]
    lis = "".join(f"<li><b>{t}</b><span>{d}</span></li>" for t, d in bullets)
    return f'''<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Lagon Client – Icon mit Neuneck-Rahmen</title>
<style>
  *{{box-sizing:border-box}} html,body{{margin:0;background:#080b13;color:#e9edf6;font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden}}
  .wrap{{width:1560px;height:600px;padding:22px 34px}}
  h1{{font-size:25px;font-weight:600;margin:0 0 3px}}
  .sub{{color:#8b94a8;font-size:13.5px;margin:0 0 14px}}
  .row{{display:flex;gap:20px;align-items:stretch}}
  .panel{{background:#0d1526;border:1px solid #ffffff10;border-radius:20px;padding:12px 12px 10px;flex:none}}
  .shot{{width:400px;height:400px;border-radius:14px;overflow:hidden;position:relative}}
  .old .shot{{background:#0b1730}}
  .old .shot img{{width:400px;height:400px;display:block}}
  .new .shot{{background:radial-gradient(circle at 50% 38%,#16294d,#091222 76%)}}
  .new .shot img{{width:400px;height:400px;display:block}}
  .cap{{font-size:12.5px;color:#aab3c5;margin-top:8px;padding:0 4px 4px;line-height:1.4;max-width:400px}}
  .cap b{{font-weight:600}}
  .old .cap b{{color:#ff8a7a}}
  .new .cap b{{color:#5fe3ff}}
  .text{{flex:1;min-width:0;background:#0d1526;border:1px solid #ffffff10;border-radius:20px;padding:16px 20px}}
  .text h2{{font-size:15px;margin:0 0 8px;font-weight:600;color:#f7c14f}}
  ul{{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}}
  li{{font-size:13px;line-height:1.45;color:#aab3c5;padding-left:16px;position:relative}}
  li:before{{content:"";position:absolute;left:0;top:7px;width:7px;height:7px;border-radius:50%;background:#5fe3ff}}
  li b{{color:#e9edf6;font-weight:600;display:block}}
</style></head>
<body><div class="wrap">
  <h1>Icon-Überarbeitung – Neuneck-Rahmen, Hintergrund weg, Kopf in Sonnengelb, Stacheln korrigiert</h1>
  <p class="sub">Links das alte Icon, daneben der neue Stand (Palette „Blitz“). Die Kachelflächen in den Vorschauen sind nur Hintergründe – die Icon-Dateien selbst sind transparent.</p>
  <div class="row">
    <div class="panel old"><div class="shot"><img src="_icon-before-nonagon.png"></div><div class="cap"><b>Vorher:</b> Nachtblau-Kachel, weißer Kopf, hellblaue Stacheln rechts am Stamm, Stacheln auf dem L, goldene Schnitt-Reste über dem L</div></div>
    <div class="panel new"><div class="shot"><img src="lagon-icon.svg"></div><div class="cap"><b>Jetzt:</b> transparenter Grund, goldener Neuneck-Rahmen, Sonnengelb-Kopf, alle Stacheln gold – auch auf dem L mit klarer Kante, saubere Tusche-Linien</div></div>
    <div class="text">
      <h2>Was sich geändert hat</h2>
      <ul>{lis}</ul>
    </div>
  </div>
</div></body></html>
'''


def badge_nametag_html():
    return r'''<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Lagon Badge – Nametag-Vorschau</title>
<style>
  *{box-sizing:border-box} html,body{margin:0;background:#080b13;color:#e9edf6;font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden}
  .wrap{width:1180px;height:640px;padding:26px 34px}
  h1{font-size:24px;font-weight:600;margin:0 0 4px}
  .sub{color:#8b94a8;font-size:13.5px;margin:0 0 18px}
  .sky{height:250px;border-radius:20px;background:linear-gradient(180deg,#7e9be9 0%,#8ba7ee 55%,#9db5f2 100%);display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden}
  .sky:before{content:"";position:absolute;left:0;right:0;bottom:0;height:70px;background:linear-gradient(180deg,#6fae4a,#5d9a3c)}
  .plaque{position:relative;display:flex;align-items:center;gap:14px;background:rgba(20,26,44,.62);border-radius:6px;padding:10px 22px 10px 14px;box-shadow:0 3px 0 rgba(0,0,0,.25)}
  .plaque img{width:78px;height:78px;display:block;image-rendering:auto}
  .name{font-family:Consolas,'Cascadia Mono',monospace;font-weight:700;font-size:46px;letter-spacing:1px;color:#fff;text-shadow:3px 3px 0 rgba(0,0,0,.55)}
  .row{display:flex;gap:18px;margin-top:18px}
  .card{flex:1;background:#0d1526;border:1px solid #ffffff10;border-radius:16px;padding:14px 16px}
  .card h2{font-size:11.5px;letter-spacing:1.3px;color:#5fe3ff;margin:0 0 10px;font-weight:600}
  .gui{display:flex;align-items:flex-end;gap:26px}
  .g{text-align:center}
  .g .box{display:flex;align-items:center;justify-content:center;height:84px}
  .g span{display:block;font-size:11px;color:#8794ab;margin-top:6px}
  .files{font-size:12.5px;color:#aab3c5;line-height:1.7;margin-top:16px}
  .code{color:#5fe3ff;background:#101624;padding:1px 6px;border-radius:6px}
  .note{font-size:12px;color:#f7c14f;background:#f7c14f14;border:1px solid #f7c14f33;border-radius:10px;padding:8px 11px;line-height:1.45;margin-top:12px}
</style></head>
<body><div class="wrap">
  <h1>Lagon-Badge – hochauflösende Textur</h1>
  <p class="sub">Weißes Emblem im Neuneck-Rahmen als Badge vor dem Spielernamen (Nametag / Tab-Liste / Chat). Hier mit 256-px-Textur in der Vorschau.</p>
  <div class="sky">
    <div class="plaque"><img src="lagon-badge-256.png"><span class="name">Lubi</span></div>
  </div>
  <div class="row">
    <div class="card">
      <h2>BADGE-GRÖSSEN IM SPIEL (GERÄTEPIXEL BEI GUI-SCALE 2)</h2>
      <div class="gui">
        <div class="g"><div class="box"><img src="lagon-badge-128.png" width="32" height="32"></div><span>16 GUI-px<br>= 32 Gerätepixel</span></div>
        <div class="g"><div class="box"><img src="lagon-badge-128.png" width="40" height="40"></div><span>20 GUI-px<br>= 40 Gerätepixel</span></div>
        <div class="g"><div class="box"><img src="lagon-badge-128.png" width="48" height="48"></div><span>24 GUI-px<br>= 48 Gerätepixel</span></div>
        <div class="g"><div class="box"><img src="lagon-badge-128.png" width="64" height="64"></div><span>32 GUI-px<br>= 64 Gerätepixel</span></div>
      </div>
    </div>
    <div class="card" style="flex:.9">
      <h2>TEXTUREN</h2>
      <div class="gui" style="align-items:center;gap:20px">
        <div class="g"><div class="box" style="height:64px"><img src="lagon-badge-32.png" width="32" height="32"></div><span>32</span></div>
        <div class="g"><div class="box" style="height:64px"><img src="lagon-badge-64.png" width="64" height="64"></div><span>64</span></div>
        <div class="g"><div class="box" style="height:64px"><img src="lagon-badge-128.png" width="64" height="64"></div><span>128 (Master)</span></div>
        <div class="g"><div class="box" style="height:64px"><img src="lagon-badge-256.png" width="64" height="64"></div><span>256</span></div>
      </div>
      <div class="note">Die Badge-Textur ist unabhängig von der Schriftgröße: 128×128 px Master (Neuneck-Rahmen + Emblem), im Spiel auf 16–24 GUI-Pixel gezeichnet → bei GUI-Scale 2–4 immer scharf, kein Pixelbrei.</div>
    </div>
  </div>
  <div class="files"><span class="code">lagon-badge.svg</span> · <span class="code">lagon-badge-{32,64,128,256}.png</span> (transparent, mit Neuneck-Rahmen) in <span class="code">assets\branding\badge\</span></div>
</div></body></html>
'''


# --------------------------------------------------------------------------
# main build
# --------------------------------------------------------------------------
def build_ico():
    order = sorted(ICO_SIZES, reverse=True)
    data = [open(os.path.join(ICON, f"lagon-icon-{s}.png"), "rb").read() for s in order]
    header = struct.pack("<HHH", 0, 1, len(order))
    offset = 6 + 16 * len(order)
    entries = b""
    for s, d in zip(order, data):
        w = 0 if s >= 256 else s
        entries += struct.pack("<BBBBHHII", w, w, 0, 0, 1, 32, len(d), offset)
        offset += len(d)
    ico = os.path.join(ICON, "lagon-icon.ico")
    with open(ico, "wb") as f:
        f.write(header + entries + b"".join(data))
    print("ico", os.path.getsize(ico), "frames", [(s, len(d)) for s, d in zip(order, data)])


def main():
    tmp = tempfile.mkdtemp(prefix="lagonbuild")
    p = get_parts()
    print(f"parts: front spikes={len(p['front_spikes'])} behind spikes={len(p['behind_spikes'])} "
          f"front ribbons={len(p['front_ribbons'])} cuts front={len(p['cuts_front'])}")

    # 1) fit the emblem into the nonagon (measures the raw white emblem once)
    total_tf, fitinfo = fit_emblem(p, tmp)

    # 2) coloured palettes -> assets/branding/colors
    for key, pal in PALETTES.items():
        svg = build_colored_svg(p, total_tf, pal)
        svg_path = os.path.join(COLORS, f"lagon-{key}.svg")
        write(svg_path, svg)
        render_svg_png(svg_path, os.path.join(COLORS, f"lagon-{key}.png"), 1024)
    idx = write_colors_index()
    render_html_png(idx, os.path.join(COLORS, "sheet-colors.png"), 1600, 592)

    # 3) final Blitz icon -> assets/branding/icon
    blitz_src = os.path.join(COLORS, "lagon-blitz.svg")
    icon_svg = os.path.join(ICON, "lagon-icon.svg")
    shutil.copyfile(blitz_src, icon_svg)
    for s in SIZES:
        render_svg_png(icon_svg, os.path.join(ICON, f"lagon-icon-{s}.png"), s)
        print("png", s, os.path.getsize(os.path.join(ICON, f"lagon-icon-{s}.png")))
    build_ico()

    # 4) white variants (framed nonagon + plain) -> assets/branding/icon
    white_svg_path = os.path.join(ICON, "lagon-icon-white.svg")
    white_plain_path = os.path.join(ICON, "lagon-icon-white-plain.svg")
    write(white_svg_path, build_white_svg(p, total_tf, framed=True))
    write(white_plain_path, build_white_svg(p, RAW_TF, framed=False))
    for s in SIZES:
        render_svg_png(white_svg_path, os.path.join(ICON, f"lagon-icon-white-{s}.png"), s)
        print("white png", s, os.path.getsize(os.path.join(ICON, f"lagon-icon-white-{s}.png")))
    render_svg_png(white_svg_path, os.path.join(ICON, "lagon-icon-white-frame-preview.png"), 1024, "#0b1e3a")
    render_svg_png(white_plain_path, os.path.join(ICON, "lagon-icon-white-preview.png"), 1024, "#0b1e3a")

    # 5) badge -> assets/branding/badge
    badge_svg = os.path.join(BADGE, "lagon-badge.svg")
    shutil.copyfile(white_svg_path, badge_svg)
    for s in (32, 64, 128, 256):
        render_svg_png(badge_svg, os.path.join(BADGE, f"lagon-badge-{s}.png"), s)
        print("badge", s, os.path.getsize(os.path.join(BADGE, f"lagon-badge-{s}.png")))
    bhtml = os.path.join(BADGE, "badge-nametag.html")
    write(bhtml, badge_nametag_html())
    render_html_png(bhtml, os.path.join(BADGE, "badge-nametag.png"), 1180, 640)

    # 6) preview sheets in assets/branding/icon
    shtml = os.path.join(ICON, "showcase.html")
    write(shtml, showcase_html())
    render_html_png(shtml, os.path.join(ICON, "showcase.png"), 1500, 720)

    whtml = os.path.join(ICON, "white-frame-sheet.html")
    write(whtml, white_sheet_html())
    render_html_png(whtml, os.path.join(ICON, "white-frame-sheet.png"), 1180, 650)

    rhtml = os.path.join(ICON, "icon-redesign.html")
    write(rhtml, redesign_html())
    render_html_png(rhtml, os.path.join(ICON, "icon-redesign.png"), 1560, 600)

    # 7) refresh the head-redesign sheet so its "current icon" panel shows the new icon
    hhtml = os.path.join(ICON, "head-redesign.html")
    if os.path.exists(hhtml):
        render_html_png(hhtml, os.path.join(ICON, "head-redesign.png"), 1700, 640)
        # the sheet's third panel used lagon-icon-512.png (now transparent) -> put it on the panel colour
    print("done")


if __name__ == "__main__":
    main()
