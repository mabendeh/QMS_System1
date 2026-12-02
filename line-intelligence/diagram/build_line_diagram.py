"""CHG Duncanville — Nugget Line equipment diagram (original artwork, realistic stainless style).

    python3 build_line_diagram.py   -> nugget_line_diagram.svg   (node render_diagram.js -> PNG + PDF)

Three rows that snake left-right / right-left / left-right with red arrows between rows, machines linked by their
own conveyors, machine names only. Shapes are illustrative (not to scale) until confirmed on the line walk.
"""
import math
import os

W, H = 2400, 1790
G1, G2, G3 = 545, 1050, 1670
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "nugget_line_diagram.svg")
DX, DY = 26, 15                      # oblique depth
EDGE, DARK = "#7A8591", "#4A525C"
DOUGH, BAG, CASE = "#E2B868", "#1E5AA8", "#C69A60"
SERIF = "Georgia, 'Times New Roman', serif"
o = []


def a(s):
    o.append(s)


# =============================================================================== primitives
def box(x, y, w, h, dx=DX, dy=DY, front="sFront", top="sTop", side="sSide", seam=True, sw=1.2):
    a(f'<polygon points="{x},{y} {x + dx},{y - dy} {x + w + dx},{y - dy} {x + w},{y}" fill="url(#{top})" stroke="{EDGE}" stroke-width="{sw}"/>')
    a(f'<polygon points="{x + w},{y} {x + w + dx},{y - dy} {x + w + dx},{y + h - dy} {x + w},{y + h}" fill="url(#{side})" stroke="{EDGE}" stroke-width="{sw}"/>')
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{front})" stroke="{EDGE}" stroke-width="{sw}"/>')
    if seam:
        a(f'<line x1="{x + 1}" y1="{y + 1.5}" x2="{x + w - 1}" y2="{y + 1.5}" stroke="#FFFFFF" stroke-width="1.5" opacity="0.9"/>')


def legs(x, top, w, g, dx=DX, dy=DY, brace=True, t=10):
    """Square-tube frame: back legs (darker) + front legs + brace + levelling feet."""
    for lx in (x + dx + 4, x + w + dx - t - 4):
        a(f'<rect x="{lx}" y="{top - dy}" width="{t}" height="{g - top}" fill="url(#legB)" stroke="{EDGE}" stroke-width="0.8"/>')
    if brace:
        a(f'<rect x="{x + 6}" y="{g - 44}" width="{w - 12}" height="7" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.8"/>')
    for lx in (x + 4, x + w - t - 4):
        a(f'<rect x="{lx}" y="{top}" width="{t}" height="{g - top - 6}" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.9"/>')
        a(f'<rect x="{lx + t / 2 - 1.5}" y="{g - 8}" width="3" height="4" fill="{DARK}"/>')
        a(f'<ellipse cx="{lx + t / 2}" cy="{g - 2}" rx="{t * 0.85}" ry="3" fill="{DARK}"/>')


def shadow(x, g, w):
    a(f'<ellipse cx="{x + w / 2 + 10}" cy="{g + 2}" rx="{w / 2 + 24}" ry="10" fill="url(#shadow)"/>')


def cylinder(x, y, w, h, top_ellipse=True, grad="cyl"):
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{grad})" stroke="{EDGE}" stroke-width="1.2"/>')
    a(f'<ellipse cx="{x + w / 2}" cy="{y + h}" rx="{w / 2}" ry="{w * 0.12}" fill="url(#{grad})" stroke="{EDGE}" stroke-width="1.2"/>')
    a(f'<rect x="{x + 1}" y="{y}" width="{w - 2}" height="{h}" fill="url(#{grad})"/>')
    if top_ellipse:
        a(f'<ellipse cx="{x + w / 2}" cy="{y}" rx="{w / 2}" ry="{w * 0.12}" fill="url(#sTop)" stroke="{EDGE}" stroke-width="1.2"/>')


def bolts(x1, x2, y, n):
    for k in range(n):
        cx = x1 + (x2 - x1) * k / max(1, n - 1)
        a(f'<circle cx="{cx}" cy="{y}" r="1.8" fill="#9AA3AD"/>')


def cabinet(x, y, w=70, h=120, hmi=True):
    box(x, y, w, h, dx=12, dy=7, front="cab")
    a(f'<line x1="{x + w / 2}" y1="{y + 4}" x2="{x + w / 2}" y2="{y + h - 4}" stroke="#A5AEB8" stroke-width="1"/>' if w > 90 else "")
    for hy in (y + 18, y + h - 22):
        a(f'<rect x="{x + 2}" y="{hy}" width="4" height="10" fill="#8C96A1"/>')
    if hmi:
        a(f'<rect x="{x + 12}" y="{y + 14}" width="{w - 24}" height="{h * 0.32}" rx="2" fill="#20262E"/>')
        a(f'<rect x="{x + 15}" y="{y + 17}" width="{w - 30}" height="{h * 0.32 - 6}" fill="url(#screen)"/>')
    for k in range(3):
        a(f'<circle cx="{x + 18 + k * 14}" cy="{y + h * 0.62}" r="4" fill="{["#2E9E4F", "#E8B21C", "#D23B2E"][k]}" stroke="#555" stroke-width="0.6"/>')
    a(f'<circle cx="{x + w - 16}" cy="{y + h * 0.82}" r="7" fill="#C92A2A" stroke="#E8C21C" stroke-width="3"/>')
    a(f'<rect x="{x + w / 2 - 8}" y="{y + h - 14}" width="16" height="4" rx="1" fill="#59626C"/>')


