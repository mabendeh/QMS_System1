"""CHG Duncanville — Nugget Line equipment flow diagram (original artwork, SVG).

    python3 build_line_diagram.py      -> nugget_line_diagram.svg  (render with render_diagram.js -> PNG / PDF)

Side-view equipment illustrations in a three-row 'snake' layout, numbered stations tied to the STEPS tab IDs,
area colour bands, quality check points, waste watch points, legend and a revision block.
Equipment shapes are illustrative (not to scale) until confirmed on the line walk.
"""
import os

W, H = 2400, 2010
G1, G2, G3 = 650, 1205, 1790          # floor line of each row
BAND = 455                            # area band sits this far above the floor
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "nugget_line_diagram.svg")

NAVY, INK, GRAY, RED, BLUE = "#14213D", "#222B3A", "#5F6B7A", "#B3261E", "#2563A6"
STROKE = "#6E7987"
DOUGH, PACK, CASE = "#E3BC72", "#2563A6", "#C79A5E"
AREA_COL = {"PW": "#2563A6", "MX": "#0F766E", "FM": "#B26A00", "FZ": "#1D4ED8", "IN": "#7C3AED", "PK": "#B3261E"}

out = []


def a(s):
    out.append(s)


# ----------------------------------------------------------------------------- primitives
def box(x, y, w, h, d=16, grad="steel", rx=2, stroke=STROKE):
    """Front face + top + right side, gives a light 3-D stainless look."""
    a(f'<polygon points="{x},{y} {x + d},{y - d} {x + w + d},{y - d} {x + w},{y}" fill="url(#top)" stroke="{stroke}" stroke-width="1.2"/>')
    a(f'<polygon points="{x + w},{y} {x + w + d},{y - d} {x + w + d},{y + h - d} {x + w},{y + h}" fill="url(#side)" stroke="{stroke}" stroke-width="1.2"/>')
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="url(#{grad})" stroke="{stroke}" stroke-width="1.4"/>')


def legs(xs, top, g, w=8):
    for x in xs:
        a(f'<rect x="{x}" y="{top}" width="{w}" height="{g - top}" fill="url(#leg)" stroke="{STROKE}" stroke-width="1"/>')
        a(f'<rect x="{x - 4}" y="{g - 5}" width="{w + 8}" height="5" rx="1" fill="#8E98A3"/>')


def shadow(x, g, w):
    a(f'<ellipse cx="{x + w / 2}" cy="{g + 3}" rx="{w / 2 + 14}" ry="9" fill="#000" opacity="0.08"/>')


