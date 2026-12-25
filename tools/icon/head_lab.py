#!/usr/bin/env python3
"""Lab for iterating on the dragon head only: renders full-icon previews
(real A2 body/L/tail, swapped head) plus a zoomed head crop."""
import math
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import generate_concepts as gc  # noqa: E402

OUT = os.path.join(HERE, "_lab")
os.makedirs(OUT, exist_ok=True)
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def catmull_cmds(points, tension=1.0, move=True):
    """Open Catmull-Rom spline through points as cubic commands (no closing)."""
    n = len(points)
    out = [f"M{points[0][0]:.1f},{points[0][1]:.1f}"] if move else []
    for i in range(n - 1):
        p0 = points[i - 1] if i > 0 else points[i]
        p1 = points[i]
        p2 = points[i + 1]
        p3 = points[i + 2] if i + 2 < n else points[i + 1]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6 * tension,
              p1[1] + (p2[1] - p0[1]) / 6 * tension)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6 * tension,
              p2[1] - (p3[1] - p1[1]) / 6 * tension)
        out.append(f"C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}")
    return " ".join(out)


def outline(top, back, tension=0.95):
    """Closed outline: smooth top contour to a sharp tip, then a smooth
    second contour back (both share the tip; the join stays a sharp corner)."""
    return " ".join([catmull_cmds(top, tension),
                     catmull_cmds(back, tension, move=False), "Z"])


def strand(bx, by, tx, ty, w, bend=0.0, n=12):
    """Curved, tapered lock from base (bx, by) to a sharp tip (tx, ty).
    w = base width, bend = sideways bow of the centreline (px)."""
    dx, dy = tx - bx, ty - by
    L = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / L, dx / L
    cx, cy = (bx + tx) / 2 + nx * bend, (by + ty) / 2 + ny * bend
    left, right = [], []
    for i in range(n + 1):
        t = i / n
        x = (1 - t) ** 2 * bx + 2 * (1 - t) * t * cx + t * t * tx
        y = (1 - t) ** 2 * by + 2 * (1 - t) * t * cy + t * t * ty
        ux = 2 * (1 - t) * (cx - bx) + 2 * t * (tx - cx)
        uy = 2 * (1 - t) * (cy - by) + 2 * t * (ty - cy)
        ul = math.hypot(ux, uy) or 1.0
        px, py = -uy / ul, ux / ul
        hw = w / 2 * (1 - t) ** 0.8
        left.append((x + px * hw, y + py * hw))
        right.append((x - px * hw, y - py * hw))
    pts = left + right[::-1]
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + " Z"