def motor(x, y, length=60, r=16, vertical=False):
    if vertical:
        a(f'<rect x="{x - r}" y="{y}" width="{2 * r}" height="{length}" rx="4" fill="url(#motorV)" stroke="{EDGE}"/>')
        for k in range(5):
            a(f'<line x1="{x - r}" y1="{y + 8 + k * (length - 16) / 4}" x2="{x + r}" y2="{y + 8 + k * (length - 16) / 4}" stroke="#56606B" stroke-width="1"/>')
        return
    a(f'<rect x="{x}" y="{y - r}" width="{length}" height="{2 * r}" rx="5" fill="url(#motor)" stroke="{EDGE}"/>')
    for k in range(6):
        xx = x + 8 + k * (length - 16) / 5
        a(f'<line x1="{xx}" y1="{y - r + 2}" x2="{xx}" y2="{y + r - 2}" stroke="#56606B" stroke-width="1"/>')
    a(f'<rect x="{x + length}" y="{y - r * 0.7}" width="8" height="{r * 1.4}" fill="#6B7580"/>')


def belt(x, y, w, d=DX, dy=DY, items=0, item="dough", start=0.05, end=0.95):
    """Flat conveyor: stainless side frame + modular belt surface + end rollers."""
    a(f'<polygon points="{x},{y} {x + d},{y - dy} {x + w + d},{y - dy} {x + w},{y}" fill="url(#beltTop)" stroke="{DARK}" stroke-width="0.8"/>')
    for k in range(int(w / 9)):
        xx = x + 4 + k * 9
        a(f'<line x1="{xx}" y1="{y - 1}" x2="{xx + d}" y2="{y - dy + 1}" stroke="#596270" stroke-width="0.6"/>')
    box(x, y, w, 20, dx=d, dy=0.01, front="sFront", top="sTop", side="sSide", seam=False)
    a(f'<rect x="{x}" y="{y}" width="{w}" height="20" fill="url(#sFront)" stroke="{EDGE}" stroke-width="1"/>')
    bolts(x + 12, x + w - 12, y + 10, max(2, int(w / 60)))
    for cx in (x, x + w):
        a(f'<circle cx="{cx}" cy="{y + 10}" r="9" fill="url(#rollerG)" stroke="{EDGE}"/>')
    for k in range(items):
        t = start + (end - start) * (k + 0.5) / items
        px = x + w * t + d * 0.45
        py = y - dy * 0.45
        piece(px, py, item)


def piece(px, py, item):
    if item == "dough":
        a(f'<ellipse cx="{px}" cy="{py - 3}" rx="8" ry="4.5" fill="{DOUGH}" stroke="#A97E32" stroke-width="0.7"/>')
    elif item == "bag":
        a(f'<rect x="{px - 13}" y="{py - 20}" width="26" height="20" rx="6" fill="{BAG}" stroke="#123A6E" stroke-width="0.8"/>'
          f'<rect x="{px - 9}" y="{py - 15}" width="18" height="5" fill="#FFFFFF" opacity="0.75"/>')
    elif item == "case":
        a(f'<polygon points="{px - 20},{py} {px - 12},{py - 8} {px + 24},{py - 8} {px + 16},{py}" fill="#D9B27A" stroke="#8A6534"/>'
          f'<rect x="{px - 20}" y="{py}" width="36" height="28" fill="{CASE}" stroke="#8A6534"/>'
          f'<polygon points="{px + 16},{py} {px + 24},{py - 8} {px + 24},{py + 20} {px + 16},{py + 28}" fill="#A87D45" stroke="#8A6534"/>')


def incline(x1, y1, x2, y2, g, items=5, item="dough", hopper=True, legs_at=(0.3, 0.75)):
    """Cleated incline conveyor with side rails, support legs, infeed hopper and discharge hood."""
    ang = math.atan2(y2 - y1, x2 - x1)
    nx, ny = -math.sin(ang), math.cos(ang)              # normal (downwards-ish)
    hgt = 26
    p = [(x1, y1), (x2, y2), (x2 + nx * hgt, y2 + ny * hgt), (x1 + nx * hgt, y1 + ny * hgt)]
    for t in legs_at:                                   # supports first (behind)
        lx, ly = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + hgt
        a(f'<rect x="{lx - 5 + DX}" y="{ly - DY}" width="9" height="{g - ly}" fill="url(#legB)" stroke="{EDGE}" stroke-width="0.8"/>')
        a(f'<rect x="{lx - 5}" y="{ly}" width="9" height="{g - ly - 4}" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.8"/>')
        a(f'<ellipse cx="{lx}" cy="{g - 2}" rx="8" ry="3" fill="{DARK}"/>')
    a(f'<polygon points="{x1},{y1} {x2},{y2} {x2 + DX},{y2 - DY} {x1 + DX},{y1 - DY}" fill="url(#beltTop)" stroke="{DARK}" stroke-width="0.8"/>')
    L = math.hypot(x2 - x1, y2 - y1)
    for k in range(int(L / 22)):                        # cleats
        t = (k + 0.5) * 22 / L
        cx, cy = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
        a(f'<line x1="{cx}" y1="{cy}" x2="{cx + DX}" y2="{cy - DY}" stroke="#C9CFD6" stroke-width="2"/>')
    for k in range(items):
        t = (k + 0.7) / (items + 0.4)
        piece(x1 + (x2 - x1) * t + DX * 0.5, y1 + (y2 - y1) * t - DY * 0.5, item)
    a(f'<polygon points="{" ".join(f"{px},{py}" for px, py in p)}" fill="url(#sFront)" stroke="{EDGE}" stroke-width="1.2"/>')
    a(f'<line x1="{x1}" y1="{y1 + 1.5}" x2="{x2}" y2="{y2 + 1.5}" stroke="#FFFFFF" stroke-width="1.5"/>')
    for k in range(int(L / 70)):
        t = (k + 0.5) * 70 / L
        a(f'<circle cx="{x1 + (x2 - x1) * t + nx * 13}" cy="{y1 + (y2 - y1) * t + ny * 13}" r="1.8" fill="#9AA3AD"/>')
    if hopper:
        hx, hy = x1 - 10, y1 - 30
        a(f'<polygon points="{hx - 22},{hy - 30} {hx + 60},{hy - 30} {hx + 44},{hy + 18} {hx - 6},{hy + 18}" fill="url(#sFront)" stroke="{EDGE}" stroke-width="1.2"/>')
        a(f'<polygon points="{hx - 22},{hy - 30} {hx - 22 + DX},{hy - 30 - DY} {hx + 60 + DX},{hy - 30 - DY} {hx + 60},{hy - 30}" fill="url(#sTop)" stroke="{EDGE}"/>')
    motor(x2 - 8, y2 + 40, 44, 12)
    hx, hy = x2, y2
    a(f'<path d="M{hx - 30} {hy - 4} q30 -34 62 -6 v34 h-20 z" fill="url(#sFront)" stroke="{EDGE}" stroke-width="1.2"/>')


