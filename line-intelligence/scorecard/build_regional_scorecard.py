"""REGIONAL SCORECARD — GPS Bronze Level readiness across plants (same design and logic as the Plant Scorecard).

    python3 -I build_regional_scorecard.py <GPS_Bronze_Level_Tracker.xlsx> <Regional_Scorecard.xlsx>

Sheets
  Regional Scorecard  overall region score + gauge, one overall gauge per plant, table by plant (for the regional manager)
  Plant Dashboard     the Plant Scorecard dashboard for the plant picked in the selector (9 pillar gauges)
  Tracker             one tracker: a ready block (32 Bronze items + 5 spare rows per pillar) for each of the 15 plant slots
  Plants              setup: region name + up to 15 plants (plant #, location, plant manager, active)
  Gauge Data          hidden helper for the gauges
Scoring = Plant Scorecard: (Complete + 0.5 × In progress) ÷ items; Lead approved counts Complete items signed off.
"""
import sys
import zipfile
import shutil
import tempfile

from openpyxl import Workbook, load_workbook
from openpyxl.chart import DoughnutChart, Reference, Series
from openpyxl.chart.marker import DataPoint
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.drawing.line import LineProperties
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

# ------------------------------------------------------------------ content
PLANTS = [(1100, "San Antonio, TX", "Honorio Zabala"), (1200, "Duncanville, TX", "Moe Abendeh"),
          (1400, "Prosperity, SC", "Ian Cartmill"), (1600, "Denton, TX", "Kathryn Joseph"),
          (2800, "Carlstadt, NJ", "Max Yantes"), (2900, "Dallas, TX", "John Walker"),
          (3100, "SLC, UT", "Colt Goodfellow")]
PILLARS = [("AM", "Autonomous Maintenance"), ("PM", "Planned Maintenance"), ("FSQ", "Food Safety & Quality"),
           ("EHS", "Environment, Health & Safety"), ("LEAD", "Leadership"), ("E&T", "Education & Training"),
           ("VO", "Value Optimization"), ("IM", ""), ("SC", "Supply Chain")]
CODES = [p for p, _ in PILLARS]
SPARE, PLANT_ROWS = 5, 40                     # spare tracker rows per pillar per plant; plant slots on Plants (all regions)
SLOTS = 15                                    # plants shown per region on the Regional Scorecard
REGION_ROWS = 10                              # region names on the Plants tab
DEFAULT_REGION = "Region 1"
T0, TLAST = 5, 3200                           # tracker data rows
PG0, PG_STEP = 11, 13                         # plant gauge grid on the Regional Scorecard
P0 = 5                                        # Plants first data row
PLAST = P0 + PLANT_ROWS - 1

# ------------------------------------------------------------------ style (same palette as the Plant Scorecard)
BROWN, INK, MUTED, LINE, INPUT, TOTAL = "FFA8662F", "FF1D1A17", "FF6B635B", "FFD9D3CB", "FFFFFBEA", "FFF4E6D8"
thin = Side(style="thin", color=LINE)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
GROUP = Border(left=thin, right=thin, top=Side(style="medium", color=BROWN), bottom=thin)
PLANT_TOP = Border(left=thin, right=thin, top=Side(style="thick", color=INK), bottom=thin)


def F(sz=10, b=False, color=None, i=False):
    return Font(name="Arial", size=sz, bold=b, color=color, italic=i)


def fill(c):
    return PatternFill("solid", fgColor=c, bgColor=c)


def header(ws, row, col, labels, merge=None):
    """labels: list of (text, span)."""
    c = col
    for text, span in labels:
        cell = ws.cell(row=row, column=c, value=text)
        for k in range(span):
            x = ws.cell(row=row, column=c + k)
            x.font, x.fill, x.border = F(10, True, "FFFFFFFF"), fill(BROWN), BOX
            x.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        if span > 1:
            ws.merge_cells(start_row=row, start_column=c, end_row=row, end_column=c + span - 1)
        c += span
    ws.row_dimensions[row].height = 30


def put(ws, ref, value, fmt=None, bold=False, align="center", total=False, color=None):
    c = ws[ref]
    c.value = value
    c.font = F(10, bold or total, color)
    c.border = BOX
    c.alignment = Alignment(horizontal=align, vertical="center")
    if total:
        c.fill = fill(TOTAL)
    if fmt:
        c.number_format = fmt
    return c


def status_cf(ws, rng):
    for text, f_, c in (("Bronze achieved", TOTAL, BROWN), ("At risk", "FFF8E3DF", "FFC2412D"),
                        ("Progressing", "FFFBF0D9", "FFC98A12"), ("On track", "FFE3F2E8", "FF2F8A4F")):
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{text}"'], fill=fill(f_), font=Font(color=c, bold=True)))