def variant_f():
    """Chinese dragon looking UP: lifted snout with a curled nose bulb, heavy
    brow crest, upturned roaring mouth, sabre fangs, swept-back mane locks and
    a three-strand chin beard; engraved detail lines (nostril scroll, lip
    crease, cheek scales, jaw groove)."""
    parts = []

    # ---- upper skull + snout, axis ~ -33 deg local ----
    top = [(-30, -8), (-24, -26), (-10, -40), (6, -48), (22, -56), (34, -68),
           (46, -65), (58, -63), (72, -62), (88, -65), (104, -71), (120, -77),
           (137, -82), (152, -79)]
    lip = [(152, -79), (151, -69), (139, -63), (126, -56), (112, -49),
           (98, -41), (84, -33), (70, -25), (56, -17), (44, -10), (34, -3)]
    cheek = [(34, -3), (28, 8), (18, 18), (2, 22), (-16, 22), (-30, 18)]
    d = " ".join([catmull_cmds(top, 0.9), catmull_cmds(lip, 0.9, move=False),
                  catmull_cmds(cheek, 0.9, move=False), "Z"])
    parts.append(f'<path d="{d}"/>')

    # ---- lower jaw: floor, tip, underside ----
    floor = [(30, 12), (46, 9), (62, 8), (80, 9), (98, 13), (116, 18), (133, 24)]
    under = [(133, 24), (125, 32), (110, 37), (92, 39), (74, 39), (58, 38),
             (46, 36), (34, 34), (20, 28), (6, 24), (-14, 22), (-30, 20)]
    d = " ".join([catmull_cmds(floor, 0.9), catmull_cmds(under, 0.9, move=False),
                  "Z"])
    parts.append(f'<path d="{d}"/>')

    # ---- swept-back mane locks behind the skull ----
    parts.append(f'<path d="{strand(2, -42, -58, -64, 20, bend=10)}"/>')
    parts.append(f'<path d="{strand(-12, -28, -58, -38, 16, bend=8)}"/>')
    parts.append(f'<path d="{strand(-24, -12, -58, -10, 12, bend=5)}"/>')

    # ---- three-strand chin beard ----
    parts.append(f'<path d="{strand(46, 34, 20, 66, 15, bend=-9)}"/>')
    parts.append(f'<path d="{strand(30, 33, 0, 54, 12, bend=-8)}"/>')
    parts.append(f'<path d="{strand(14, 27, -18, 42, 10, bend=-6)}"/>')

    # ---- teeth ----
    teeth = [
        # upper fangs, hanging from the lip into the open mouth
        [(54, -16), (60, 2), (66, -21)],
        [(74, -25), (78, 4), (88, -31)],
        [(94, -38), (94, 4), (110, -47)],
        # lower fangs, pointing up from the jaw floor
        [(40, 10), (46, -8), (52, 9)],
        [(64, 8), (70, -10), (77, 8)],
        [(86, 10), (92, -11), (100, 13)],
    ]
    parts.append('<path d="' + " ".join(gc.poly(t) for t in teeth) + '"/>')

    # ---- fierce almond eye, lifted, with slit pupil ----
    eye = gc.poly([(42, -44), (52, -53), (66, -55), (84, -48), (70, -42), (54, -40)])
    pupil = gc.poly([(62, -51.5), (68, -52.5), (72, -48), (68, -43), (63, -44), (61, -47.5)])

    # ---- engraved detail lines (cut into the white fill) ----
    cuts = [
        # nostril scroll on the nose bulb
        "M138,-68 C141,-75 149,-76 150,-71 C150,-67 145,-66 143,-69",
        # lip crease above the upper lip
        "M128,-53 C116,-45 102,-38 88,-30 C76,-23 62,-15 48,-8",
        # cheek scale arcs
        "M20,-32 C30,-39 42,-39 52,-33",
        "M10,-16 C22,-24 36,-24 48,-17",
        # jaw groove
        "M52,26 C66,23 82,24 100,29",
    ]
    return parts, eye, pupil, cuts


def variant_g():
    """F refined: shorter lifted lower jaw, cleaner interlocking fangs, lip
    crease above the lip, slit pupil, slimmer swept-back chin beard."""
    parts = []

    # ---- upper skull + snout, axis ~ -33 deg local ----
    top = [(-30, -8), (-24, -26), (-10, -40), (6, -48), (22, -56), (34, -68),
           (46, -65), (58, -63), (72, -62), (88, -65), (104, -71), (120, -77),
           (137, -82), (152, -79)]
    lip = [(152, -79), (151, -69), (139, -63), (126, -56), (112, -49),
           (98, -41), (84, -33), (70, -25), (56, -17), (44, -10), (34, -3)]
    cheek = [(34, -3), (28, 8), (18, 18), (2, 22), (-16, 22), (-30, 18)]
    d = " ".join([catmull_cmds(top, 0.9), catmull_cmds(lip, 0.9, move=False),
                  catmull_cmds(cheek, 0.9, move=False), "Z"])
    parts.append(f'<path d="{d}"/>')

    # ---- lower jaw: curved floor to an upturned point, smooth underside ----
    floor = [(30, 12), (42, 10), (56, 9), (72, 10), (88, 12), (104, 15), (128, 17)]
    under = [(128, 17), (121, 26), (108, 33), (93, 37), (76, 39), (58, 38),
             (42, 36), (28, 33), (16, 28), (2, 24), (-14, 22), (-30, 20)]
    d = " ".join([catmull_cmds(floor, 0.9), catmull_cmds(under, 0.9, move=False),
                  "Z"])
    parts.append(f'<path d="{d}"/>')

    # ---- swept-back mane locks behind the skull ----
    parts.append(f'<path d="{strand(2, -42, -58, -64, 20, bend=10)}"/>')
    parts.append(f'<path d="{strand(-12, -28, -58, -38, 16, bend=8)}"/>')
    parts.append(f'<path d="{strand(-24, -12, -58, -10, 12, bend=5)}"/>')

    # ---- three-strand chin beard sweeping back under the jaw ----
    parts.append(f'<path d="{strand(98, 34, 60, 68, 12, bend=-9)}"/>')
    parts.append(f'<path d="{strand(82, 37, 46, 62, 11, bend=-8)}"/>')
    parts.append(f'<path d="{strand(66, 37, 32, 52, 9, bend=-6)}"/>')

    # ---- teeth: small / medium / sabre above, small hooks below ----
    teeth = [
        [(52, -19), (54, -2), (64, -24)],
        [(76, -27), (77, 1), (89, -34)],
        [(95, -43), (94, 3), (112, -52)],
        [(39, 14), (43, -6), (50, 12)],
        [(59, 12), (63, -8), (71, 11)],
        [(84, 14), (88, -7), (95, 17)],
    ]
    parts.append('<path d="' + " ".join(gc.poly(t) for t in teeth) + '"/>')

    # ---- fierce almond eye, lifted, with a narrow slit pupil ----
    eye = gc.poly([(40, -45), (52, -52), (66, -53), (86, -47), (70, -41), (54, -39)])
    pupil = gc.poly([(65, -52.5), (70, -46.5), (66, -40.5), (63, -46.5)])

    # ---- engraved detail lines (cut into the white fill) ----
    cuts = [
        # nostril scroll on the nose bulb
        "M138,-68 C141,-75 149,-76 150,-71 C150,-67 145,-66 143,-69",
        # lip crease above the upper lip
        "M126,-61 C114,-54 100,-46 86,-38 C74,-31 60,-23 46,-15",
        # cheek scale arcs
        "M20,-32 C30,-39 42,-39 52,-33",
        "M10,-16 C22,-24 36,-24 48,-17",
        # jaw groove
        "M50,25 C62,22 76,23 92,28",
    ]
    return parts, eye, pupil, cuts