def hood(x, y, w, h, dx=DX, dy=DY, glass=False):
    """Rounded machine guard / hood."""
    r = min(26, h * 0.6)
    fill_ = "url(#glass)" if glass else "url(#sFront)"
    a(f'<path d="M{x} {y + h} V{y + r} Q{x} {y} {x + r} {y} H{x + w - r} Q{x + w} {y} {x + w} {y + r} V{y + h} Z" fill="{fill_}" stroke="{EDGE}" stroke-width="1.2"/>')
    a(f'<path d="M{x + r} {y} L{x + r + dx} {y - dy} H{x + w - r + dx} Q{x + w + dx} {y - dy} {x + w + dx} {y + r - dy} V{y + h - dy} L{x + w} {y + h} V{y + r} Q{x + w} {y} {x + w - r} {y} Z" '
      f'fill="url(#sSide)" stroke="{EDGE}" stroke-width="1"/>')
    a(f'<path d="M{x + r} {y} L{x + r + dx} {y - dy} H{x + w - r + dx} L{x + w - r} {y} Z" fill="url(#sTop)" stroke="{EDGE}" stroke-width="1"/>')
    if not glass:
        a(f'<rect x="{x + w / 2 - 18}" y="{y + 10}" width="36" height="6" rx="3" fill="#8C96A1"/>')


def name(cx, g, text):
    a(f'<text x="{cx}" y="{g + 52}" font-family="{SERIF}" font-size="25" text-anchor="middle" fill="#1C1C1C">{text}</text>')


# =============================================================================== machines
def batching(x, g):
    shadow(x, g, 330)
    # minors weighing table with scale + terminal
    box(x, g - 132, 120, 12, seam=False)
    legs(x, g - 120, 120, g, brace=False, t=7)
    box(x + 14, g - 150, 70, 12, dx=14, dy=8)
    a(f'<path d="M{x + 26} {g - 150} q-4 -36 10 -46 h28 q12 10 8 46 z" fill="#ECE1CA" stroke="#A88D5E"/>')
    a(f'<rect x="{x + 104}" y="{g - 250}" width="6" height="120" fill="url(#legF)"/>')
    a(f'<rect x="{x + 84}" y="{g - 284}" width="48" height="36" rx="3" fill="url(#cab)" stroke="{EDGE}"/><rect x="{x + 89}" y="{g - 278}" width="38" height="16" fill="url(#screen)"/>')
    # bulk hopper on load cells + screw feeder
    bx = x + 160
    legs(bx, g - 210, 130, g)
    box(bx - 6, g - 222, 142, 14, seam=False)
    for cx in (bx + 10, bx + 112):
        a(f'<rect x="{cx}" y="{g - 238}" width="14" height="16" fill="#9AA3AD" stroke="{EDGE}"/>')
    cylinder(bx + 6, g - 380, 118, 120)
    a(f'<polygon points="{bx + 6},{g - 260} {bx + 124},{g - 260} {bx + 80},{g - 222} {bx + 50},{g - 222}" fill="url(#cyl)" stroke="{EDGE}" stroke-width="1.2"/>')
    a(f'<ellipse cx="{bx + 65}" cy="{g - 380}" rx="59" ry="14" fill="url(#sTop)" stroke="{EDGE}"/>')
    a(f'<ellipse cx="{bx + 65}" cy="{g - 382}" rx="24" ry="6" fill="#C9CFD6" stroke="{EDGE}"/>')
    for yy in (g - 340, g - 300):
        a(f'<line x1="{bx + 6}" y1="{yy}" x2="{bx + 124}" y2="{yy}" stroke="#AEB6BF" stroke-width="1.4"/>')
    # screw conveyor to the mixer
    a(f'<line x1="{bx + 70}" y1="{g - 214}" x2="{bx + 230}" y2="{g - 268}" stroke="#9AA3AD" stroke-width="26" stroke-linecap="round"/>')
    a(f'<line x1="{bx + 70}" y1="{g - 222}" x2="{bx + 230}" y2="{g - 276}" stroke="#F4F6F8" stroke-width="6" stroke-linecap="round" opacity="0.9"/>')
    for k in range(5):
        t = k / 4
        xx, yy = bx + 74 + 152 * t, g - 215 - 51 * t
        a(f'<line x1="{xx}" y1="{yy - 13}" x2="{xx}" y2="{yy + 13}" stroke="{EDGE}" stroke-width="2"/>')
    motor(bx + 66, g - 196, 40, 11)


