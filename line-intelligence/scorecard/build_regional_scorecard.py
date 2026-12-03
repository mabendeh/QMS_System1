"""REGIONAL SCORECARD — GPS Bronze Level readiness across plants (same design and logic as the Plant Scorecard).

    python3 -I build_regional_scorecard.py <GPS_Bronze_Level_Tracker.xlsx> <Regional_Scorecard.xlsx>

Sheets
  Regional Scorecard  division summary (Dry Mix / Frozen, Tortilla, North America Bakery & PDC, Europe) + region gauge,
                      division gauges, table by plant, pillar-score heat map by plant
  Plant Dashboard     the Plant Scorecard dashboard for the plant picked in the selector (9 pillar gauges)
  Tracker             one tracker for every plant: the 32 Bronze items per plant + 5 spare rows per pillar per plant
  Plants              setup: plant #, location, plant manager, division, active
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
DIVISIONS = ["Dry Mix / Frozen", "Tortilla", "North America Bakery & PDC", "Europe"]
PILLARS = [("AM", "Autonomous Maintenance"), ("PM", "Planned Maintenance"), ("FSQ", "Food Safety & Quality"),
           ("EHS", "Environment, Health & Safety"), ("LEAD", "Leadership"), ("E&T", "Education & Training"),
           ("VO", "Value Optimization"), ("IM", ""), ("SC", "Supply Chain")]
CODES = [p for p, _ in PILLARS]
SPARE, PLANT_ROWS = 5, 15                     # spare tracker rows per pillar per plant; plant slots on Plants
T0, TLAST = 5, 1200
PG0, PG_STEP = 17, 13                         # plant gauge grid on the Regional Scorecard                           # tracker data rows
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
    ch.width, ch.height = (9.6, 5.6) if big else (6.6, 4.6)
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
    ws["A1"] = "Plants — regional setup"
    ws["A1"].font = F(16, True, INK)
    ws["A2"] = ("One row per plant. Pick each plant's Division from the dropdown (needed for the division view). "
                "Set Active = No to take a plant out of every total. Add new plants (e.g. Europe) in the empty rows.")
    ws["A2"].font = F(10, False, MUTED)
    ws.merge_cells("A2:F2")
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[2].height = 30
    header(ws, 4, 1, [("Plant #", 1), ("Location", 1), ("Plant manager", 1), ("Division", 1), ("Active", 1), ("Label", 1)])
    for k in range(PLANT_ROWS):
        r = P0 + k
        if k < len(PLANTS):
            num, loc, mgr = PLANTS[k]
            ws[f"A{r}"], ws[f"B{r}"], ws[f"C{r}"], ws[f"E{r}"] = num, loc, mgr, "Yes"
        ws[f"F{r}"] = f'=IF(A{r}="","",A{r}&" · "&B{r})'
        for col in "ABCDEF":
            c = ws[f"{col}{r}"]
            c.border, c.font = BOX, F(10, col == "A")
            c.fill = fill(INPUT) if col in "ABCDE" else PatternFill(fill_type=None)
            c.alignment = Alignment(horizontal="center" if col in "AE" else "left", vertical="center")
    for col, w in zip("ABCDEF", (10, 20, 22, 28, 9, 26)):
        ws.column_dimensions[col].width = w
    for col, lst in (("D", '"' + ",".join(DIVISIONS) + '"'), ("E", '"Yes,No"')):
        dv = DataValidation(type="list", formula1=lst, allow_blank=True)
        dv.add(f"{col}{P0}:{col}{PLAST}")
        ws.add_data_validation(dv)
    ws.conditional_formatting.add(f"D{P0}:D{PLAST}", FormulaRule(formula=[f'AND($A{P0}<>"",$D{P0}="")'], fill=fill("FFF8E3DF")))
    ws["H4"] = "Pink division = not assigned yet"
    ws["H4"].font = F(9, False, MUTED, True)
    ws.freeze_panes = "A5"


def build_tracker(wb, items):
    ws = wb["Tracker"]
    ws.sheet_view.showGridLines = False
    ws["A1"] = "Regional Scorecard – GPS Bronze Level Action Item Tracker (all plants)"
    ws["A1"].font = F(16, True, INK)
    ws["A2"] = ("How to use: filter column A to your plant. Edit only the shaded columns – Status, Owner, Target date, Notes / Evidence "
                "and Lead approved (Yes / No, set by the pillar lead / owner). Each pillar of each plant has empty rows for new tasks – "
                "type the action item in column D and it is counted. Below the plant blocks, enter Plant # and Pillar first.")
    ws["A2"].font = F(10, False, MUTED)
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.merge_cells("A2:K2")
    ws.row_dimensions[2].height = 44
    heads = ["Plant #", "Pillar", "Item #", "Action item required", "Status", "Owner", "Target date", "Notes / Evidence",
             "Lead approved", "Score", "Overdue"]
    header(ws, 4, 1, [(h, 1) for h in heads])
    rows = []
    for pi, (num, _loc, _mgr) in enumerate(PLANTS):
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
    for col, f1 in (("A", f"=Plants!$A${P0}:$A${PLAST}"), ("B", '"' + ",".join(CODES) + '"'),
                    ("E", '"Not started,In progress,Complete"'), ("I", '"Yes,No"')):
        dv = DataValidation(type="list", formula1=f1, allow_blank=True)
        dv.add(rng(col))
        ws.add_data_validation(dv)
    dv = DataValidation(type="date", operator="greaterThan", formula1="36526", allow_blank=True)
    dv.add(rng("G"))
    ws.add_data_validation(dv)
    cf = ws.conditional_formatting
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
    cf.add(rng("A"), FormulaRule(formula=[f'AND($D{T0}<>"",$A{T0}="")'], fill=fill("FFF8E3DF")))
    cf.add(rng("B"), FormulaRule(formula=[f'AND($D{T0}<>"",$B{T0}="")'], fill=fill("FFF8E3DF")))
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
    ws = wb["Regional Scorecard"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 2
    for col in "BCDEFGHIJKLMNOPQRSTUV":
        ws.column_dimensions[col].width = 10.5
    ws.column_dimensions["M"].width = 17
    ws.column_dimensions["P"].width = 22
    ws.column_dimensions["G"].width = 13
    ws.column_dimensions["H"].width = 13
    ws["B1"] = "Regional Scorecard – GPS Bronze Level Readiness"
    ws["B1"].font = F(20, True, INK)
    ws.row_dimensions[1].height = 25.5
    ws["B2"] = '="Updated automatically from the Tracker sheet · as of "&TEXT(TODAY(),"mmm d, yyyy")'
    ws["B2"].font = F(10, False, MUTED)
    ws["B3"] = ("Score = (Complete + 0.5 × In progress) ÷ items. Status: At risk <34% · Progressing 34–66% · On track ≥67% · "
                "Bronze achieved = all items complete. Lead approved = completed items signed off by the pillar lead / owner.")
    ws["B3"].font = F(9, False, MUTED)
    # ---------------- plant table (rows 30..) first: division table sums it
    p_hdr = PG0 + 3 * PG_STEP + 3
    ws[f"B{p_hdr - 2}"] = "By plant"
    ws[f"B{p_hdr - 2}"].font = F(14, True, INK)
    header(ws, p_hdr, 2, [("Plant #", 1), ("Location", 2), ("Plant manager", 2), ("Division", 2), ("Items", 1), ("Complete", 1),
                          ("In progress", 1), ("Not started", 1), ("Overdue", 1), ("Lead approved", 1), ("Score", 1), ("Status", 1)])
    pf = p_hdr + 1
    for k in range(PLANT_ROWS):
        r, pr = pf + k, P0 + k
        on = f'AND(Plants!$A${pr}<>"",Plants!$E${pr}<>"No")'
        c = counts(f"$B{r}")
        put(ws, f"B{r}", f'=IF({on},Plants!$A${pr},"")', bold=True)
        put(ws, f"C{r}", f'=IF($B{r}="","",Plants!$B${pr}&"")', align="left")
        put(ws, f"E{r}", f'=IF($B{r}="","",Plants!$C${pr}&"")', align="left")
        put(ws, f"G{r}", f'=IF($B{r}="","",IF(Plants!$D${pr}="","Unassigned",Plants!$D${pr}))', align="left")
        for col in "DFH":
            ws[f"{col}{r}"].border = BOX
        for a, b in (("C", "D"), ("E", "F"), ("G", "H")):
            ws.merge_cells(f"{a}{r}:{b}{r}")
        put(ws, f"I{r}", f'=IF($B{r}="","",{c["items"]})')
        put(ws, f"J{r}", f'=IF($B{r}="","",{c["comp"]})')
        put(ws, f"K{r}", f'=IF($B{r}="","",{c["ip"]})')
        put(ws, f"L{r}", f'=IF($B{r}="","",I{r}-J{r}-K{r})')
        put(ws, f"M{r}", f'=IF($B{r}="","",{c["over"]})')
        put(ws, f"N{r}", f'=IF($B{r}="","",{c["appr"]})')
        put(ws, f"O{r}", f'=IF($B{r}="","",IF(I{r}=0,0,(J{r}+0.5*K{r})/I{r}))', fmt="0%")
        put(ws, f"P{r}", f'=IF($B{r}="","",' + status_formula(f"I{r}", f"J{r}", f"O{r}")[1:] + ")")
    pl = pf + PLANT_ROWS - 1
    tr = pl + 1
    put(ws, f"B{tr}", "TOTAL", total=True)
    put(ws, f"C{tr}", "Region", align="left", total=True)
    for col in "DEFGH":
        put(ws, f"{col}{tr}", None, total=True)
    ws.merge_cells(f"C{tr}:H{tr}")
    for col in "IJKLMN":
        put(ws, f"{col}{tr}", f"=SUM({col}{pf}:{col}{pl})", total=True)
    put(ws, f"O{tr}", f"=IF(I{tr}=0,0,(J{tr}+0.5*K{tr})/I{tr})", fmt="0%", total=True)
    put(ws, f"P{tr}", f'=COUNTIF(P{pf}:P{pl},"Bronze achieved")&" of "&COUNT(B{pf}:B{pl})&" plants at Bronze"', total=True)
    status_cf(ws, f"P{pf}:P{pl}")
    ws.conditional_formatting.add(f"M{pf}:M{tr}", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add(f"O{pf}:O{pl}", __import__("openpyxl").formatting.rule.DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color="A8662F"))
    ws.conditional_formatting.add(f"G{pf}:G{pl}", CellIsRule(operator="equal", formula=['"Unassigned"'], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", italic=True)))
    # ---------------- division table rows 5..11
    header(ws, 5, 2, [("Division", 3), ("Plants", 1), ("Items", 1), ("Complete", 1), ("In progress", 1), ("Not started", 1),
                      ("Overdue", 1), ("Lead approved", 1), ("Score", 1), ("Status", 1)])
    rows = DIVISIONS + ["Unassigned"]
    for k, dname in enumerate(rows):
        r = 6 + k
        put(ws, f"B{r}", dname, bold=True, align="left")
        for col in "CD":
            ws[f"{col}{r}"].border = BOX
        ws.merge_cells(f"B{r}:D{r}")
        crit = f'$G${pf}:$G${pl},$B{r}'
        put(ws, f"E{r}", f'=COUNTIFS({crit})')
        for col, src in zip("FGHIJK", "IJKLMN"):
            put(ws, f"{col}{r}", f'=SUMIFS({src}${pf}:{src}${pl},{crit})')
        put(ws, f"L{r}", f"=IF(F{r}=0,0,(G{r}+0.5*H{r})/F{r})", fmt="0%")
        put(ws, f"M{r}", f'=IF(E{r}=0,"No plants",' + status_formula(f"F{r}", f"G{r}", f"L{r}")[1:] + ")")
    rt = 6 + len(rows)
    put(ws, f"B{rt}", "REGION TOTAL", total=True, align="left")
    for col in "CD":
        put(ws, f"{col}{rt}", None, total=True)
    ws.merge_cells(f"B{rt}:D{rt}")
    put(ws, f"E{rt}", f"=SUM(E6:E{rt - 1})", total=True)
    for col in "FGHIJK":
        put(ws, f"{col}{rt}", f"=SUM({col}6:{col}{rt - 1})", total=True)
    put(ws, f"L{rt}", f"=IF(F{rt}=0,0,(G{rt}+0.5*H{rt})/F{rt})", fmt="0%", total=True)
    put(ws, f"M{rt}", f'=COUNTIF(P{pf}:P{pl},"Bronze achieved")&" of "&E{rt}&" at Bronze"', total=True)
    status_cf(ws, f"M6:M{rt - 1}")
    ws.conditional_formatting.add(f"J6:J{rt}", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add(f"L6:L{rt - 1}", __import__("openpyxl").formatting.rule.DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color="A8662F"))
    ws.conditional_formatting.add(f"B{rt - 1}:M{rt - 1}", FormulaRule(formula=[f"$E${rt - 1}=0"], font=Font(color="FFB8B0A8")))
    for r in range(6, rt + 1):
        ws.row_dimensions[r].height = 18
    # overall gauge (O4) + labels
    ws["O4"] = "REGION READINESS"
    ws["O4"].font = F(11, True, MUTED)
    gd["A3"], gd["B3"], gd["C3"], gd["D3"] = "Region", f"='Regional Scorecard'!L{rt}", "=1-B3", 1
    gauge(ws, gd, 3, "O5", big=True)
    ws["P12"] = f"=L{rt}"
    ws["P12"].font = F(20, True, BROWN)
    ws["P12"].number_format = "0%"
    ws["P12"].alignment = Alignment(horizontal="center")
    ws["O13"] = f'=G{rt}&" of "&F{rt}&" items complete · "&H{rt}&" in progress · "&E{rt}&" plants"'
    ws["O13"].font = F(10, False, INK)
    # plant gauges: one per plant slot (empty slots stay blank), 5 per row
    from openpyxl.utils import get_column_letter as L
    ws["B15"] = "Plant gauges"
    ws["B15"].font = F(14, True, INK)
    for k in range(PLANT_ROWS):
        r = pf + k                                   # row in the 'By plant' table
        col = 2 + (k % 5) * 4
        top = PG0 + (k // 5) * PG_STEP
        a, b = L(col), L(col + 2)
        ws[f"{a}{top}"] = f'=IF($B${r}="","",$B${r}&" · "&$C${r})'
        ws[f"{a}{top}"].font = F(11, True, INK)
        ws[f"{a}{top + 1}"] = f'=IF($B${r}="","",$P${r})'
        ws[f"{a}{top + 1}"].font = F(9, True, MUTED)
        status_cf(ws, f"{a}{top + 1}")
        g = 20 + k
        gd[f"A{g}"] = f"='Regional Scorecard'!B{r}"
        gd[f"B{g}"] = f"=IF('Regional Scorecard'!B{r}=\"\",\"\",'Regional Scorecard'!O{r})"
        gd[f"C{g}"] = f'=IF(B{g}="","",1-B{g})'
        gd[f"D{g}"] = f'=IF(B{g}="","",1)'
        gauge(ws, gd, g, f"{a}{top + 2}")
        for n, (val, font, fmt) in enumerate(((f'=IF($B${r}="","",$O${r})', F(18, True, BROWN), "0%"),
                                               (f'=IF($B${r}="","",$J${r}&" of "&$I${r}&" complete")', F(9, False, INK), None),
                                               (f'=IF($B${r}="","",$E${r})', F(9, False, MUTED, True), None))):
            rr = top + 9 + n
            ws.merge_cells(f"{a}{rr}:{b}{rr}")
            c = ws[f"{a}{rr}"]
            c.value, c.font = val, font
            c.alignment = Alignment(horizontal="center")
            if fmt:
                c.number_format = fmt
        ws.row_dimensions[top + 9].height = 26.1
    # ---------------- heat map: pillar score by plant
    h0 = tr + 3
    ws[f"B{h0 - 1}"] = "Pillar score by plant"
    ws[f"B{h0 - 1}"].font = F(14, True, INK)
    header(ws, h0, 2, [("Plant #", 1), ("Location", 2)] + [(code, 1) for code in CODES] + [("Overall", 1), ("Bronze pillars", 1)])
    from openpyxl.utils import get_column_letter as L
    for k in range(PLANT_ROWS):
        r, src = h0 + 1 + k, pf + k
        put(ws, f"B{r}", f"=IF(B{src}=\"\",\"\",B{src})", bold=True)
        put(ws, f"C{r}", f'=IF(B{r}="","",C{src})', align="left")
        ws[f"D{r}"].border = BOX
        ws.merge_cells(f"C{r}:D{r}")
        for j, code in enumerate(CODES):
            col = L(5 + j)
            base = f'{TR("A")},$B{r},{TR("B")},"{code}",{TR("D")},"<>"'
            put(ws, f"{col}{r}", f'=IF($B{r}="","",IF(COUNTIFS({base})=0,"",(COUNTIFS({base},{TR("E")},"Complete")+0.5*COUNTIFS({base},{TR("E")},"In progress"))/COUNTIFS({base})))', fmt="0%")
        put(ws, f"N{r}", f'=IF($B{r}="","",O{src})', fmt="0%", bold=True)
        put(ws, f"O{r}", f'=IF($B{r}="","",COUNTIF(E{r}:M{r},1)&" of "&COUNT(E{r}:M{r}))')
    hr = f"E{h0 + 1}:N{h0 + PLANT_ROWS}"
    tl = f"E{h0 + 1}"
    for formula, f_, c in ((f"AND(ISNUMBER({tl}),{tl}=1)", TOTAL, BROWN), (f"AND(ISNUMBER({tl}),{tl}>=0.67)", "FFE3F2E8", "FF2F8A4F"),
                           (f"AND(ISNUMBER({tl}),{tl}>=0.34)", "FFFBF0D9", "FFC98A12"), (f"ISNUMBER({tl})", "FFF8E3DF", "FFC2412D")):
        ws.conditional_formatting.add(hr, FormulaRule(formula=[formula], fill=fill(f_), font=Font(color=c, bold=True), stopIfTrue=True))
    ws[f"B{h0 + PLANT_ROWS + 1}"] = "Colours: brown = Bronze achieved (100%) · green = on track ≥67% · amber = progressing 34–66% · red = at risk <34% · blank = no items"
    ws[f"B{h0 + PLANT_ROWS + 1}"].font = F(9, False, MUTED, True)
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = f"A1:V{h0 + PLANT_ROWS + 1}"
    return rt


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
    dv = DataValidation(type="list", formula1=f"=Plants!$A${P0}:$A${PLAST}", allow_blank=False)
    dv.promptTitle, dv.prompt, dv.showInputMessage = "Plant", "Pick a plant number - the whole dashboard and its gauges update.", True
    dv.add("D2")
    ws.add_data_validation(dv)
    look = lambda col: f'IFERROR(INDEX(Plants!${col}${P0}:${col}${PLAST},MATCH($D$2,Plants!$A${P0}:$A${PLAST},0)),"")'
    ws["E2"] = f'={look("B")}&"   ·   Plant manager: "&{look("C")}&"   ·   "&IF({look("D")}="","Division not assigned",{look("D")})&"   ·   as of "&TEXT(TODAY(),"mmm d, yyyy")'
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
