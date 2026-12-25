#!/usr/bin/env python3
"""Lagon Client - icon concepts (monochrome white on dark) as SVG.

Generates emblem concepts of a serpentine Chinese-style lightning dragon
coiling around a capital "L". Shapes are built from variable-width ribbons
along Catmull-Rom splines so the body can taper like a serpent.
"""
import math
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "assets", "branding", "concepts")
os.makedirs(OUT, exist_ok=True)

BG = "#0d1322"
FG = "#ffffff"
RADIUS = 116
HALO_L = 16       # dark gap around the letter
HALO_FRONT = 10   # dark gap around the dragon where it passes in front
SHAPE_R = 92      # corner radius of the icon shape (rounded square)
# optional cut strokes (local head coordinates, drawn with the head transform)
# for details like a nostril slit; set by a design before compose() runs
HEAD_CUTS = []


# --------------------------------------------------------------------------
# geometry helpers
# --------------------------------------------------------------------------
def cr_point(p0, p1, p2, p3, t):
    t2 = t * t
    t3 = t2 * t
    x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t
               + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
               + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t
               + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
               + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    return x, y


def catmull(points, widths, seg=26):
    """Sample a Catmull-Rom spline; returns [(x, y, w, tx, ty), ...]."""
    n = len(points)
    out = []
    for i in range(n - 1):
        p0 = points[max(i - 1, 0)]
        p1 = points[i]
        p2 = points[i + 1]
        p3 = points[min(i + 2, n - 1)]
        w1, w2 = widths[i], widths[i + 1]
        for k in range(seg):
            t = k / seg
            x, y = cr_point(p0, p1, p2, p3, t)
            e = t * t * (3 - 2 * t)
            w = w1 + (w2 - w1) * e
            xa, ya = cr_point(p0, p1, p2, p3, max(0.0, t - 0.02))
            xb, yb = cr_point(p0, p1, p2, p3, min(1.0, t + 0.02))
            dx, dy = xb - xa, yb - ya
            ln = math.hypot(dx, dy) or 1.0
            out.append((x, y, w, dx / ln, dy / ln))
    p0, p1 = points[-2], points[-1]
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    ln = math.hypot(dx, dy) or 1.0
    out.append((p1[0], p1[1], widths[-1], dx / ln, dy / ln))
    return out


def build_body(ctrl, seg=26):
    return catmull([(p[0], p[1]) for p in ctrl], [p[2] for p in ctrl], seg)


def poly(pts):
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + " Z"


def line(pts):
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)


def ribbon(samples, i0=0, i1=None):
    if i1 is None:
        i1 = len(samples) - 1
    a, b = [], []
    for i in range(i0, i1 + 1):
        x, y, w, tx, ty = samples[i]
        nx, ny = -ty, tx
        a.append((x + nx * w / 2, y + ny * w / 2))
        b.append((x - nx * w / 2, y - ny * w / 2))
    return poly(a + b[::-1])


# lightning bolt centreline: (x, y, thickness)
BOLT = [(0, 0, 11.5), (30, -9.5, 10.0), (47, 9.5, 9.0), (78, -4, 7.0),
        (104, 1, 0.6)]


def miter_ribbon(pts, widths):
    """Polygon of a sharp-cornered ribbon along a polyline (miter joins)."""
    n = len(pts)
    norms = []
    for i in range(n - 1):
        dx = pts[i + 1][0] - pts[i][0]
        dy = pts[i + 1][1] - pts[i][1]
        ln = math.hypot(dx, dy) or 1.0
        norms.append((-dy / ln, dx / ln))
    left, right = [], []
    for i in range(n):
        px, py = pts[i]
        half = widths[i] / 2.0
        if i == 0:
            mx, my = norms[0]
        elif i == n - 1:
            mx, my = norms[-1]
        else:
            n1, n2 = norms[i - 1], norms[i]
            bx, by = n1[0] + n2[0], n1[1] + n2[1]
            bl = math.hypot(bx, by)
            if bl < 1e-6:
                bx, by, bl = n1[0], n1[1], 1.0
            bx, by = bx / bl, by / bl
            cosh = max(bx * n1[0] + by * n1[1], 0.35)
            mx, my = bx / cosh, by / cosh
        left.append((px + mx * half, py + my * half))
        right.append((px - mx * half, py - my * half))
    return left + right[::-1]


