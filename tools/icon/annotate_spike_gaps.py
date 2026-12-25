#!/usr/bin/env python3
"""Debug visual: highlights stretches of the A2 dragon body that have no
dorsal spikes, so we can see where spikes are missing."""
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import generate_concepts as g

OUT = g.OUT
EMBLEM_TF = "translate(254,272) scale(1.12) translate(-256,-256)"
SPIKE_OFFSET = 56.0
BARE = [(274, 296, 396, 388)]


def geometry():
    knots = [(0, 62), (180, 138), (360, 214), (540, 290), (720, 364)]
    phi_ws = [(110, 32), (140, 35), (170, 38), (200, 38), (230, 36.5), (260, 35),
              (290, 33.5), (320, 32), (350, 30.5), (380, 29), (410, 27.5),
              (440, 26.5), (470, 25.5), (500, 24.5), (530, 23.5), (560, 22.5),
              (590, 21.5), (620, 20.5), (650, 19.5), (680, 18.5), (710, 17.5)]
    ctrl = [(350, 90, 27)]
    ctrl += g.helix(207.0, 124.0, knots, phi_ws)
    for psi in range(30, 361, 30):
        a = math.radians(psi)
        amp = 42.0 if psi <= 180 else 52.0
        w = 15.5 - 1.8 * psi / 360.0
        ctrl.append((207.0 + 186.0 * psi / 360.0, 369.0 + amp * math.sin(a), round(w, 2)))
    ctrl += [
        (404, 385, 14.5), (412, 402, 15), (400, 417, 14.5), (372, 427, 14),
        (336, 433, 13.5), (292, 438, 13), (244, 440, 12), (196, 439, 11),
        (152, 434, 10), (118, 422, 9), (98, 404, 8), (94, 385, 7.5),
    ]
    samples = g.build_body(ctrl)
    n = g.nearest_index
    s1 = n(samples, (154, 203)); s2 = n(samples, (262, 228)); s3 = n(samples, (156, 354))
    s4 = n(samples, (248, 409)); s5 = n(samples, (346, 317)); s6 = n(samples, (412, 402))
    behind = [(s1, s2), (s3, s4), (s5, s6)]
    front = [(0, s1 - 1), (262, 0)][:0] + [(0, s1 - 1), (s2 + 1, s3 - 1),
                                           (s4 + 1, s5 - 1), (s6 + 1, len(samples) - 1)]
    skeleton = [((207, 123), (207, 369)), ((207, 369), (424, 369))]
    return samples, front, behind, skeleton, (s1, s2, s3, s4, s5, s6)


def main():
    samples, front, behind, skeleton, seams = geometry()
    arc = g.arc_lengths(samples)
    rects = set()

    def spike_bases(ranges, use_bare):
        segs = []
        for (ra, rb) in ranges:
            target = arc[ra] + SPIKE_OFFSET
            for i in range(ra, rb + 1):
                if arc[i] < target:
                    continue
                if samples[i][2] < 6.5:
                    break
                if use_bare and g.in_rects((samples[i][0], samples[i][1]), BARE):
                    target = arc[i] + max(11.0, samples[i][2] * 0.86)
                    continue
                segs.append(i)
                target = arc[i] + max(11.0, samples[i][2] * 0.86)
        return segs

    spiky = set(spike_bases(front, True))

    def near_letter(points):
        for pt in points:
            for q in [g.seg_nearest((pt[0], pt[1]), a, b) for a, b in skeleton]:
                if math.hypot(pt[0] - q[0], pt[1] - q[1]) < g.HALO_L / 2 + 3.0:
                    return True
        return False

    # hidden pieces: spikes that are visible left/right of the letter
    for (ra, rb) in behind:
        target = arc[ra] + SPIKE_OFFSET
        for i in range(ra, rb + 1):
            if arc[i] < target:
                continue
            x, y, w, tx, ty = samples[i]
            if w < 6.5:
                break
            nx, ny = g.dorsal_normal(samples[i], skeleton)
            bh = max(3.4, w * 0.26); sh = max(7.5, w * 0.52); ln = max(5.0, w * 0.58)
            pts = ((x + nx * (w / 2 - 1.0) - tx * bh, y + ny * (w / 2 - 1.0) - ty * bh),
                   (x + nx * (w / 2 - 1.0) + tx * bh, y + ny * (w / 2 - 1.0) + ty * bh),
                   (x + nx * (w / 2 + sh) + tx * ln, y + ny * (w / 2 + sh) + ty * ln))
            if not near_letter(pts):
                spiky.add(i)
            target = arc[i] + max(11.0, w * 0.86)

    # mark samples covered by a spike (nearest spiky sample within tolerance)
    spiky_sorted = sorted(spiky)
    gaps_front = []
    gaps_behind = []
    for (ra, rb) in front:
        run = []
        for i in range(ra, rb + 1):
            w = samples[i][2]
            spacing = max(11.0, w * 0.86)
            covered = any(abs(arc[i] - arc[j]) <= spacing * 0.62 for j in spiky_sorted
                          if abs(i - j) < 40)
            if not covered:
                run.append(i)
            elif run:
                gaps_front.append(run); run = []
        if run:
            gaps_front.append(run)

    def stroke(runs, color, width, opacity=0.85):
        parts = []
        for run in runs:
            if len(run) < 3:
                continue
            for a, b in zip(run[:-1], run[1:]):
                if b != a + 1:
                    continue
                parts.append(f"M{samples[a][0]:.1f},{samples[a][1]:.1f} L{samples[b][0]:.1f},{samples[b][1]:.1f}")
        if not parts:
            return ""
        return (f'<path d="{" ".join(parts)}" fill="none" stroke="{color}" '
                f'stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" opacity="{opacity}"/>')

    overlay = stroke(gaps_front, "#ff3355", 13, 0.9)
    # short ticks where spikes ARE present (small green dots on the back)
    dots = "".join(
        f'<circle cx="{samples[i][0]:.1f}" cy="{samples[i][1]:.1f}" r="2.6" fill="#22dd88" opacity="0.0"/>'
        for i in spiky_sorted)

    # load base icon, inject overlay on top (same emblem transform)
    with open(os.path.join(OUT, "lagon-concept-a2.svg"), encoding="utf-8") as f:
        base = f.read()
    inject = (f'<g transform="{EMBLEM_TF}">{overlay}{dots}</g>')
    annotated = base.replace("</svg>", inject + "\n</svg>")
    out_svg = os.path.join(OUT, "a2-spike-gaps.svg")
    with open(out_svg, "w", encoding="utf-8") as f:
        f.write(annotated)

    # report gap stretches (in emblem coords)
    print("gap stretches on visible (front) body:")
    for run in gaps_front:
        if len(run) < 3:
            continue
        a, b = run[0], run[-1]
        print(f"  samples {a}-{b}  arc {arc[a]:.0f}-{arc[b]:.0f}  "
              f"from ({samples[a][0]:.0f},{samples[a][1]:.0f}) to ({samples[b][0]:.0f},{samples[b][1]:.0f})  "
              f"len={arc[b]-arc[a]:.0f}px  w {samples[a][2]:.1f}->{samples[b][2]:.1f}")
    print("seams:", seams, "spiky samples:", len(spiky), "total samples:", len(samples))
    print("wrote", out_svg)


if __name__ == "__main__":
    main()
