"""Generate the CHG Line Intelligence asset icon set (SVG + catalog).

Style: 64x64 grid, 2.5 px navy outline, light-gray body fill, blue accent for
product / material flow / moving parts. No external fonts or dependencies.
Run:  python3 build_icons.py   (writes ./svg/*.svg and icon_catalog.csv)
PNG renders are produced by render_png.js (Playwright, already in the container).
"""
import csv
import os

NAVY = "#1F2A44"
FILL = "#DCE3EC"
BLUE = "#2F6FB3"
WHITE = "#FFFFFF"

HERE = os.path.dirname(os.path.abspath(__file__))
SVG_DIR = os.path.join(HERE, "svg")


def snow(cx, cy, r, color=BLUE, w=2):
    """Snowflake glyph (frozen / refrigeration)."""
    s = []
    for dx, dy in ((0, 1), (0.866, 0.5), (0.866, -0.5)):
        s.append(f'<line x1="{cx-dx*r:.1f}" y1="{cy-dy*r:.1f}" x2="{cx+dx*r:.1f}" y2="{cy+dy*r:.1f}"/>')
    b = r * 0.45
    for ang in range(0, 360, 60):
        import math
        a = math.radians(ang)
        px, py = cx + math.sin(a) * r * 0.6, cy - math.cos(a) * r * 0.6
        for side in (-1, 1):
            a2 = a + side * math.radians(40)
            s.append(f'<line x1="{px:.1f}" y1="{py:.1f}" x2="{px+math.sin(a2)*b*0.7:.1f}" y2="{py-math.cos(a2)*b*0.7:.1f}"/>')
    return f'<g stroke="{color}" stroke-width="{w}">' + "".join(s) + "</g>"


def belt(y=46, x1=6, x2=58):
    """Simple conveyor bed used under several machines."""
    return (f'<rect x="{x1}" y="{y}" width="{x2-x1}" height="6" rx="3" fill="{FILL}"/>'
            f'<line x1="{x1+6}" y1="{y+6}" x2="{x1+6}" y2="60"/>'
            f'<line x1="{x2-6}" y1="{y+6}" x2="{x2-6}" y2="60"/>')