def mixer(x, g):
    w = 300
    shadow(x, g, w + 60)
    legs(x + 10, g - 120, w - 20, g)
    box(x + 4, g - 132, w - 8, 14, seam=False)
    # end pedestals
    for px in (x + 6, x + w - 46):
        box(px, g - 330, 40, 200, dx=14, dy=8)
        bolts(px + 8, px + 32, g - 316, 2)
    # U-trough
    tx, ty, tw, th = x + 46, g - 290, w - 92, 150
    a(f'<path d="M{tx} {ty} H{tx + tw} V{ty + 60} Q{tx + tw} {ty + th} {tx + tw / 2} {ty + th} Q{tx} {ty + th} {tx} {ty + 60} Z" fill="url(#bowlH)" stroke="{EDGE}" stroke-width="1.4"/>')
    a(f'<polygon points="{tx},{ty} {tx + 18},{ty - 14} {tx + tw + 18},{ty - 14} {tx + tw},{ty}" fill="#DCE1E6" stroke="{EDGE}"/>')
    # lid (raised, hinged) + dough
    a(f'<path d="M{tx + 6} {ty - 8} q{tw / 2} -18 {tw - 12} 0" fill="{DOUGH}" stroke="#A97E32" stroke-width="0.8"/>')
    a(f'<polygon points="{tx - 4},{ty - 16} {tx + 22},{ty - 72} {tx + tw + 22},{ty - 72} {tx + tw - 4},{ty - 16}" fill="url(#glass)" stroke="{EDGE}" stroke-width="1.2" opacity="0.85"/>')
    a(f'<line x1="{tx + 10}" y1="{ty - 44}" x2="{tx + tw + 10}" y2="{ty - 44}" stroke="#AFC6DC" stroke-width="2"/>')
    a(f'<rect x="{tx + tw / 2 - 30}" y="{ty - 80}" width="60" height="6" rx="3" fill="#8C96A1"/>')
    # agitator shaft visible at ends
    a(f'<line x1="{x + 26}" y1="{g - 224}" x2="{x + w - 26}" y2="{g - 224}" stroke="#6B7580" stroke-width="6" opacity="0.6"/>')
    # gearbox + motor on the right pedestal
    box(x + w - 6, g - 262, 44, 60, dx=12, dy=7, front="motorBox")
    motor(x + w + 40, g - 232, 70, 18)
    cabinet(x + w + 30, g - 190, 64, 110)
    a(f'<rect x="{x + w + 58}" y="{g - 80}" width="8" height="78" fill="url(#legF)"/>')


def sheeter(x, g):
    w = 520
    shadow(x, g, w)
    legs(x, g - 150, w, g)
    a(f'<rect x="{x + 200}" y="{g - 150}" width="10" height="144" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.8"/>')
    belt(x, g - 168, w, items=0)
    a(f'<polygon points="{x + 150},{g - 168} {x + 150 + DX},{g - 168 - DY} {x + w + DX},{g - 168 - DY} {x + w},{g - 168}" fill="{DOUGH}" opacity="0.92"/>')
    # gauging roller stations under hoods
    for k, (hx, hw, hh) in enumerate(((x + 40, 120, 120), (x + 200, 96, 100), (x + 330, 80, 86))):
        hood(hx, g - 168 - hh - 18, hw, hh)
        a(f'<circle cx="{hx + hw / 2}" cy="{g - 168 - 30}" r="{14 - k * 2}" fill="url(#rollerG)" stroke="{EDGE}"/>')
        motor(hx + hw / 2 + DX / 2, g - 168 - hh - 28, 0.1, 0.1, vertical=False) if False else None
    # dough hopper on the first station
    a(f'<polygon points="{x + 46},{g - 380} {x + 170},{g - 380} {x + 140},{g - 306} {x + 76},{g - 306}" fill="url(#sFront)" stroke="{EDGE}" stroke-width="1.2"/>')
    a(f'<polygon points="{x + 46},{g - 380} {x + 46 + DX},{g - 380 - DY} {x + 170 + DX},{g - 380 - DY} {x + 170},{g - 380}" fill="url(#sTop)" stroke="{EDGE}"/>')
    a(f'<ellipse cx="{x + 120}" cy="{g - 384}" rx="50" ry="7" fill="{DOUGH}" stroke="#A97E32" stroke-width="0.8"/>')
    # perforated side guard
    a(f'<rect x="{x + 20}" y="{g - 140}" width="{w - 40}" height="44" fill="url(#perf)" stroke="{EDGE}"/>')
    cabinet(x + w - 74, g - 300, 60, 100)