def bolt_path(x, y, angle_deg, scale=1.0):
    """Crisp zigzag lightning bolt (even-width ribbon, pointed tip)."""
    a = math.radians(angle_deg)
    ca, sa = math.cos(a), math.sin(a)
    pts = [(x + scale * (px * ca - py * sa), y + scale * (px * sa + py * ca))
           for px, py, _ in BOLT]
    ws = [w * scale for _, _, w in BOLT]
    return poly(miter_ribbon(pts, ws))


def side_line(samples, i0, i1, side):
    pts = []
    for i in range(i0, i1 + 1):
        x, y, w, tx, ty = samples[i]
        nx, ny = -ty, tx
        pts.append((x + side * nx * w / 2, y + side * ny * w / 2))
    return line(pts)


def arc_lengths(samples):
    acc = [0.0]
    for i in range(1, len(samples)):
        acc.append(acc[-1] + math.hypot(
            samples[i][0] - samples[i - 1][0],
            samples[i][1] - samples[i - 1][1]))
    return acc


def closed_path(points, tension=1.0):
    n = len(points)
    d = [f"M{points[0][0]:.1f},{points[0][1]:.1f}"]
    for i in range(n):
        p0 = points[(i - 1) % n]
        p1 = points[i]
        p2 = points[(i + 1) % n]
        p3 = points[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6 * tension,
              p1[1] + (p2[1] - p0[1]) / 6 * tension)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6 * tension,
              p2[1] - (p3[1] - p1[1]) / 6 * tension)
        d.append(f"C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} "
                 f"{p2[0]:.1f},{p2[1]:.1f}")
    return " ".join(d) + " Z"


def nearest_index(samples, pt):
    return min(range(len(samples)),
               key=lambda i: (samples[i][0] - pt[0]) ** 2 + (samples[i][1] - pt[1]) ** 2)


def seg_nearest(p, a, b):
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy or 1.0
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / l2))
    return ax + t * dx, ay + t * dy


def outer_dir(p, skeleton):
    best = None
    for a, b in skeleton:
        q = seg_nearest(p, a, b)
        d = math.hypot(p[0] - q[0], p[1] - q[1])
        if best is None or d < best[0]:
            best = (d, q)
    ox, oy = p[0] - best[1][0], p[1] - best[1][1]
    ln = math.hypot(ox, oy) or 1.0
    return ox / ln, oy / ln


def outer_normal(sample, skeleton):
    """Unit normal pointing away from the letter skeleton."""
    x, y, w, tx, ty = sample
    nx, ny = -ty, tx
    ox, oy = outer_dir((x, y), skeleton)
    s = 1.0 if (nx * ox + ny * oy) >= 0 else -1.0
    return nx * s, ny * s


def dorsal_normal(sample, skeleton):
    """Dorsal fin side: up on screen; on vertical stretches the outer side."""
    x, y, w, tx, ty = sample
    nx, ny = -ty, tx
    if abs(ny) > 0.38:
        s = 1.0 if ny < 0 else -1.0
    else:
        ox, oy = outer_dir((x, y), skeleton)
        s = 1.0 if (nx * ox + ny * oy) >= 0 else -1.0
    return nx * s, ny * s


# --------------------------------------------------------------------------
# dragon head (local coords, nose points to +x)
# --------------------------------------------------------------------------
def strand(bx, by, tx, ty, w, bend=0.0, n=12):
    """Curved, tapered lock from base (bx, by) to a sharp tip (tx, ty).
    w = base width, bend = sideways bow of the centreline (local head units)."""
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