# (id, name, process area, tags, svg body)
ICONS = [
    # ---------------- A. Receiving & raw material storage ----------------
    ("bulk-tanker", "Bulk Flour Tanker", "A. Receiving", "truck, bulk, flour, delivery",
     f'<rect x="6" y="16" width="36" height="22" rx="11" fill="{FILL}"/>'
     f'<path d="M44 44 V26 h8 l6 8 v10" fill="{FILL}"/><path d="M47 29 h4 l3 5 h-7z" fill="{WHITE}"/>'
     '<line x1="4" y1="44" x2="60" y2="44"/><line x1="24" y1="38" x2="24" y2="44"/>'
     f'<circle cx="13" cy="48" r="4" fill="{WHITE}"/><circle cx="23" cy="48" r="4" fill="{WHITE}"/>'
     f'<circle cx="51" cy="48" r="4" fill="{WHITE}"/>'
     f'<line x1="14" y1="27" x2="34" y2="27" stroke="{BLUE}"/>'),

    ("receiving-dock", "Receiving Dock", "A. Receiving", "dock, door, truck arrival",
     f'<path d="M6 26 L32 10 L58 26 V56 H6 Z" fill="{FILL}"/>'
     f'<rect x="18" y="30" width="28" height="26" fill="{WHITE}"/>'
     '<line x1="18" y1="36" x2="46" y2="36"/><line x1="18" y1="42" x2="46" y2="42"/>'
     '<line x1="18" y1="48" x2="46" y2="48"/>'
     f'<path d="M26 20 h12 m-4 -4 l4 4 l-4 4" stroke="{BLUE}"/>'),

    ("silo", "Flour Silo", "A. Receiving", "silo, bulk storage, flour",
     f'<path d="M20 16 Q32 4 44 16 Z" fill="{FILL}"/>'
     f'<rect x="20" y="16" width="24" height="24" fill="{FILL}"/>'
     f'<path d="M20 40 L29 50 H35 L44 40 Z" fill="{FILL}"/>'
     f'<rect x="29" y="50" width="6" height="5" fill="{WHITE}"/>'
     '<line x1="22" y1="40" x2="17" y2="58"/><line x1="42" y1="40" x2="47" y2="58"/>'
     '<line x1="18.5" y1="52" x2="45.5" y2="52"/>'
     f'<line x1="24" y1="28" x2="40" y2="28" stroke="{BLUE}" stroke-dasharray="3 3"/>'
     '<path d="M48 14 V40 M52 14 V40 M48 20 h4 M48 26 h4 M48 32 h4"/>'),

    ("pneumatic-conveying", "Pneumatic Conveying Line", "A. Receiving", "blower, pipe, transfer",
     f'<circle cx="12" cy="48" r="7" fill="{FILL}"/>'
     '<path d="M12 43 v10 M7 48 h10"/>'
     f'<path d="M19 48 H28 Q34 48 34 42 V24 Q34 18 40 18 H56" stroke="{NAVY}" stroke-width="10"/>'
     f'<path d="M19 48 H28 Q34 48 34 42 V24 Q34 18 40 18 H56" stroke="{FILL}" stroke-width="5"/>'
     f'<g fill="{BLUE}" stroke="none"><circle cx="24" cy="48" r="1.6"/><circle cx="34" cy="36" r="1.6"/>'
     f'<circle cx="34" cy="28" r="1.6"/><circle cx="44" cy="18" r="1.6"/><circle cx="51" cy="18" r="1.6"/></g>'
     f'<path d="M54 28 l4 -4 l-4 -4" stroke="{BLUE}"/>'),

    ("sifter", "Sifter / Screener", "A. Receiving", "sifter, screen, foreign material",
     '<line x1="32" y1="4" x2="32" y2="14"/>'
     f'<rect x="12" y="14" width="40" height="24" rx="3" fill="{FILL}"/>'
     f'<g stroke="{BLUE}" stroke-width="1.6"><line x1="16" y1="22" x2="48" y2="22"/>'
     '<line x1="16" y1="26" x2="48" y2="26"/><line x1="16" y1="30" x2="48" y2="30"/>'
     '<line x1="22" y1="18" x2="22" y2="34"/><line x1="32" y1="18" x2="32" y2="34"/>'
     '<line x1="42" y1="18" x2="42" y2="34"/></g>'
     '<line x1="32" y1="38" x2="32" y2="50"/><path d="M28 46 l4 4 l4 -4"/>'
     '<line x1="18" y1="38" x2="14" y2="56"/><line x1="46" y1="38" x2="50" y2="56"/>'
     '<path d="M6 22 l3 3 l-3 3 M58 22 l-3 3 l3 3"/>'),

    ("dry-storage", "Dry Ingredient Racking", "A. Receiving", "warehouse, racking, dry storage",
     '<line x1="10" y1="6" x2="10" y2="58"/><line x1="54" y1="6" x2="54" y2="58"/>'
     '<line x1="10" y1="22" x2="54" y2="22"/><line x1="10" y1="40" x2="54" y2="40"/>'
     '<line x1="10" y1="57" x2="54" y2="57"/>'
     f'<g fill="{FILL}"><rect x="14" y="10" width="16" height="12"/><rect x="34" y="10" width="16" height="12"/>'
     '<rect x="14" y="28" width="16" height="12"/><rect x="34" y="28" width="16" height="12"/>'
     '<rect x="14" y="45" width="16" height="12"/></g>'
     f'<rect x="34" y="45" width="16" height="12" fill="{WHITE}" stroke-dasharray="3 3"/>'),

    ("cooler", "Refrigerated Storage (Cooler)", "A. Receiving", "cooler, refrigerated, cold room",
     f'<path d="M6 24 L32 8 L58 24 V56 H6 Z" fill="{FILL}"/>'
     f'<rect x="38" y="30" width="14" height="26" fill="{WHITE}"/>'
     f'<rect x="17" y="26" width="6" height="20" rx="3" fill="{WHITE}"/>'
     f'<circle cx="20" cy="49" r="5" fill="{BLUE}" stroke="{BLUE}"/>'
     f'<line x1="20" y1="33" x2="20" y2="46" stroke="{BLUE}" stroke-width="3"/>'),

    ("freezer-storage", "Freezer Storage", "A. Receiving / I. Shipping", "freezer, frozen, cold storage",
     f'<path d="M6 24 L32 8 L58 24 V56 H6 Z" fill="{FILL}"/>'
     f'<rect x="38" y="30" width="14" height="26" fill="{WHITE}"/>' + snow(21, 40, 10)),

    # ---------------- B. Material handling ----------------
    ("forklift", "Forklift", "B. Material Handling", "forklift, transport, pallet move",
     f'<path d="M14 32 H34 L40 44 V52 H14 Z" fill="{FILL}"/>'
     '<path d="M18 32 V14 H30 L36 32"/>'
     '<line x1="44" y1="10" x2="44" y2="54"/><line x1="44" y1="52" x2="60" y2="52"/>'
     f'<rect x="47" y="36" width="12" height="14" fill="{BLUE}" fill-opacity="0.25" stroke="{BLUE}"/>'
     f'<circle cx="21" cy="54" r="5" fill="{WHITE}"/><circle cx="36" cy="55" r="4" fill="{WHITE}"/>'),

    ("pallet", "Pallet / Staged Material", "B. Material Handling", "pallet, staging, kitting",
     f'<g fill="{FILL}"><rect x="12" y="14" width="18" height="14"/><rect x="34" y="14" width="18" height="14"/>'
     '<rect x="12" y="28" width="18" height="14"/><rect x="34" y="28" width="18" height="14"/></g>'
     f'<rect x="8" y="42" width="48" height="5" fill="{WHITE}"/>'
     f'<g fill="{WHITE}"><rect x="10" y="47" width="8" height="6"/><rect x="28" y="47" width="8" height="6"/>'
     '<rect x="46" y="47" width="8" height="6"/></g>'
     f'<rect x="8" y="53" width="48" height="4" fill="{WHITE}"/>'
     f'<path d="M16 20 h10 M38 34 h10" stroke="{BLUE}"/>'),

    # ---------------- C. Pre-weigh & batching ----------------
    ("platform-scale", "Platform Scale", "C. Pre-Weigh", "scale, weighing, batching, calibration",
     f'<rect x="10" y="44" width="40" height="6" rx="1" fill="{FILL}"/>'
     '<line x1="12" y1="50" x2="12" y2="55"/><line x1="48" y1="50" x2="48" y2="55"/>'
     '<path d="M50 47 H54 V22"/>'
     f'<rect x="42" y="8" width="18" height="14" rx="2" fill="{WHITE}"/>'
     f'<rect x="45" y="11" width="12" height="6" fill="{BLUE}" stroke="{BLUE}"/>'
     f'<rect x="16" y="28" width="24" height="16" rx="2" fill="{FILL}"/>'
     '<line x1="22" y1="34" x2="34" y2="34"/>'),

    ("bench-scale", "Bench Scale (Minor Ingredients)", "C. Pre-Weigh", "scale, minors, micro-ingredients",
     f'<path d="M10 46 H54 L50 54 H14 Z" fill="{FILL}"/>'
     '<line x1="20" y1="40" x2="44" y2="40"/><line x1="32" y1="40" x2="32" y2="46"/>'
     f'<path d="M20 40 Q32 22 44 40" fill="{BLUE}" fill-opacity="0.2" stroke="{BLUE}"/>'
     f'<rect x="24" y="48" width="16" height="4" fill="{WHITE}"/>'),

    ("ingredient-liner", "Ingredient Bag / Liner", "C. Pre-Weigh", "liner, bag, kit, lot id",
     f'<path d="M18 16 H46 L50 56 H14 Z" fill="{FILL}"/>'
     '<path d="M24 16 L28 9 H36 L40 16"/>'
     f'<rect x="22" y="30" width="20" height="14" fill="{WHITE}"/>'
     f'<g stroke="{BLUE}" stroke-width="1.8"><line x1="25" y1="34" x2="39" y2="34"/>'
     '<line x1="25" y1="38" x2="34" y2="38"/></g>'),

    ("hopper-doser", "Hopper / Ingredient Doser", "C. Pre-Weigh / D. Mixing", "hopper, dosing, feeder",
     f'<path d="M10 8 H54 L40 32 V40 H24 V32 Z" fill="{FILL}"/>'
     f'<rect x="22" y="40" width="20" height="6" fill="{WHITE}"/>'
     f'<path d="M32 48 V58 M27 53 L32 58 L37 53" stroke="{BLUE}"/>'
     f'<path d="M18 16 H46" stroke="{BLUE}" stroke-dasharray="3 3"/>'),

    ("liquid-tank", "Liquid / Fat Dosing Tank", "C. Pre-Weigh / D. Mixing", "tank, water, shortening, liquid dosing",
     f'<rect x="12" y="10" width="26" height="40" rx="6" fill="{FILL}"/>'
     f'<path d="M14 30 H36 V44 Q36 48 32 48 H18 Q14 48 14 44 Z" fill="{BLUE}" fill-opacity="0.35" stroke="none"/>'
     '<line x1="16" y1="50" x2="14" y2="58"/><line x1="34" y1="50" x2="36" y2="58"/>'
     '<path d="M38 42 H48 V24 H56"/>'
     f'<circle cx="48" cy="33" r="5" fill="{WHITE}"/><path d="M45 33 h6"/>'),

    # ---------------- D. Mixing ----------------
    ("mixer", "Dough Mixer", "D. Mixing", "mixer, spiral mixer, bowl, batch",
     f'<rect x="10" y="10" width="40" height="9" rx="2" fill="{FILL}"/>'
     f'<rect x="46" y="10" width="8" height="46" fill="{FILL}"/>'
     f'<path d="M12 30 H46 L42 52 H16 Z" fill="{WHITE}"/>'
     '<line x1="29" y1="19" x2="29" y2="48"/>'
     f'<path d="M23 26 q12 3 0 6 q12 3 0 6 q12 3 0 6" stroke="{BLUE}"/>'
     '<line x1="6" y1="56" x2="58" y2="56"/>'),

    ("horizontal-mixer", "Horizontal Mixer", "D. Mixing", "horizontal mixer, trough, tilt discharge",
     f'<path d="M10 22 H50 V38 A20 14 0 0 1 10 38 Z" fill="{FILL}"/>'
     '<line x1="6" y1="36" x2="54" y2="36"/>'
     f'<path d="M14 30 q4 -6 8 0 t8 0 t8 0 t8 0" stroke="{BLUE}"/>'
     f'<rect x="52" y="30" width="8" height="12" rx="1" fill="{WHITE}"/>'
     '<line x1="14" y1="48" x2="12" y2="58"/><line x1="46" y1="48" x2="48" y2="58"/>'
     '<path d="M18 14 h24 M30 14 v8"/>'),

    ("dough-trough", "Dough Trough / Transfer", "D. Mixing / E. Forming", "trough, dough transfer, tub, rework",
     f'<path d="M10 24 H54 L48 48 H16 Z" fill="{FILL}"/>'
     f'<path d="M14 30 Q22 22 32 28 Q42 22 50 30 L47 44 H17 Z" fill="{BLUE}" fill-opacity="0.3" stroke="{BLUE}"/>'
     f'<circle cx="20" cy="54" r="4" fill="{WHITE}"/><circle cx="44" cy="54" r="4" fill="{WHITE}"/>'),

    # ---------------- E. Forming ----------------
    ("sheeter", "Sheeter / Dough Former", "E. Forming", "sheeter, rollers, gauge, forming",
     f'<path d="M8 6 H28 L22 16 H14 Z" fill="{FILL}"/>'
     f'<circle cx="18" cy="24" r="6" fill="{FILL}"/><circle cx="18" cy="40" r="6" fill="{FILL}"/>'
     f'<circle cx="40" cy="27" r="4.5" fill="{FILL}"/><circle cx="40" cy="37" r="4.5" fill="{FILL}"/>'
     f'<path d="M4 32 H18" stroke="{BLUE}" stroke-width="6"/>'
     f'<path d="M18 32 H40" stroke="{BLUE}" stroke-width="3.5"/>'
     f'<path d="M40 32 H60" stroke="{BLUE}" stroke-width="2"/>'
     '<line x1="6" y1="54" x2="58" y2="54"/>'
     '<circle cx="10" cy="54" r="2.5"/><circle cx="54" cy="54" r="2.5"/>'),

    ("cutter", "Cutter / Divider", "E. Forming", "cutter, divider, rotary cutter, piece weight",
     f'<circle cx="32" cy="22" r="13" fill="{FILL}"/>'
     '<g stroke-width="2"><line x1="32" y1="9" x2="32" y2="35"/><line x1="19" y1="22" x2="45" y2="22"/>'
     '<line x1="23" y1="13" x2="41" y2="31"/><line x1="41" y1="13" x2="23" y2="31"/></g>'
     f'<circle cx="32" cy="22" r="3" fill="{WHITE}"/>'
     f'<g fill="{BLUE}" stroke="{BLUE}"><rect x="8" y="40" width="7" height="5" rx="1"/>'
     '<rect x="20" y="40" width="7" height="5" rx="1"/><rect x="37" y="40" width="7" height="5" rx="1"/>'
     '<rect x="49" y="40" width="7" height="5" rx="1"/></g>' + belt(46)),

    ("depositor-extruder", "Extruder / Depositor", "E. Forming", "extruder, depositor, nozzle, portioning",
     f'<path d="M14 6 H50 L42 22 H22 Z" fill="{FILL}"/>'
     f'<rect x="18" y="22" width="28" height="10" fill="{FILL}"/>'
     '<path d="M24 32 v5 M32 32 v5 M40 32 v5"/>'
     f'<g fill="{BLUE}" stroke="{BLUE}"><circle cx="24" cy="41" r="2.5"/><circle cx="32" cy="41" r="2.5"/>'
     '<circle cx="40" cy="41" r="2.5"/></g>' + belt(46)),

    # ---------------- Generic conveying ----------------
    ("conveyor", "Belt Conveyor", "All areas", "conveyor, belt, transfer",
     f'<rect x="6" y="28" width="52" height="10" rx="5" fill="{FILL}"/>'
     f'<circle cx="11" cy="33" r="3" fill="{WHITE}"/><circle cx="53" cy="33" r="3" fill="{WHITE}"/>'
     '<circle cx="24" cy="33" r="1.6"/><circle cx="32" cy="33" r="1.6"/><circle cx="40" cy="33" r="1.6"/>'
     f'<g fill="{BLUE}" fill-opacity="0.3" stroke="{BLUE}"><rect x="12" y="18" width="10" height="10" rx="1"/>'
     '<rect x="27" y="18" width="10" height="10" rx="1"/><rect x="42" y="18" width="10" height="10" rx="1"/></g>'
     '<line x1="14" y1="38" x2="12" y2="56"/><line x1="50" y1="38" x2="52" y2="56"/>'
     '<line x1="13" y1="48" x2="51" y2="48"/>'
     f'<path d="M26 10 H40 M36 6 L40 10 L36 14" stroke="{BLUE}"/>'),

    ("incline-conveyor", "Incline Conveyor / Elevator", "All areas", "incline, elevator, bucket, transfer",
     f'<path d="M6 50 L50 18 L56 26 L12 58 Z" fill="{FILL}"/>'
     f'<g fill="{BLUE}" fill-opacity="0.3" stroke="{BLUE}"><rect x="16" y="38" width="8" height="8" transform="rotate(-36 20 42)"/>'
     '<rect x="32" y="26" width="8" height="8" transform="rotate(-36 36 30)"/></g>'
     '<line x1="18" y1="54" x2="18" y2="60"/><line x1="48" y1="30" x2="48" y2="60"/>'),

    # ---------------- F. Freezing ----------------
    ("spiral-freezer", "Spiral Freezer", "F. Freezing", "spiral freezer, IQF, dwell time, core temp",
     f'<rect x="10" y="6" width="44" height="50" rx="2" fill="{FILL}"/>'
     f'<g stroke="{BLUE}" fill="none"><ellipse cx="32" cy="16" rx="14" ry="4"/><ellipse cx="32" cy="26" rx="14" ry="4"/>'
     '<ellipse cx="32" cy="36" rx="14" ry="4"/><ellipse cx="32" cy="46" rx="14" ry="4"/></g>'
     '<line x1="32" y1="12" x2="32" y2="50"/>'
     '<path d="M2 46 H18 M46 16 H62"/>' + snow(48, 50, 4, NAVY, 1.5)),

    ("tunnel-freezer", "Tunnel / Linear Freezer", "F. Freezing", "tunnel freezer, linear, cryogenic, IQF",
     f'<rect x="12" y="16" width="40" height="26" rx="3" fill="{FILL}"/>'
     '<path d="M2 36 H62"/>'
     f'<g fill="{BLUE}" stroke="{BLUE}"><rect x="4" y="31" width="5" height="4"/><rect x="55" y="31" width="5" height="4"/></g>'
     + snow(32, 27, 7) +
     '<line x1="16" y1="42" x2="14" y2="56"/><line x1="48" y1="42" x2="50" y2="56"/>'),

    # ---------------- G. Inspection ----------------
    ("metal-detector", "Metal Detector", "G. Inspection", "metal detector, foreign material, reject, CCP?",
     f'<rect x="20" y="12" width="24" height="34" rx="2" fill="{FILL}"/>'
     f'<rect x="24" y="24" width="16" height="16" fill="{WHITE}"/>'
     '<path d="M4 40 H60"/>'
     f'<rect x="28" y="33" width="8" height="6" fill="{BLUE}" stroke="{BLUE}"/>'
     f'<path d="M26 16 h12" stroke="{BLUE}"/>'
     '<path d="M48 18 q4 4 0 8 M52 15 q7 7 0 14" stroke-width="2"/>'
     '<line x1="10" y1="40" x2="10" y2="58"/><line x1="54" y1="40" x2="54" y2="58"/>'),

    ("xray", "X-Ray Inspection", "G. Inspection", "x-ray, foreign material, density",
     f'<rect x="14" y="8" width="36" height="38" rx="3" fill="{FILL}"/>'
     f'<path d="M32 14 L22 38 H42 Z" fill="{BLUE}" fill-opacity="0.2" stroke="{BLUE}" stroke-dasharray="3 2"/>'
     f'<circle cx="32" cy="14" r="2.5" fill="{BLUE}" stroke="{BLUE}"/>'
     '<path d="M4 40 H60"/><path d="M18 34 v6 M22 34 v6 M42 34 v6 M46 34 v6" stroke-width="1.5"/>'
     '<line x1="18" y1="46" x2="16" y2="58"/><line x1="46" y1="46" x2="48" y2="58"/>'),

    ("checkweigher", "Checkweigher", "G. Inspection / H. Packaging", "checkweigher, giveaway, weight control",
     f'<g fill="{FILL}"><rect x="4" y="34" width="16" height="5" rx="2"/><rect x="44" y="34" width="16" height="5" rx="2"/></g>'
     f'<rect x="24" y="34" width="16" height="5" rx="2" fill="{BLUE}" fill-opacity="0.3" stroke="{BLUE}"/>'
     f'<rect x="28" y="39" width="8" height="7" fill="{WHITE}"/>'
     f'<rect x="27" y="26" width="10" height="8" rx="1" fill="{BLUE}" stroke="{BLUE}"/>'
     '<path d="M52 34 V18"/>'
     f'<rect x="42" y="6" width="18" height="12" rx="2" fill="{WHITE}"/>'
     '<path d="M46 14 l4 -4 l3 3 l4 -4" stroke-width="2"/>'
     '<line x1="8" y1="39" x2="8" y2="58"/><line x1="56" y1="39" x2="56" y2="58"/><line x1="32" y1="46" x2="32" y2="58"/>'),

    ("reject-bin", "Reject / Hold Bin", "G. Inspection", "reject, hold, nonconforming, segregation",
     f'<path d="M14 22 H50 L46 56 H18 Z" fill="{FILL}"/>'
     '<line x1="10" y1="22" x2="54" y2="22"/>'
     f'<rect x="20" y="30" width="24" height="12" fill="{WHITE}" stroke="#B3261E"/>'
     f'<path d="M26 33 l12 6 M38 33 l-12 6" stroke="#B3261E"/>'
     f'<path d="M24 8 L32 16 L40 8" stroke="{BLUE}"/>'),

    # ---------------- H. Packaging ----------------
    ("bagger", "Bagger / VFFS Packaging", "H. Packaging", "bagger, VFFS, film, seal integrity",
     f'<circle cx="12" cy="14" r="7" fill="{WHITE}"/><circle cx="12" cy="14" r="2"/>'
     f'<path d="M19 14 H24" stroke="{BLUE}"/>'
     f'<rect x="22" y="6" width="28" height="26" rx="2" fill="{FILL}"/>'
     '<path d="M36 10 V32"/><path d="M30 32 h12 M30 36 h12" stroke-width="2"/>'
     f'<rect x="28" y="40" width="16" height="16" rx="2" fill="{BLUE}" fill-opacity="0.25" stroke="{BLUE}"/>'
     f'<path d="M28 43 h16 M28 53 h16" stroke="{BLUE}" stroke-dasharray="2 2"/>'),

    ("coder-labeler", "Date / Lot Coder & Labeler", "H. Packaging", "coder, labeler, lot code, allergen label",
     f'<rect x="8" y="10" width="22" height="16" rx="2" fill="{FILL}"/>'
     f'<path d="M30 18 H36 V24" />'
     f'<g fill="{BLUE}" stroke="none"><circle cx="38" cy="28" r="1.3"/><circle cx="36" cy="31" r="1.3"/><circle cx="40" cy="31" r="1.3"/></g>'
     f'<rect x="28" y="34" width="28" height="20" rx="2" fill="{FILL}"/>'
     f'<rect x="32" y="38" width="20" height="12" fill="{WHITE}"/>'
     f'<g stroke="{BLUE}" stroke-width="1.8"><line x1="35" y1="42" x2="49" y2="42"/><line x1="35" y1="46" x2="44" y2="46"/></g>'
     '<line x1="4" y1="54" x2="60" y2="54"/>'),

    ("case-packer", "Case Packer", "H. Packaging", "case packer, carton, case",
     f'<path d="M14 30 H50 V56 H14 Z" fill="{FILL}"/>'
     '<path d="M14 30 L6 22 M50 30 L58 22 M14 30 L20 24 H44 L50 30"/>'
     f'<g fill="{BLUE}" fill-opacity="0.3" stroke="{BLUE}"><rect x="22" y="6" width="9" height="11" rx="2"/>'
     '<rect x="34" y="6" width="9" height="11" rx="2"/></g>'
     f'<path d="M32 18 V26 M28 22 L32 26 L36 22" stroke="{BLUE}"/>'
     f'<rect x="22" y="40" width="20" height="8" fill="{WHITE}"/>'),

    ("palletizer", "Palletizer", "H. Packaging", "palletizer, robot, stacking",
     f'<g fill="{FILL}"><rect x="6" y="38" width="12" height="10"/><rect x="18" y="38" width="12" height="10"/>'
     '<rect x="6" y="28" width="12" height="10"/><rect x="18" y="28" width="12" height="10"/></g>'
     f'<rect x="4" y="48" width="28" height="4" fill="{WHITE}"/><path d="M6 52 v4 M18 52 v4 M30 52 v4"/>'
     f'<rect x="44" y="50" width="14" height="6" fill="{FILL}"/>'
     '<path d="M51 50 V34 L38 22"/><circle cx="51" cy="34" r="2.5"/><circle cx="38" cy="22" r="2.5"/>'
     f'<path d="M38 22 V18 M33 18 H43 M33 18 v4 M43 18 v4" stroke="{BLUE}"/>'),

    ("stretch-wrapper", "Stretch Wrapper", "H. Packaging", "stretch wrap, pallet wrap",
     f'<rect x="14" y="14" width="26" height="34" fill="{FILL}"/>'
     f'<g stroke="{BLUE}" stroke-width="2"><line x1="14" y1="24" x2="40" y2="18"/>'
     '<line x1="14" y1="32" x2="40" y2="26"/><line x1="14" y1="40" x2="40" y2="34"/><line x1="14" y1="48" x2="40" y2="42"/></g>'
     f'<ellipse cx="27" cy="52" rx="20" ry="5" fill="{WHITE}"/>'
     '<line x1="54" y1="8" x2="54" y2="56"/>'
     f'<rect x="50" y="24" width="8" height="10" rx="1" fill="{WHITE}"/>'
     '<path d="M8 10 A22 8 0 0 1 44 8 M40 4 L44 8 L39 11" stroke-width="2"/>'),

    # ---------------- I. Shipping ----------------
    ("reefer-truck", "Reefer Trailer / Shipping", "I. Shipping", "truck, trailer, reefer, loading",
     f'<rect x="4" y="14" width="38" height="28" fill="{FILL}"/>'
     f'<rect x="38" y="16" width="5" height="10" fill="{WHITE}"/>'
     f'<path d="M44 42 V24 H52 L58 32 V42 Z" fill="{FILL}"/><path d="M47 27 h4 l4 5 h-8z" fill="{WHITE}"/>'
     '<line x1="4" y1="42" x2="58" y2="42"/>'
     f'<circle cx="12" cy="47" r="4" fill="{WHITE}"/><circle cx="22" cy="47" r="4" fill="{WHITE}"/>'
     f'<circle cx="51" cy="47" r="4" fill="{WHITE}"/>' + snow(22, 28, 8)),

    # ---------------- J. Support processes / utilities ----------------
    ("air-compressor", "Compressed Air System", "J. Utilities", "compressor, air, leaks",
     f'<rect x="6" y="32" width="46" height="16" rx="8" fill="{FILL}"/>'
     f'<rect x="12" y="18" width="16" height="14" rx="1" fill="{FILL}"/>'
     '<path d="M15 22 h10 M15 26 h10" stroke-width="1.8"/>'
     f'<circle cx="42" cy="22" r="7" fill="{WHITE}"/><path d="M42 22 L46 18" stroke="{BLUE}"/>'
     '<line x1="42" y1="29" x2="42" y2="32"/>'
     '<line x1="14" y1="48" x2="12" y2="56"/><line x1="44" y1="48" x2="46" y2="56"/>'
     f'<path d="M54 40 h6 M56 36 h4 M56 44 h4" stroke="{BLUE}" stroke-width="2"/>'),

    ("refrigeration", "Refrigeration System", "J. Utilities", "refrigeration, ammonia, condenser, compressor",
     f'<rect x="6" y="12" width="52" height="40" rx="2" fill="{FILL}"/>'
     f'<circle cx="23" cy="32" r="12" fill="{WHITE}"/>'
     '<path d="M23 32 L23 22 M23 32 L32 37 M23 32 L14 37" stroke-width="3"/><circle cx="23" cy="32" r="2"/>'
     + snow(46, 32, 8) +
     '<line x1="12" y1="52" x2="12" y2="58"/><line x1="52" y1="52" x2="52" y2="58"/>'),

    ("water-utility", "Water / Utilities", "J. Utilities", "water, valve, utilities",
     f'<path d="M4 28 H60" stroke="{NAVY}" stroke-width="9"/><path d="M4 28 H60" stroke="{FILL}" stroke-width="4"/>'
     f'<path d="M24 20 L40 36 V20 L24 36 Z" fill="{WHITE}"/>'
     '<path d="M32 28 V12 M24 12 H40"/>'
     f'<path d="M32 40 C28 46 26 49 26 52 A6 6 0 0 0 38 52 C38 49 36 46 32 40 Z" fill="{BLUE}" fill-opacity="0.35" stroke="{BLUE}"/>'),

    ("electrical", "Electrical / Energy", "J. Utilities", "electricity, energy, meter, kWh",
     f'<rect x="12" y="6" width="40" height="52" rx="3" fill="{FILL}"/>'
     f'<path d="M36 12 L22 34 H32 L28 52 L44 28 H34 L38 12 Z" fill="{BLUE}" fill-opacity="0.35" stroke="{BLUE}"/>'),

    ("sanitation", "Sanitation", "J. Support", "sanitation, washdown, cleaning, foam",
     '<path d="M8 56 L30 30"/>'
     f'<path d="M26 30 L34 22 L40 28 L32 36 Z" fill="{FILL}"/>'
     f'<path d="M14 50 L20 44 L24 48 L18 54 Z" fill="{FILL}"/>'
     f'<g stroke="{BLUE}" stroke-width="2"><path d="M40 22 L56 8"/><path d="M42 24 L60 20"/><path d="M41 26 L54 36"/></g>'
     f'<g fill="{BLUE}" stroke="none"><circle cx="50" cy="16" r="1.5"/><circle cx="54" cy="26" r="1.5"/><circle cx="48" cy="30" r="1.5"/></g>'),

    ("waste-bin", "Waste Collection", "J. Support", "waste, scrap, disposal, dumpster",
     f'<path d="M16 18 H48 L45 56 H19 Z" fill="{FILL}"/>'
     '<line x1="12" y1="18" x2="52" y2="18"/><path d="M26 18 V13 H38 V18"/>'
     '<path d="M26 26 V48 M32 26 V48 M38 26 V48" stroke-width="2"/>'
     f'<path d="M4 40 H12 M8 36 L12 40 L8 44" stroke="{BLUE}"/>'),

    ("pest-control", "Pest Control Station", "J. Support", "pest, bait station, trap",
     f'<path d="M8 40 L14 26 H50 L56 40 V50 H8 Z" fill="{FILL}"/>'
     f'<rect x="26" y="40" width="12" height="10" fill="{WHITE}"/>'
     '<line x1="20" y1="34" x2="44" y2="34"/>'
     f'<circle cx="52" cy="14" r="5" fill="{WHITE}" stroke="{BLUE}"/><path d="M52 11 v6 M49 14 h6" stroke="{BLUE}" stroke-width="2"/>'),

    ("qa-lab", "Quality Laboratory", "J. Support", "lab, testing, QA, sampling",
     '<path d="M26 8 H38"/>'
     f'<path d="M28 8 V24 L14 50 A4 4 0 0 0 18 56 H46 A4 4 0 0 0 50 50 L36 24 V8" fill="{FILL}"/>'
     f'<path d="M20 40 H44 L49 50 A3 3 0 0 1 46 54 H18 A3 3 0 0 1 15 50 Z" fill="{BLUE}" fill-opacity="0.35" stroke="none"/>'
     f'<g fill="{WHITE}" stroke="{BLUE}" stroke-width="1.5"><circle cx="28" cy="46" r="2"/><circle cx="36" cy="49" r="1.5"/></g>'),

    ("maintenance", "Maintenance / Asset (Generic)", "J. Support", "maintenance, PM, AM, generic equipment",
     f'<circle cx="32" cy="32" r="18" stroke="{NAVY}" stroke-width="8" stroke-dasharray="7 7.14" stroke-linecap="butt"/>'
     f'<circle cx="32" cy="32" r="14" fill="{FILL}"/>'
     f'<circle cx="32" cy="32" r="5" fill="{WHITE}" stroke="{BLUE}"/>'),

    ("training", "Training / Standard Work", "J. Support", "training, SOP, OPL, standard work",
     f'<path d="M10 14 Q22 10 32 16 Q42 10 54 14 V52 Q42 48 32 54 Q22 48 10 52 Z" fill="{FILL}"/>'
     '<line x1="32" y1="16" x2="32" y2="54"/>'
     f'<g stroke="{BLUE}" stroke-width="2"><path d="M16 24 h10 M16 30 h10 M16 36 h8"/><path d="M37 30 l4 4 l8 -9"/></g>'),

    ("safety", "Safety", "J. Support", "safety, hazard, PPE, LOTO",
     f'<path d="M32 6 L54 14 V30 C54 44 44 53 32 58 C20 53 10 44 10 30 V14 Z" fill="{FILL}"/>'
     f'<path d="M22 32 L29 39 L43 24" stroke="{BLUE}" stroke-width="3.5"/>'),
]