def cutter(x, g):
    w = 400
    shadow(x, g, w)
    legs(x, g - 150, w, g)
    belt(x, g - 168, w, items=9, start=0.48, end=0.98)
    a(f'<polygon points="{x},{g - 168} {x + DX},{g - 168 - DY} {x + 150 + DX},{g - 168 - DY} {x + 150},{g - 168}" fill="{DOUGH}" opacity="0.92"/>')
    # cutter frame with rotary cutter roll and clear guard
    box(x + 120, g - 330, 24, 160, dx=14, dy=8)
    box(x + 260, g - 330, 24, 160, dx=14, dy=8)
    box(x + 112, g - 344, 186, 16, dx=14, dy=8)
    a(f'<circle cx="{x + 210}" cy="{g - 214}" r="38" fill="url(#rollerG)" stroke="{EDGE}" stroke-width="1.4"/>')
    for k in range(10):
        an = k * math.pi / 5
        a(f'<line x1="{x + 210}" y1="{g - 214}" x2="{x + 210 + 38 * math.cos(an)}" y2="{g - 214 + 38 * math.sin(an)}" stroke="#8C96A1" stroke-width="2"/>')
    a(f'<circle cx="{x + 210}" cy="{g - 214}" r="8" fill="#6B7580"/>')
    hood(x + 140, g - 320, 120, 140, glass=True)
    motor(x + 300, g - 300, 60, 15)
    a(f'<rect x="{x + 20}" y="{g - 140}" width="{w - 40}" height="44" fill="url(#perf)" stroke="{EDGE}"/>')


def spiral_freezer(x, g):
    w, h = 660, 360
    shadow(x, g, w)
    box(x, g - h, w, h - 16, dx=34, dy=20, front="insul", top="insulTop", side="insulSide")
    for k in range(1, 9):
        xx = x + k * w / 9
        a(f'<line x1="{xx}" y1="{g - h + 2}" x2="{xx}" y2="{g - 18}" stroke="#C5CCD4" stroke-width="2"/>')
        for yy in (g - h + 40, g - 60):
            a(f'<circle cx="{xx}" cy="{yy}" r="2.4" fill="#AEB6BF"/>')
    for k in range(10):
        lx = x + 16 + k * (w - 32) / 9
        a(f'<rect x="{lx}" y="{g - 18}" width="10" height="14" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.6"/>')
    # personnel door + observation window
    a(f'<rect x="{x + 70}" y="{g - h + 70}" width="110" height="250" rx="3" fill="url(#insul)" stroke="{EDGE}" stroke-width="1.6"/>')
    a(f'<rect x="{x + 158}" y="{g - h + 180}" width="10" height="44" rx="3" fill="#59626C"/>')
    a(f'<rect x="{x + 96}" y="{g - h + 96}" width="58" height="40" rx="3" fill="url(#glass)" stroke="{EDGE}"/>')
    # evaporator / refrigeration housing on top
    box(x + 260, g - h - 70, 300, 50, dx=20, dy=12)
    for k in range(4):
        a(f'<circle cx="{x + 300 + k * 72}" cy="{g - h - 45}" r="17" fill="#3E464F"/><circle cx="{x + 300 + k * 72}" cy="{g - h - 45}" r="6" fill="#9AA3AD"/>')
    a(f'<rect x="{x + 520}" y="{g - h + 60}" width="80" height="120" fill="url(#cab)" stroke="{EDGE}"/>')
    a(f'<rect x="{x + 530}" y="{g - h + 70}" width="60" height="38" fill="url(#screen)"/>')
    # infeed (right) and outfeed (left) belt stubs
    belt(x + w + 10, g - 168, 70, items=2)
    a(f'<rect x="{x + w - 6}" y="{g - 200}" width="18" height="52" fill="#2B3138"/>')
    belt(x - 90, g - 168, 80, items=2)
    a(f'<rect x="{x - 12}" y="{g - 200}" width="18" height="52" fill="#2B3138"/>')


def inspection(x, g):
    w = 700
    shadow(x, g, w)
    legs(x, g - 150, w, g)
    a(f'<rect x="{x + 340}" y="{g - 150}" width="10" height="144" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.8"/>')
    belt(x, g - 168, w, items=16)
    # visual inspection light hood (right half)
    hx = x + 400
    for px in (hx, hx + 250):
        a(f'<rect x="{px}" y="{g - 330}" width="8" height="160" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.8"/>')
    box(hx - 6, g - 344, 270, 18, dx=18, dy=10)
    a(f'<rect x="{hx + 10}" y="{g - 326}" width="238" height="8" fill="#FFF4C2"/>')
    a(f'<polygon points="{hx + 14},{g - 318} {hx + 244},{g - 318} {hx + 262},{g - 172} {hx - 4},{g - 172}" fill="#FFF8DA" opacity="0.35"/>')
    # metal detector head (left half)
    box(x + 120, g - 300, 130, 170, dx=20, dy=12, front="cab")
    a(f'<rect x="{x + 138}" y="{g - 232}" width="94" height="58" rx="5" fill="#2B3138"/>')
    a(f'<rect x="{x + 132}" y="{g - 290}" width="106" height="44" rx="3" fill="#20262E"/><rect x="{x + 136}" y="{g - 286}" width="98" height="36" fill="url(#screen)"/>')
    # reject flap + bin
    a(f'<path d="M{x + 40} {g - 150} h70 l-10 110 h-50 z" fill="url(#glass)" stroke="{EDGE}" stroke-width="1.2"/>')
    a(f'<rect x="{x + 54}" y="{g - 110}" width="42" height="8" fill="#D23B2E" opacity="0.8"/>')