def status_formula(items, comp, score):
    return (f'=IF({items}=0,"No items",IF({comp}={items},"Bronze achieved",IF({score}>=0.67,"On track",'
            f'IF({score}>=0.34,"Progressing","At risk"))))')


def gauge(ws, gd, row, anchor, big=False):
    ch = DoughnutChart(holeSize=55, firstSliceAng=270)
    s = Series(Reference(gd, min_col=2, max_col=4, min_row=row, max_row=row))
    for idx, color in ((0, "A8662F"), (1, "E8E3DC"), (2, None)):
        dp = DataPoint(idx=idx)
        dp.graphicalProperties = GraphicalProperties(solidFill=color) if color else GraphicalProperties(noFill=True)
        dp.graphicalProperties.line = LineProperties(noFill=True)
        s.dPt.append(dp)
    ch.series.append(s)
    ch.legend = None
    ch.varyColors = True
    ch.graphical_properties = GraphicalProperties(noFill=True)
    ch.graphical_properties.line = LineProperties(noFill=True)
    ch.width, ch.height = (8.4, 4.6) if big else (6.6, 4.6)
    ws.add_chart(ch, anchor)


def gauge_labels(ws, col, row, score_ref, items_ref, comp_ref, ip_ref):
    """Big % + 'x of y complete' + in-progress lines under a small gauge (as on the Plant Scorecard)."""
    from openpyxl.utils import get_column_letter as L
    a, b = L(col), L(col + 2)
    for k, (val, font, fmt) in enumerate(((f"={score_ref}", F(18, True, BROWN), "0%"),
                                          (f'={comp_ref}&" of "&{items_ref}&" complete"', F(9, False, INK), None),
                                          (f'=IF({ip_ref}>0,{ip_ref}&" in progress","")', F(9, False, MUTED), None))):
        ws.merge_cells(f"{a}{row + k}:{b}{row + k}")
        c = ws[f"{a}{row + k}"]
        c.value, c.font = val, font
        c.alignment = Alignment(horizontal="center")
        if fmt:
            c.number_format = fmt
    ws.row_dimensions[row].height = 26.1


# ------------------------------------------------------------------ sheets
def read_items(src):
    t = load_workbook(src)["Tracker"]
    items = {p: [] for p in CODES}
    for r in range(5, 201):
        p, num, text, status = (t.cell(row=r, column=c).value for c in range(1, 5))
        if text and p in items:
            items[p].append((num, text, status or "Not started"))
    return items