def belt(x, y, w, h=18, product=None, n_items=0, item="dough"):
    box(x, y, w, h, d=10)
    a(f'<rect x="{x + 6}" y="{y - 4}" width="{w - 12}" height="5" fill="#3B4250"/>')
    for k in range(int(w // 40)):
        a(f'<circle cx="{x + 20 + k * 40}" cy="{y + h / 2}" r="3" fill="#9AA4AF"/>')
    if n_items:
        for k in range(n_items):
            px = x + 18 + k * (w - 36) / max(1, n_items - 1) if n_items > 1 else x + w / 2
            if item == "dough":
                a(f'<rect x="{px - 8}" y="{y - 13}" width="16" height="9" rx="4" fill="{DOUGH}" stroke="#B88A3A" stroke-width="0.8"/>')
            elif item == "bag":
                a(f'<rect x="{px - 11}" y="{y - 22}" width="22" height="18" rx="5" fill="{PACK}" stroke="#163E6B" stroke-width="0.8"/>')
            elif item == "case":
                a(f'<rect x="{px - 16}" y="{y - 30}" width="32" height="26" fill="{CASE}" stroke="#8A6534" stroke-width="1"/>')


def incline(x1, y1, x2, y2, items=0, item="dough", g=None):
    """Inclined belt conveyor from (x1,y1) to (x2,y2) with support legs."""
    a(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#AEB7C1" stroke-width="22" stroke-linecap="round"/>')
    a(f'<line x1="{x1}" y1="{y1 - 8}" x2="{x2}" y2="{y2 - 8}" stroke="#3B4250" stroke-width="5" stroke-linecap="round"/>')
    a(f'<line x1="{x1}" y1="{y1 + 4}" x2="{x2}" y2="{y2 + 4}" stroke="{STROKE}" stroke-width="1.2"/>')
    for t in (0.0, 1.0):
        cx, cy = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
        a(f'<circle cx="{cx}" cy="{cy}" r="11" fill="url(#steel)" stroke="{STROKE}"/>')
    if g:
        for t in (0.25, 0.75):
            cx, cy = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
            legs([cx - 4], cy + 8, g, 7)
    for k in range(items):
        t = (k + 1) / (items + 1)
        cx, cy = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
        if item == "dough":
            a(f'<rect x="{cx - 7}" y="{cy - 22}" width="14" height="8" rx="4" fill="{DOUGH}" stroke="#B88A3A" stroke-width="0.8"/>')
        else:
            a(f'<rect x="{cx - 9}" y="{cy - 28}" width="18" height="15" rx="4" fill="{PACK}"/>')


def panel(x, y, w=46, h=62):
    box(x, y, w, h, d=6, grad="panel")
    a(f'<rect x="{x + 7}" y="{y + 7}" width="{w - 14}" height="{h * 0.42}" rx="2" fill="#1F3B5C"/>')
    a(f'<rect x="{x + 10}" y="{y + 10}" width="{w - 20}" height="{h * 0.12}" fill="#4FA3E3" opacity="0.8"/>')
    for k in range(3):
        a(f'<circle cx="{x + 12 + k * 11}" cy="{y + h - 14}" r="4" fill="{["#2E7D32", "#F2B705", RED][k]}"/>')


def check(cx, cy, label):
    """Green quality check point badge."""
    a(f'<g><circle cx="{cx}" cy="{cy}" r="15" fill="#2E7D32" stroke="#fff" stroke-width="2.5"/>'
      f'<path d="M{cx - 7} {cy} l5 5 l9 -10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
      f'<text x="{cx + 20}" y="{cy + 5}" font-size="14" font-weight="700" fill="#2E7D32">{label}</text></g>')


def watch(cx, cy, n):
    """Amber waste watch point triangle."""
    a(f'<g><path d="M{cx} {cy - 16} L{cx + 16} {cy + 12} L{cx - 16} {cy + 12} Z" fill="#F2B705" stroke="#8A5A00" stroke-width="1.5" stroke-linejoin="round"/>'
      f'<text x="{cx}" y="{cy + 9}" font-size="14" font-weight="800" text-anchor="middle" fill="#3A2600">{n}</text></g>')


def flow(x1, y, x2):
    """Product flow arrow between two machines in a row."""
    a(f'<line x1="{x1}" y1="{y}" x2="{x2}" y2="{y}" stroke="{BLUE}" stroke-width="4" stroke-dasharray="10 6" marker-end="url(#arrB)"/>')


def label(cx, g, n, name, ids, w=230, note=None):
    y = g + 34
    a(f'<circle cx="{cx - w / 2 + 16}" cy="{y}" r="16" fill="{NAVY}"/>'
      f'<text x="{cx - w / 2 + 16}" y="{y + 6}" font-size="16" font-weight="800" text-anchor="middle" fill="#fff">{n}</text>'
      f'<text x="{cx - w / 2 + 40}" y="{y + 6}" font-size="17" font-weight="700" fill="{INK}">{name}</text>'
      f'<text x="{cx - w / 2 + 40}" y="{y + 27}" font-size="13" fill="{GRAY}">{ids}</text>')
    if note:
        a(f'<text x="{cx - w / 2 + 40}" y="{y + 46}" font-size="12" font-style="italic" fill="{RED}">{note}</text>')


def band(x1, x2, g, code, text):
    y = g - BAND
    c = AREA_COL[code]
    a(f'<rect x="{x1}" y="{y}" width="{x2 - x1}" height="34" rx="17" fill="{c}" opacity="0.12"/>'
      f'<rect x="{x1}" y="{y}" width="8" height="34" rx="4" fill="{c}"/>'
      f'<text x="{x1 + 22}" y="{y + 23}" font-size="17" font-weight="800" letter-spacing="1.5" fill="{c}">{text}</text>')


# ----------------------------------------------------------------------------- equipment (side views)
def preweigh(x, g):
    shadow(x, g, 250)
    box(x, g - 128, 250, 14)
    legs([x + 12, x + 232], g - 114, g)
    a(f'<line x1="{x + 16}" y1="{g - 40}" x2="{x + 236}" y2="{g - 40}" stroke="{STROKE}" stroke-width="5"/>')
    box(x + 22, g - 146, 104, 14, d=8)                                    # platform scale
    a(f'<path d="M{x + 44} {g - 146} q-6 -44 10 -58 h42 q16 14 10 58 z" fill="#EFE3CB" stroke="#A88D5E" stroke-width="1.4"/>')
    a(f'<rect x="{x + 56}" y="{g - 186}" width="30" height="16" fill="#fff" stroke="#A88D5E"/>')
    box(x + 150, g - 140, 70, 10, d=6)                                    # bench scale
    a(f'<path d="M{x + 160} {g - 140} q25 -30 50 0 z" fill="#CFE0F2" stroke="{STROKE}"/>')
    a(f'<rect x="{x + 236}" y="{g - 250}" width="6" height="124" fill="url(#leg)"/>')
    a(f'<rect x="{x + 214}" y="{g - 284}" width="56" height="38" rx="4" fill="#E9EDF1" stroke="{STROKE}" stroke-width="1.4"/>'
      f'<rect x="{x + 220}" y="{g - 278}" width="44" height="18" fill="#1F3B5C"/><text x="{x + 242}" y="{g - 264}" font-size="12" '
      f'font-family="monospace" text-anchor="middle" fill="#7FE0A0">50.0</text>')
    for k in range(3):                                                     # ingredient bags on the shelf
        a(f'<path d="M{x + 30 + k * 60} {g - 40} q-4 -32 8 -40 h34 q12 8 8 40 z" fill="#E6D8BC" stroke="#A88D5E"/>')


def kitcart(x, g):
    shadow(x, g, 160)
    box(x, g - 170, 160, 140, d=14)
    for k in range(3):
        y = g - 160 + k * 44
        a(f'<line x1="{x}" y1="{y + 38}" x2="{x + 160}" y2="{y + 38}" stroke="{STROKE}" stroke-width="2"/>')
        for j in range(3):
            a(f'<rect x="{x + 10 + j * 50}" y="{y + 8}" width="42" height="28" rx="3" fill="{["#2563A6", "#0F766E", "#B26A00"][j]}" opacity="0.85"/>')
    for cx in (x + 22, x + 138):
        a(f'<circle cx="{cx}" cy="{g - 13}" r="13" fill="#3B4250"/><circle cx="{cx}" cy="{g - 13}" r="5" fill="#9AA4AF"/>')
    a(f'<path d="M{x + 160} {g - 150} h26 v-40" fill="none" stroke="{STROKE}" stroke-width="5" stroke-linecap="round"/>')


def mixer(x, g):
    shadow(x, g, 230)
    box(x, g - 70, 230, 70)                                                # base
    box(x + 178, g - 290, 52, 220)                                         # column
    box(x + 34, g - 300, 196, 46)                                          # head
    a(f'<path d="M{x + 30} {g - 230} L{x + 170} {g - 230} L{x + 154} {g - 86} Q{x + 100} {g - 70} {x + 46} {g - 86} Z" '
      f'fill="url(#bowl)" stroke="{STROKE}" stroke-width="1.6"/>')
    a(f'<ellipse cx="{x + 100}" cy="{g - 230}" rx="70" ry="10" fill="#DDE3E9" stroke="{STROKE}"/>')
    a(f'<path d="M{x + 100} {g - 254} v26" stroke="{STROKE}" stroke-width="7"/>')
    a(f'<path d="M{x + 100} {g - 228} q30 18 0 34 q-30 18 0 34 q30 18 0 32" fill="none" stroke="{BLUE}" stroke-width="6" stroke-linecap="round"/>')
    a(f'<path d="M{x + 52} {g - 120} q48 -26 96 0 v14 q-48 16 -96 0 z" fill="{DOUGH}" opacity="0.9"/>')
    panel(x + 186, g - 240, 36, 54)


def hoist(x, g):
    shadow(x, g, 170)
    box(x + 10, g - 70, 150, 70, d=12)                                     # hopper / trough below
    a(f'<path d="M{x + 18} {g - 70} q66 -24 134 0" fill="{DOUGH}" opacity="0.9"/>')
    box(x + 120, g - 360, 34, 290, d=10)                                   # lift column
    box(x + 30, g - 350, 96, 18, d=8)                                      # arm
    a(f'<g transform="rotate(-38 {x + 52} {g - 330})"><path d="M{x + 2} {g - 330} L{x + 102} {g - 330} L{x + 92} {g - 248} Q{x + 52} {g - 236} {x + 12} {g - 248} Z" '
      f'fill="url(#bowl)" stroke="{STROKE}" stroke-width="1.5"/></g>')
    a(f'<path d="M{x + 30} {g - 284} q10 50 -6 120 q30 -20 40 -70 z" fill="{DOUGH}" opacity="0.9"/>')


def sheeter(x, g):
    shadow(x, g, 320)
    belt(x, g - 150, 320, 26)
    legs([x + 12, x + 150, x + 296], g - 124, g)
    a(f'<path d="M{x + 196} {g - 300} h110 l-28 70 h-54 z" fill="url(#steel)" stroke="{STROKE}" stroke-width="1.5"/>')   # hopper
    a(f'<path d="M{x + 206} {g - 296} h90 l-6 18 h-78 z" fill="{DOUGH}" opacity="0.9"/>')
    for cx, cy, r in ((x + 236, g - 206, 20), (x + 270, g - 206, 20), (x + 150, g - 184, 15), (x + 150, g - 214, 15),
                      (x + 90, g - 178, 12), (x + 90, g - 202, 12)):
        a(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#roller)" stroke="{STROKE}" stroke-width="1.3"/>')
    a(f'<rect x="{x + 132}" y="{g - 236}" width="36" height="80" fill="none" stroke="{STROKE}" stroke-width="2" rx="3"/>')
    a(f'<rect x="{x + 74}" y="{g - 222}" width="32" height="64" fill="none" stroke="{STROKE}" stroke-width="2" rx="3"/>')
    a(f'<path d="M{x + 236} {g - 186} L{x + 236} {g - 160} L{x + 8} {g - 160}" fill="none" stroke="{DOUGH}" stroke-width="8"/>')
    panel(x + 10, g - 260, 44, 60)


def cutter(x, g):
    shadow(x, g, 260)
    belt(x, g - 140, 260, 24, n_items=0)
    legs([x + 12, x + 236], g - 116, g)
    a(f'<path d="M{x + 160} {g - 150} L{x + 252} {g - 150}" stroke="{DOUGH}" stroke-width="8"/>')
    box(x + 120, g - 250, 22, 104, d=8)
    box(x + 196, g - 250, 22, 104, d=8)
    a(f'<rect x="{x + 120}" y="{g - 262}" width="106" height="16" fill="url(#steel)" stroke="{STROKE}"/>')
    a(f'<circle cx="{x + 172}" cy="{g - 180}" r="30" fill="url(#roller)" stroke="{STROKE}" stroke-width="1.5"/>')
    for k in range(8):
        a(f'<line x1="{x + 172}" y1="{g - 180}" x2="{x + 172 + 30 * __import__("math").cos(k * 0.785)}" '
          f'y2="{g - 180 + 30 * __import__("math").sin(k * 0.785)}" stroke="{STROKE}" stroke-width="2"/>')
    for k in range(5):
        a(f'<rect x="{x + 16 + k * 24}" y="{g - 153}" width="16" height="9" rx="4" fill="{DOUGH}" stroke="#B88A3A" stroke-width="0.8"/>')


def spiral_freezer(x, g):
    w, h = 520, 330
    shadow(x, g, w)
    box(x, g - h, w, h - 20, d=22, grad="insul")
    legs([x + 20, x + w - 28], g - 20, g, 10)
    for k in range(1, 6):
        a(f'<line x1="{x + k * w / 6}" y1="{g - h + 4}" x2="{x + k * w / 6}" y2="{g - 24}" stroke="#C3CBD4" stroke-width="2"/>')
    a(f'<rect x="{x + 190}" y="{g - h + 40}" width="210" height="220" rx="10" fill="url(#glass)" stroke="{STROKE}" stroke-width="2"/>')
    for k in range(7):
        a(f'<ellipse cx="{x + 295}" cy="{g - h + 70 + k * 27}" rx="88" ry="11" fill="none" stroke="{BLUE}" stroke-width="3" opacity="0.75"/>')
    a(f'<line x1="{x + 295}" y1="{g - h + 56}" x2="{x + 295}" y2="{g - 86}" stroke="#7FA6CF" stroke-width="5"/>')
    a(f'<rect x="{x + 40}" y="{g - h + 50}" width="110" height="230" rx="4" fill="url(#steel)" stroke="{STROKE}" stroke-width="2"/>')   # door
    a(f'<rect x="{x + 132}" y="{g - h + 150}" width="8" height="40" rx="3" fill="#3B4250"/>')
    box(x + 120, g - h - 52, 260, 40, d=12)                                 # refrigeration unit
    for k in range(3):
        a(f'<circle cx="{x + 165 + k * 85}" cy="{g - h - 32}" r="15" fill="#3B4250"/><circle cx="{x + 165 + k * 85}" cy="{g - h - 32}" r="5" fill="#9AA4AF"/>')
    a(f'<rect x="{x + w - 4}" y="{g - 180}" width="14" height="40" fill="#1F2937"/>')       # infeed (right)
    a(f'<rect x="{x - 8}" y="{g - 180}" width="14" height="40" fill="#1F2937"/>')           # outfeed (left)
    a(f'<text x="{x + 420}" y="{g - h + 70}" font-size="26" fill="{BLUE}">❄</text>')


def inspect_belt(x, g):
    shadow(x, g, 320)
    belt(x, g - 130, 320, 24, n_items=9)
    legs([x + 12, x + 160, x + 296], g - 106, g)
    a(f'<rect x="{x + 60}" y="{g - 300}" width="200" height="12" rx="4" fill="url(#steel)" stroke="{STROKE}"/>')
    a(f'<rect x="{x + 70}" y="{g - 288}" width="180" height="8" fill="#FFF3B0"/>')
    for cx in (x + 64, x + 254):
        a(f'<rect x="{cx}" y="{g - 290}" width="6" height="156" fill="url(#leg)"/>')
    a(f'<path d="M{x + 80} {g - 280} L{x + 50} {g - 140} L{x + 270} {g - 140} L{x + 240} {g - 280}" fill="#FFF7D1" opacity="0.45"/>')


def metal_detector(x, g):
    shadow(x, g, 330)
    belt(x, g - 130, 330, 24, n_items=0)
    legs([x + 12, x + 306], g - 106, g)
    box(x + 120, g - 230, 90, 136, d=14)
    a(f'<rect x="{x + 136}" y="{g - 180}" width="58" height="46" rx="4" fill="#1F2937"/>')
    a(f'<text x="{x + 165}" y="{g - 196}" font-size="13" font-weight="800" text-anchor="middle" fill="{NAVY}">MD / X-RAY</text>')
    for k in range(4):
        a(f'<rect x="{x + 20 + k * 26}" y="{g - 143}" width="16" height="9" rx="4" fill="{DOUGH}" stroke="#B88A3A" stroke-width="0.8"/>')
    for k in range(3):
        a(f'<rect x="{x + 236 + k * 26}" y="{g - 143}" width="16" height="9" rx="4" fill="{DOUGH}" stroke="#B88A3A" stroke-width="0.8"/>')
    a(f'<path d="M{x + 214} {g - 104} h60 l-8 70 h-44 z" fill="#F8D3CF" stroke="{RED}" stroke-width="1.6"/>')
    a(f'<text x="{x + 244}" y="{g - 60}" font-size="11" font-weight="700" text-anchor="middle" fill="{RED}">REJECT</text>')
    panel(x + 228, g - 260, 40, 52)


def bagger(x, g):
    shadow(x, g, 360)
    incline(x + 10, g - 110, x + 120, g - 340, items=4, g=g)                  # feed elevator
    box(x + 130, g - 360, 220, 18, d=10)                                     # platform
    legs([x + 136, x + 336], g - 342, g, 9)
    a(f'<path d="M{x + 190} {g - 360} l20 -46 h60 l20 46 z" fill="url(#steel)" stroke="{STROKE}" stroke-width="1.5"/>')   # multihead weigher
    for k in range(6):
        a(f'<rect x="{x + 182 + k * 18}" y="{g - 376}" width="12" height="14" rx="2" fill="#C9D1DC" stroke="{STROKE}" stroke-width="0.8"/>')
    box(x + 170, g - 300, 150, 180, d=14)                                    # VFFS body
    a(f'<circle cx="{x + 336}" cy="{g - 240}" r="34" fill="#DCE8F5" stroke="{STROKE}" stroke-width="2"/><circle cx="{x + 336}" cy="{g - 240}" r="10" fill="#9AA4AF"/>')
    a(f'<rect x="{x + 236}" y="{g - 290}" width="18" height="120" fill="#C9D1DC" stroke="{STROKE}"/>')       # forming tube
    a(f'<rect x="{x + 218}" y="{g - 160}" width="54" height="40" rx="10" fill="{PACK}" stroke="#163E6B" stroke-width="1.2"/>')
    a(f'<rect x="{x + 222}" y="{g - 150}" width="46" height="8" fill="#FFFFFF" opacity="0.7"/>')
    panel(x + 120, g - 280, 40, 56)
    belt(x + 190, g - 100, 150, 18, n_items=2, item="bag")


def checkweigher(x, g):
    shadow(x, g, 250)
    for k, c in enumerate((0, 86, 172)):
        belt(x + c, g - 120, 76, 20, n_items=1, item="bag")
    legs([x + 10, x + 116, x + 232], g - 100, g)
    a(f'<rect x="{x + 116}" y="{g - 300}" width="8" height="180" fill="url(#leg)"/>')
    a(f'<rect x="{x + 88}" y="{g - 340}" width="64" height="46" rx="5" fill="#E9EDF1" stroke="{STROKE}" stroke-width="1.4"/>'
      f'<rect x="{x + 95}" y="{g - 333}" width="50" height="22" fill="#1F3B5C"/><text x="{x + 120}" y="{g - 317}" font-size="12" '
      f'font-family="monospace" text-anchor="middle" fill="#7FE0A0">OK</text>')
    a(f'<path d="M{x + 210} {g - 150} l34 -20" stroke="{RED}" stroke-width="5" stroke-linecap="round"/>')


def case_packer(x, g):
    shadow(x, g, 230)
    box(x, g - 250, 210, 210, d=18)
    legs([x + 10, x + 192], g - 40, g, 9)
    a(f'<rect x="{x + 20}" y="{g - 230}" width="170" height="130" rx="6" fill="url(#glass)" stroke="{STROKE}" stroke-width="1.6"/>')
    a(f'<rect x="{x + 70}" y="{g - 150}" width="70" height="46" fill="{CASE}" stroke="#8A6534"/>')
    for k in range(3):
        a(f'<rect x="{x + 76 + k * 20}" y="{g - 178}" width="16" height="26" rx="4" fill="{PACK}"/>')
    belt(x + 210, g - 90, 100, 18, n_items=1, item="case")


def palletizer(x, g):
    shadow(x, g, 300)
    a(f'<ellipse cx="{x + 120}" cy="{g - 14}" rx="120" ry="14" fill="url(#steel)" stroke="{STROKE}" stroke-width="1.5"/>')
    a(f'<rect x="{x + 40}" y="{g - 40}" width="160" height="16" fill="#9C7A4C" stroke="#6E532F"/>')
    for row in range(5):
        for col in range(4):
            a(f'<rect x="{x + 42 + col * 39}" y="{g - 76 - row * 36}" width="38" height="35" fill="{CASE}" stroke="#8A6534" stroke-width="1"/>')
    for k in range(6):
        a(f'<line x1="{x + 38}" y1="{g - 60 - k * 30}" x2="{x + 202}" y2="{g - 80 - k * 30}" stroke="#7FB2E5" stroke-width="3" opacity="0.7"/>')
    box(x + 250, g - 330, 26, 320, d=10)                                     # wrapper mast
    box(x + 214, g - 200, 40, 34, d=8)                                       # film carriage
    a(f'<circle cx="{x + 234}" cy="{g - 183}" r="11" fill="#DCE8F5" stroke="{STROKE}"/>')


def fg_freezer(x, g):
    w = 300
    shadow(x, g, w)
    a(f'<path d="M{x} {g} V{g - 250} L{x + w / 2} {g - 320} L{x + w} {g - 250} V{g} Z" fill="url(#insul)" stroke="{STROKE}" stroke-width="2"/>')
    a(f'<rect x="{x + 70}" y="{g - 200}" width="160" height="200" fill="#C9D1DC" stroke="{STROKE}" stroke-width="2"/>')
    for k in range(9):
        a(f'<line x1="{x + 70}" y1="{g - 196 + k * 22}" x2="{x + 230}" y2="{g - 196 + k * 22}" stroke="#AEB7C1" stroke-width="2"/>')
    a(f'<text x="{x + w / 2}" y="{g - 222}" font-size="34" text-anchor="middle" fill="{BLUE}">❄</text>')
    a(f'<rect x="{x + 106}" y="{g - 70}" width="88" height="66" fill="{CASE}" stroke="#8A6534"/><rect x="{x + 100}" y="{g - 8}" width="100" height="8" fill="#9C7A4C"/>')


# ----------------------------------------------------------------------------- page
def defs():
    a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
      f'font-family="Segoe UI, Calibri, Arial, Helvetica, sans-serif">')
    a('<defs>'
      '<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBFCFD"/><stop offset="0.55" stop-color="#E3E8ED"/><stop offset="1" stop-color="#C6CDD5"/></linearGradient>'
      '<linearGradient id="top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EEF1F4"/></linearGradient>'
      '<linearGradient id="side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B9C1CA"/><stop offset="1" stop-color="#9AA4AF"/></linearGradient>'
      '<linearGradient id="leg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#D5DBE1"/><stop offset="1" stop-color="#9AA4AF"/></linearGradient>'
      '<linearGradient id="panel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1F4F7"/><stop offset="1" stop-color="#D3D9E0"/></linearGradient>'
      '<linearGradient id="insul" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7F9FB"/><stop offset="1" stop-color="#DCE2E8"/></linearGradient>'
      '<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EAF3FB"/><stop offset="1" stop-color="#C7DCEF"/></linearGradient>'
      '<radialGradient id="roller" cx="0.35" cy="0.35" r="0.7"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#AEB7C1"/></radialGradient>'
      '<linearGradient id="bowl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C6CDD5"/><stop offset="0.45" stop-color="#FBFCFD"/><stop offset="1" stop-color="#AEB7C1"/></linearGradient>'
      f'<marker id="arrB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="{BLUE}"/></marker>'
      f'<marker id="arrR" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="{RED}"/></marker>'
      '</defs>')
    a(f'<rect width="{W}" height="{H}" fill="#FFFFFF"/>')


def header():
    a(f'<rect x="0" y="0" width="{W}" height="128" fill="{NAVY}"/>')
    a(f'<rect x="0" y="128" width="{W}" height="6" fill="{RED}"/>')
    a('<text x="60" y="62" font-size="40" font-weight="800" fill="#FFFFFF">NUGGET LINE — EQUIPMENT FLOW DIAGRAM</text>')
    a('<text x="60" y="102" font-size="20" fill="#C9D4E5">C.H. Guenther &amp; Son · Duncanville (Langdon Road) · Frozen dough nuggets · '
      'Pre-weigh to finished-goods freezer · One 10-hour shift, Mon–Fri</text>')
    for k, (t, v) in enumerate((("Document", "NUG-PFD-001"), ("Revision", "A — Draft"), ("Status", "Pending line-walk verification"))):
        x = 1660 + k * 0 if False else 1700
        y = 34 + k * 30
        a(f'<text x="1700" y="{y}" font-size="15" fill="#9FB0C8">{t}</text><text x="1820" y="{y}" font-size="15" font-weight="700" fill="#FFFFFF">{v}</text>')


def floors():
    for g in (G1, G2, G3):
        a(f'<line x1="60" y1="{g}" x2="{W - 60}" y2="{g}" stroke="#D5DBE3" stroke-width="2"/>')


def lane_arrows():
    # row 1 -> row 2 on the right
    a(f'<path d="M2010 {G1 - 150} H2290 V{G2 - 120} H2228" fill="none" stroke="{RED}" stroke-width="12" stroke-linejoin="round" marker-end="url(#arrR)"/>')
    # row 2 -> row 3 on the left
    a(f'<path d="M232 {G2 - 120} H96 V{G3 - 112} H150" fill="none" stroke="{RED}" stroke-width="12" stroke-linejoin="round" marker-end="url(#arrR)"/>')


def legend():
    x, y = 2010, G3 - 440
    a(f'<rect x="{x}" y="{y}" width="340" height="420" rx="14" fill="#F7F9FC" stroke="#D5DBE3" stroke-width="2"/>')
    a(f'<text x="{x + 24}" y="{y + 40}" font-size="20" font-weight="800" fill="{NAVY}">LEGEND</text>')
    rows = [("flow", "Product flow"), ("lane", "Line continues (next row)"), ("chk", "Quality check point"),
            ("watch", "Waste watch point"), ("num", "Station no. (see table)"), ("dough", "Dough / product"),
            ("bag", "Bagged product"), ("case", "Case / pallet")]
    for k, (kind, text) in enumerate(rows):
        yy = y + 80 + k * 42
        if kind == "flow":
            a(f'<line x1="{x + 24}" y1="{yy}" x2="{x + 78}" y2="{yy}" stroke="{BLUE}" stroke-width="4" stroke-dasharray="10 6" marker-end="url(#arrB)"/>')
        elif kind == "lane":
            a(f'<line x1="{x + 24}" y1="{yy}" x2="{x + 72}" y2="{yy}" stroke="{RED}" stroke-width="10" marker-end="url(#arrR)"/>')
        elif kind == "chk":
            a(f'<circle cx="{x + 50}" cy="{yy}" r="13" fill="#2E7D32"/><path d="M{x + 44} {yy} l4 4 l8 -9" fill="none" stroke="#fff" stroke-width="3"/>')
        elif kind == "watch":
            a(f'<path d="M{x + 50} {yy - 14} L{x + 64} {yy + 11} L{x + 36} {yy + 11} Z" fill="#F2B705" stroke="#8A5A00"/>')
        elif kind == "num":
            a(f'<circle cx="{x + 50}" cy="{yy}" r="14" fill="{NAVY}"/><text x="{x + 50}" y="{yy + 5}" font-size="14" font-weight="800" text-anchor="middle" fill="#fff">1</text>')
        elif kind == "dough":
            a(f'<rect x="{x + 40}" y="{yy - 6}" width="22" height="12" rx="5" fill="{DOUGH}" stroke="#B88A3A"/>')
        elif kind == "bag":
            a(f'<rect x="{x + 38}" y="{yy - 11}" width="26" height="22" rx="6" fill="{PACK}"/>')
        else:
            a(f'<rect x="{x + 36}" y="{yy - 13}" width="30" height="26" fill="{CASE}" stroke="#8A6534"/>')
        a(f'<text x="{x + 96}" y="{yy + 6}" font-size="16" fill="{INK}">{text}</text>')
    a(f'<text x="{x + 24}" y="{y + 404}" font-size="12" font-style="italic" fill="{GRAY}">Illustrative, not to scale.</text>')


WATCH = [  # (n, text) — waste watch points; numbers placed on the drawing
    (1, "Spillage and over-weighing at the minor-ingredient bench"),
    (2, "First batch scrapped at startup; mix cycle over standard"),
    (3, "Dough left in the bowl at discharge"),
    (4, "Trim / edge scrap and startup scrap at forming"),
    (5, "Frost build-up, long defrost; jams at infeed"),
    (6, "Broken product at freezer discharge; false rejects"),
    (7, "Film waste at startup / splices; bagger stops"),
    (8, "Overfill above declared weight (giveaway)"),
]


def notes_strip():
    y = H - 62
    a(f'<rect x="0" y="{y - 26}" width="{W}" height="88" fill="#F3F5F8"/>')
    a(f'<text x="60" y="{y}" font-size="15" font-weight="800" fill="#8A5A00">WASTE WATCH POINTS</text>')
    for k, (n, t) in enumerate(WATCH):
        col, row = k % 4, k // 4
        xx, yy = 60 + col * 580, y + 24 + row * 24
        a(f'<text x="{xx}" y="{yy}" font-size="14" fill="{INK}"><tspan font-weight="800" fill="#8A5A00">⚠{n} </tspan>{t}</text>')


def build():
    defs()
    header()
    floors()
    # ---------------- ROW 1  (left -> right): Pre-weigh, Mixing, Forming
    band(110, 700, G1, "PW", "1 · PRE-WEIGH & BATCHING")
    band(760, 1270, G1, "MX", "2 · MIXING")
    band(1310, 2010, G1, "FM", "3 · FORMING")
    preweigh(120, G1); label(245, G1, 1, "Pre-weigh station", "PW-01 · 02 · 03 · 04", 250)
    kitcart(480, G1); label(560, G1, 2, "Batch kit staging", "PW-05 · 06", 200)
    mixer(780, G1); label(895, G1, 3, "Dough mixer", "MX-01 · 02 · 03 · 04 · 05", 240, "Mixer type to confirm")
    hoist(1090, G1); label(1170, G1, 4, "Bowl lift & discharge", "MX-06", 230)
    sheeter(1330, G1); label(1490, G1, 5, "Dough feeder & sheeter", "FM-01 · 02", 280)
    cutter(1740, G1); label(1870, G1, 6, "Cutter & piece weight", "FM-03 · 04 · 05", 250)
    flow(378, G1 - 150, 470); flow(648, G1 - 150, 770); flow(1018, G1 - 150, 1086)
    flow(1262, G1 - 120, 1320); flow(1668, G1 - 160, 1730)
    # ---------------- ROW 2  (right -> left): Forming (cont.), Freezing, Inspection
    band(1830, 2240, G2, "FM", "3 · FORMING (cont.)")
    band(1180, 1790, G2, "FZ", "4 · FREEZING")
    band(110, 1140, G2, "IN", "5 · INSPECTION")
    incline(2200, G2 - 120, 1830, G2 - 200, items=5, g=G2); label(2030, G2, 7, "Transfer to freezer", "FM-06", 230)
    spiral_freezer(1240, G2); label(1500, G2, 8, "Spiral freezer", "FZ-01 · 02 · 03 · 04", 260, "Freezer type to confirm")
    inspect_belt(800, G2); label(960, G2, 9, "Visual inspection belt", "IN-01", 260)
    metal_detector(240, G2); label(405, G2, 10, "Metal detection & reject", "IN-02 · 03", 270, "Metal detector or X-ray: confirm")
    flow(1228, G2 - 160, 1130); flow(790, G2 - 140, 580)
    # ---------------- ROW 3  (left -> right): Packaging, finished goods
    band(110, 1950, G3, "PK", "6 · PACKAGING & FINISHED GOODS")
    bagger(150, G3); label(330, G3, 11, "Bagger (weigher + VFFS)", "PK-01 · 02 · 03", 300)
    checkweigher(600, G3); label(725, G3, 12, "Checkweigher", "PK-04", 230)
    case_packer(920, G3); label(1025, G3, 13, "Case packer", "PK-05", 210)
    palletizer(1290, G3); label(1430, G3, 14, "Palletizing & stretch wrap", "PK-06", 300)
    fg_freezer(1640, G3); label(1790, G3, 15, "Finished-goods freezer", "PK-07", 290)
    flow(520, G3 - 110, 592); flow(860, G3 - 110, 912); flow(1240, G3 - 90, 1282); flow(1576, G3 - 60, 1636)
    lane_arrows()
    # ---------------- quality check points & waste watch points
    check(840, G1 - 330, "Dough temp"); check(1830, G1 - 300, "Piece weight")
    check(1620, G2 - 420, "Core temp"); check(400, G2 - 300, "Foreign material")
    check(470, G3 - 410, "Seal / code"); check(660, G3 - 380, "Net weight")
    for n, x, y in ((1, 290, G1 - 172), (2, 760, G1 - 262), (3, 1060, G1 - 230), (4, 1720, G1 - 218), (5, 1810, G2 - 236),
                    (6, 1215, G2 - 120), (7, 190, G3 - 260), (8, 860, G3 - 240)):
        watch(x, y, n)
    legend()
    notes_strip()
    a("</svg>")
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(out))
    print("wrote", OUT)


if __name__ == "__main__":
    build()