def packaging(x, g):
    shadow(x, g, 520)
    # Z-bucket elevator up to the weigher platform
    incline(x + 30, g - 150, x + 150, g - 420, g, items=6, hopper=True, legs_at=(0.25, 0.7))
    # mezzanine platform with railing and ladder
    px, pw = x + 160, 330
    for lx in (px + 6, px + pw - 16):
        a(f'<rect x="{lx + DX}" y="{g - 388 - DY}" width="12" height="388" fill="url(#legB)" stroke="{EDGE}" stroke-width="0.8"/>')
        a(f'<rect x="{lx}" y="{g - 388}" width="12" height="382" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.8"/>')
    box(px, g - 400, pw, 14)
    for k in range(9):
        rx = px + 10 + k * (pw - 20) / 8
        a(f'<line x1="{rx}" y1="{g - 400}" x2="{rx}" y2="{g - 458}" stroke="#AEB6BF" stroke-width="2"/>')
    a(f'<line x1="{px}" y1="{g - 458}" x2="{px + pw}" y2="{g - 458}" stroke="#AEB6BF" stroke-width="4"/>')
    a(f'<line x1="{px}" y1="{g - 430}" x2="{px + pw}" y2="{g - 430}" stroke="#C5CCD4" stroke-width="2"/>')
    for k in range(12):
        a(f'<line x1="{px + pw + 30}" y1="{g - 30 - k * 31}" x2="{px + pw + 56}" y2="{g - 30 - k * 31}" stroke="#AEB6BF" stroke-width="3"/>')
    a(f'<line x1="{px + pw + 30}" y1="{g}" x2="{px + pw + 30}" y2="{g - 398}" stroke="#AEB6BF" stroke-width="4"/><line x1="{px + pw + 56}" y1="{g}" x2="{px + pw + 56}" y2="{g - 398}" stroke="#AEB6BF" stroke-width="4"/>')
    # multihead weigher on the platform
    mx = px + 120
    a(f'<polygon points="{mx},{g - 400} {mx + 110},{g - 400} {mx + 90},{g - 478} {mx + 20},{g - 478}" fill="url(#cyl)" stroke="{EDGE}" stroke-width="1.2"/>')
    for k in range(7):
        bx = mx - 14 + k * 20
        a(f'<polygon points="{bx},{g - 486} {bx + 18},{g - 486} {bx + 15},{g - 510} {bx + 3},{g - 510}" fill="url(#sFront)" stroke="{EDGE}" stroke-width="0.8"/>')
    a(f'<polygon points="{mx + 20},{g - 510} {mx + 90},{g - 510} {mx + 72},{g - 548} {mx + 38},{g - 548}" fill="url(#cyl)" stroke="{EDGE}"/>')
    a(f'<ellipse cx="{mx + 55}" cy="{g - 548}" rx="18" ry="5" fill="url(#sTop)" stroke="{EDGE}"/>')
    # VFFS bagger under the platform
    vx = px + 60
    box(vx, g - 376, 210, 226, dx=22, dy=13, front="cab")
    a(f'<rect x="{vx + 16}" y="{g - 364}" width="130" height="196" rx="4" fill="url(#glass)" stroke="{EDGE}" opacity="0.9"/>')
    a(f'<rect x="{vx + 70}" y="{g - 360}" width="20" height="120" fill="#C9D1DA" stroke="{EDGE}"/>')
    a(f'<polygon points="{vx + 56},{g - 360} {vx + 104},{g - 360} {vx + 90},{g - 338} {vx + 70},{g - 338}" fill="#AEB6BF" stroke="{EDGE}"/>')
    a(f'<rect x="{vx + 52}" y="{g - 240}" width="56" height="12" fill="#59626C"/><rect x="{vx + 52}" y="{g - 222}" width="56" height="12" fill="#59626C"/>')
    a(f'<rect x="{vx + 58}" y="{g - 206}" width="44" height="36" rx="8" fill="{BAG}"/>')
    a(f'<circle cx="{vx + 230}" cy="{g - 300}" r="40" fill="#E4ECF5" stroke="{EDGE}" stroke-width="1.4"/><circle cx="{vx + 230}" cy="{g - 300}" r="12" fill="#9AA3AD"/>')
    cabinet(vx + 150, g - 360, 50, 90)
    legs(vx, g - 150, 210, g, brace=False)
    belt(vx + 160, g - 110, 150, items=2, item="bag")


def checkweigher(x, g):
    w = 280
    shadow(x, g, w)
    box(x + 70, g - 110, 140, 104, dx=18, dy=10, front="cab")
    a(f'<rect x="{x + 90}" y="{g - 96}" width="100" height="70" fill="url(#perf)" stroke="{EDGE}" opacity="0.8"/>')
    for k, bx in enumerate((x, x + 96, x + 192)):
        belt(bx, g - 128, 86, items=1, item="bag", start=0.3, end=0.7)
    for lx in (x + 8, x + w - 18):
        a(f'<rect x="{lx}" y="{g - 108}" width="10" height="102" fill="url(#legF)" stroke="{EDGE}" stroke-width="0.8"/>')
    a(f'<rect x="{x + 136}" y="{g - 330}" width="10" height="200" fill="url(#legF)" stroke="{EDGE}"/>')
    a(f'<rect x="{x + 96}" y="{g - 384}" width="92" height="64" rx="5" fill="url(#cab)" stroke="{EDGE}" stroke-width="1.3"/>')
    a(f'<rect x="{x + 104}" y="{g - 376}" width="76" height="40" fill="url(#screen)"/>')
    a(f'<rect x="{x + 252}" y="{g - 190}" width="30" height="16" fill="#9AA3AD" stroke="{EDGE}"/><line x1="{x + 252}" y1="{g - 176}" x2="{x + 228}" y2="{g - 152}" stroke="#59626C" stroke-width="5"/>')