def build_plants(wb):
    ws = wb["Plants"]
    ws.sheet_view.showGridLines = False
    ws["A1"] = "Plants & regions — setup"
    ws["A1"].font = F(16, True, INK)
    ws["A2"] = ("Add a region: type its name in the Regions list (right). Add a plant: fill an empty row – Region, Plant #, Location, "
                "Plant manager. Each region shows up to 15 plants; every plant gets its own gauge on the Regional Scorecard and a "
                "ready-made block of the 32 Bronze items on the Tracker. Active = No takes a plant out of every total.")
    ws["A2"].font = F(10, False, MUTED)
    ws.merge_cells("A2:F2")
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[2].height = 44
    header(ws, 4, 1, [("Region", 1), ("Plant #", 1), ("Location", 1), ("Plant manager", 1), ("Active", 1), ("Label", 1), ("# in region", 1)])
    sel = "'Regional Scorecard'!$D$3"
    for k in range(PLANT_ROWS):
        r = P0 + k
        if k < len(PLANTS):
            num, loc, mgr = PLANTS[k]
            ws[f"A{r}"], ws[f"B{r}"], ws[f"C{r}"], ws[f"D{r}"], ws[f"E{r}"] = DEFAULT_REGION, num, loc, mgr, "Yes"
        ws[f"F{r}"] = f'=IF(B{r}="","",B{r}&" · "&C{r})'
        # running number of this plant inside the region selected on the Regional Scorecard (drives the gauges)
        ws[f"G{r}"] = (f'=IF(AND(B{r}<>"",E{r}<>"No",A{r}={sel}),COUNTIFS($A${P0}:A{r},{sel},$B${P0}:B{r},"<>",$E${P0}:E{r},"<>No"),"")')
        for col in "ABCDEFG":
            c = ws[f"{col}{r}"]
            c.border, c.font = BOX, F(10, col == "B", "FF9A928A" if col == "G" else None)
            c.fill = fill(INPUT) if col in "ABCDE" else PatternFill(fill_type=None)
            c.alignment = Alignment(horizontal="center" if col in "BEG" else "left", vertical="center")
    for col, w in zip("ABCDEFGHIJK", (18, 10, 20, 20, 8, 26, 10, 3, 24, 10, 10)):
        ws.column_dimensions[col].width = w
    # regions list
    header(ws, 4, 9, [("Regions (add names here)", 1), ("Plants", 1), ("Score", 1)])
    for k in range(REGION_ROWS):
        r = P0 + k
        if k == 0:
            ws[f"I{r}"] = DEFAULT_REGION
        ws[f"J{r}"] = f'=IF(I{r}="","",COUNTIFS($A${P0}:$A${PLAST},I{r},$B${P0}:$B${PLAST},"<>",$E${P0}:$E${PLAST},"<>No"))'
        ws[f"K{r}"] = f'=IF(OR(I{r}="",N(J{r})=0),"",SUMPRODUCT(($A${P0}:$A${PLAST}=I{r})*($E${P0}:$E${PLAST}<>"No")*($B${P0}:$B${PLAST}<>""),$H${P0}:$H${PLAST})/SUMPRODUCT(($A${P0}:$A${PLAST}=I{r})*($E${P0}:$E${PLAST}<>"No")*($B${P0}:$B${PLAST}<>""),$L${P0}:$L${PLAST}))'
        for col in "IJK":
            c = ws[f"{col}{r}"]
            c.border, c.font = BOX, F(10, col == "I")
            c.fill = fill(INPUT) if col == "I" else PatternFill(fill_type=None)
            c.alignment = Alignment(horizontal="left" if col == "I" else "center", vertical="center")
        ws[f"K{r}"].number_format = "0%"
        ws.conditional_formatting.add(f"J{r}", CellIsRule(operator="greaterThan", formula=[str(SLOTS)], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", bold=True)))
    ws[f"I{P0 + REGION_ROWS}"] = f"Pink = more than {SLOTS} active plants (only the first {SLOTS} get gauges)"
    ws[f"I{P0 + REGION_ROWS}"].font = F(8, False, MUTED, True)
    # hidden helpers: earned points and items per plant (for the region score in the list)
    T = lambda c: f"Tracker!${c}${T0}:${c}${TLAST}"
    for k in range(PLANT_ROWS):
        r = P0 + k
        ws[f"H{r}"] = f'=IF(B{r}="",0,COUNTIFS({T("A")},B{r},{T("D")},"<>",{T("E")},"Complete")+0.5*COUNTIFS({T("A")},B{r},{T("D")},"<>",{T("E")},"In progress"))'
        ws[f"L{r}"] = f'=IF(B{r}="",0,COUNTIFS({T("A")},B{r},{T("D")},"<>"))'
    ws.column_dimensions["H"].hidden = True
    ws.column_dimensions["L"].hidden = True
    dv = DataValidation(type="list", formula1=f"=$I${P0}:$I${P0 + REGION_ROWS - 1}", allow_blank=True)
    dv.add(f"A{P0}:A{PLAST}")
    ws.add_data_validation(dv)
    dv = DataValidation(type="list", formula1='"Yes,No"', allow_blank=True)
    dv.add(f"E{P0}:E{PLAST}")
    ws.add_data_validation(dv)
    ws.conditional_formatting.add(f"B{P0}:B{PLAST}", FormulaRule(formula=[f'AND(B{P0}<>"",COUNTIF($B${P0}:$B${PLAST},B{P0})>1)'], fill=fill("FFF8E3DF")))
    ws.conditional_formatting.add(f"A{P0}:A{PLAST}", FormulaRule(formula=[f'AND(B{P0}<>"",A{P0}="")'], fill=fill("FFF8E3DF")))
    ws.freeze_panes = "A5"


def build_tracker(wb, items):
    ws = wb["Tracker"]
    ws.sheet_view.showGridLines = False
    ws["A1"] = "Regional Scorecard – GPS Bronze Level Action Item Tracker (all plants)"
    ws["A1"].font = F(16, True, INK)
    ws["A2"] = ("How to use: filter column A to your plant. Edit only the shaded columns – Status, Owner, Target date, Notes / Evidence "
                "and Lead approved (Yes / No, set by the pillar lead / owner). Each pillar of each plant has empty rows for new tasks – "
                "type the action item in column D and it is counted. Each Plants-tab row has its own block here: Plant # fills in by itself "
                "(grey blocks = empty plant slots). Below the blocks, enter Plant # and Pillar first.")
    ws["A2"].font = F(10, False, MUTED)
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.merge_cells("A2:K2")
    ws.row_dimensions[2].height = 44
    heads = ["Plant #", "Pillar", "Item #", "Action item required", "Status", "Owner", "Target date", "Notes / Evidence",
             "Lead approved", "Score", "Overdue"]
    header(ws, 4, 1, [(h, 1) for h in heads])
    rows = []
    for pi in range(PLANT_ROWS):
        num = f'=IF(Plants!$B${P0 + pi}="","",Plants!$B${P0 + pi})'
        for gi, code in enumerate(CODES):
            recs = items[code]
            for k, (item_no, text, status) in enumerate(recs):
                rows.append((num, code, item_no, text, status, "plant" if gi == 0 and k == 0 else ("group" if k == 0 else ""), None))
            for s in range(SPARE):
                rows.append((num, code, None, None, None, "group" if not recs and s == 0 else "", len(recs) + s + 1))
    assert T0 + len(rows) - 1 < TLAST
    for k in range(TLAST - T0 + 1):
        r = T0 + k
        num, code, item_no, text, status, top, spare = rows[k] if k < len(rows) else (None,) * 5 + ("", None)
        ws[f"A{r}"], ws[f"B{r}"], ws[f"D{r}"], ws[f"E{r}"] = num, code, text, status
        ws[f"C{r}"] = f'=IF(D{r}="","","{code}-{spare}")' if spare else item_no
        ws[f"J{r}"] = f'=IF(D{r}="","",IF(E{r}="Complete",1,IF(E{r}="In progress",0.5,0)))'
        ws[f"K{r}"] = f'=IF(AND(G{r}<>"",G{r}<TODAY(),E{r}<>"Complete"),"Overdue","")'
        border = PLANT_TOP if top == "plant" else GROUP if top == "group" else BOX
        for ci, col in enumerate("ABCDEFGHIJK"):
            c = ws[f"{col}{r}"]
            c.border = border
            c.font = F(10, col in "AB" and k < len(rows), "FF9A928A" if (col == "C" and spare) else None, col == "C" and bool(spare))
            c.fill = fill(INPUT) if col in "EFGHI" else PatternFill(fill_type=None)
            c.alignment = Alignment(horizontal="left" if col in "DFH" else "center", vertical="top", wrap_text=col in "DH")
        ws[f"G{r}"].number_format = "mm/dd/yyyy"
        ws[f"J{r}"].number_format = "0%"
    rng = lambda col: f"{col}{T0}:{col}{TLAST}"
    free0 = T0 + len(rows)                      # first row after the plant blocks
    for col, f1, area in (("A", f"=Plants!$B${P0}:$B${PLAST}", f"A{free0}:A{TLAST}"), ("B", '"' + ",".join(CODES) + '"', f"B{free0}:B{TLAST}"),
                          ("E", '"Not started,In progress,Complete"', rng("E")), ("I", '"Yes,No"', rng("I"))):
        dv = DataValidation(type="list", formula1=f1, allow_blank=True)
        dv.add(area)
        ws.add_data_validation(dv)
    dv = DataValidation(type="date", operator="greaterThan", formula1="36526", allow_blank=True)
    dv.add(rng("G"))
    ws.add_data_validation(dv)
    cf = ws.conditional_formatting
    cf.add(f"A{T0}:K{free0 - 1}", FormulaRule(formula=[f'$A{T0}=""'], font=Font(color="FFC8C2BA"), stopIfTrue=True))
    cf.add(rng("E"), CellIsRule(operator="equal", formula=['"Complete"'], fill=fill("FFE3F2E8"), font=Font(color="FF2F8A4F", bold=True)))
    cf.add(rng("E"), CellIsRule(operator="equal", formula=['"In progress"'], fill=fill("FFFBF0D9"), font=Font(color="FFC98A12", bold=True)))
    cf.add(rng("E"), CellIsRule(operator="equal", formula=['"Not started"'], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", bold=True)))
    cf.add(rng("E"), FormulaRule(formula=[f'AND($D{T0}<>"",$E{T0}="")'], fill=fill("FFF8E3DF")))
    cf.add(rng("G"), FormulaRule(formula=[f'$K{T0}="Overdue"'], font=Font(color="FFC2412D", bold=True)))
    cf.add(rng("K"), CellIsRule(operator="equal", formula=['"Overdue"'], font=Font(color="FFC2412D", bold=True)))
    cf.add(rng("I"), FormulaRule(formula=[f'AND($I{T0}="Yes",$E{T0}<>"Complete")'], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", bold=True, italic=True)))
    cf.add(rng("I"), CellIsRule(operator="equal", formula=['"Yes"'], fill=fill("FFE3F2E8"), font=Font(color="FF2F8A4F", bold=True)))
    cf.add(rng("I"), FormulaRule(formula=[f'AND($E{T0}="Complete",$I{T0}<>"Yes")'], fill=fill("FFFBF0D9"), font=Font(color="FFC98A12", bold=True)))
    cf.add(rng("I"), CellIsRule(operator="equal", formula=['"No"'], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", bold=True)))
    cf.add(f"A{free0}:A{TLAST}", FormulaRule(formula=[f'AND($D{free0}<>"",$A{free0}="")'], fill=fill("FFF8E3DF")))
    cf.add(f"B{free0}:B{TLAST}", FormulaRule(formula=[f'AND($D{free0}<>"",$B{free0}="")'], fill=fill("FFF8E3DF")))
    for col, w in zip("ABCDEFGHIJK", (9, 8, 9, 55, 14, 16, 12, 34, 13, 8, 10)):
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "E5"
    ws.auto_filter.ref = f"A4:K{TLAST}"
    ws.print_title_rows = "4:4"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    return len(rows)


TR = lambda col: f"Tracker!${col}${T0}:${col}${TLAST}"


def counts(plant, pillar=None):
    """COUNTIFS pieces for a plant (cell ref) and optional pillar (cell ref)."""
    base = f'{TR("A")},{plant},{TR("D")},"<>"' + (f',{TR("B")},{pillar}' if pillar else "")
    return {"items": f"COUNTIFS({base})", "comp": f'COUNTIFS({base},{TR("E")},"Complete")',
            "ip": f'COUNTIFS({base},{TR("E")},"In progress")', "over": f'COUNTIFS({base},{TR("K")},"Overdue")',
            "appr": f'COUNTIFS({base},{TR("E")},"Complete",{TR("I")},"Yes")'}


def build_regional(wb, gd):
    """Regional manager view: overall region score + one overall gauge per plant + table by plant."""
    from openpyxl.utils import get_column_letter as L
    ws = wb["Regional Scorecard"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 2
    for col in "BCDEFGHIJKLMNOPQRSTUV":
        ws.column_dimensions[col].width = 10.5
    ws.column_dimensions["N"].width = 18
    ws["B1"] = '="Regional Scorecard – "&$D$3&" · GPS Bronze Level Readiness"'
    ws["B1"].font = F(20, True, INK)
    ws.row_dimensions[1].height = 25.5
    ws["B2"] = '="Overall result per plant · updated automatically from the Tracker sheet · as of "&TEXT(TODAY(),"mmm d, yyyy")'
    ws["B2"].font = F(10, False, MUTED)
    ws["B3"] = "Select region ▸"
    ws["B3"].font = F(11, True, BROWN)
    sel = ws["D3"]
    sel.value = DEFAULT_REGION
    med = Side("medium", color=BROWN)
    sel.font, sel.fill, sel.border = F(13, True, INK), fill(INPUT), Border(left=med, right=med, top=med, bottom=med)
    sel.alignment = Alignment(horizontal="center", vertical="center")
    ws.merge_cells("D3:F3")
    ws.row_dimensions[3].height = 22
    dv = DataValidation(type="list", formula1=f"=Plants!$I${P0}:$I${P0 + REGION_ROWS - 1}", allow_blank=False)
    dv.promptTitle, dv.prompt, dv.showInputMessage = "Region", "Pick a region - the score, gauges and table switch to its plants.", True
    dv.add("D3")
    ws.add_data_validation(dv)
    ws["H3"] = ("Score = (Complete + 0.5 × In progress) ÷ items · At risk <34% · Progressing 34–66% · On track ≥67% · "
                "Bronze achieved = all items complete")
    ws["H3"].font = F(9, False, MUTED)
    # ---------------- table by plant (built first: the region score sums it)
    p_hdr = PG0 + 3 * PG_STEP + 2
    ws[f"B{p_hdr - 1}"] = "By plant"
    ws[f"B{p_hdr - 1}"].font = F(14, True, INK)
    header(ws, p_hdr, 2, [("Plant #", 1), ("Location", 2), ("Plant manager", 2), ("Items", 1), ("Complete", 1), ("In progress", 1),
                          ("Not started", 1), ("Overdue", 1), ("Lead approved", 1), ("Score", 1), ("Status", 1)])
    pf = p_hdr + 1
    for k in range(SLOTS):
        r = pf + k
        idx = f"MATCH({k + 1},Plants!$G${P0}:$G${PLAST},0)"
        c = counts(f"$B{r}")
        put(ws, f"B{r}", f'=IFERROR(INDEX(Plants!$B${P0}:$B${PLAST},{idx}),"")', bold=True)
        put(ws, f"C{r}", f'=IF($B{r}="","",INDEX(Plants!$C${P0}:$C${PLAST},{idx})&"")', align="left")
        put(ws, f"E{r}", f'=IF($B{r}="","",INDEX(Plants!$D${P0}:$D${PLAST},{idx})&"")', align="left")
        for col in "DF":
            ws[f"{col}{r}"].border = BOX
        ws.merge_cells(f"C{r}:D{r}")
        ws.merge_cells(f"E{r}:F{r}")
        put(ws, f"G{r}", f'=IF($B{r}="","",{c["items"]})')
        put(ws, f"H{r}", f'=IF($B{r}="","",{c["comp"]})')
        put(ws, f"I{r}", f'=IF($B{r}="","",{c["ip"]})')
        put(ws, f"J{r}", f'=IF($B{r}="","",G{r}-H{r}-I{r})')
        put(ws, f"K{r}", f'=IF($B{r}="","",{c["over"]})')
        put(ws, f"L{r}", f'=IF($B{r}="","",{c["appr"]})')
        put(ws, f"M{r}", f'=IF($B{r}="","",IF(G{r}=0,0,(H{r}+0.5*I{r})/G{r}))', fmt="0%")
        put(ws, f"N{r}", f'=IF($B{r}="","",' + status_formula(f"G{r}", f"H{r}", f"M{r}")[1:] + ")")
    pl = pf + SLOTS - 1
    tr = pl + 1
    put(ws, f"B{tr}", "REGION", total=True)
    for col in "CDEF":
        put(ws, f"{col}{tr}", None, total=True)
    ws[f"C{tr}"] = '=COUNT(B' + str(pf) + ':B' + str(pl) + ')&" plants"'
    ws.merge_cells(f"C{tr}:F{tr}")
    for col in "GHIJKL":
        put(ws, f"{col}{tr}", f"=SUM({col}{pf}:{col}{pl})", total=True)
    put(ws, f"M{tr}", f"=IF(G{tr}=0,0,(H{tr}+0.5*I{tr})/G{tr})", fmt="0%", total=True)
    put(ws, f"N{tr}", f'=COUNTIF(N{pf}:N{pl},"Bronze achieved")&" of "&COUNT(B{pf}:B{pl})&" at Bronze"', total=True)
    status_cf(ws, f"N{pf}:N{pl}")
    ws.conditional_formatting.add(f"K{pf}:K{tr}", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add(f"M{pf}:M{pl}", __import__("openpyxl").formatting.rule.DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color="A8662F"))
    # ---------------- overall region score (top): one line + big gauge
    header(ws, 5, 2, [("Region", 3), ("Plants", 1), ("Items", 1), ("Complete", 1), ("In progress", 1), ("Not started", 1),
                      ("Overdue", 1), ("Score", 1), ("Status", 2)])
    put(ws, "B6", "=$D$3", bold=True, align="left", total=True)
    for col in "CD":
        put(ws, f"{col}6", None, total=True)
    ws.merge_cells("B6:D6")
    put(ws, "E6", f"=COUNT(B{pf}:B{pl})", total=True)
    for col, src in zip("FGHIJ", "GHIJK"):
        put(ws, f"{col}6", f"={src}{tr}", total=True)
    put(ws, "K6", f"=M{tr}", fmt="0%", total=True)
    put(ws, "L6", f'=IF(E6=0,"No plants",IF(F6=0,"No items",IF(G6=F6,"Bronze achieved",IF(K6>=0.67,"On track",IF(K6>=0.34,"Progressing","At risk")))))', total=True)
    put(ws, "M6", None, total=True)
    ws.merge_cells("L6:M6")
    status_cf(ws, "L6")
    ws.row_dimensions[6].height = 22
    ws["B8"] = f'=COUNTIF(N{pf}:N{pl},"Bronze achieved")&" of "&E6&" plants at Bronze · "&G6&" of "&F6&" items complete · "&H6&" in progress · "&J6&" overdue"'
    ws["B8"].font = F(11, True, INK)
    ws["P2"] = "REGION OVERALL"
    ws["P2"].font = F(11, True, MUTED)
    gd["A3"], gd["B3"], gd["C3"], gd["D3"] = "Region", "='Regional Scorecard'!K6", "=1-B3", 1
    gauge(ws, gd, 3, "P3", big=True)
    ws.merge_cells("P9:S9")
    ws["P9"] = "=K6"
    ws["P9"].font = F(24, True, BROWN)
    ws["P9"].number_format = "0%"
    ws["P9"].alignment = Alignment(horizontal="center")
    ws.row_dimensions[9].height = 30
    # ---------------- one overall gauge per plant (15 slots, 5 per row)
    ws[f"B{PG0 - 1}"] = "Plant overall"
    ws[f"B{PG0 - 1}"].font = F(14, True, INK)
    for k in range(SLOTS):
        r = pf + k
        col = 2 + (k % 5) * 4
        top = PG0 + (k // 5) * PG_STEP
        a, b = L(col), L(col + 2)
        ws[f"{a}{top}"] = f'=IF($B${r}="","",$B${r}&" · "&$C${r})'
        ws[f"{a}{top}"].font = F(11, True, INK)
        ws[f"{a}{top + 1}"] = f'=IF($B${r}="","",$N${r})'
        ws[f"{a}{top + 1}"].font = F(9, True, MUTED)
        status_cf(ws, f"{a}{top + 1}")
        g = 20 + k
        gd[f"A{g}"] = f"='Regional Scorecard'!B{r}"
        gd[f"B{g}"] = f"=IF('Regional Scorecard'!B{r}=\"\",\"\",'Regional Scorecard'!M{r})"
        gd[f"C{g}"] = f'=IF(B{g}="","",1-B{g})'
        gd[f"D{g}"] = f'=IF(B{g}="","",1)'
        gauge(ws, gd, g, f"{a}{top + 2}")
        for n, (val, font, fmt) in enumerate(((f'=IF($B${r}="","",$M${r})', F(18, True, BROWN), "0%"),
                                               (f'=IF($B${r}="","",$H${r}&" of "&$G${r}&" complete")', F(9, False, INK), None),
                                               (f'=IF($B${r}="","",$E${r})', F(9, False, MUTED, True), None))):
            rr = top + 9 + n
            ws.merge_cells(f"{a}{rr}:{b}{rr}")
            cc = ws[f"{a}{rr}"]
            cc.value, cc.font = val, font
            cc.alignment = Alignment(horizontal="center")
            if fmt:
                cc.number_format = fmt
        ws.row_dimensions[top + 9].height = 26.1
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = f"A1:V{tr}"
    return tr


def build_plant_dashboard(wb, gd):
    ws = wb["Plant Dashboard"]
    from openpyxl.utils import get_column_letter as L
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 2
    for col in "BCDEFGHIJKLMNOPQRST":
        ws.column_dimensions[col].width = 10.5
    ws.column_dimensions["D"].width = 18
    ws.column_dimensions["K"].width = 16.9
    ws.column_dimensions["L"].width = 12
    ws["B1"] = "Plant Dashboard – GPS Bronze Level Readiness"
    ws["B1"].font = F(20, True, INK)
    ws.row_dimensions[1].height = 25.5
    ws["B2"] = "Select plant ▸"
    ws["B2"].font = F(11, True, BROWN)
    sel = ws["D2"]
    sel.value = PLANTS[1][0]
    sel.font, sel.fill, sel.border = F(14, True, INK), fill(INPUT), Border(left=Side("medium", color=BROWN), right=Side("medium", color=BROWN),
                                                                         top=Side("medium", color=BROWN), bottom=Side("medium", color=BROWN))
    sel.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 24
    dv = DataValidation(type="list", formula1=f"=Plants!$B${P0}:$B${PLAST}", allow_blank=False)
    dv.promptTitle, dv.prompt, dv.showInputMessage = "Plant", "Pick a plant number - the whole dashboard and its gauges update.", True
    dv.add("D2")
    ws.add_data_validation(dv)
    look = lambda col: f'IFERROR(INDEX(Plants!${col}${P0}:${col}${PLAST},MATCH($D$2,Plants!$B${P0}:$B${PLAST},0)),"")'
    ws["E2"] = f'={look("C")}&"   ·   Plant manager: "&{look("D")}&"   ·   "&{look("A")}&"   ·   as of "&TEXT(TODAY(),"mmm d, yyyy")'
    ws["E2"].font = F(11, True, INK)
    ws["B3"] = ("Score = (Complete + 0.5 × In progress) ÷ items. Status: At risk <34% · Progressing 34–66% · On track ≥67% · "
                "Bronze achieved = all items complete. Lead approved = completed items signed off by the pillar lead / owner.")
    ws["B3"].font = F(9, False, MUTED)
    header(ws, 5, 2, [("Pillar", 1), ("Pillar name", 2), ("Items", 1), ("Complete", 1), ("In progress", 1), ("Not started", 1),
                      ("Overdue", 1), ("Score", 1), ("Status", 1), ("Lead approved", 1)])
    for k, (code, nm) in enumerate(PILLARS):
        r = 6 + k
        c = counts("$D$2", f"$B{r}")
        put(ws, f"B{r}", code, bold=True)
        put(ws, f"C{r}", nm, align="left")
        ws[f"D{r}"].border = BOX
        ws.merge_cells(f"C{r}:D{r}")
        put(ws, f"E{r}", "=" + c["items"])
        put(ws, f"F{r}", "=" + c["comp"])
        put(ws, f"G{r}", "=" + c["ip"])
        put(ws, f"H{r}", f"=E{r}-F{r}-G{r}")
        put(ws, f"I{r}", "=" + c["over"])
        put(ws, f"J{r}", f"=IF(E{r}=0,0,(F{r}+0.5*G{r})/E{r})", fmt="0%")
        put(ws, f"K{r}", status_formula(f"E{r}", f"F{r}", f"J{r}"))
        put(ws, f"L{r}", "=" + c["appr"])
        ws.row_dimensions[r].height = 18
    put(ws, "B15", "TOTAL", total=True)
    put(ws, "C15", "All pillars", align="left", total=True)
    put(ws, "D15", None, total=True)
    ws.merge_cells("C15:D15")
    for col in "EFGHIL":
        put(ws, f"{col}15", f"=SUM({col}6:{col}14)", total=True)
    put(ws, "J15", "=IF(E15=0,0,(F15+0.5*G15)/E15)", fmt="0%", total=True)
    put(ws, "K15", '=COUNTIF(K6:K14,"Bronze achieved")&" of 9 at Bronze"', total=True)
    status_cf(ws, "K6:K14")
    ws.conditional_formatting.add("I6:I15", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add("J6:J14", __import__("openpyxl").formatting.rule.DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color="A8662F"))
    ws["M4"] = "PLANT READINESS"
    ws["M4"].font = F(11, True, MUTED)
    gd["A8"], gd["B8"], gd["C8"], gd["D8"] = "Plant overall", "='Plant Dashboard'!J15", "=1-B8", 1
    gauge(ws, gd, 8, "M5", big=True)
    ws["O15"] = "=J15"
    ws["O15"].font = F(20, True, BROWN)
    ws["O15"].number_format = "0%"
    ws["O15"].alignment = Alignment(horizontal="center")
    ws["M16"] = '=F15&" of "&E15&" items complete · "&G15&" in progress"'
    ws["M16"].font = F(10, False, INK)
    ws["B20"] = "Pillar gauges"
    ws["B20"].font = F(14, True, INK)
    for k, (code, _nm) in enumerate(PILLARS):
        r = 6 + k
        row0 = 22 if k < 5 else 33
        col = 2 + (k % 5) * 4
        ws[f"{L(col)}{row0}"] = code
        ws[f"{L(col)}{row0}"].font = F(14, True, INK)
        ws[f"{L(col + 1)}{row0}"] = f"=K{r}"
        ws[f"{L(col + 1)}{row0}"].font = F(9, True, MUTED)
        status_cf(ws, f"{L(col + 1)}{row0}")
        gd[f"A{9 + k}"], gd[f"B{9 + k}"], gd[f"C{9 + k}"], gd[f"D{9 + k}"] = code, f"='Plant Dashboard'!J{r}", f"=1-B{9 + k}", 1
        gauge(ws, gd, 9 + k, f"{L(col)}{row0 + 1}")
        gauge_labels(ws, col, row0 + 7, f"J{r}", f"E{r}", f"F{r}", f"G{r}")
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = "A1:V44"


def build(src, dst):
    items = read_items(src)
    wb = Workbook()
    wb.remove(wb.active)
    for name, tab in (("Regional Scorecard", "A8662F"), ("Plant Dashboard", "A8662F"), ("Tracker", "6B635B"),
                      ("Plants", "6B635B"), ("Gauge Data", "BBBBBB")):
        wb.create_sheet(name).sheet_properties.tabColor = tab
    gd = wb["Gauge Data"]
    gd["A1"] = "Helper data for the gauges – do not edit."
    gd["A2"], gd["B2"], gd["C2"], gd["D2"] = "Gauge", "Score", "Remaining", "Hidden half"
    build_plants(wb)
    n = build_tracker(wb, items)
    build_regional(wb, gd)
    build_plant_dashboard(wb, gd)
    for r in range(3, 18):
        gd[f"B{r}"].number_format = gd[f"C{r}"].number_format = "0%"
    gd.sheet_state = "hidden"
    wb.properties.title = "Regional Scorecard"
    wb.active = 0
    wb.calculation.fullCalcOnLoad = True
    wb.save(dst)
    fix_charts(dst)
    print(f"wrote {dst}: {len(PLANTS)} plants, {sum(len(v) for v in items.values())} items per plant, {n} tracker rows")


def fix_charts(path):
    """Hide automatic chart titles (Excel would otherwise show a series title on single-series doughnuts)."""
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


if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2])