VARIANTS = {
    "g": ("G – Chinese dragon looking UP (mane, beard, fangs, slit pupil, details)", variant_g,
          (330, 116, -16, 0.78)),
}


def make_head_group(fn):
    def head_group(hx, hy, rot, sc, whiskers="none"):
        res = fn()
        parts, eye, pupil = res[:3]
        gc.HEAD_CUTS = list(res[3]) if len(res) > 3 else []
        tf = f"translate({hx},{hy}) rotate({rot}) scale({sc})"
        return tf, parts, eye, pupil
    return head_group


def main():
    orig = gc.head_group
    cards = []
    for key, (name, fn, params) in VARIANTS.items():
        gc.head_group = make_head_group(fn)
        if params:
            gc.A2_HEAD = params
        svg = gc.concept_a2()
        svg_path = os.path.join(OUT, f"head-{key}.svg")
        with open(svg_path, "w", encoding="utf-8") as f:
            f.write(svg)
        cards.append(f'''
    <div class="col">
      <div class="full"><img src="head-{key}.svg"></div>
      <div class="name">{name}</div>
      <div class="zoomwrap"><div class="zoom"><img src="head-{key}.svg"></div></div>
    </div>''')
    gc.head_group = orig
    html = f'''<!doctype html><html><head><meta charset="utf-8"><style>
    *{{box-sizing:border-box}} html,body{{margin:0;background:#080b13;color:#e9edf6;font-family:'Segoe UI',sans-serif}}
    .row{{display:flex;gap:20px;padding:24px;align-items:flex-start}}
    .col{{width:945px}}
    .full{{width:430px;height:430px;border-radius:18px;overflow:hidden}}
    .full img{{width:430px;height:430px;display:block}}
    .name{{margin-top:8px;font-size:14px;color:#aab3c5}}
    .zoomwrap{{width:940px;height:745px;border-radius:18px;overflow:hidden;position:relative;background:#0b1730;margin-top:8px}}
    .zoom{{position:absolute;left:0;top:0;width:940px;height:745px;overflow:hidden}}
    .zoom img{{position:absolute;width:2064px;height:2064px;left:-1128px;top:0px;max-width:none}}
    </style></head><body><div class="row">{"".join(cards)}</div></body></html>'''
    html_path = os.path.join(OUT, "lab.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html)
    url = "file:///" + html_path.replace("\\", "/").replace(" ", "%20")
    shot = os.path.join(OUT, "lab.png")
    n = len(VARIANTS)
    width = 40 + 960 * n
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1",
                    f"--user-data-dir={os.path.join(tempfile.gettempdir(), 'lagon-chrome')}",
                    f"--window-size={width},1260", f"--screenshot={shot}", url],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    print("wrote", shot)


if __name__ == "__main__":
    main()