def case_packer(x, g):
    w = 300
    shadow(x, g, w)
    box(x, g - 330, w, 300, dx=24, dy=14, front="cab")
    legs(x, g - 30, w, g, brace=False)
    for k in range(2):
        a(f'<rect x="{x + 18 + k * 140}" y="{g - 310}" width="124" height="190" rx="5" fill="url(#glass)" stroke="{EDGE}" stroke-width="1.4"/>')
    piece(x + 90, g - 190, "case")
    for k in range(4):
        piece(x + 196 + k * 18, g - 230, "bag")
    a(f'<rect x="{x + 20}" y="{g - 100}" width="{w - 40}" height="60" fill="url(#perf)" stroke="{EDGE}"/>')
    # stack light
    a(f'<rect x="{x + w - 30}" y="{g - 410}" width="6" height="66" fill="#6B7580"/>')
    for k, c in enumerate(("#D23B2E", "#E8B21C", "#2E9E4F")):
        a(f'<rect x="{x + w - 38}" y="{g - 430 + k * 20}" width="22" height="18" rx="3" fill="{c}" stroke="#555" stroke-width="0.6"/>')
    belt(x + w + 20, g - 92, 120, items=1, item="case", start=0.4, end=0.6)


def palletizer(x, g):
    shadow(x, g, 360)
    a(f'<ellipse cx="{x + 140}" cy="{g - 12}" rx="150" ry="22" fill="url(#sTop)" stroke="{EDGE}" stroke-width="1.4"/>')
    a(f'<ellipse cx="{x + 140}" cy="{g - 18}" rx="150" ry="22" fill="url(#sFront)" stroke="{EDGE}" stroke-width="1.4"/>')
    a(f'<rect x="{x + 40}" y="{g - 58}" width="200" height="20" fill="#A58257" stroke="#6E532F"/>')
    for col in range(5):
        a(f'<rect x="{x + 44 + col * 40}" y="{g - 38}" width="12" height="16" fill="#8A6A44"/>')
    for row in range(6):
        for col in range(5):
            a(f'<rect x="{x + 42 + col * 39.5}" y="{g - 96 - row * 38}" width="39" height="37" fill="{CASE}" stroke="#8A6534" stroke-width="1"/>')
    a(f'<polygon points="{x + 240},{g - 58} {x + 262},{g - 70} {x + 262},{g - 300} {x + 240},{g - 286}" fill="#A87D45" stroke="#8A6534"/>')
    a(f'<rect x="{x + 38}" y="{g - 290}" width="204" height="232" fill="#DDEBFA" opacity="0.35"/>')
    for k in range(8):
        a(f'<line x1="{x + 38}" y1="{g - 74 - k * 28}" x2="{x + 242}" y2="{g - 92 - k * 28}" stroke="#9CC3EA" stroke-width="2.5" opacity="0.8"/>')
    box(x + 300, g - 420, 34, 410, dx=14, dy=8)
    box(x + 262, g - 230, 52, 46, dx=10, dy=6)
    a(f'<circle cx="{x + 288}" cy="{g - 207}" r="14" fill="#E4ECF5" stroke="{EDGE}"/>')
    cabinet(x + 350, g - 160, 54, 90, hmi=True)


def fg_freezer(x, g):
    w = 330
    shadow(x, g, w)
    box(x, g - 360, w, 360, dx=30, dy=18, front="insul", top="insulTop", side="insulSide")
    for k in range(1, 6):
        a(f'<line x1="{x + k * w / 6}" y1="{g - 358}" x2="{x + k * w / 6}" y2="{g - 2}" stroke="#C5CCD4" stroke-width="2"/>')
    a(f'<rect x="{x + 70}" y="{g - 270}" width="190" height="270" fill="#E1E6EB" stroke="{EDGE}" stroke-width="1.6"/>')
    for k in range(12):
        a(f'<line x1="{x + 70}" y1="{g - 266 + k * 22}" x2="{x + 260}" y2="{g - 266 + k * 22}" stroke="#BCC4CD" stroke-width="2"/>')
    box(x + 64, g - 300, 202, 26, dx=10, dy=6)
    a(f'<rect x="{x + 280}" y="{g - 200}" width="30" height="40" rx="3" fill="url(#cab)" stroke="{EDGE}"/>')
    for row in range(3):
        for col in range(3):
            a(f'<rect x="{x + 112 + col * 36}" y="{g - 40 - row * 32}" width="35" height="31" fill="{CASE}" stroke="#8A6534"/>')