def svg_doc(body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" '
            f'role="img" aria-label="{title}"><title>{title}</title>'
            f'<g fill="none" stroke="{NAVY}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">'
            f'{body}</g></svg>\n')


def main():
    os.makedirs(SVG_DIR, exist_ok=True)
    ids = set()
    rows = []
    for i, (iid, name, area, tags, body) in enumerate(ICONS, 1):
        assert iid not in ids, iid
        ids.add(iid)
        with open(os.path.join(SVG_DIR, f"{iid}.svg"), "w") as f:
            f.write(svg_doc(body, name))
        rows.append({"Icon_No": f"ICN-{i:03d}", "Icon_ID": iid, "Asset_Type": name,
                     "Process_Area": area, "Keywords": tags,
                     "SVG_File": f"svg/{iid}.svg", "PNG_File": f"png/{iid}.png"})
    with open(os.path.join(HERE, "icon_catalog.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)

    # Contact sheet (also used for PNG rendering)
    cards = "".join(
        f'<figure><div class="ic">{svg_doc(b, n)}</div><figcaption><b>{n}</b>'
        f'<span>{a}</span><code>{i}</code></figcaption></figure>'
        for i, n, a, _t, b in ICONS)
    html = f"""<!doctype html><html><head><meta charset="utf-8"><title>CHG Asset Icons</title>
<style>
body{{font-family:Segoe UI,Arial,sans-serif;margin:24px;background:#fff;color:#1F2A44}}
h1{{font-size:20px;margin:0 0 4px}} p{{margin:0 0 16px;color:#5A6478;font-size:13px}}
.grid{{display:grid;grid-template-columns:repeat(6,1fr);gap:12px}}
figure{{margin:0;border:1px solid #D5DBE5;border-radius:6px;padding:12px 8px;text-align:center}}
.ic svg{{width:72px;height:72px}}
figcaption{{font-size:11px;line-height:1.35;display:flex;flex-direction:column;gap:2px}}
figcaption span{{color:#5A6478}} code{{color:#2F6FB3;font-size:10px}}
</style></head><body>
<h1>CHG Line Intelligence — Asset Icon Library</h1>
<p>{len(ICONS)} icons · 64×64 grid · navy outline, gray body, blue = product / material flow.
Icons for equipment not yet confirmed on the Nugget Line (e.g. metal detector vs. X-ray, sifter, freezer type) are included so the line walk can pick the right one.</p>
<div class="grid">{cards}</div></body></html>"""
    with open(os.path.join(HERE, "icon_sheet.html"), "w") as f:
        f.write(html)
    print(f"{len(ICONS)} icons written")


if __name__ == "__main__":
    main()