def head_group(hx, hy, rot, sc, whiskers="none"):
    """Chinese dragon head, roaring UPWARD (v3): long lifted snout with a
    curled nostril scroll, heavy brow crest, narrow slit-pupil eye, gaping
    upturned mouth with three sabre fangs above and three hooks below, a
    swept-back three-lock mane, a three-strand chin beard and engraved detail
    lines (lip crease, two cheek scales, jaw groove). No horns, no whiskers."""
    tf = f"translate({hx},{hy}) rotate({rot}) scale({sc})"
    parts = []

    # ---- upper skull + snout, axis ~ -33 deg local ----
    top = [(-30, -8), (-24, -26), (-10, -40), (6, -48), (22, -56), (34, -68),
           (46, -65), (58, -63), (72, -62), (88, -65), (104, -71), (120, -77),
           (137, -82), (152, -79)]
    lip = [(152, -79), (151, -69), (139, -63), (126, -56), (112, -49),
           (98, -41), (84, -33), (70, -25), (56, -17), (44, -10), (34, -3)]
    cheek = [(34, -3), (28, 8), (18, 18), (2, 22), (-16, 22), (-30, 18)]
    d = " ".join([_catmull_cmds(top, 0.9), _catmull_cmds(lip, 0.9, move=False),
                  _catmull_cmds(cheek, 0.9, move=False), "Z"])
    parts.append(f'<path d="{d}"/>')

    # ---- lower jaw: curved floor to an upturned point, smooth underside ----
    floor = [(30, 12), (42, 10), (56, 9), (72, 10), (88, 12), (104, 15), (128, 17)]
    under = [(128, 17), (121, 26), (108, 33), (93, 37), (76, 39), (58, 38),
             (42, 36), (28, 33), (16, 28), (2, 24), (-14, 22), (-30, 20)]
    d = " ".join([_catmull_cmds(floor, 0.9), _catmull_cmds(under, 0.9, move=False),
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
    parts.append('<path d="' + " ".join(poly(t) for t in teeth) + '"/>')

    # ---- fierce almond eye, lifted, with a narrow slit pupil ----
    eye = poly([(40, -45), (52, -52), (66, -53), (86, -47), (70, -41), (54, -39)])
    pupil = poly([(65, -52.5), (70, -46.5), (66, -40.5), (63, -46.5)])

    # ---- engraved detail lines (cut into the white fill) ----
    HEAD_CUTS[:] = [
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
    return tf, parts, eye, pupil


def sample_catmull(ctrl, steps=14, tension=0.95):
    """Samples a Catmull-Rom spline through ctrl points (each (x, y, w...))."""
    n = len(ctrl)
    out = []
    for i in range(n - 1):
        p0 = ctrl[i - 1] if i > 0 else ctrl[i]
        p1 = ctrl[i]
        p2 = ctrl[i + 1]
        p3 = ctrl[i + 2] if i + 2 < n else ctrl[i + 1]
        for s in range(steps):
            t = s / steps
            t2, t3 = t * t, t * t * t
            vals = []
            for k in range(len(p1)):
                a = p1[k] + (p2[k] - p0[k]) / 6.0 * tension
                b = p2[k] - (p3[k] - p1[k]) / 6.0 * tension
                vals.append((2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * a
                            + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * b)
            out.append(tuple(vals))
    out.append(tuple(ctrl[-1]))
    return out


def tapered_ribbon(ctrl, steps=14, tension=0.95):
    """Variable-width ribbon along a Catmull-Rom centreline; ctrl = (x, y, w).
    Returns a closed path (flat base, tapered tip)."""
    pts = sample_catmull(ctrl, steps, tension)
    left, right = [], []
    m = len(pts)
    for i, (x, y, w) in enumerate(pts):
        a = pts[i - 1] if i > 0 else pts[i]
        b = pts[i + 1] if i < m - 1 else pts[i]
        tx, ty = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(tx, ty) or 1.0
        nx, ny = -ty / ln, tx / ln
        left.append((x + nx * w / 2, y + ny * w / 2))
        right.append((x - nx * w / 2, y - ny * w / 2))
    poly_pts = left + right[::-1]
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in poly_pts) + " Z"


def _catmull_cmds(points, tension=1.0, move=True):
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


def _closed_with_tip(top, bottom, tension=0.95):
    """Closed outline: smooth top contour to a sharp tip, then the smooth
    bottom contour back (both share the tip point; it stays a sharp corner)."""
    return " ".join([_catmull_cmds(top, tension),
                     _catmull_cmds(bottom, tension, move=False), "Z"])


# --------------------------------------------------------------------------
# body decoration (scale cuts + dorsal fin spikes)
# --------------------------------------------------------------------------
def in_rects(pt, rects):
    x, y = pt[0], pt[1]
    return any(x0 <= x <= x1 and y0 <= y <= y1 for (x0, y0, x1, y1) in (rects or ()))


def make_cuts(samples, ranges, skeleton, arc=None, bare=None, leads=None):
    """Curved scute/scale lines: each runs from the dorsal edge to the belly edge
    a bit further along the body, bowed towards the tail so the lines flow
    smoothly around bends instead of sticking out like straight slashes."""
    if arc is None:
        arc = arc_lengths(samples)
    n = len(samples)
    out = []
    for k, (ra, rb) in enumerate(ranges):
        prev_d = prev_b = None
        lead0 = leads[k] if isinstance(leads, (list, tuple)) and k < len(leads) else None
        target = arc[ra] + (lead0 if lead0 is not None else 26.0)
        i = ra
        while i <= rb and arc[i] < target:
            i += 1
        while i <= rb:
            x, y, w, tx, ty = samples[i]
            if w < 5.5:
                break
            if bare and in_rects((x, y), bare):
                i += 1
                while i <= rb and arc[i] < arc[i - 1] + 3.0:
                    i += 1
                continue
            lead = w * 0.78
            # no room to finish the scute before the range ends -> stop
            if arc[rb] - arc[i] < lead + 0.5:
                break
            j = i + 1
            while j < rb and arc[j] < arc[i] + lead:
                j += 1
            if bare and in_rects((samples[j][0], samples[j][1]), bare):
                i += 1
                while i <= rb and arc[i] < arc[i - 1] + 3.0:
                    i += 1
                continue
            nx, ny = dorsal_normal(samples[i], skeleton)
            mx, my = dorsal_normal(samples[j], skeleton)
            d = (x + nx * (w / 2 + 0.5), y + ny * (w / 2 + 0.5))
            wj = samples[j][2]
            b = (samples[j][0] - mx * (wj / 2 + 0.5),
                 samples[j][1] - my * (wj / 2 + 0.5))
            # on tight bends the inner (belly) ends of neighbouring scutes
            # crowd together; skip a line instead of creating slivers
            if prev_b is not None and (
                    math.hypot(b[0] - prev_b[0], b[1] - prev_b[1]) < 6.5
                    or math.hypot(d[0] - prev_d[0], d[1] - prev_d[1]) < 6.5):
                target = arc[i] + 4.5
                i += 1
                while i <= rb and arc[i] < target:
                    i += 1
                continue
            # control point: chord midpoint pushed towards the tail
            k = (i + j) // 2
            tmx, tmy = samples[k][3], samples[k][4]
            cxm, cym = (d[0] + b[0]) / 2, (d[1] + b[1]) / 2
            cx, cy = cxm + tmx * lead * 0.60, cym + tmy * lead * 0.60
            out.append(f"M{d[0]:.1f},{d[1]:.1f} Q{cx:.1f},{cy:.1f} {b[0]:.1f},{b[1]:.1f}")
            prev_d, prev_b = d, b
            target = arc[i] + max(12.0, w * 0.98)
            i += 1
            while i <= rb and arc[i] < target:
                i += 1
    return out


def make_spikes(samples, ranges, skeleton, offset_px=62.0, arc=None, exclude=None,
                bare=None):
    if arc is None:
        arc = arc_lengths(samples)
    out = []
    for k, (ra, rb) in enumerate(ranges):
        off = offset_px[k] if isinstance(offset_px, (list, tuple)) else offset_px
        target = arc[ra] + off
        for i in range(ra, rb + 1):
            if arc[i] < target:
                continue
            x, y, w, tx, ty = samples[i]
            if w < 6.5:
                break
            if bare and in_rects((x, y), bare):
                target = arc[i] + max(11.0, w * 0.86)
                continue
            nx, ny = dorsal_normal(samples[i], skeleton)
            bh = max(3.4, w * 0.26)       # half base width (kept visible on the thin tail)
            sh = max(7.5, w * 0.52)       # spike height
            ln = max(5.0, w * 0.58)       # lean towards the tail
            b1 = (x + nx * (w / 2 - 1.0) - tx * bh,
                  y + ny * (w / 2 - 1.0) - ty * bh)
            b2 = (x + nx * (w / 2 - 1.0) + tx * bh,
                  y + ny * (w / 2 - 1.0) + ty * bh)
            apex = (x + nx * (w / 2 + sh) + tx * ln,
                    y + ny * (w / 2 + sh) + ty * ln)
            if exclude is not None and exclude((b1, b2, apex)):
                target = arc[i] + max(11.0, w * 0.86)
                continue
            out.append(poly([b1, b2, apex]))
            target = arc[i] + max(11.0, w * 0.86)
    return out


# --------------------------------------------------------------------------
# letter exclusion zone for the hidden (behind) spike candidates of the A2 'L'
# --------------------------------------------------------------------------
L_BEHIND_MARGIN = 16.0   # behind spikes: apex this close to the L is swallowed

_DIRS16 = [(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in range(0, 360, 22)]


def in_l_a2(x, y):
    """Exact point-in-letter test for the A2 'L' (rounded corners, 512 space)."""
    r = 12.0
    # vertical stem: x 178..236, y 123..396 (rounded top-left, top-right, bottom-left)
    if 178.0 <= x <= 236.0 and 135.0 <= y <= 384.0:
        return True
    if 178.0 <= x <= 236.0 and 384.0 < y <= 396.0:
        if x >= 178.0 + r or y <= 396.0 - r:
            return True
        return (x - (178.0 + r)) ** 2 + (y - (396.0 - r)) ** 2 <= r * r
    if 190.0 <= x <= 224.0 and 123.0 <= y < 135.0:
        return True
    if 178.0 <= x < 190.0 and 123.0 <= y < 135.0:
        return (x - 190.0) ** 2 + (y - 135.0) ** 2 <= r * r
    if 224.0 < x <= 236.0 and 123.0 <= y < 135.0:
        return (x - 224.0) ** 2 + (y - 135.0) ** 2 <= r * r
    # horizontal foot: x 236..424, y 342..396 (rounded top-right, bottom-right)
    if 248.0 <= x <= 412.0 and 342.0 <= y <= 396.0:
        return True
    if 412.0 < x <= 424.0:
        if 354.0 <= y <= 384.0:
            return True
        if 342.0 <= y < 354.0:
            return (x - 412.0) ** 2 + (y - 354.0) ** 2 <= r * r
        if 384.0 < y <= 396.0:
            return (x - 412.0) ** 2 + (y - 384.0) ** 2 <= r * r
    # concave fillet where the stem meets the foot: (236,330) -> (248,342)
    if 236.0 < x <= 248.0 and 330.0 <= y < 342.0:
        t = math.sqrt((x - 236.0) / 12.0)
        return y >= 330.0 + 24.0 * t - 12.0 * t * t
    return False


def in_l_near(letter_test, pt, margin):
    """True when pt lies inside the letter or within `margin` of it."""
    if letter_test(pt[0], pt[1]):
        return True
    return any(letter_test(pt[0] + margin * dx, pt[1] + margin * dy) for dx, dy in _DIRS16)


# --------------------------------------------------------------------------
# SVG assembly
# --------------------------------------------------------------------------
# geometry of the most recent compose() call, consumed by build_icons.py
LAST_PARTS = {}


def compose(title, l_path, ctrl, behind_ranges, front_ranges, skeleton,
            head_params, emblem_tf="", whiskers="none", spike_offset=62.0,
            cut_width=2.4, bolts=(), bare_rects=(), card=True, shape_clip=False,
            shape_fill=None, spike_offsets=None, cut_leads=None, letter_test=None):
    samples = build_body(ctrl)
    hx, hy, rot, sc = head_params
    htx, hparts, eye, pupil = head_group(hx, hy, rot, sc, whiskers)
    head_cuts = list(HEAD_CUTS)

    arc = arc_lengths(samples)

    def near_letter(points):
        # spikes on the hidden (behind) pieces must not get clipped by the
        # letter's halo, otherwise they leave floating fragments
        for pt in points:
            d = min(math.hypot(pt[0] - q[0], pt[1] - q[1])
                    for a, b in skeleton for q in [seg_nearest(pt, a, b)])
            if d < HALO_L / 2 + 3.0:
                return True
        return False

    def behind_exclude(points):
        if near_letter(points):
            return True
        if letter_test is not None and in_l_near(letter_test, points[2], L_BEHIND_MARGIN):
            return True
        return False

    behind_ribbons = [ribbon(samples, a, b) for a, b in behind_ranges]
    behind_spikes = make_spikes(samples, behind_ranges, skeleton, spike_offset, arc, behind_exclude)
    # front fills overlap the neighbouring hidden pieces by two samples so the
    # butt joints do not leave anti-aliasing hairlines across the body
    front_ribbons = [ribbon(samples, a, min(b + 2, len(samples) - 1))
                     for a, b in front_ranges]
    # every front spike is kept, including those that sit on the letter: the
    # letter is masked by underMask (halo around #spikes), so each spike that
    # crosses the L gets a transparent gap and reads as its own golden spike
    # on top of the letter instead of melting into it (v6)
    front_spikes = make_spikes(samples, front_ranges, skeleton,
                               spike_offsets if spike_offsets is not None else spike_offset,
                               arc, bare=bare_rects)
    all_cuts = make_cuts(samples, list(front_ranges) + list(behind_ranges), skeleton, arc,
                         bare=bare_rects, leads=cut_leads)
    cuts_front = all_cuts[:len(front_ranges)]
    cuts_behind = all_cuts[len(front_ranges):]

    behind = "".join(f'<path d="{d}"/>' for d in behind_ribbons + behind_spikes)
    front = "".join(f'<path d="{d}"/>' for d in front_ribbons)
    front += "".join(f'<path d="{bolt_path(*b)}"/>' for b in bolts)
    spikes = front_spikes
    cuts = all_cuts

    head = (f'<g id="head" transform="{htx}">' + " ".join(hparts) + "</g>")
    cut_svg = "".join(f'<path d="{c}"/>' for c in cuts)
    spike_svg = "".join(f'<path d="{s}"/>' for s in spikes)

    # halo along the sides of the front body pieces. Open strokes with butt
    # caps; trimmed slightly at range ends so they never leave a dark notch
    # across the seam where a front piece meets a hidden piece in open space.
    sides = []
    trim = 5
    for a, b in front_ranges:
        a2 = a + trim if b - a > 2 * trim + 2 else a
        b2 = b - trim if b - a > 2 * trim + 2 else b
        sides.append(side_line(samples, a2, b2, 1))
        sides.append(side_line(samples, a2, b2, -1))
    sides_svg = (f'<path d="{" ".join(sides)}" fill="none" stroke="{BG}" '
                 f'stroke-width="{HALO_FRONT}" stroke-linejoin="round" stroke-linecap="butt"/>')

    emblem = f'''
    <g transform="{emblem_tf}">
      <g fill="{FG}" mask="url(#cut)">{behind}</g>
      <path d="{l_path}" fill="{FG}" stroke="{BG}" stroke-width="{HALO_L}" stroke-linejoin="round" paint-order="stroke"/>
      {sides_svg}
      <use href="#head" fill="{BG}" stroke="{BG}" stroke-width="{HALO_FRONT}" stroke-linejoin="round" stroke-linecap="round"/>
      <use href="#spikes" fill="{BG}" stroke="{BG}" stroke-width="{HALO_FRONT}" stroke-linejoin="round" stroke-linecap="round"/>
      <g mask="url(#cut)"><use href="#front" fill="{FG}"/></g>
      <g transform="{htx}"><path d="{pupil}" fill="{FG}"/></g>
    </g>'''
    if card:
        emblem = (f'<g clip-path="url(#card)"><rect width="512" height="512" fill="{BG}"/>'
                  f'{emblem}</g>')
    elif shape_clip:
        # icon shape: a soft rounded-square tile (transparent outside the
        # corners) with the emblem filling it edge to edge
        fill = f'<rect width="512" height="512" fill="{shape_fill}"/>' if shape_fill else ''
        emblem = f'<g clip-path="url(#shape)">{fill}{emblem}</g>'
    eye_d = f'<path d="{eye}" fill="#000"/>'
    head_cuts_svg = ""
    if head_cuts:
        head_cuts_svg = (f'<g transform="{htx}" fill="none" stroke="#000" '
                         f'stroke-width="{cut_width}" stroke-linecap="round">' +
                         "".join(f'<path d="{c}"/>' for c in head_cuts) + "</g>")
    inner = f'''
  <defs>
    <mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
      <rect width="512" height="512" fill="#fff"/>
      <g fill="none" stroke="#000" stroke-width="{cut_width}" stroke-linecap="round">{cut_svg}</g>
      <g transform="{htx}">{eye_d}</g>
      {head_cuts_svg}
    </mask>
    <clipPath id="card"><rect x="0" y="0" width="512" height="512" rx="{RADIUS}"/></clipPath>
    <clipPath id="shape"><rect x="0" y="0" width="512" height="512" rx="{SHAPE_R}"/></clipPath>
    <g id="spikes">{spike_svg}</g>
    <g id="front">{front}<use href="#spikes"/>{head}</g>
  </defs>{emblem}'''
    LAST_PARTS.clear()
    LAST_PARTS.update(dict(
        title=title, l_path=l_path, behind_ranges=list(behind_ranges),
        front_ranges=list(front_ranges), behind_ribbons=behind_ribbons,
        behind_spikes=behind_spikes, front_ribbons=front_ribbons,
        front_spikes=front_spikes, bolts=list(bolts), sides=sides,
        cuts_front=cuts_front, cuts_behind=cuts_behind, cut_width=cut_width,
        head_tf=htx, head_parts=list(hparts), eye=eye, pupil=pupil,
        head_cuts=head_cuts, emblem_tf=emblem_tf))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" '
           f'viewBox="0 0 512 512" role="img" aria-label="{title}">{inner}\n</svg>\n')
    return svg


# --------------------------------------------------------------------------
# concepts
# --------------------------------------------------------------------------
def concept_a():
    """S-coil around the stem + tail wraps the foot, head top-right."""
    l_path = "M176,96 H226 V334 H360 V384 H176 Z"
    skeleton = [((201, 96), (201, 359)), ((201, 359), (360, 359))]
    ctrl = [
        (322, 104, 30), (300, 112, 37), (270, 128, 42), (236, 146, 46),
        (201, 162, 48), (164, 180, 45), (128, 202, 40), (108, 228, 36),
        (116, 252, 32), (144, 264, 29), (186, 270, 27), (232, 280, 26),
        (280, 292, 24), (322, 308, 22), (364, 324, 21), (394, 342, 20),
        (406, 366, 19), (392, 388, 18), (352, 402, 16), (296, 410, 14),
        (236, 414, 12), (176, 420, 10), (126, 420, 8), (96, 404, 6),
        (98, 384, 4), (114, 378, 2.5),
    ]
    samples = build_body(ctrl)
    ia = nearest_index(samples, (150, 264))
    ib = nearest_index(samples, (248, 285))
    return compose("Konzept A", l_path, ctrl, [(ia, ib)],
                   [(0, ia - 1), (ib + 1, len(samples) - 1)], skeleton,
                   (322, 104, -20, 0.93))


def helix(x0, amp, knots, phi_ws, seg_deg=30):
    """Control points of a projected helix around the vertical stem.

    knots: [(phi_deg, y), ...] piecewise-linear height profile.
    phi_ws: [(phi_deg, width), ...] at regular seg_deg steps.
    """
    def y_at(phi):
        for (p0, y0), (p1, y1) in zip(knots, knots[1:]):
            if p0 <= phi <= p1:
                return y0 + (y1 - y0) * (phi - p0) / (p1 - p0)
        raise ValueError(phi)

    pts = []
    for phi, w in phi_ws:
        a = math.radians(phi)
        pts.append((x0 + amp * math.sin(a), y_at(phi), w))
    return pts


# head placement of concept A2 (overridable by the head lab): x, y, rot, scale
A2_HEAD = (330, 116, -16, 0.78)
A2_NECK_W = 27


def concept_a2():
    """Refined A: two wraps around the stem, wrap around the foot, lightning tail."""
    # even bigger, soft L with gently rounded corners
    # stem 178..236, top 62, foot bar 342..396 up to x=424
    # the stem's top is tucked right under the dragon's back at the first wrap,
    # so the dorsal spikes there rise freely above the letter and stay visible
    l_path = ("M178,135 Q178,123 190,123 H224 Q236,123 236,135 V330 Q236,342 248,342 "
              "H412 Q424,342 424,354 V384 Q424,396 412,396 H190 Q178,396 178,384 Z")
    skeleton = [((207, 123), (207, 369)), ((207, 369), (424, 369))]

    # two flowing wraps around the stem (slimmer body, wider swing)
    knots = [(0, 62), (180, 138), (360, 214), (540, 290), (720, 364)]
    phi_ws = [(110, 32), (140, 35), (170, 38), (200, 38), (230, 36.5), (260, 35),
              (290, 33.5), (320, 32), (350, 30.5), (380, 29), (410, 27.5),
              (440, 26.5), (470, 25.5), (500, 24.5), (530, 23.5), (560, 22.5),
              (590, 21.5), (620, 20.5), (650, 19.5), (680, 18.5), (710, 17.5)]
    ctrl = [(A2_HEAD[0], A2_HEAD[1], A2_NECK_W)]
    ctrl += helix(207.0, 124.0, knots, phi_ws)

    # foot coil: a slower, softer wave around the horizontal foot bar. The body
    # dips below the bar, crosses IN FRONT of it, arcs ABOVE it, then dives
    # BEHIND it again ("hoch-runter" weaving around the foot).
    for psi in range(30, 361, 30):
        a = math.radians(psi)
        amp = 42.0 if psi <= 180 else 52.0
        w = 15.5 - 1.8 * psi / 360.0
        ctrl.append((207.0 + 186.0 * psi / 360.0,
                     369.0 + amp * math.sin(a), round(w, 2)))

    # around the toe of the foot bar, sweep back underneath in a long soft
    # curve and curl up around the bottom-left corner into the lightning tail
    ctrl += [
        (404, 385, 14.5), (412, 402, 15), (400, 417, 14.5), (372, 427, 14),
        (336, 433, 13.5), (292, 438, 13), (244, 440, 12), (196, 439, 11),
        (152, 434, 10), (118, 422, 9), (98, 404, 8), (94, 385, 7.5),
    ]
    samples = build_body(ctrl)
    s1 = nearest_index(samples, (154, 203))      # front -> behind stem (left)
    s2 = nearest_index(samples, (262, 228))      # behind stem -> front (right)
    s3 = nearest_index(samples, (156, 354))      # front -> behind stem/foot (left)
    s4 = nearest_index(samples, (248, 409))      # behind -> front (dip below bar)
    s5 = nearest_index(samples, (346, 317))      # front -> behind bar (top hump)
    s6 = nearest_index(samples, (412, 402))      # behind bar -> front (toe)
    assert s1 < s2 < s3 < s4 < s5 < s6, (s1, s2, s3, s4, s5, s6)
    behind = [(s1, s2), (s3, s4), (s5, s6)]
    front = [(0, s1 - 1), (s2 + 1, s3 - 1), (s4 + 1, s5 - 1),
             (s6 + 1, len(samples) - 1)]
    return compose("Konzept A2", l_path, ctrl, behind, front, skeleton,
                   A2_HEAD,
                   emblem_tf="translate(254,272) scale(1.12) translate(-256,-256)",
                   whiskers="none", spike_offset=56.0,
                   # spikes everywhere except: neck start and right-of-stem keep
                   # the 56px lead-in; foot coil + toe start right at the seam
                   spike_offsets=[56.0, 56.0, 8.0, 8.0],
                   # no first scale cut on the neck right behind the new head
                   cut_leads=[56.0, None, None, None],
                   bolts=[(96, 382, -128, 0.88)],
                   bare_rects=(), card=False, shape_clip=True,
                   shape_fill=BG, letter_test=in_l_a2)


def concept_b():
    """Ring coil: dragon forms a near-circle around the centred L, head chasing tail."""
    l_path = "M195,156 H241 V308 H317 V354 H195 Z"
    skeleton = [((218, 156), (218, 331)), ((218, 331), (317, 331))]
    cx, cy = 256.0, 256.0
    ring = [(-48, 150, 30), (-62, 150, 38), (-82, 150, 44), (-108, 150, 44),
            (-140, 150, 42), (-172, 150, 39), (-204, 150, 36), (-236, 150, 33),
            (-268, 150, 30), (-300, 150, 26), (-328, 151, 22), (-346, 152, 17),
            (-355, 154, 12), (-360, 156, 7), (-363, 158, 3.2)]
    ctrl = []
    for ang, rad, w in ring:
        a = math.radians(ang)
        ctrl.append((cx + rad * math.cos(a), cy + rad * math.sin(a), w))
    samples = build_body(ctrl)
    hx, hy = ctrl[0][0], ctrl[0][1]
    return compose("Konzept B", l_path, ctrl, [],
                   [(0, len(samples) - 1)], skeleton,
                   (hx, hy, 42, 0.95), emblem_tf="translate(-6,0)")


def concept_c():
    """Coiled around the foot: neck rises on the left, head at top facing the L."""
    l_path = "M204,100 H254 V336 H384 V388 H204 Z"
    skeleton = [((229, 100), (229, 362)), ((229, 362), (384, 362))]
    ctrl = [
        (152, 134, 30), (128, 152, 35), (112, 180, 39), (106, 212, 41),
        (114, 244, 42), (134, 272, 41), (162, 298, 34), (196, 318, 28),
        (236, 318, 25), (286, 316, 23), (336, 318, 22), (380, 330, 22),
        (410, 348, 22), (424, 370, 22), (410, 390, 22), (372, 402, 22),
        (326, 405, 21), (276, 403, 20), (228, 400, 19), (186, 396, 17),
        (152, 392, 15), (124, 380, 12), (106, 360, 9), (110, 340, 6),
        (126, 336, 4), (134, 350, 2.5),
    ]
    samples = build_body(ctrl)
    ia = nearest_index(samples, (176, 308))
    ib = nearest_index(samples, (262, 318))
    return compose("Konzept C", l_path, ctrl, [(ia, ib)],
                   [(0, ia - 1), (ib + 1, len(samples) - 1)], skeleton,
                   (152, 134, -43, 0.9), emblem_tf="translate(-4,4)",
                   whiskers="none", spike_offset=54.0)


def main():
    variants = {"a": concept_a, "a2": concept_a2, "b": concept_b, "c": concept_c}
    for key, fn in variants.items():
        svg = fn()
        path = os.path.join(OUT, f"lagon-concept-{key}.svg")
        with open(path, "w", encoding="utf-8") as f:
            f.write(svg)
        print("wrote", path)


if __name__ == "__main__":
    main()