# =============================================================================== page
def defs():
    a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">')
    a('<defs>'
      '<linearGradient id="sFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FCFDFD"/><stop offset="0.18" stop-color="#EEF1F4"/>'
      '<stop offset="0.55" stop-color="#DDE2E7"/><stop offset="0.82" stop-color="#E9ECF0"/><stop offset="1" stop-color="#C3CAD2"/></linearGradient>'
      '<linearGradient id="sTop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F2F4F6"/><stop offset="0.5" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E4E8EC"/></linearGradient>'
      '<linearGradient id="sSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B7BFC8"/><stop offset="1" stop-color="#8E98A3"/></linearGradient>'
      '<linearGradient id="cab" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E4E8EC"/><stop offset="0.25" stop-color="#FAFBFC"/><stop offset="0.6" stop-color="#E8EBEF"/><stop offset="1" stop-color="#CDD3DA"/></linearGradient>'
      '<linearGradient id="cyl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A9B2BC"/><stop offset="0.3" stop-color="#F7F9FA"/><stop offset="0.55" stop-color="#E2E6EA"/><stop offset="1" stop-color="#9FA9B4"/></linearGradient>'
      '<linearGradient id="bowlH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B9C1CA"/><stop offset="0.35" stop-color="#FAFBFC"/><stop offset="0.7" stop-color="#DCE1E6"/><stop offset="1" stop-color="#AAB3BD"/></linearGradient>'
      '<linearGradient id="legF" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C3CAD2"/><stop offset="0.4" stop-color="#F6F8F9"/><stop offset="1" stop-color="#A5AEB8"/></linearGradient>'
      '<linearGradient id="legB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A5AEB8"/><stop offset="1" stop-color="#848E99"/></linearGradient>'
      '<linearGradient id="beltTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6A7280"/><stop offset="1" stop-color="#4A515C"/></linearGradient>'
      '<linearGradient id="insul" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FAFBFC"/><stop offset="0.6" stop-color="#ECEFF2"/><stop offset="1" stop-color="#D6DBE1"/></linearGradient>'
      '<linearGradient id="insulTop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F4F6F8"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>'
      '<linearGradient id="insulSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C9CFD6"/><stop offset="1" stop-color="#AEB6BF"/></linearGradient>'
      '<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1F7FC" stop-opacity="0.95"/><stop offset="0.5" stop-color="#D3E4F2" stop-opacity="0.8"/><stop offset="1" stop-color="#BBD3E8" stop-opacity="0.85"/></linearGradient>'
      '<linearGradient id="screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3C82C9"/><stop offset="1" stop-color="#1B4E85"/></linearGradient>'
      '<linearGradient id="motor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A7B0BA"/><stop offset="0.4" stop-color="#E6EAEE"/><stop offset="1" stop-color="#77818C"/></linearGradient>'
      '<linearGradient id="motorV" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A7B0BA"/><stop offset="0.4" stop-color="#E6EAEE"/><stop offset="1" stop-color="#77818C"/></linearGradient>'
      '<linearGradient id="motorBox" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9CFD6"/><stop offset="1" stop-color="#9AA3AD"/></linearGradient>'
      '<radialGradient id="rollerG" cx="0.35" cy="0.35" r="0.75"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#9FA9B4"/></radialGradient>'
      '<radialGradient id="shadow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000" stop-opacity="0.16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>'
      '<pattern id="perf" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#E7EBEF"/><circle cx="4" cy="4" r="1.5" fill="#AEB6BF"/></pattern>'
      '<marker id="redHead" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#B3142B"/></marker>'
      '</defs>')
    a(f'<rect width="{W}" height="{H}" fill="#FFFFFF"/>')


def header():
    a(f'<text x="70" y="78" font-family="{SERIF}" font-size="52" font-weight="700" fill="#6B0F14">Nugget Line Equipment Diagram</text>')
    a(f'<text x="72" y="116" font-family="{SERIF}" font-size="22" font-style="italic" fill="#5A5A5A">'
      f'C.H. Guenther &amp; Son · Duncanville — frozen dough nuggets, pre-weigh to finished-goods freezer</text>')
    a(f'<text x="{W - 70}" y="116" font-family="{SERIF}" font-size="17" text-anchor="end" fill="#8A8A8A">'
      f'Illustrative layout · equipment to be confirmed on the line walk</text>')


def red_arrows():
    st = 'fill="none" stroke="#B3142B" stroke-width="13" stroke-linejoin="miter" marker-end="url(#redHead)"'
    a(f'<path d="M2128 {G1 - 175} H2300 V{G2 - 175} H2238" {st}/>')
    a(f'<path d="M262 {G2 - 175} H82 V{G3 - 225} H138" {st}/>')


def build():
    defs()
    header()
    # Row 1  (left -> right)
    batching(80, G1); name(255, G1, "Weighing &amp; batching")
    mixer(500, G1); name(690, G1, "Dough mixing")
    incline(980, G1 - 120, 1150, G1 - 400, G1, items=4, legs_at=(0.35, 0.8))
    name(1010, G1, "Dough elevator")
    sheeter(1110, G1); name(1370, G1, "Sheeting &amp; forming")
    cutter(1660, G1); name(1860, G1, "Cutting")
    # Row 2  (right -> left)
    incline(2238, G2 - 150, 1960, G2 - 230, G2, items=5, hopper=False, legs_at=(0.25, 0.75))
    name(2110, G2, "Transfer conveyor")
    spiral_freezer(1210, G2); name(1540, G2, "Spiral freezing")
    inspection(320, G2); name(670, G2, "Inspection &amp; metal detection")
    # Row 3  (left -> right)
    packaging(130, G3); name(400, G3, "Weighing &amp; bagging")
    checkweigher(730, G3); name(870, G3, "Checkweighing")
    case_packer(1080, G3); name(1230, G3, "Case packing")
    palletizer(1500, G3); name(1700, G3, "Palletizing &amp; wrapping")
    fg_freezer(1990, G3); name(2160, G3, "Finished-goods freezer")
    red_arrows()
    a("</svg>")
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(o))
    print("wrote", OUT)


if __name__ == "__main__":
    build()
