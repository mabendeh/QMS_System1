"""GPS Scorecard — Excel edition built like the app (same pages, colours, gauges, roles and flow).

    python3 -I build_excel_app.py <GPS_Bronze_Level_Tracker.xlsx> <out_dir>

Writes (upload the folder to SharePoint / Teams as it is)
  GPS Scorecard/GPS_Scorecard.xlsx                                   the "app": Sign in, Global overview, Continents, Region,
                                                                     Plant scorecard, Approvals, Sites, Continents & regions,
                                                                     Users & logins, Settings, Present (CEO view), Connect
  GPS Scorecard/Plant Scorecards/Plant_Scorecard_<plant#>_<city>.xlsx  one per plant: My plant, Action items, Plant info
  GPS Scorecard/TEMPLATE_Plant_Scorecard.xlsx                        copy for a new plant
  GPS Scorecard/GPS_PowerQuery.txt                                   the query that combines the plant files

Same rules as the app: an item counts as complete only when Status = Complete AND the Regional Manager approved it.
Score = (approved + 0.5 × (in progress + awaiting approval)) ÷ items. At risk <34% · Progressing 34–66% · On track ≥67% ·
Bronze achieved = every item approved. Sign-in = company Microsoft account (SharePoint permissions) + "Who are you?" picker.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "..", "scorecard"), os.path.join(HERE, "..", "gps-app")]

import shutil  # noqa: E402
import tempfile  # noqa: E402
import zipfile  # noqa: E402

from openpyxl import Workbook, load_workbook  # noqa: E402
from openpyxl.chart import DoughnutChart, Reference, Series  # noqa: E402
from openpyxl.chart.marker import DataPoint  # noqa: E402
from openpyxl.chart.shapes import GraphicalProperties  # noqa: E402
from openpyxl.drawing.line import LineProperties  # noqa: E402
from openpyxl.formatting.rule import CellIsRule, DataBarRule, FormulaRule  # noqa: E402
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side  # noqa: E402
from openpyxl.utils import get_column_letter as L  # noqa: E402
from openpyxl.workbook.defined_name import DefinedName  # noqa: E402
from openpyxl.worksheet.datavalidation import DataValidation  # noqa: E402
from openpyxl.worksheet.hyperlink import Hyperlink  # noqa: E402

import build_plant_scorecard as bps  # noqa: E402
from seed_config import NA_SITES  # noqa: E402  (git-ignored: plant names and managers)

# ------------------------------------------------------------------ content
COMPANY = "C.H. Guenther & Son"
HQ = "San Antonio, TX (HQ)"
PILLARS = [("AM", "Autonomous Maintenance"), ("PM", "Planned Maintenance"), ("FSQ", "Food Safety & Quality"),
           ("EHS", "Environment, Health & Safety"), ("LEAD", "Leadership"), ("E&T", "Education & Training"),
           ("VO", "Value Optimization"), ("IM", "Initiative Management"), ("SC", "Supply Chain")]
CONTINENTS = ["North America", "Canada", "Europe"]
DIVISIONS = ["Dry Mix / Frozen", "Tortilla", "North America Bakery & PDC", "Europe"]
REGIONS = [("North America", "Region 1", "", "", "", "")]   # continent, region, division, RM name, RM email, area
ROLES = ["Global CI Director", "Regional Manager", "CI Manager", "Pillar Lead"]
APPROVED_HDR = "Regional Manager approved"
LEVELS = ["Bronze", "Silver", "Gold", "Platinum"]
LEVEL0 = "Not yet Bronze"
# level badge colours (fill, text)
LEVEL_COL = {"Bronze": ("F4E6D8", "A8662F"), "Silver": ("ECEFF3", "5B6573"), "Gold": ("FBF1D9", "9A7224"), "Platinum": ("E1F2F4", "2E7D8C")}
LEVEL_F = lambda n: f'CHOOSE(({n})+1,"{LEVEL0}","Bronze","Silver","Gold","Platinum")'    # 0..4 -> level name

# ------------------------------------------------------------------ sizes
NS, NR, NU, NL = 60, 20, 20, 10            # sites, regions, extra users, list rows (continents / divisions)
S0, S1 = 6, 6 + NS - 1                     # Sites data rows
R0, R1 = 6, 6 + NR - 1                     # Regions data rows
U0 = 6                                     # Users: extra (NU) + regional managers (NR) + CI managers (NS)
UR0, UC0 = U0 + NU, U0 + NU + NR
U1 = UC0 + NS - 1
DR = 10000                                 # Data rows read
D = {c: f"Data!${c}$2:${c}${DR + 1}" for c in "ABCDEFGHIJ"}   # plant#, pillar, item#, action, status, owner, target, approved, notes, file

# ------------------------------------------------------------------ app palette
NAVY, NAVY2, INK, MUTED, LINE, BG, WHITE = "0F1B2D", "16263D", "1B2430", "667085", "E4E7EC", "F5F7FA", "FFFFFF"
SIDE_TXT, BRAND, BLUE, BLUE_S, TRACK = "C9D3E3", "A8662F", "2D6CDF", "E8F0FD", "EDEFF3"
RED, RED_S, AMBER, AMBER_S, GREEN, GREEN_S, GOLD, GOLD_S, NONE_S = ("D64545", "FDECEC", "E0A32E", "FDF4E1", "2F9E66", "E6F5EC",
                                                                   "B8862F", "F4E6D8", "F2F4F7")
INPUT = "FFFDF5"
FONT = "Segoe UI"
WIDE = 9.5                                 # content column width (C..X)
LASTCOL = 24                               # X


def F(sz=10, b=False, color=INK, i=False, u=None):
    return Font(name=FONT, size=sz, bold=b, color="FF" + color, italic=i, underline=u)


def fl(c):
    return PatternFill("solid", fgColor="FF" + c, bgColor="FF" + c)


thin = Side(style="thin", color="FF" + LINE)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
UNDER = Border(bottom=thin)


def put(ws, ref, value=None, sz=10, b=False, color=INK, fill=None, h="left", v="center", fmt=None, wrap=False, i=False, border=None):
    c = ws[ref]
    c.value = value
    c.font = F(sz, b, color, i)
    if fill:
        c.fill = fl(fill)
    c.alignment = Alignment(horizontal=h, vertical=v, wrap_text=wrap)
    if fmt:
        c.number_format = fmt
    if border:
        c.border = border
    return c


def merge(ws, r, c1, c2, r2=None):
    if c2 > c1 or (r2 and r2 > r):
        ws.merge_cells(start_row=r, start_column=c1, end_row=r2 or r, end_column=c2)


def link(c, sheet):
    c.hyperlink = Hyperlink(ref=c.coordinate, location=f"'{sheet}'!A1", display=str(c.value))


# ------------------------------------------------------------------ status helpers (same rules as the app)
def status(items, appr, score, none="No items"):
    return (f'IF({items}=0,"{none}",IF({appr}={items},"Bronze achieved",IF({score}>=0.67,"On track",'
            f'IF({score}>=0.34,"Progressing","At risk"))))')


def score(items, appr, wait, ip):
    return f"IF({items}=0,0,({appr}+0.5*({wait}+{ip}))/{items})"


def pill_cf(ws, rng):
    for text, f_, c in ((("Bronze achieved", GOLD_S, GOLD), ("At risk", RED_S, RED), ("Progressing", AMBER_S, "9A6700"),
                        ("On track", GREEN_S, GREEN), ("No items", NONE_S, MUTED), ("No data", NONE_S, MUTED), ("No plants", NONE_S, MUTED),
                        (LEVEL0, NONE_S, MUTED))
                       + tuple((f"{lv} achieved", *LEVEL_COL[lv]) for lv in LEVELS[1:]) + tuple((lv, *LEVEL_COL[lv]) for lv in LEVELS)):
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{text}"'], fill=fl(f_), font=Font(name=FONT, color="FF" + c, bold=True)))


def pct_cf(ws, rng):
    tl = rng.split(":")[0].replace("$", "")
    for cond, c in ((f"{tl}>=1", GOLD), (f"{tl}>=0.67", GREEN), (f"{tl}>=0.34", AMBER), (f"{tl}<0.34", RED)):
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f"AND(ISNUMBER({tl}),{cond})"], font=Font(name=FONT, color="FF" + c, bold=True), stopIfTrue=True))


def bar_cf(ws, rng):
    ws.conditional_formatting.add(rng, DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color=BLUE))


# ------------------------------------------------------------------ gauge (status-coloured half donut, % inside like the app)
class Gauges:
    def __init__(self, ws):
        self.ws, self.row = ws, 3
        ws["A1"] = "Gauge helper – do not edit"
        for c, h in enumerate(["Score", "At risk", "Progressing", "On track", "Bronze", "Track", "Hidden", "Status"], 2):
            ws.cell(row=2, column=c, value=h)

    def add(self, page, anchor_row, anchor_col, score_f, status_f, blank_f="FALSE", size=5.6, pct_sz=16, label=None, meta=None,
            dark=False):
        g, ws = self.row, self.ws
        self.row += 1
        ws[f"A{g}"] = f"={score_f}"
        ws[f"I{g}"] = f"={status_f}"
        bl = f"OR({blank_f},A{g}=\"\")"
        for col, st in zip("BCD", ("At risk", "Progressing", "On track")):
            ws[f"{col}{g}"] = f'=IF({bl},"",IF(I{g}="{st}",A{g},0))'
        done = f'RIGHT(I{g},8)="achieved"'                     # Bronze / Silver / Gold / Platinum achieved = full gold arc
        ws[f"E{g}"] = f'=IF({bl},"",IF({done},1,0))'
        ws[f"F{g}"] = f'=IF({bl},"",IF({done},0,1-A{g}))'
        ws[f"G{g}"] = f'=IF({bl},"",1)'
        ch = DoughnutChart(holeSize=68, firstSliceAng=270)
        s = Series(Reference(ws, min_col=2, max_col=7, min_row=g, max_row=g))
        for idx, color in enumerate((RED, AMBER, GREEN, GOLD, "3A4A63" if dark else TRACK, None)):
            dp = DataPoint(idx=idx)
            dp.graphicalProperties = GraphicalProperties(solidFill=color) if color else GraphicalProperties(noFill=True)
            dp.graphicalProperties.line = LineProperties(noFill=True)
            s.dPt.append(dp)
        ch.series.append(s)
        ch.legend = None
        ch.varyColors = True
        ch.graphical_properties = GraphicalProperties(noFill=True)
        ch.graphical_properties.line = LineProperties(noFill=True)
        ch.width = ch.height = size
        page.add_chart(ch, f"{L(anchor_col)}{anchor_row}")
        # % inside the arc + label / meta under it (cells show through the transparent chart)
        cols = max(3, round(size / 1.88))
        rows = size / 0.53
        pr = anchor_row + int(rows * 0.36)
        c2 = anchor_col + cols - 1
        put(page, f"{L(anchor_col)}{pr}", f'=IF({blank_f},"",{score_f})', sz=pct_sz, b=True, color="FFFFFF" if dark else INK, h="center", fmt="0%")
        merge(page, pr, anchor_col, c2)
        page.row_dimensions[pr].height = pct_sz * 1.45
        nxt = anchor_row + int(rows * 0.52) + 1
        for k, (val, sz, b, col) in enumerate(((label, 10, True, "FFFFFF" if dark else INK), (meta, 9, False, SIDE_TXT if dark else MUTED))):
            if val:
                put(page, f"{L(anchor_col)}{nxt + k}", val, sz=sz, b=b, color=col, h="center")
                merge(page, nxt + k, anchor_col, c2)
        return g


# ------------------------------------------------------------------ page scaffold (sidebar like the app)
NAV = [("Sign in", "🔑  Sign in · who are you?"), ("Global overview", "🌐  Global overview"), ("Continents", "🌎  Continents"),
       ("Region", "🗺️  Region"), ("Plant scorecard", "🏭  Plant scorecard"), ("Approvals", "✅  Approvals"), ("Sites", "📍  Sites"),
       ("Continents & regions", "🧭  Continents & regions"), ("Users & logins", "👥  Users & logins"), ("Settings", "⚙️  Settings"),
       ("Present", "🖥️  Present (CEO view)"), ("Connect", "🔌  Connect plant files")]
APPROVALS_BADGE = '="✅  Approvals"&IF(Lists!$H$2>0,"   ("&Lists!$H$2&")","")'


def page(wb, name, nav, rows=150, who=True, dark=False, badge=None, brand="=Settings!$D$6"):
    ws = wb.create_sheet(name)
    ws.sheet_view.showGridLines = False
    ws.sheet_view.showRowColHeaders = False
    ws.sheet_view.zoomScale = 90
    ws.column_dimensions["A"].width = 30
    ws.column_dimensions["B"].width = 2.5
    for c in range(3, LASTCOL + 1):
        ws.column_dimensions[L(c)].width = WIDE
    ws.column_dimensions[L(LASTCOL + 1)].width = 2.5
    bg = NAVY if dark else BG
    for r in range(1, rows + 1):
        ws.cell(row=r, column=1).fill = fl(NAVY)
        for c in range(2, LASTCOL + 2):
            ws.cell(row=r, column=c).fill = fl(bg)
    put(ws, "A1", "GPS  Scorecard", sz=15, b=True, color="FFFFFF", fill=NAVY)
    ws.row_dimensions[1].height = 34
    put(ws, "A2", brand, sz=8, color=SIDE_TXT, fill=NAVY)
    for k, (sheet, label) in enumerate(nav):
        r = 4 + k
        cur = sheet == name
        val = badge if (badge and sheet == "Approvals") else label
        c = put(ws, f"A{r}", val, sz=10.5, b=cur, color="FFFFFF" if cur else SIDE_TXT, fill=NAVY2 if cur else NAVY)
        link(c, sheet)
        c.font = F(10.5, cur, "FFFFFF" if cur else SIDE_TXT)
        ws.row_dimensions[r].height = 24
    if who:
        b = 6 + len(nav)
        for k, (val, sz, bb, col) in enumerate((("SIGNED IN AS", 8, True, "8A97AD"), ('=IF(MeName="","Nobody – pick your name on Sign in",MeName)', 10, True, "FFFFFF"),
                                                 ('=IF(MeRole="","",MeRole)', 9, False, SIDE_TXT), ("=MeScope", 9, False, SIDE_TXT))):
            put(ws, f"A{b + k}", val, sz=sz, b=bb, color=col, fill=NAVY2, wrap=k == 3)
        c = put(ws, f"A{b + 4}", "Change ›", sz=9, color="8FB3FF", fill=NAVY2)
        link(c, "Sign in")
        ws.row_dimensions[b + 3].height = 28
    ws.freeze_panes = "B1"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = f"A1:{L(LASTCOL + 1)}{rows}"
    return ws


def title(ws, text, sub=None, right=None):
    put(ws, "C2", text, sz=20, b=True, color=INK)
    ws.row_dimensions[2].height = 34
    if sub:
        put(ws, "C3", sub, sz=10, color=MUTED)
    if right:
        put(ws, "S2", right, sz=10, color=MUTED, h="right")
        merge(ws, 2, 19, LASTCOL)


def card(ws, r1, c1, r2, c2, fill=WHITE):
    side = Side(style="thin", color="FF" + LINE)
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            cell = ws.cell(row=r, column=c)
            cell.fill = fl(fill)
            cell.border = Border(left=side if c == c1 else None, right=side if c == c2 else None,
                                 top=side if r == r1 else None, bottom=side if r == r2 else None)


def card_title(ws, r, c, text, sub=None):
    put(ws, f"{L(c)}{r}", text, sz=12, b=True)
    if sub:
        put(ws, f"{L(c)}{r + 1}", sub, sz=9, color=MUTED)


def kpi(ws, r, c, label, value, sub=None, cols=3, fmt=None, color=INK):
    card(ws, r, c, r + 3, c + cols - 1)
    put(ws, f"{L(c)}{r}", "  " + label.upper(), sz=8, b=True, color=MUTED, fill=WHITE, v="bottom")
    put(ws, f"{L(c)}{r + 1}", value, sz=20, b=True, color=color, fill=WHITE, fmt=fmt, h="left")
    ws.cell(row=r + 1, column=c).alignment = Alignment(horizontal="left", vertical="center", indent=1)
    if sub:
        put(ws, f"{L(c)}{r + 2}", sub, sz=9, color=MUTED, fill=WHITE)
        ws.cell(row=r + 2, column=c).alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[r + 1].height = 30


def selector(ws, r, c, label, list_ref, shown_f, prompt, cols=3):
    put(ws, f"{L(c)}{r}", label, sz=9, b=True, color=MUTED)
    cell = put(ws, f"{L(c)}{r + 1}", None, sz=11, b=True, fill=WHITE, border=Border(left=Side("medium", color="FF" + BLUE), right=Side("medium", color="FF" + BLUE),
                                                                                    top=Side("medium", color="FF" + BLUE), bottom=Side("medium", color="FF" + BLUE)))
    merge(ws, r + 1, c, c + cols - 1)
    for k in range(1, cols):
        ws.cell(row=r + 1, column=c + k).border = Border(top=Side("medium", color="FF" + BLUE), bottom=Side("medium", color="FF" + BLUE),
                                                         right=Side("medium", color="FF" + BLUE) if k == cols - 1 else None)
    dv = DataValidation(type="list", formula1=list_ref, allow_blank=True)
    dv.promptTitle, dv.prompt, dv.showInputMessage = label.title()[:32], prompt[:250], True
    dv.add(cell.coordinate)
    ws.add_data_validation(dv)
    put(ws, f"{L(c + cols)}{r + 1}", "▾", sz=11, color=BLUE)
    put(ws, f"{L(c + cols + 1)}{r + 1}", shown_f, sz=10, b=True, color=INK)
    ws.row_dimensions[r + 1].height = 22
    return cell.coordinate


def table_head(ws, r, c, cols, fill=WHITE):
    """cols: list of (label, span)."""
    x = c
    for text, span in cols:
        put(ws, f"{L(x)}{r}", text.upper(), sz=8, b=True, color=MUTED, fill=fill, border=UNDER, wrap=True, v="bottom")
        for k in range(1, span):
            ws.cell(row=r, column=x + k).border = UNDER
        merge(ws, r, x, x + span - 1)
        x += span
    ws.row_dimensions[r].height = 26


def table_row(ws, r, c, vals, fill=WHITE):
    """vals: list of (formula, span, kind) kind: txt, num, pct, pill, b."""
    x = c
    for val, span, kind in vals:
        h = "left" if kind in ("txt", "b", "pill") else "center"
        cell = put(ws, f"{L(x)}{r}", val, sz=10, b=kind in ("b", "pill"), fill=fill, h=h, border=UNDER, fmt="0%" if kind == "pct" else None)
        if kind == "pill":
            cell.alignment = Alignment(horizontal="center", vertical="center")
        for k in range(1, span):
            ws.cell(row=r, column=x + k).border = UNDER
        merge(ws, r, x, x + span - 1)
        x += span
    ws.row_dimensions[r].height = 19


# ================================================================== shared widgets (v2)
def kpi(ws, r, c, label, value, sub=None, cols=4, fmt=None, color=INK):
    card(ws, r, c, r + 3, c + cols - 1)
    put(ws, f"{L(c)}{r}", "   " + label.upper(), sz=8, b=True, color=MUTED, fill=WHITE, v="bottom")
    cell = put(ws, f"{L(c)}{r + 1}", value, sz=20, b=True, color=color, fill=WHITE, fmt=fmt)
    cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    merge(ws, r + 1, c, c + cols - 1)
    if sub:
        cell = put(ws, f"{L(c)}{r + 2}", sub, sz=9, color=MUTED, fill=WHITE)
        cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        merge(ws, r + 2, c, c + cols - 1)
    ws.row_dimensions[r + 1].height = 30


def section(ws, r, text, sub=None):
    put(ws, f"C{r}", text, sz=13, b=True)
    ws.row_dimensions[r].height = 24
    if sub:
        put(ws, f"I{r}", sub, sz=9, color=MUTED)


def gauge_card(G, ws, r, c, cols, rows, score_f, status_f, label, meta, blank_f="FALSE", size=5.6, pct=16, name=None, pill=None):
    """A white card with an optional name + status pill on top and a status-coloured gauge."""
    card(ws, r, c, r + rows - 1, c + cols - 1)
    top = r + 1
    if name:
        cell = put(ws, f"{L(c)}{r}", name, sz=11, b=True, fill=WHITE)
        cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        merge(ws, r, c, c + cols - 1)
        ws.row_dimensions[r].height = 22
    if pill:
        cell = put(ws, f"{L(c)}{r + 1}", pill, sz=8, b=True, fill=WHITE, h="center")
        merge(ws, r + 1, c, c + 1)
        pill_cf(ws, f"{L(c)}{r + 1}")
        top = r + 2
    gc = c + max(0, (cols - max(3, round(size / 1.88))) // 2)
    G.add(ws, top, gc, score_f, status_f, blank_f, size=size, pct_sz=pct, label=label, meta=meta)


def V(sheet, ref):
    return f"'{sheet}'!{ref}"


# ================================================================== roll-up: setup sheets
def regions_sheet(wb):
    ws = page(wb, "Continents & regions", NAV, rows=40, badge=APPROVALS_BADGE)
    title(ws, "Continents & regions", "Continent → Region → Plant. Add a region on an empty yellow row and choose its continent and division. "
                                      "The Regional Manager you type gets a login automatically (Users & logins).")
    heads = ["Continent", "Region", "Division", "Regional Manager", "RM email", "Area / countries", "Plants", "Items", "Approved",
             "Awaiting approval", "In progress", "Overdue", "Score", "Status"]
    for k, h in enumerate(heads):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    Sx = lambda col: f"Sites!${col}${S0}:${col}${S1}"
    for k in range(NR):
        r = R0 + k
        rec = REGIONS[k] if k < len(REGIONS) else ("",) * 6
        for c, v in enumerate(rec):
            put(ws, f"{L(3 + c)}{r}", v or None, fill=INPUT, border=UNDER, b=c == 1)
        on = f'$D{r}=""'
        crit = f'{Sx("E")},$D{r},{Sx("C")},"<>",{Sx("J")},"<>No"'
        put(ws, f"I{r}", f'=IF({on},"",COUNTIFS({crit}))', h="center", border=UNDER, fill=WHITE)
        for col, src in zip("JKLMN", "NPQRT"):
            put(ws, f"{col}{r}", f'=IF({on},"",SUMIFS({Sx(src)},{crit}))', h="center", border=UNDER, fill=WHITE)
        put(ws, f"O{r}", f'=IF({on},"",{score(f"J{r}", f"K{r}", f"L{r}", f"M{r}")})', h="center", fmt="0%", border=UNDER, fill=WHITE)
        put(ws, f"P{r}", f'=IF({on},"",IF(I{r}=0,"No plants",{status(f"J{r}", f"K{r}", f"O{r}", "No data")}))', h="center", b=True, border=UNDER, fill=WHITE)
        # hidden helpers: Q my scope, R my-regions running count, S continent slot
        ws[f"Q{r}"] = (f'=IF({on},0,IF(IsAll,1,IF(MeRole="Regional Manager",IF(OR($F{r}=MeName,ISNUMBER(SEARCH(", "&$D{r}&",",", "&MeRegionsText&","))),1,0),'
                       f'IF($D{r}=MePlantRegion,1,0))))')
        ws[f"R{r}"] = f"=N(R{r - 1})+Q{r}"
        ws[f"S{r}"] = f"=N(S{r - 1})+IF(AND(NOT({on}),$C{r}=ContSel),1,0)"
    pill_cf(ws, f"P{R0}:P{R1}")
    pct_cf(ws, f"O{R0}:O{R1}")
    for col, head, vals in (("U", "Continents", CONTINENTS), ("W", "Divisions", DIVISIONS)):
        c = ord(col) - 64
        put(ws, f"{col}5", head.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, v="bottom")
        merge(ws, 5, c, c + 1)
        for k in range(NL):
            put(ws, f"{col}{6 + k}", vals[k] if k < len(vals) else None, fill=INPUT, border=UNDER)
            merge(ws, 6 + k, c, c + 1)
    for rng, f1 in ((f"C{R0}:C{R1}", f"=$U$6:$U${5 + NL}"), (f"E{R0}:E{R1}", f"=$W$6:$W${5 + NL}")):
        dv = DataValidation(type="list", formula1=f1, allow_blank=True)
        dv.add(rng)
        ws.add_data_validation(dv)
    for col, w in zip("CDEFGHIJKLMNOP", (15, 15, 22, 20, 26, 20, 8, 8, 10, 10, 10, 9, 8, 15)):
        ws.column_dimensions[col].width = w
    for col in "QRS":
        ws.column_dimensions[col].hidden = True
    ws.column_dimensions["T"].width = 3
    ws.freeze_panes = "B6"


def sites_sheet(wb, plants):
    ws = page(wb, "Sites", NAV, rows=S1 + 4, badge=APPROVALS_BADGE)
    title(ws, "Sites", "Add a plant on an empty yellow row. Type its CI Manager's name + email and the login is created (Users & logins). Then copy "
                       "TEMPLATE_Plant_Scorecard.xlsx, fill its Plant info tab and save it as Plant_Scorecard_<plant#>_<city>.xlsx in the plant files folder.")
    heads = ["Plant #", "Location", "Region", "Plant manager", "CI Manager", "CI Manager email", "Bronze target", "Active", "Continent", "Division",
             "Regional Manager", "Items", "Complete", "Approved", "Awaiting", "In progress", "Not started", "Overdue", "Score", "Status"]
    for k, h in enumerate(heads):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    Rg = lambda col: f"'Continents & regions'!${col}${R0}:${col}${R1}"
    for k in range(NS):
        r = S0 + k
        rec = plants[k] if k < len(plants) else (None,) * 8
        for c, v in enumerate(rec):
            put(ws, f"{L(3 + c)}{r}", v, fill=INPUT, border=UNDER, b=c == 0, h="center" if c in (0, 6, 7) else "left",
                fmt="mm/dd/yyyy" if c == 6 else None)
        on = f'$C{r}=""'
        act = f'AND($C{r}<>"",$J{r}<>"No")'
        w = dict(border=UNDER, fill=WHITE)
        put(ws, f"K{r}", f'=IF({on},"",IFERROR(INDEX({Rg("C")},MATCH($E{r},{Rg("D")},0))&"",""))', **w)
        put(ws, f"L{r}", f'=IF({on},"",IFERROR(INDEX({Rg("E")},MATCH($E{r},{Rg("D")},0))&"",""))', **w)
        put(ws, f"M{r}", f'=IF({on},"",IFERROR(INDEX({Rg("F")},MATCH($E{r},{Rg("D")},0))&"",""))', **w)
        put(ws, f"N{r}", f'=IF({on},"",COUNTIFS({D["A"]},$C{r}))', h="center", **w)
        put(ws, f"O{r}", f'=IF({on},"",COUNTIFS({D["A"]},$C{r},{D["E"]},"Complete"))', h="center", **w)
        put(ws, f"P{r}", f'=IF({on},"",COUNTIFS({D["A"]},$C{r},{D["E"]},"Complete",{D["H"]},"Yes"))', h="center", **w)
        put(ws, f"Q{r}", f'=IF({on},"",O{r}-P{r})', h="center", **w)
        put(ws, f"R{r}", f'=IF({on},"",COUNTIFS({D["A"]},$C{r},{D["E"]},"In progress"))', h="center", **w)
        put(ws, f"S{r}", f'=IF({on},"",N{r}-O{r}-R{r})', h="center", **w)
        put(ws, f"T{r}", f'=IF({on},"",COUNTIFS({D["A"]},$C{r},{D["E"]},"<>Complete",{D["G"]},"<"&TODAY()))', h="center", **w)
        put(ws, f"U{r}", f'=IF({on},"",{score(f"N{r}", f"P{r}", f"Q{r}", f"R{r}")})', h="center", fmt="0%", **w)
        put(ws, f"V{r}", f'=IF({on},"",{status(f"N{r}", f"P{r}", f"U{r}", "No data")})', h="center", b=True, **w)
        # hidden helpers W..AC
        ws[f"W{r}"] = (f'=IF(NOT({act}),0,IF(IsAll,1,IF(MeRole="Regional Manager",IFERROR(INDEX({Rg("Q")},MATCH($E{r},{Rg("D")},0)),0),'
                       f'IF($C{r}=MePlant,1,0))))')
        ws[f"X{r}"] = f'=IF(AND({act},OR(DivSel="All",$L{r}=DivSel)),1,0)'
        ws[f"Y{r}"] = f"=IF(X{r}=1,U{r}+(1000-ROW())/10000000,-1)"
        ws[f"Z{r}"] = f"=N(Z{r - 1})+IF(AND({act},$E{r}=RegionSel),1,0)"
        ws[f"AA{r}"] = f"=N(AA{r - 1})+W{r}"
        ws[f"AB{r}"] = f"=N(AB{r - 1})+IF(AND({act},$K{r}=ContSel),1,0)"
        ws[f"AC{r}"] = f"=IF(X{r}=1,U{r}-(1000-ROW())/10000000,99)"
    pill_cf(ws, f"V{S0}:V{S1}")
    pct_cf(ws, f"U{S0}:U{S1}")
    for rng, f1 in ((f"E{S0}:E{S1}", f"='Continents & regions'!$D${R0}:$D${R1}"), (f"J{S0}:J{S1}", '"Yes,No"')):
        dv = DataValidation(type="list", formula1=f1, allow_blank=True)
        dv.add(rng)
        ws.add_data_validation(dv)
    for col, w in zip("CDEFGHIJKLMNOPQRSTUV", (9, 20, 14, 18, 18, 26, 12, 8, 14, 22, 18, 7, 9, 9, 9, 9, 9, 8, 8, 15)):
        ws.column_dimensions[col].width = w
    for c in range(23, 30):
        ws.column_dimensions[L(c)].hidden = True
    ws.freeze_panes = "D6"


def users_sheet(wb):
    ws = page(wb, "Users & logins", NAV, rows=U1 + 4, badge=APPROVALS_BADGE)
    title(ws, "Users & logins", "Everyone signs in with their company Microsoft account. Regional Managers come from Continents & regions and CI Managers from "
                                "Sites automatically. Add the Director, pillar leads and others on the yellow rows. Send the last column to IT.")
    heads = ["Name", "Email", "Role", "Job title", "Region(s)", "Plant #", "Pillars", "Active", "Created from", "SharePoint access to give (for IT)"]
    for k, h in enumerate(heads):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    q = "'Continents & regions'!"
    for k in range(NU + NR + NS):
        r = U0 + k
        if k < NU:
            vals = ([None, None, "Global CI Director", "Global CI Director", None, None, None, "Yes", "Added here"] if k == 0
                    else [None] * 8 + ['=IF(C{0}="","","Added here")'.format(r)])
            for j, v in enumerate(vals):
                put(ws, f"{L(3 + j)}{r}", v, fill=INPUT if j < 8 else WHITE, border=UNDER, b=j == 0)
        else:
            if k < NU + NR:
                s = R0 + k - NU
                key = f"{q}$F${s}"
                vals = [f'=IF({key}="","",{key})', f'=IF({key}="","",{q}$G${s}&"")', f'=IF({key}="","","Regional Manager")',
                        f'=IF({key}="","","Regional Manager")', f'=IF({key}="","",{q}$D${s})', '=""', '=""', f'=IF({key}="","","Yes")',
                        f'=IF({key}="","","Region "&{q}$D${s})']
            else:
                s = S0 + k - NU - NR
                key = f"Sites!$G${s}"
                vals = [f'=IF({key}="","",{key})', f'=IF({key}="","",Sites!$H${s}&"")', f'=IF({key}="","","CI Manager")',
                        f'=IF({key}="","","CI Manager")', f'=IF({key}="","",Sites!$E${s}&"")', f'=IF({key}="","",Sites!$C${s})', '=""',
                        f'=IF({key}="","",IF(Sites!$J${s}="No","No","Yes"))', f'=IF({key}="","","Site "&Sites!$C${s})']
            for j, v in enumerate(vals):
                put(ws, f"{L(3 + j)}{r}", v, fill=WHITE, border=UNDER, b=j == 0)
        put(ws, f"L{r}", f'=IF(C{r}="","",IF(E{r}="Global CI Director","Edit: the whole GPS Scorecard folder",IF(E{r}="Regional Manager",'
                         f'"Edit: plant files of "&G{r}&" · View: GPS_Scorecard.xlsx","Edit: Plant_Scorecard_"&H{r}&"_….xlsx · View: GPS_Scorecard.xlsx")))',
            fill=WHITE, border=UNDER, color=MUTED)
        ws[f"M{r}"] = f'=N(M{r - 1})+IF(AND(C{r}<>"",J{r}<>"No",COUNTIF(C$5:C{r - 1},C{r})=0),1,0)'
    dv = DataValidation(type="list", formula1='"' + ",".join(ROLES) + '"', allow_blank=True)
    dv.add(f"E{U0}:E{U0 + NU - 1}")
    ws.add_data_validation(dv)
    dv = DataValidation(type="list", formula1='"Yes,No"', allow_blank=True)
    dv.add(f"J{U0}:J{U0 + NU - 1}")
    ws.add_data_validation(dv)
    for col, w in zip("CDEFGHIJKL", (22, 28, 18, 18, 18, 8, 9, 7, 16, 62)):
        ws.column_dimensions[col].width = w
    ws.column_dimensions["M"].hidden = True
    put(ws, f"C{UR0 - 1 + 1}", None)
    ws.freeze_panes = "D6"


def settings_sheet(wb):
    ws = page(wb, "Settings", NAV, rows=40, badge=APPROVALS_BADGE)
    title(ws, "Settings", "Company, corporate location, scoring rule and pillar names.")
    card(ws, 5, 3, 12, 12)
    put(ws, "C5", "  General", sz=12, b=True, fill=WHITE)
    for k, (label, val) in enumerate((("Company name", COMPANY), ("Corporate location", HQ))):
        put(ws, f"C{6 + k}", "  " + label, sz=9, b=True, color=MUTED, fill=WHITE)
        put(ws, f"D{6 + k}", val, fill=INPUT, border=BOX)
        merge(ws, 6 + k, 4, 9)
    put(ws, "C9", "  Scoring rule", sz=9, b=True, color=MUTED, fill=WHITE)
    put(ws, "D9", "An item counts as complete only after the Regional Manager approves it (Regional Manager approved = Yes).", sz=9, fill=WHITE, wrap=True)
    merge(ws, 9, 4, 12, 10)
    put(ws, "C11", "  Status", sz=9, b=True, color=MUTED, fill=WHITE)
    put(ws, "D11", "At risk <34% · Progressing 34–66% · On track ≥67% · Bronze achieved = every item approved", sz=9, fill=WHITE)
    ws.column_dimensions["C"].width = 22
    card(ws, 5, 14, 16, 22)
    put(ws, "N5", "  Pillars", sz=12, b=True, fill=WHITE)
    for k, (code, nm) in enumerate(PILLARS):
        r = 6 + k
        put(ws, f"N{r}", "  " + code, b=True, fill=WHITE)
        put(ws, f"O{r}", nm or None, fill=INPUT, border=BOX)
        merge(ws, r, 15, 21)
    put(ws, "N15", "  Type the IM pillar name above – it shows on every plant page.", sz=9, color=MUTED, fill=WHITE)


def connect_sheet(wb):
    ws = page(wb, "Connect", NAV, rows=70, badge=APPROVALS_BADGE)
    title(ws, "Connect plant files", "One time, about 10 minutes. After that: Data › Refresh All keeps every page current.")
    ws.column_dimensions["C"].width = 26
    rows = [("Plant files folder", None, "Synced folder path (e.g. C:\\Users\\you\\Company\\GPS Scorecard - Plant Scorecards) – or just the folder name when you fill the SharePoint site"),
            ("SharePoint site (optional)", None, "e.g. https://yourcompany.sharepoint.com/sites/GPSScorecard"),
            ("Plant folder web address", None, "Optional, for the 'Open ›' links on Approvals: open the folder in SharePoint and copy the address up to …/Plant Scorecards")]
    card(ws, 5, 3, 9, LASTCOL)
    for k, (label, val, hint) in enumerate(rows):
        r = 6 + k
        put(ws, f"C{r}", "  " + label, sz=9, b=True, color=MUTED, fill=WHITE)
        put(ws, f"E{r}", val, fill=INPUT, border=BOX)
        merge(ws, r, 5, 12)
        put(ws, f"M{r}", hint, sz=8, color=MUTED, fill=WHITE)
    steps = [
        "1  Folders: on SharePoint / Teams create 'GPS Scorecard' with a sub-folder 'Plant Scorecards'. Put every Plant_Scorecard_<plant#>_<city>.xlsx in "
        "'Plant Scorecards' and GPS_Scorecard.xlsx in 'GPS Scorecard'. Keep TEMPLATE_Plant_Scorecard.xlsx outside 'Plant Scorecards'.",
        "2  Access (site owner / IT): give each person what the last column of Users & logins says. Everyone signs in with their company account.",
        "3  Where are the plant files: open 'Plant Scorecards' in SharePoint › Sync. In File Explorer right-click the folder › Copy as path › paste in E6 "
        "(no quotes). Or paste the site address in E7 and the folder name in E6.",
        "4  Data › Get Data › From Other Sources › Blank Query › Home › Advanced Editor. Delete everything, copy the yellow lines below (E20 to the end) and paste. Done. "
        "Name the query GPSData.",
        "5  Home › Close & Load To… › Table › Existing worksheet =Data!$A$1 › OK. Sign in with 'Organizational account' if asked; privacy level 'Organizational'.",
        "6  Data › Queries & Connections › GPSData › Properties › tick 'Refresh data when opening the file'. Data › Refresh All any time.",
    ]
    for k, s in enumerate(steps):
        r = 11 + k
        put(ws, f"C{r}", s, sz=10, wrap=True, v="top")
        merge(ws, r, 3, LASTCOL)
        ws.row_dimensions[r].height = 30
    put(ws, "C19", "Power Query – copy E20 down to the last yellow line", sz=11, b=True, color=BRAND)
    folder = '"    FolderSetting = """&SUBSTITUTE($E$6,"""","")&""","'
    site = '"    SiteSetting = """&SUBSTITUTE($E$7,"""","")&""","'
    for k, line in enumerate(m_query("@@F", "@@S")):
        c = ws[f"E{20 + k}"]
        c.value = "=" + folder if "@@F" in line else ("=" + site if "@@S" in line else line)
        c.font = Font(name="Consolas", size=10)
        c.fill = fl(INPUT)


def data_sheet(wb):
    ws = wb.create_sheet("Data")
    ws["M1"] = "Power Query loads the combined plant data here (cell A1, columns A–J). Do not type in columns A–J. See Connect."
    ws["M1"].font = F(10, True, MUTED)
    ws.sheet_properties.tabColor = "BBBBBB"


# ================================================================== roll-up: pages
def sign_in(wb):
    ws = page(wb, "Sign in", NAV, rows=40, who=False, dark=True, badge=APPROVALS_BADGE)
    card(ws, 5, 5, 26, 14)
    put(ws, "E6", "  GPS  Scorecard", sz=16, b=True, color=BRAND, fill=WHITE)
    put(ws, "E8", "  Sign in", sz=22, b=True, fill=WHITE)
    ws.row_dimensions[8].height = 34
    put(ws, "E9", "  Bronze level readiness for every plant, region and the company.", sz=10, color=MUTED, fill=WHITE)
    put(ws, "E11", "  WHO ARE YOU?", sz=8, b=True, color=MUTED, fill=WHITE)
    c = put(ws, "E12", None, sz=13, b=True, fill=WHITE, border=Border(left=Side("medium", color="FF" + BLUE), top=Side("medium", color="FF" + BLUE),
                                                                    bottom=Side("medium", color="FF" + BLUE)))
    merge(ws, 12, 5, 12)
    for k in range(6, 13):
        ws.cell(row=12, column=k).border = Border(top=Side("medium", color="FF" + BLUE), bottom=Side("medium", color="FF" + BLUE),
                                                  right=Side("medium", color="FF" + BLUE) if k == 12 else None)
    ws.row_dimensions[12].height = 28
    put(ws, "M12", "▾", sz=13, color=BLUE, fill=WHITE)
    dv = DataValidation(type="list", formula1=f"=Lists!$A$2:$A${NU + NR + NS + 1}", allow_blank=True)
    dv.promptTitle, dv.prompt, dv.showInputMessage = "Who are you?", "Pick your name – every page then shows your plants, region or the whole company.", True
    dv.add("E12")
    ws.add_data_validation(dv)
    put(ws, "E14", '=IF(MeName="","  Pick your name to see your dashboard.","  "&MeRole&"  ·  "&MeScope)', sz=10, b=True, color=INK, fill=WHITE)
    home = ('=HYPERLINK(IF(MeRole="Regional Manager","#\'Region\'!A1",IF(OR(MeRole="CI Manager",MeRole="Pillar Lead"),"#\'Plant scorecard\'!A1",'
            '"#\'Global overview\'!A1")),"  Open my dashboard  ›")')
    put(ws, "E16", home, sz=12, b=True, color="FFFFFF", fill=NAVY)
    merge(ws, 16, 5, 9)
    ws.row_dimensions[16].height = 30
    put(ws, "E18", '="  "&Lists!$H$2&" item(s) waiting for your approval"', sz=10, color=MUTED, fill=WHITE)
    put(ws, "E20", "  Your sign-in is your company Microsoft account (SharePoint). This picker only sets what the pages show.", sz=9, color=MUTED, fill=WHITE)
    put(ws, "E21", "  Plant data comes from the Plant Scorecard files – Data › Refresh All to update.", sz=9, color=MUTED, fill=WHITE)
    put(ws, "E23", f'="  Data loaded: "&COUNTA({D["D"]})&" action items from "&SUMPRODUCT((Sites!$N${S0}:$N${S1}>0)*1)&" plant files"', sz=9, color=MUTED, fill=WHITE)
    put(ws, "E25", '="  "&Settings!$D$6', sz=9, b=True, color=MUTED, fill=WHITE)


def plant_lists(ws, top, col0, n, slot_col, fields):
    """Rows built with the running-count trick: k-th Sites row whose running count = k."""
    pass


SX = lambda col: f"Sites!${col}${S0}:${col}${S1}"


def global_overview(wb, G):
    ws = page(wb, "Global overview", NAV, rows=140, badge=APPROVALS_BADGE)
    title(ws, "Global overview", '=Settings!$D$6&" · GPS Bronze level readiness · "&TEXT(TODAY(),"mmmm d, yyyy")', '="☀  "&Settings!$D$7')
    put(ws, "C4", '=IF(OR(IsAll,MeName=""),"","You are signed in as "&MeRole&" – your own page is in the menu. This page shows the whole company.")', sz=9, b=True, color="9A6700")
    selector(ws, 5, 3, "DIVISION", f"=Lists!$J$2:$J${NL + 2}", '="Showing: "&IF(DivSel="All","All divisions",DivSel)', "Show every division or one.", cols=3)
    inc = f'{SX("X")},1'
    tot = {k: f"SUMIFS({SX(c)},{inc})" for k, c in (("items", "N"), ("appr", "P"), ("wait", "Q"), ("ip", "R"), ("over", "T"))}
    ws["Z1"] = f"=SUMPRODUCT(({SX('X')}=1)*1)"               # plants
    ws["Z2"] = f"={tot['items']}"
    ws["Z3"] = f"={tot['appr']}"
    ws["Z4"] = f"={tot['wait']}"
    ws["Z5"] = f"={tot['ip']}"
    ws["Z6"] = f"={tot['over']}"
    ws["Z7"] = f"=IF(Z2=0,0,(Z3+0.5*(Z4+Z5))/Z2)"
    ws["Z8"] = f"=IF(Z1=0,\"No plants\",{status('Z2', 'Z3', 'Z7', 'No data')})"
    ws["Z9"] = f'=COUNTIFS({SX("X")},1,{SX("V")},"Bronze achieved")'
    ws["Z10"] = f'=SUMPRODUCT(({SX("X")}=1)*({SX("N")}>0))'
    ws.column_dimensions["Z"].hidden = True
    gauge_card(G, ws, 8, 3, 6, 15, "'Global overview'!$Z$7", "'Global overview'!$Z$8", "Company readiness",
               '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    put(ws, "C20", '=Z8', sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    tiles = [("Continents", f'=SUMPRODUCT((\'Continents & regions\'!$U$6:$U${5 + NL}<>"")*1)', None), ("Regions", f'=COUNTA(\'Continents & regions\'!$D${R0}:$D${R1})', None),
             ("Sites", "=Z1", '=Z10&" reporting"'), ("At Bronze", "=Z9", '="of "&Z1&" sites"'),
             ("Awaiting approval", "=Z4", "completed, not yet approved"), ("In progress", "=Z5", None), ("Overdue", "=Z6", "past target date"),
             ("Items approved", "=Z3", '="of "&Z2&" items"')]
    for k, (lab, val, sub) in enumerate(tiles):
        kpi(ws, 8 + (k // 4) * 5 + (2 if k >= 4 else 0) * 0, 10 + (k % 4) * 4 - 0, lab, val, sub, cols=4 if k % 4 < 3 else 3,
            color=RED if lab == "Overdue" else ("9A6700" if lab == "Awaiting approval" else INK))
    # continents
    section(ws, 24, "Continents", "click Continents in the menu to open one")
    for k in range(5):
        c = 3 + k * 4
        cr = 6 + k
        name = f"'Continents & regions'!$U${cr}"
        crit = f'{SX("K")},{name},{SX("X")},1'
        base = 40 + k * 3
        ws[f"Z{base}"] = f'=IF({name}="","",SUMPRODUCT(({SX("K")}={name})*({SX("X")}=1)))'
        ws[f"Z{base + 1}"] = f'=IF({name}="","",IFERROR((SUMIFS({SX("P")},{crit})+0.5*(SUMIFS({SX("Q")},{crit})+SUMIFS({SX("R")},{crit})))/SUMIFS({SX("N")},{crit}),0))'
        ws[f"Z{base + 2}"] = (f'=IF({name}="","",IF(Z{base}=0,"No plants",{status(f"SUMIFS({SX(chr(78))},{crit})", f"SUMIFS({SX(chr(80))},{crit})", f"Z{base + 1}", "No data")}))')
        gauge_card(G, ws, 25, c, 4, 13, f"'Global overview'!$Z${base + 1}", f"'Global overview'!$Z${base + 2}",
                   f'=IF({name}="","",{name})', f'=IF({name}="","",Z{base}&" sites · "&COUNTIFS(\'Continents & regions\'!$C${R0}:$C${R1},{name})&" regions")',
                   blank_f=f'{name}=""', size=5.6, pct=16, pill=f'=IF({name}="","",Z{base + 2})')
    # by division
    section(ws, 39, "By division")
    card(ws, 40, 3, 41 + NL, LASTCOL)
    cols = [("Division", 5), ("Sites", 2), ("Items", 2), ("Approved", 2), ("Awaiting", 2), ("In progress", 2), ("Overdue", 2), ("Score", 2), ("Status", 3)]
    table_head(ws, 40, 3, cols)
    for k in range(NL):
        r = 41 + k
        dv_ = f"'Continents & regions'!$W${6 + k}"
        crit = f'{SX("L")},{dv_},{SX("C")},"<>",{SX("J")},"<>No"'
        on = f'{dv_}=""'
        sm = lambda c: f"SUMIFS({SX(c)},{crit})"
        table_row(ws, r, 3, [(f'=IF({on},"",{dv_})', 5, "b"), (f'=IF({on},"",COUNTIFS({crit}))', 2, "num"), (f'=IF({on},"",{sm("N")})', 2, "num"),
                             (f'=IF({on},"",{sm("P")})', 2, "num"), (f'=IF({on},"",{sm("Q")})', 2, "num"), (f'=IF({on},"",{sm("R")})', 2, "num"),
                             (f'=IF({on},"",{sm("T")})', 2, "num"), (f'=IF({on},"",IFERROR(({sm("P")}+0.5*({sm("Q")}+{sm("R")}))/{sm("N")},0))', 2, "pct"),
                             (f'=IF({on},"",IF(COUNTIFS({crit})=0,"No plants",{status(sm("N"), sm("P"), "IFERROR((" + sm("P") + "+0.5*(" + sm("Q") + "+" + sm("R") + "))/" + sm("N") + ",0)", "No data")}))', 3, "pill")])
    pill_cf(ws, f"T41:T{40 + NL}")
    pct_cf(ws, f"R41:R{40 + NL}")
    # site ranking
    top = 43 + NL
    section(ws, top, "Site ranking", "highest readiness first · follows the division filter")
    card(ws, top + 1, 3, top + 2 + NS, LASTCOL)
    cols = [("#", 1), ("Plant", 1), ("Location", 3), ("Region", 2), ("Division", 3), ("Items", 1), ("Approved", 1), ("Awaiting", 1), ("Overdue", 1),
            ("Score", 1), ("Readiness", 4), ("Status", 3)]
    table_head(ws, top + 1, 3, cols)
    for k in range(NS):
        r = top + 2 + k
        m = f"MATCH(LARGE({SX('Y')},{k + 1}),{SX('Y')},0)"
        ok = f"LARGE({SX('Y')},{k + 1})<0"
        g = lambda c: f'=IFERROR(IF({ok},"",INDEX({SX(c)},{m})),"")'
        table_row(ws, r, 3, [(f'=IFERROR(IF({ok},"",{k + 1}),"")', 1, "num"), (g("C"), 1, "b"), (g("D"), 3, "txt"), (g("E"), 2, "txt"), (g("L"), 3, "txt"),
                             (g("N"), 1, "num"), (g("P"), 1, "num"), (g("Q"), 1, "num"), (g("T"), 1, "num"), (g("U"), 1, "pct"), (g("U"), 4, "pct"),
                             (g("V"), 3, "pill")])
        ws[f"P{r}"].font = F(1, False, WHITE)
    pill_cf(ws, f"V{top + 2}:V{top + 1 + NS}")
    pct_cf(ws, f"O{top + 2}:O{top + 1 + NS}")
    bar_cf(ws, f"P{top + 2}:P{top + 1 + NS}")
    ws.print_area = f"C1:X{top + 1 + NS}"


def continents_page(wb, G):
    ws = page(wb, "Continents", NAV, rows=120, badge=APPROVALS_BADGE)
    title(ws, '="🌎  "&ContSel', "Regions in this continent and their plants")
    selector(ws, 5, 3, "CONTINENT", f"='Continents & regions'!$U$6:$U${5 + NL}", '="Showing: "&ContSel', "Pick a continent.", cols=3)
    crit = f'{SX("K")},ContSel,{SX("C")},"<>",{SX("J")},"<>No"'
    sm = lambda c: f"SUMIFS({SX(c)},{crit})"
    ws["Z1"] = f"=COUNTIFS({crit})"
    ws["Z2"] = f"={sm('N')}"
    ws["Z3"] = f"={sm('P')}"
    ws["Z4"] = f"={sm('Q')}"
    ws["Z5"] = f"={sm('R')}"
    ws["Z6"] = f"={sm('T')}"
    ws["Z7"] = "=IF(Z2=0,0,(Z3+0.5*(Z4+Z5))/Z2)"
    ws["Z8"] = f'=IF(Z1=0,"No plants",{status("Z2", "Z3", "Z7", "No data")})'
    ws.column_dimensions["Z"].hidden = True
    gauge_card(G, ws, 8, 3, 6, 15, "Continents!$Z$7", "Continents!$Z$8", "=ContSel&\" readiness\"", '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    tiles = [("Regions", f"=COUNTIFS('Continents & regions'!$C${R0}:$C${R1},ContSel)", None), ("Sites", "=Z1", None),
             ("Awaiting approval", "=Z4", None), ("Overdue", "=Z6", None)]
    for k, (lab, val, sub) in enumerate(tiles):
        kpi(ws, 8 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, sub, cols=5, color=RED if lab == "Overdue" else INK)
    section(ws, 24, "Regions in this continent")
    Rg = lambda col: f"'Continents & regions'!${col}${R0}:${col}${R1}"
    for k in range(10):
        c = 3 + (k % 5) * 4
        r = 25 + (k // 5) * 14
        idx = f"MATCH({k + 1},{Rg('S')},0)"
        nm = f'IFERROR(INDEX({Rg("D")},{idx}),"")'
        ws[f"Z{20 + k}"] = f"={nm}"
        ws[f"AA{20 + k}"] = f'=IFERROR(INDEX({Rg("O")},{idx}),"")'
        ws[f"AB{20 + k}"] = f'=IFERROR(INDEX({Rg("P")},{idx}),"")'
        gauge_card(G, ws, r, c, 4, 13, f"Continents!$AA${20 + k}", f"Continents!$AB${20 + k}", f"=Z{20 + k}",
                   f'=IF(Z{20 + k}="","",IFERROR(INDEX({Rg("I")},{idx}),0)&" sites · "&IFERROR(INDEX({Rg("E")},{idx}),""))',
                   blank_f=f'Continents!$Z${20 + k}=""', pill=f"=AB{20 + k}")
    for col in ("AA", "AB"):
        ws.column_dimensions[col].hidden = True
    top = 54
    section(ws, top, "Plants in this continent")
    card(ws, top + 1, 3, top + 2 + 40, LASTCOL)
    cols = [("Plant", 1), ("Location", 3), ("Region", 3), ("Division", 3), ("Items", 1), ("Approved", 2), ("Awaiting", 2), ("Overdue", 2), ("Score", 2), ("Status", 3)]
    table_head(ws, top + 1, 3, cols)
    for k in range(40):
        r = top + 2 + k
        idx = f"MATCH({k + 1},{SX('AB')},0)"
        g = lambda c: f'=IFERROR(INDEX({SX(c)},{idx}),"")'
        table_row(ws, r, 3, [(g("C"), 1, "b"), (g("D"), 3, "txt"), (g("E"), 3, "txt"), (g("L"), 3, "txt"), (g("N"), 1, "num"), (g("P"), 2, "num"),
                             (g("Q"), 2, "num"), (g("T"), 2, "num"), (g("U"), 2, "pct"), (g("V"), 3, "pill")])
    pill_cf(ws, f"V{top + 2}:V{top + 41}")
    pct_cf(ws, f"T{top + 2}:T{top + 41}")


def region_page(wb, G):
    ws = page(wb, "Region", NAV, rows=110, badge=APPROVALS_BADGE)
    Rg = lambda col: f"IFERROR(INDEX('Continents & regions'!${col}${R0}:${col}${R1},MATCH(RegionSel,'Continents & regions'!$D${R0}:$D${R1},0))&\"\",\"\")"
    title(ws, '="🗺️  "&IF(RegionSel="","No region for you yet",RegionSel)',
          f'={Rg("C")}&"  ·  Division: "&{Rg("E")}&"  ·  Regional Manager: "&{Rg("F")}&"  ·  "&TEXT(TODAY(),"mmmm d, yyyy")')
    selector(ws, 5, 3, "REGION", f"=Lists!$B$2:$B${NR + 1}", '="Showing: "&RegionSel', "Your regions – pick one.", cols=3)
    crit = f'{SX("E")},RegionSel,{SX("C")},"<>",{SX("J")},"<>No"'
    sm = lambda c: f"SUMIFS({SX(c)},{crit})"
    for k, f_ in enumerate((f"=COUNTIFS({crit})", f"={sm('N')}", f"={sm('P')}", f"={sm('Q')}", f"={sm('R')}", f"={sm('T')}",
                            "=IF(Z2=0,0,(Z3+0.5*(Z4+Z5))/Z2)", f'=IF(Z1=0,"No plants",{status("Z2", "Z3", "Z7", "No data")})',
                            f'=COUNTIFS({crit},{SX("V")},"Bronze achieved")')):
        ws[f"Z{k + 1}"] = f_
    ws.column_dimensions["Z"].hidden = True
    gauge_card(G, ws, 8, 3, 6, 15, "Region!$Z$7", "Region!$Z$8", "Region readiness", '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    put(ws, "C20", "=Z8", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    tiles = [("Sites", "=Z1", '=Z9&" at Bronze"'), ("Awaiting your approval", "=Z4", "open Approvals"), ("In progress", "=Z5", None),
             ("Overdue", "=Z6", "past target date")]
    for k, (lab, val, sub) in enumerate(tiles):
        kpi(ws, 8 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, sub, cols=5,
            color=RED if lab == "Overdue" else ("9A6700" if lab.startswith("Awaiting") else INK))
    section(ws, 24, "Plants", "one gauge per plant")
    for k in range(15):
        c = 3 + (k % 5) * 4
        r = 25 + (k // 5) * 14
        idx = f"MATCH({k + 1},{SX('Z')},0)"
        for j, col in enumerate("CDUVNP"):
            ws[f"{L(27 + j)}{20 + k}"] = f'=IFERROR(INDEX({SX(col)},{idx}),"")'
        rr = 20 + k
        gauge_card(G, ws, r, c, 4, 13, f"Region!$AC${rr}", f"Region!$AD${rr}", f'=IF(AA{rr}="","",AA{rr}&" · "&AB{rr})',
                   f'=IF(AA{rr}="","",AF{rr}&" of "&AE{rr}&" approved")', blank_f=f'Region!$AA${rr}=""', pill=f"=AD{rr}")
    for c in range(27, 33):
        ws.column_dimensions[L(c)].hidden = True
    top = 68
    section(ws, top, "By plant")
    card(ws, top + 1, 3, top + 17, LASTCOL)
    cols = [("Plant", 1), ("Location", 3), ("CI Manager", 3), ("Items", 1), ("Approved", 2), ("Awaiting approval", 2), ("In progress", 2),
            ("Overdue", 2), ("Score", 2), ("Status", 4)]
    table_head(ws, top + 1, 3, cols)
    for k in range(15):
        r = top + 2 + k
        idx = f"MATCH({k + 1},{SX('Z')},0)"
        g = lambda c: f'=IFERROR(INDEX({SX(c)},{idx}),"")'
        table_row(ws, r, 3, [(g("C"), 1, "b"), (g("D"), 3, "txt"), (g("G"), 3, "txt"), (g("N"), 1, "num"), (g("P"), 2, "num"), (g("Q"), 2, "num"),
                             (g("R"), 2, "num"), (g("T"), 2, "num"), (g("U"), 2, "pct"), (g("V"), 4, "pill")])
    pill_cf(ws, f"U{top + 2}:U{top + 16}")
    pct_cf(ws, f"S{top + 2}:S{top + 16}")
    r = top + 17
    table_row(ws, r, 3, [("REGION", 1, "b"), ('=Z1&" sites"', 6, "txt"), ("=Z2", 1, "num"), ("=Z3", 2, "num"), ("=Z4", 2, "num"), ("=Z5", 2, "num"),
                         ("=Z6", 2, "num"), ("=Z7", 2, "pct"), ("=Z8", 4, "pill")], fill=BG)
    pill_cf(ws, f"U{r}")


def plant_page_common(ws, G, cnt, info, sheet, first_row=8, levels=None):
    """Plant scorecard body shared by the roll-up page and the plant file. cnt(pillar, extra) -> COUNTIFS formula text.
    info: dict of formulas: location, region, division, manager, ci, ci_email, rm, rm_email, target."""
    # helper totals Z1.. and pillar helpers Z20..
    codes = [p for p, _ in PILLARS]
    for k, code in enumerate(codes):
        r = 20 + k
        ws[f"Z{r}"] = code
        ws[f"AA{r}"] = "=" + cnt(f"$Z{r}", "")
        ws[f"AB{r}"] = "=" + cnt(f"$Z{r}", ',{S},"Complete"')
        ws[f"AC{r}"] = "=" + cnt(f"$Z{r}", ',{S},"Complete",{A},"Yes"')
        ws[f"AD{r}"] = "=" + cnt(f"$Z{r}", ',{S},"In progress"')
        ws[f"AE{r}"] = "=" + cnt(f"$Z{r}", ",{O}")
        ws[f"AF{r}"] = f"={score(f'AA{r}', f'AC{r}', f'(AB{r}-AC{r})', f'AD{r}')}"
        ws[f"AG{r}"] = "=" + status(f"AA{r}", f"AC{r}", f"AF{r}")
    for k, col in enumerate(("AA", "AB", "AC", "AD", "AE")):
        ws[f"Z{k + 1}"] = f"=SUM({col}20:{col}28)"
    ws["Z6"] = f"={score('Z1', 'Z3', '(Z2-Z3)', 'Z4')}"
    ws["Z7"] = "=" + status("Z1", "Z3", "Z6", "No data")
    if levels:                      # levels: dict(plant=level 0..4, work=working level name, pillar=lambda k: (score, status, level name, items, approved, next))
        ws["Z7"] = f'=IF({levels["plant"]}=4,"Platinum achieved",IF(Z1=0,"No items",IF(Z3=Z1,"On track",{status("Z1", "Z3", "Z6")})))'
    ws["Z8"] = f'=IF({info["target"]}="","",{info["target"]}-TODAY())'
    for c in range(26, 34):
        ws.column_dimensions[L(c)].hidden = True
    S = f"'{sheet}'!"
    r0 = first_row
    big = '="Progress to "&' + levels["work"] if levels else "Plant readiness"
    gauge_card(G, ws, r0, 3, 6, 15, f"{S}$Z$6", f"{S}$Z$7", big, '=Z3&" of "&Z1&" items approved"', size=7.2, pct=26)
    put(ws, f"C{r0 + 12}", "=Z7", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, r0 + 12, 3, 8)
    pill_cf(ws, f"C{r0 + 12}")
    if levels:
        put(ws, f"C{r0 + 13}", f'="Level reached: "&{LEVEL_F(levels["plant"])}', sz=10, b=True, fill=WHITE, h="center", color=BRAND)
        merge(ws, r0 + 13, 3, 8)
    tlab = "Target date" if levels else "Bronze target"
    tsub = ('=IF(Z8="","set it in Plant info",IF(Z8<0,-Z8&" days late",Z8&" days to go"))' if not levels else
            f'={levels["work"]}&IF(Z8="",": set it in Plant info",IF(Z8<0,": "&-Z8&" days late",": "&Z8&" days to go"))')
    tiles = [("Awaiting RM approval", "=Z2-Z3", "completed, not yet approved", "9A6700"), ("In progress", "=Z4", None, INK),
             ("Overdue", "=Z5", "past target date", RED),
             (tlab, f'=IF({info["target"]}="","Not set",{info["target"]})', tsub, INK)]
    for k, (lab, val, sub, col) in enumerate(tiles):
        kpi(ws, r0 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, sub, cols=5, color=col, fmt="mmm d, yyyy" if lab == tlab else None)
    # plant team
    card(ws, r0, 21, r0 + 9, LASTCOL)
    put(ws, f"U{r0}", "  PLANT TEAM", sz=8, b=True, color=MUTED, fill=WHITE, v="bottom")
    team = [("Plant manager", info["manager"], None), ("CI Manager", info["ci"], info["ci_email"]), ("Regional Manager", info["rm"], info["rm_email"])]
    for k, (lab, nm, em) in enumerate(team):
        r = r0 + 1 + k * 3
        put(ws, f"U{r}", "  " + lab, sz=8, color=MUTED, fill=WHITE)
        put(ws, f"U{r + 1}", f'="  "&{nm}', sz=10, b=True, fill=WHITE)
        if em:
            put(ws, f"U{r + 2}", f'="  "&{em}', sz=8, color=BLUE, fill=WHITE)
    # pillar gauges
    top = r0 + 16
    section(ws, top, "Pillars", "each pillar climbs Bronze → Silver → Gold → Platinum · details on Pillar goals" if levels else "click Action items to update")
    for k, code in enumerate(codes):
        c = 3 + (k % 5) * 4
        r = top + 1 + (k // 5) * 13
        rr = 20 + k
        if levels:
            sc, st, lvn, it, ap, nx = levels["pillar"](k)
            gauge_card(G, ws, r, c, 4, 12, sc, st, f'=Z{rr}&IF({lvn}="Platinum",""," → "&{nx})', f'=IF({lvn}="Platinum","all levels done",{ap}&" of "&{it}&" approved")',
                       pill=f"={lvn}")
            continue
        gauge_card(G, ws, r, c, 4, 12, f"{S}$AF${rr}", f"{S}$AG${rr}", f'=Z{rr}&IF(INDEX(Settings!$O$6:$O$14,{k + 1})="",""," · "&INDEX(Settings!$O$6:$O$14,{k + 1}))'
                   if sheet != "My plant" else f"=Z{rr}", f'=AC{rr}&" of "&AA{rr}&" approved"', pill=f"=AG{rr}")
    return top + 27


def plant_scorecard_page(wb, G):
    ws = page(wb, "Plant scorecard", NAV, rows=140, badge=APPROVALS_BADGE)
    look = lambda col: f'IFERROR(INDEX({SX(col)},MATCH(PlantSel,{SX("C")},0))&"","")'
    title(ws, '="🏭  "&IF(PlantSel="","No plant for you yet",PlantSel&" · "&' + look("D") + ")",
          f'={look("E")}&"  ·  "&{look("K")}&"  ·  Division: "&{look("L")}&"  ·  "&TEXT(TODAY(),"mmmm d, yyyy")')
    selector(ws, 5, 3, "PLANT", f"=Lists!$C$2:$C${NS + 1}", '="Showing: "&PlantSel', "Your plants – pick one.", cols=3)
    cnt = lambda pil, extra: ("COUNTIFS(" + D["A"] + ",PlantSel," + D["B"] + "," + pil +
                              extra.replace("{S}", D["E"]).replace("{A}", D["H"]).replace("{O}", D["E"] + ',"<>Complete",' + D["G"] + ',"<"&TODAY()') + ")")
    info = {"target": f'IFERROR(INDEX({SX("I")},MATCH(PlantSel,{SX("C")},0)),"")', "manager": look("F"), "ci": look("G"), "ci_email": look("H"),
            "rm": look("M"), "rm_email": f'IFERROR(INDEX(\'Continents & regions\'!$G${R0}:$G${R1},MATCH({look("E")},\'Continents & regions\'!$D${R0}:$D${R1},0))&"","")',
            "location": look("D")}
    top = plant_page_common(ws, G, cnt, info, "Plant scorecard")
    section(ws, top, "Action items", "read-only here – the CI Manager updates the plant's own file; the Regional Manager approves there")
    card(ws, top + 1, 3, top + 2 + 90, LASTCOL)
    cols = [("Pillar", 1), ("Item", 1), ("Action item", 7), ("Status", 2), ("Owner", 2), ("Due", 2), ("Approval", 2), ("Notes / evidence", 5)]
    table_head(ws, top + 1, 3, cols)
    for k in range(90):
        r = top + 2 + k
        idx = f"MATCH({k + 1},Calc!$D$2:$D${DR + 1},0)"
        g = lambda c: f'=IFERROR(INDEX({D[c]},{idx})&"","")'
        appr = (f'=IFERROR(IF(INDEX({D["E"]},{idx})<>"Complete","",IF(INDEX({D["H"]},{idx})="Yes","Approved","Awaiting")),"")')
        table_row(ws, r, 3, [(g("B"), 1, "b"), (g("C"), 1, "txt"), (g("D"), 7, "txt"), (g("E"), 2, "pill"), (g("F"), 2, "txt"),
                             (f'=IFERROR(IF(INDEX({D["G"]},{idx})="","",INDEX({D["G"]},{idx})),"")', 2, "num"), (appr, 2, "pill"), (g("I"), 5, "txt")])
        ws[f"O{r}"].number_format = "mm/dd/yyyy"
    rng = f"L{top + 2}:L{top + 91}"
    for text, f_, c in (("Complete", GREEN_S, GREEN), ("In progress", AMBER_S, "9A6700"), ("Not started", NONE_S, MUTED)):
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{text}"'], fill=fl(f_), font=Font(name=FONT, color="FF" + c, bold=True)))
    rng = f"Q{top + 2}:Q{top + 91}"
    for text, f_, c in (("Approved", GREEN_S, GREEN), ("Awaiting", AMBER_S, "9A6700")):
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{text}"'], fill=fl(f_), font=Font(name=FONT, color="FF" + c, bold=True)))


def approvals_page(wb):
    ws = page(wb, "Approvals", NAV, rows=170, badge=APPROVALS_BADGE)
    title(ws, "Approvals", '="Completed items waiting for Regional Manager sign-off · "&Lists!$H$2&" in your scope"')
    card(ws, 5, 3, 8, LASTCOL, fill=BLUE_S)
    put(ws, "C5", "  How to approve", sz=10, b=True, fill=BLUE_S)
    put(ws, "C6", "  Click Open › to open the plant's file, check the evidence, set 'Regional Manager approved' = Yes (or No + a note) and save.", sz=9, fill=BLUE_S)
    put(ws, "C7", "  Then Data › Refresh All here. The item moves out of this list and counts as complete everywhere.", sz=9, fill=BLUE_S)
    top = 10
    card(ws, top, 3, top + 151, LASTCOL)
    cols = [("Plant", 1), ("Location", 2), ("Pillar", 1), ("Item", 1), ("Action item", 6), ("Owner", 2), ("Due", 2), ("Evidence / notes", 5), ("", 2)]
    table_head(ws, top, 3, cols)
    for k in range(150):
        r = top + 1 + k
        idx = f"MATCH({k + 1},Calc!$C$2:$C${DR + 1},0)"
        g = lambda c: f'=IFERROR(INDEX({D[c]},{idx})&"","")'
        loc = f'=IFERROR(INDEX({SX("D")},MATCH(INDEX({D["A"]},{idx}),{SX("C")},0))&"","")'
        op = f'=IFERROR(IF(WebFolder="","see file: "&INDEX({D["J"]},{idx}),HYPERLINK(WebFolder&"/"&INDEX({D["J"]},{idx}),"Open ›")),"")'
        table_row(ws, r, 3, [(g("A"), 1, "b"), (loc, 2, "txt"), (g("B"), 1, "txt"), (g("C"), 1, "txt"), (g("D"), 6, "txt"), (g("F"), 2, "txt"),
                             (f'=IFERROR(IF(INDEX({D["G"]},{idx})="","",INDEX({D["G"]},{idx})),"")', 2, "num"), (g("I"), 5, "txt"), (op, 2, "txt")])
        ws[f"P{r}"].number_format = "mm/dd/yyyy"
        ws[f"W{r}"].font = F(10, True, BLUE)
    put(ws, f"C{top + 1 + 150}", '=IF(Lists!$H$2=0,"🎉  Nothing waiting for approval.","")', sz=11, b=True, color=GREEN, fill=WHITE)


def present_page(wb, G):
    ws = page(wb, "Present", NAV, rows=60, who=False, dark=True, badge=APPROVALS_BADGE)
    put(ws, "C2", '=Settings!$D$6&"  ·  GPS Bronze Level Readiness"', sz=24, b=True, color="FFFFFF")
    ws.row_dimensions[2].height = 40
    put(ws, "C3", '="CEO view · "&TEXT(TODAY(),"mmmm d, yyyy")&" · press Ctrl+P for a one-page print"', sz=11, color=SIDE_TXT)
    G.add(ws, 5, 4, "'Global overview'!$Z$7", "'Global overview'!$Z$8", size=9.5, pct_sz=40, label="Company readiness",
          meta="='Global overview'!$Z$3&\" of \"&'Global overview'!$Z$2&\" items approved · \"&'Global overview'!$Z$9&\" sites at Bronze\"", dark=True)
    for k, (lab, val) in enumerate((("SITES", "='Global overview'!$Z$1"), ("AWAITING APPROVAL", "='Global overview'!$Z$4"), ("OVERDUE", "='Global overview'!$Z$6"))):
        put(ws, f"{L(11 + k * 4)}6", lab, sz=9, b=True, color=SIDE_TXT)
        put(ws, f"{L(11 + k * 4)}7", val, sz=30, b=True, color="FFFFFF")
        ws.row_dimensions[7].height = 44
    for k in range(5):
        base = 40 + k * 3
        name = f"'Continents & regions'!$U${6 + k}"
        G.add(ws, 10, 11 + (k % 5) * 3 if False else 10 + k * 3, f"'Global overview'!$Z${base + 1}", f"'Global overview'!$Z${base + 2}",
              blank_f=f'{name}=""', size=5.4, pct_sz=14, label=f'=IF({name}="","",{name})', dark=True)
    for t, (lab, fn, key) in enumerate((("Leading sites", "LARGE", "Y"), ("Needs attention", "SMALL", "AC"))):
        c0 = 4 + t * 10
        put(ws, f"{L(c0)}24", lab, sz=14, b=True, color="FFFFFF")
        for k in range(5):
            r = 25 + k
            bad = f"{fn}({SX(key)},{k + 1})" + ("<0" if fn == "LARGE" else ">=99")
            idx = f"MATCH({fn}({SX(key)},{k + 1}),{SX(key)},0)"
            put(ws, f"{L(c0)}{r}", f'=IFERROR(IF({bad},"",INDEX({SX("C")},{idx})&"  "&INDEX({SX("D")},{idx})),"")', sz=11, color="FFFFFF", fill=NAVY2)
            merge(ws, r, c0, c0 + 5)
            put(ws, f"{L(c0 + 6)}{r}", f'=IFERROR(IF({bad},"",INDEX({SX("U")},{idx})),"")', sz=12, b=True, color="FFFFFF", fill=NAVY2, fmt="0%", h="right")
            put(ws, f"{L(c0 + 7)}{r}", f'=IFERROR(IF({bad},"",INDEX({SX("V")},{idx})),"")', sz=9, b=True, fill=NAVY2, h="center")
            merge(ws, r, c0 + 7, c0 + 8)
            ws.row_dimensions[r].height = 24
        pill_cf(ws, f"{L(c0 + 7)}25:{L(c0 + 7)}29")
        pct_cf(ws, f"{L(c0 + 6)}25:{L(c0 + 6)}29")
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = ws.page_setup.fitToHeight = 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = "C1:X31"


# ================================================================== plant file
PNAV = [("My plant", "🏭  My plant"), ("Action items", "📋  Action items"), ("Plant info", "🪪  Plant info"), ("Report", "📤  Report to Regional")]
SUMMARY_HEAD = ["Plant #", "Location", "Items", "Approved", "Awaiting approval", "In progress", "Overdue", "AM", "PM", "FSQ", "EHS", "LEAD", "E&T", "VO", "IM", "SC", "Updated"]


CI_LAST = 700                     # last Action items row in the CI Manager file (levels + maturity items need more rows)
try:                              # action items + goals from the pillar maturity assessments (git-ignored, see extract_maturity.py)
    from maturity_config import GOALS as MAT_GOALS, MATURITY  # noqa: E402
except ImportError:
    MATURITY, MAT_GOALS = {}, {}
LNAV = PNAV[:2] + [("Pillar goals", "🎯  Pillar goals")] + PNAV[2:]
LEVEL_NOTE = ("The CI Manager and the Plant Director decide the action items for each level, based on the pillar maturity assessment, "
              "and verify them with the Pillar Lead, who approves the action items.")
DEFAULT_GOALS = {"Bronze": "GPS Bronze checklist: every item complete and approved by the Regional Manager"}


def pillar_goals_page(wb, nav, T, goals=None):
    """Pillar × level goals (Bronze → Silver → Gold → Platinum) with live progress from Action items.
    Hidden: Z1 plant level 0..4 · Z2 working level 1..4 · Z3 working level name · Z4 plant level name.
    Ladder rows 12..20: AB level 0..4 · AC next 1..4 · AD next score · AE value (level + next score) · AF next status · AG next name ·
    AH next items · AI next approved · AJ level name. Goal rows 24..59 (pillar k, level j = 24 + 4k + j): Z achieved · AA achieved in order."""
    goals = goals or {}
    ws = page(wb, "Pillar goals", nav, rows=62, who=False, brand="CI Manager · plant scorecard")
    title(ws, "🎯  Pillar goals", "Each pillar climbs Bronze → Silver → Gold → Platinum. A level is reached when all its items are approved and the level "
                               "before it is reached. The plant level = the lowest pillar level.")
    codes = [p for p, _ in PILLARS]
    G0 = 24
    for k, code in enumerate(codes):
        for j, lv in enumerate(LEVELS):
            r = G0 + 4 * k + j
            shade = WHITE if k % 2 == 0 else "F9FAFB"
            c = lambda extra: ("COUNTIFS(" + T("A") + f',$C${r},' + T("C") + ',"<>",' + T("K") + f',$D${r}' +
                               extra.replace("{S}", T("D")).replace("{A}", T("H")).replace("{O}", T("J") + ',"Overdue"') + ")")
            put(ws, f"C{r}", code, b=True, fill=shade, border=UNDER, h="center")
            put(ws, f"D{r}", lv, b=True, fill=shade, border=UNDER, h="center")
            g = goals.get((code, lv)) or goals.get(lv) or DEFAULT_GOALS.get(lv)
            put(ws, f"E{r}", g, fill=INPUT, border=BOX, wrap=True, sz=9)
            merge(ws, r, 5, 12)
            put(ws, f"M{r}", goals.get((code, lv, "date")), fill=INPUT, border=BOX, h="center", fmt="mm/dd/yyyy")
            merge(ws, r, 13, 14)
            w = dict(fill=shade, border=UNDER, h="center")
            put(ws, f"O{r}", "=" + c(""), **w)
            put(ws, f"P{r}", "=" + c(',{S},"Complete",{A},"Yes"'), **w)
            put(ws, f"Q{r}", "=" + c(',{S},"Complete"') + f"-P{r}", **w)
            put(ws, f"R{r}", "=" + c(',{S},"In progress"'), **w)
            put(ws, f"S{r}", "=" + c(",{O}"), color=RED, **w)
            put(ws, f"T{r}", f"={score(f'O{r}', f'P{r}', f'Q{r}', f'R{r}')}", fmt="0%", b=True, **w)
            put(ws, f"U{r}", f'=IF(AA{r}=1,"{lv} achieved",IF(O{r}=0,"No items",IF(P{r}=O{r},"On track",IF(T{r}>=0.67,"On track",IF(T{r}>=0.34,"Progressing","At risk")))))',
                sz=9, b=True, **w)
            merge(ws, r, 21, 24)
            ws[f"Z{r}"] = f"=IF(AND(O{r}>0,P{r}=O{r}),1,0)"
            ws[f"AA{r}"] = f"=Z{r}" if j == 0 else f"=Z{r}*AA{r - 1}"
            ws.row_dimensions[r].height = 26
        rr = 12 + k
        rows = f"{G0 + 4 * k}:{G0 + 4 * k + 3}"
        rg = lambda col: f"${col}${G0 + 4 * k}:${col}${G0 + 4 * k + 3}"
        ws[f"AB{rr}"] = f"=SUM({rg('AA')})"
        ws[f"AC{rr}"] = f"=MIN(AB{rr}+1,4)"
        ws[f"AD{rr}"] = f"=IF(AB{rr}=4,1,INDEX({rg('T')},AC{rr}))"
        ws[f"AE{rr}"] = f"=IF(AB{rr}=4,4,AB{rr}+MIN(AD{rr},0.99))"
        ws[f"AF{rr}"] = f'=IF(AB{rr}=4,"Platinum achieved",INDEX({rg("U")},AC{rr}))'
        ws[f"AG{rr}"] = f"=INDEX({rg('D')},AC{rr})"
        ws[f"AH{rr}"] = f"=INDEX({rg('O')},AC{rr})"
        ws[f"AI{rr}"] = f"=INDEX({rg('P')},AC{rr})"
        ws[f"AJ{rr}"] = "=" + LEVEL_F(f"AB{rr}")
        # ladder row
        name = PILLARS[k][1]
        put(ws, f"C{rr}", f"{code}" + (f" · {name}" if name else ""), b=True, fill=WHITE, border=UNDER)
        merge(ws, rr, 3, 5)
        put(ws, f"F{rr}", f"=AJ{rr}", sz=9, b=True, fill=WHITE, border=UNDER, h="center")
        merge(ws, rr, 6, 7)
        for j in range(4):
            col = 8 + 2 * j
            src = G0 + 4 * k + j
            put(ws, f"{L(col)}{rr}", f'=IF(O{src}=0,"–",T{src})', fill=WHITE, border=UNDER, h="center", fmt="0%", b=True)
            merge(ws, rr, col, col + 1)
        put(ws, f"P{rr}", f'=IF(AB{rr}=4,"🏆 All levels achieved",AG{rr}&": "&IF(INDEX({rg("E")},AC{rr})="","(type the goal below)",INDEX({rg("E")},AC{rr})))',
            sz=9, fill=WHITE, border=UNDER)
        merge(ws, rr, 16, 24)
        ws.row_dimensions[rr].height = 22
    ws["Z1"] = "=MIN(AB12:AB20)"
    ws["Z2"] = "=MIN(Z1+1,4)"
    ws["Z3"] = '=CHOOSE(Z2,"Bronze","Silver","Gold","Platinum")'
    ws["Z4"] = "=" + LEVEL_F("Z1")
    for c in range(26, 37):
        ws.column_dimensions[L(c)].hidden = True
    # top tiles
    kpi(ws, 5, 3, "Plant level", "=Z4", "lowest level of the 9 pillars", cols=5, color=BRAND)
    kpi(ws, 5, 8, "Working on", '=IF(Z1=4,"Done 🏆",Z3)', '=IF(Z1=4,"Platinum reached",COUNTIF(AB12:AB20,">="&Z2)&" of 9 pillars already there")', cols=5)
    kpi(ws, 5, 13, "Progress", "='My plant'!$Z$6", "='My plant'!$Z$3&\" of \"&'My plant'!$Z$1&\" items approved\"", cols=5, fmt="0%")
    kpi(ws, 5, 18, "Target date", "=IF(INDEX('Plant info'!$D$14:$D$17,Z2)=\"\",\"Not set\",INDEX('Plant info'!$D$14:$D$17,Z2))", "set the 4 level dates in Plant info",
        cols=5, fmt="mmm d, yyyy")
    pct_cf(ws, "M6")
    section(ws, 10, "Level ladder", "% = progress of each level · gold = level reached")
    card(ws, 11, 3, 20, LASTCOL)
    table_head(ws, 11, 3, [("Pillar", 3), ("Level reached", 2), ("Bronze", 2), ("Silver", 2), ("Gold", 2), ("Platinum", 2), ("Next goal", 9)])
    pill_cf(ws, "F12:F20")
    pct_cf(ws, "H12:O20")
    section(ws, 22, "Goals by level", "type each pillar's goal (definition of done) and target date · add the tasks on Action items with the same Level")
    put(ws, "C21", "📝  " + LEVEL_NOTE, sz=9, b=True, color="7A5200", fill=AMBER_S)
    merge(ws, 21, 3, LASTCOL)
    card(ws, 23, 3, G0 + 35, LASTCOL)
    table_head(ws, 23, 3, [("Pillar", 1), ("Level", 1), ("Goal / definition of done", 8), ("Target date", 2), ("Items", 1), ("Approved", 1),
                           ("Awaiting", 1), ("In progress", 1), ("Overdue", 1), ("Progress", 1), ("Status", 4)])
    pill_cf(ws, f"U{G0}:U{G0 + 35}")
    pill_cf(ws, f"D{G0}:D{G0 + 35}")
    pct_cf(ws, f"T{G0}:T{G0 + 35}")
    ws.freeze_panes = "C1"
    return ws


def plant_file(src, dst, info, fill=None, levels=True):
    wb = load_workbook(src)
    last = CI_LAST if levels else bps.LAST
    nc = 11 if levels else 10
    bps.build_tracker(wb["Tracker"], levels=LEVELS if levels else None, last=last, extra=MATURITY if levels else None)
    wb.remove(wb["Dashboard"])
    wb.remove(wb["Gauge Data"])
    t = wb["Tracker"]
    t.title = "Action items"
    t["A1"] = "📋  Action items – GPS levels Bronze → Silver → Gold → Platinum" if levels else "📋  Action items – GPS Bronze level"
    t["A1"].font = F(16, True, INK)
    t["H4"] = APPROVED_HDR
    t["A2"] = ("CI Manager: update Status (dropdown), Owner, Target date and Notes / Evidence. When an item is done set Status = Complete. "
               f"Regional Manager: check the evidence and set '{APPROVED_HDR}' = Yes – only then it counts as complete. "
               + ("Every pillar has empty rows for Bronze, Silver, Gold and Platinum tasks (column K = Level): type the task in column C. "
                  if levels else "New tasks: type them in the empty rows at the end of each pillar. ")
               + "Do not rename sheets or move columns (My plant and Report read them).")
    t["A2"].font = F(9, False, MUTED)
    for c in range(1, nc + 1):
        h = t.cell(row=4, column=c)
        h.fill = fl(NAVY)
        h.font = F(10, True, WHITE)
        h.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    t.row_dimensions[4].height = 30
    t["A3"] = "‹ Back to My plant"
    t["A3"].font = F(10, True, BLUE, u="single")
    link(t["A3"], "My plant")
    if levels:
        t["C3"] = ("📝  Note: " + LEVEL_NOTE)
        t["C3"].font = F(10, True, "7A5200")
        t["C3"].fill = fl(AMBER_S)
        t["C3"].alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        t.merge_cells(f"C3:{L(nc)}3")
        t.row_dimensions[3].height = 34
    for r in range(bps.FIRST, last + 1):
        t[f"I{r}"] = f'=IF(C{r}="","",IF(AND(D{r}="Complete",H{r}="Yes"),1,IF(OR(D{r}="Complete",D{r}="In progress"),0.5,0)))'
        for c in range(1, nc + 1):
            cell = t.cell(row=r, column=c)
            cell.font = Font(name=FONT, size=cell.font.size or 10, bold=cell.font.bold, italic=cell.font.italic, color=cell.font.color)
    if fill:
        fill(t)                                  # demo data: statuses, owners, dates, approvals
    t.sheet_properties.tabColor = BLUE
    nav = LNAV if levels else PNAV
    # gauge helper
    gd = wb.create_sheet("Gauge Data")
    G = Gauges(gd)
    # plant info page
    pi = page(wb, "Plant info", nav, rows=30, who=False, brand="CI Manager · plant scorecard")
    title(pi, "🪪  Plant info", "Plant # must match the Sites page of the Regional Manager scorecard. File name: CI_Manager_Scorecard_<plant#>_<city>.xlsx")
    fields = [("Plant #", "number"), ("Location", "location"), ("Region", "region"), ("Plant manager", "manager"), ("CI Manager", "ci"),
              ("CI Manager email", "ci_email"), ("Regional Manager", "rm"), ("Regional Manager email", "rm_email"), ("Bronze target date", "target")]
    if levels:
        fields += [("Silver target date", "target_silver"), ("Gold target date", "target_gold"), ("Platinum target date", "target_platinum"),
                   ("Division", "division")]
    card(pi, 5, 3, 6 + len(fields), 14)
    pi.column_dimensions["C"].width = 24
    for k, (label, key) in enumerate(fields):
        r = 6 + k
        put(pi, f"C{r}", "  " + label, sz=9, b=True, color=MUTED, fill=WHITE)
        put(pi, f"D{r}", info.get(key) or None, fill=INPUT, border=BOX, b=k == 0, fmt="mm/dd/yyyy" if key.startswith("target") else None)
        merge(pi, r, 4, 12)
        if key == "division":
            dv = DataValidation(type="list", formula1='"' + ",".join(DIVISIONS) + '"', allow_blank=True)
            dv.add(f"D{r}")
            pi.add_data_validation(dv)
            put(pi, f"M{r}", "◂ pick from the list", sz=8, color=MUTED, fill=WHITE)
    wb.defined_names["PlantNumber"] = DefinedName("PlantNumber", attr_text="'Plant info'!$D$6")
    wb.defined_names["TrackerData"] = DefinedName("TrackerData", attr_text=f"'Action items'!$A$4:${L(nc)}${last}")
    T = lambda col: f"'Action items'!${col}${bps.FIRST}:${col}${last}"
    if levels:
        pillar_goals_page(wb, nav, T, {**(info.get("goals") or {}), **MAT_GOALS})   # assessment goals win per pillar
    # my plant
    ws = page(wb, "My plant", nav, rows=60, who=False, brand="CI Manager · plant scorecard")
    P = lambda r: f"'Plant info'!$D${r}"
    put(ws, "A16" if not levels else "A17", f'=IF({P(6)}="","",{P(6)}&" · "&{P(7)})', sz=10, b=True, color="FFFFFF", fill=NAVY2)
    put(ws, "A17" if not levels else "A18", f'=IF({P(8)}="","",{P(8)})', sz=9, color=SIDE_TXT, fill=NAVY2)
    if levels:
        put(ws, "A19", f'=IF({P(18)}="","",{P(18)})', sz=9, color=SIDE_TXT, fill=NAVY2)
    PG = "'Pillar goals'!"
    title(ws, f'="🏭  "&IF({P(6)}="","New plant – fill in Plant info",{P(6)}&" · "&{P(7)})',
          f'={P(8)}&' + (f'IF({P(18)}="","","  ·  "&{P(18)})&' if levels else "") + f'"  ·  Plant manager: "&{P(9)}&"  ·  "&TEXT(TODAY(),"mmmm d, yyyy")'
          + (f'&"  ·  Level: "&{PG}$Z$4' if levels else ""))
    put(ws, "C4", ("Plant level = lowest pillar level · counts below are for the level the plant is working on · " if levels else "")
        + "Complete counts only after Regional Manager approval · Score = (approved + 0.5 × (in progress + awaiting)) ÷ items", sz=9, color=MUTED)
    lvf = (f"," + T("K") + f",{PG}$Z$3") if levels else ""
    cnt = lambda pil, extra: ("COUNTIFS(" + T("A") + "," + pil + "," + T("C") + ',"<>"' + lvf +
                              extra.replace("{S}", T("D")).replace("{A}", T("H")).replace("{O}", T("J") + ',"Overdue"') + ")")
    tgt = f"INDEX('Plant info'!$D$14:$D$17,{PG}$Z$2)" if levels else P(14)
    inf = {"target": tgt, "manager": P(9), "ci": P(10), "ci_email": P(11), "rm": P(12), "rm_email": P(13), "location": P(7)}
    lv = None
    if levels:
        lv = {"plant": f"{PG}$Z$1", "work": f"{PG}$Z$3",
              "pillar": lambda k: tuple(f"{PG}${c}${12 + k}" for c in ("AD", "AF", "AJ", "AH", "AI", "AG"))}
    plant_page_common(ws, G, cnt, inf, "My plant", first_row=6, levels=lv)
    rp = page(wb, "Report", nav, rows=30, who=False, brand="CI Manager · plant scorecard")
    title(rp, "📤  Report to Regional", "Send this one row to your Regional Manager (weekly or monthly). No links between files are needed.")
    card(rp, 5, 3, 9, LASTCOL, fill=BLUE_S)
    put(rp, "C5", "  How", sz=10, b=True, fill=BLUE_S)
    put(rp, "C6", "  1  Select the yellow row C12:S12 and copy (Ctrl+C) – or click 'Email it' to send it.", sz=9, fill=BLUE_S)
    put(rp, "C7", "  2  Regional Manager: in the Regional Scorecard › Sites, click this plant's Plant # cell › Paste Special › Values (Ctrl+Alt+V, V).", sz=9, fill=BLUE_S)
    put(rp, "C8", "  The same row format is used by the Regional and the Global scorecard.", sz=9, fill=BLUE_S)
    if levels:
        put(rp, "C9", "  Items … Overdue = the level the plant is working on. Pillar columns = level reached + progress to the next "
                      "(1.45 = Bronze reached, 45% of Silver · 4.00 = Platinum).", sz=9, fill=BLUE_S)
    for k, h in enumerate(SUMMARY_HEAD):
        put(rp, f"{L(3 + k)}11", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    pil = [f"={PG}$AE${12 + k}" for k in range(9)] if levels else [f"='My plant'!$AF${20 + k}" for k in range(9)]
    vals = ([f"={P(6)}", f"={P(7)}&\"\"", "='My plant'!$Z$1", "='My plant'!$Z$3", "='My plant'!$Z$2-'My plant'!$Z$3", "='My plant'!$Z$4", "='My plant'!$Z$5"]
            + pil + ["=TODAY()"])
    pfmt = "0.00" if levels else "0%"
    for k, v in enumerate(vals):
        put(rp, f"{L(3 + k)}12", v, fill=INPUT, border=BOX, h="center", b=k == 0, fmt=pfmt if 7 <= k <= 15 else ("mm/dd/yyyy" if k == 16 else None))
    rp.row_dimensions[11].height = 28
    rp.column_dimensions["D"].width = 18
    pf = (lambda c: f'TEXT({c},"0.00")') if levels else (lambda c: f'TEXT({c},"0%")')
    head = (f'"Plant "&C12&" · "&D12&IF({P(18)}="",""," ("&{P(18)}&")")&" – level "&{PG}$Z$4&", working on "&{PG}$Z$3&": "' if levels else '"Plant "&C12&" · "&D12&": "')
    body = (head + '&E12&" items, "&F12&" approved, "&G12&" awaiting approval, "&H12&" in progress, "&I12&" overdue. Pillars'
            + "".join(f' {code} "&{pf(L(10 + k) + "12")}&"' for k, (code, _) in enumerate(PILLARS)) + '"')
    if levels:
        put(rp, "C16", f'="Level reached: "&{PG}$Z$4&"   ·   working on: "&IF({PG}$Z$1=4,"done",{PG}$Z$3)', sz=11, b=True, color=BRAND)
        put(rp, "C17", f'="Division: "&IF({P(18)}="","not set – pick it in Plant info",{P(18)})&"   (Regional Manager: set it once on Sites › Division)"', sz=10, color=MUTED)
    put(rp, "C14", f'=HYPERLINK("mailto:"&{P(13)}&"?subject="&_xlfn.ENCODEURL("GPS Scorecard "&C12)&"&body="&_xlfn.ENCODEURL({body}),"✉  Email it to your Regional Manager")',
        sz=11, b=True, color="FFFFFF", fill=NAVY)
    merge(rp, 14, 3, 8)
    rp.row_dimensions[14].height = 28
    gd.sheet_state = "hidden"
    wb.move_sheet("My plant", offset=-wb.index(wb["My plant"]))
    wb.move_sheet("Action items", offset=1 - wb.index(wb["Action items"]))
    if levels:
        wb.move_sheet("Pillar goals", offset=2 - wb.index(wb["Pillar goals"]))
    wb.active = 0
    for w in wb.worksheets:
        w.sheet_view.tabSelected = w.title == "My plant"
    wb.properties.title = "Plant Scorecard"
    wb.calculation.fullCalcOnLoad = True
    wb.save(dst)
    hide_chart_titles(dst)


def hide_chart_titles(path):
    tmp = tempfile.mktemp(suffix=".xlsx")
    with zipfile.ZipFile(path) as zi, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zo:
        for n in zi.namelist():
            data = zi.read(n)
            if n.startswith("xl/charts/chart"):
                s = data.decode()
                s = s.replace('<c:autoTitleDeleted val="0"/>', '<c:autoTitleDeleted val="1"/>')
                if "autoTitleDeleted" not in s:
                    s = s.replace("<c:chart>", '<c:chart><c:autoTitleDeleted val="1"/>', 1)
                data = s.encode()
            zo.writestr(n, data)
    shutil.move(tmp, path)


# ================================================================== hidden helpers
def lists_sheet(wb):
    """Who am I, my regions / plants, effective selections (named cells used everywhere)."""
    ws = wb.create_sheet("Lists")
    ws["A1"], ws["B1"], ws["C1"] = "Users", "My regions", "My plants"
    for k in range(NU + NR + NS):
        ws[f"A{k + 2}"] = f'=IFERROR(INDEX(\'Users & logins\'!$C${U0}:$C${U1},MATCH({k + 1},\'Users & logins\'!$M${U0}:$M${U1},0)),"")'
    for k in range(NR):
        ws[f"B{k + 2}"] = f'=IFERROR(INDEX(\'Continents & regions\'!$D${R0}:$D${R1},MATCH({k + 1},\'Continents & regions\'!$R${R0}:$R${R1},0)),"")'
    for k in range(NS):
        ws[f"C{k + 2}"] = f'=IFERROR(INDEX(Sites!$C${S0}:$C${S1},MATCH({k + 1},Sites!$AA${S0}:$AA${S1},0)),"")'
    U = lambda col: f"'Users & logins'!${col}${U0}:${col}${U1}"
    items = [("MeName", "=IF('Sign in'!$E$12=\"\",\"\",'Sign in'!$E$12)"),
             ("MeRow", f'=IFERROR(MATCH(MeName,{U("C")},0),0)'),
             ("MeRole", f'=IF(MeRow=0,"",INDEX({U("E")},MeRow)&"")'),
             ("MePlant", f'=IF(MeRow=0,"",INDEX({U("H")},MeRow))'),
             ("MeRegionsText", f'=IF(MeRow=0,"",INDEX({U("G")},MeRow)&"")'),
             ("MePlantRegion", f'=IFERROR(INDEX(Sites!$E${S0}:$E${S1},MATCH(MePlant,Sites!$C${S0}:$C${S1},0))&"","")'),
             ("IsAll", '=OR(MeRole="",MeRole="Global CI Director")'),
             ("MeScope", '=IF(MeRole="","Full view",IF(IsAll,"All regions",IF(MeRole="Regional Manager",'
                         f'"Regions: "&Lists!$B$2&IF(Lists!$B$3<>"",", "&Lists!$B$3,"")&IF(Lists!$B$4<>"",", …",""),"Plant "&MePlant&" · "&MePlantRegion)))'),
             ("RegionSel", f'=IF(AND(Region!$C$6<>"",COUNTIF(Lists!$B$2:$B${NR + 1},Region!$C$6)>0),Region!$C$6,Lists!$B$2&"")'),
             ("PlantSel", f'=IF(AND(\'Plant scorecard\'!$C$6<>"",COUNTIF(Lists!$C$2:$C${NS + 1},\'Plant scorecard\'!$C$6)>0),\'Plant scorecard\'!$C$6,Lists!$C$2)'),
             ("ContSel", "=IF(Continents!$C$6<>\"\",Continents!$C$6,'Continents & regions'!$U$6&\"\")"),
             ("DivSel", "=IF(OR('Global overview'!$C$6=\"\",'Global overview'!$C$6=\"All divisions\"),\"All\",'Global overview'!$C$6&\"\")"),
             ("WebFolder", '=IF(Connect!$E$8="","",Connect!$E$8&"")')]
    for k, (name, f_) in enumerate(items):
        ws[f"E{k + 2}"] = name
        ws[f"F{k + 2}"] = f_
        wb.defined_names[name] = DefinedName(name, attr_text=f"Lists!$F${k + 2}")
    ws["G2"], ws["H2"] = "Awaiting my approval", f"=MAX(Calc!$C$2:$C${DR + 1})"
    ws["J1"], ws["J2"] = "Divisions (with All)", "All divisions"
    for k in range(NL):
        ws[f"J{k + 3}"] = f"=IF('Continents & regions'!$W${6 + k}=\"\",\"\",'Continents & regions'!$W${6 + k})"
    ws.sheet_state = "hidden"


def calc_sheet(wb):
    """One row per Data row: my-scope flag, running counts for the Approvals and Plant scorecard lists."""
    ws = wb.create_sheet("Calc")
    ws["A1"], ws["B1"], ws["C1"], ws["D1"] = "In my scope", "Awaiting", 0, 0
    for i in range(DR):
        r = i + 2
        ws[f"A{r}"] = f'=IF(Data!A{r}="",0,IFERROR(INDEX(Sites!$W${S0}:$W${S1},MATCH(Data!A{r},Sites!$C${S0}:$C${S1},0)),0))'
        ws[f"B{r}"] = f'=IF(AND(A{r}=1,Data!E{r}="Complete",Data!H{r}<>"Yes"),1,0)'
        ws[f"C{r}"] = f"=C{r - 1}+B{r}"
        ws[f"D{r}"] = f'=D{r - 1}+IF(AND(Data!A{r}<>"",Data!A{r}=PlantSel),1,0)'
    ws.sheet_state = "hidden"


# ------------------------------------------------------------------ Power Query
def m_query(folder_expr, site_expr):
    return [
        "let",
        "    // GPS Scorecard: combine every Plant_Scorecard_*.xlsx file in the plant files folder",
        f"    FolderSetting = {folder_expr},",
        f"    SiteSetting = {site_expr},",
        "    AllFiles = if SiteSetting <> \"\"",
        "        then Table.SelectRows(SharePoint.Files(SiteSetting, [ApiVersion = 15]),",
        "                 each Text.Contains([Folder Path], \"/\" & FolderSetting & \"/\"))",
        "        else Folder.Files(FolderSetting),",
        "    PlantFiles = Table.SelectRows(AllFiles, each Text.StartsWith([Name], \"Plant_Scorecard_\")",
        "                 and Text.Lower([Extension]) = \".xlsx\"),",
        "    ReadFile = (content as binary) as table =>",
        "        let",
        "            Book = Excel.Workbook(content, null, true),",
        "            PlantNo = Book{[Item = \"PlantNumber\", Kind = \"DefinedName\"]}[Data]{0}[Column1],",
        "            Body = Table.Skip(Book{[Item = \"TrackerData\", Kind = \"DefinedName\"]}[Data], 1),",
        "            Picked = Table.SelectColumns(Body, {\"Column1\", \"Column2\", \"Column3\", \"Column4\", \"Column5\", \"Column6\", \"Column7\", \"Column8\"}),",
        "            Named = Table.RenameColumns(Picked, {{\"Column1\", \"Pillar\"}, {\"Column2\", \"Item #\"}, {\"Column3\", \"Action item\"},",
        "                {\"Column4\", \"Status\"}, {\"Column5\", \"Owner\"}, {\"Column6\", \"Target date\"}, {\"Column7\", \"Notes\"}, {\"Column8\", \"RM approved\"}})",
        "        in",
        "            Table.AddColumn(Named, \"Plant #\", each PlantNo),",
        "    Read = Table.AddColumn(PlantFiles, \"Items\", each try ReadFile([Content]) otherwise null),",
        "    Ok = Table.SelectRows(Table.SelectColumns(Read, {\"Name\", \"Items\"}), each [Items] <> null),",
        "    Expanded = Table.ExpandTableColumn(Ok, \"Items\",",
        "        {\"Plant #\", \"Pillar\", \"Item #\", \"Action item\", \"Status\", \"Owner\", \"Target date\", \"RM approved\", \"Notes\"}),",
        "    Filled = Table.SelectRows(Expanded, each [#\"Plant #\"] <> null and [Action item] <> null",
        "                 and Text.Trim(Text.From([Action item])) <> \"\"),",
        "    Renamed = Table.RenameColumns(Filled, {{\"Name\", \"Source file\"}}),",
        "    Result = Table.ReorderColumns(Renamed, {\"Plant #\", \"Pillar\", \"Item #\", \"Action item\", \"Status\", \"Owner\",",
        "        \"Target date\", \"RM approved\", \"Notes\", \"Source file\"})",
        "in",
        "    Result",
    ]


def slug(text):
    import unicodedata
    plain = unicodedata.normalize("NFKD", text.split(",")[0]).encode("ascii", "ignore").decode()   # Montréal -> Montreal
    return re.sub(r"[^A-Za-z0-9]+", "_", plain.replace("&", "and")).strip("_")


# ================================================================== build
def build_app(dst, plants):
    wb = Workbook()
    wb.remove(wb.active)
    gd = Workbook().active  # placeholder replaced below
    sign_in(wb)
    gws = wb.create_sheet("Gauge Data")
    G = Gauges(gws)
    global_overview(wb, G)
    continents_page(wb, G)
    region_page(wb, G)
    plant_scorecard_page(wb, G)
    approvals_page(wb)
    sites_sheet(wb, plants)
    regions_sheet(wb)
    users_sheet(wb)
    settings_sheet(wb)
    present_page(wb, G)
    connect_sheet(wb)
    data_sheet(wb)
    lists_sheet(wb)
    calc_sheet(wb)
    wb.move_sheet("Gauge Data", offset=len(wb.sheetnames) - 1 - wb.index(gws))
    gws.sheet_state = "hidden"
    tabs = {"Sign in": NAVY, "Global overview": BLUE, "Continents": BLUE, "Region": BLUE, "Plant scorecard": BLUE, "Approvals": GREEN,
            "Present": BRAND, "Connect": MUTED}
    for w in wb.worksheets:
        w.sheet_properties.tabColor = tabs.get(w.title, "98A2B3")
    wb.active = 0
    wb.properties.title = "GPS Scorecard"
    wb.calculation.fullCalcOnLoad = True
    wb.save(dst)
    hide_chart_titles(dst)


def main(src, out):
    root = os.path.join(out, "GPS Scorecard")
    os.makedirs(os.path.join(root, "Plant Scorecards"), exist_ok=True)
    region = REGIONS[0][1]
    plants = []
    for _sid, num, name, _country, mgr, *_ in NA_SITES:
        n = int(num) if str(num).isdigit() else num
        plants.append((n, name, region, mgr, None, None, None, "Yes"))
        plant_file(src, os.path.join(root, "Plant Scorecards", f"Plant_Scorecard_{num}_{slug(name)}.xlsx"),
                   {"number": n, "location": name, "region": region, "manager": mgr}, levels=False)
    plant_file(src, os.path.join(root, "TEMPLATE_Plant_Scorecard.xlsx"), {}, levels=False)
    build_app(os.path.join(root, "GPS_Scorecard.xlsx"), plants)
    with open(os.path.join(root, "GPS_PowerQuery.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(m_query('"PASTE THE SYNCED FOLDER PATH (or the folder name when using a SharePoint site)"',
                                  '"" /* or "https://yourcompany.sharepoint.com/sites/YourSite" */')) + "\n")
    print(f"wrote {root}: {len(plants)} plant files + template + GPS_Scorecard.xlsx + query")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
