"""Turn the GPS Bronze Level Tracker into the PLANT SCORECARD.

    python3 -I build_plant_scorecard.py <GPS_Bronze_Level_Tracker.xlsx> <Plant_Scorecard.xlsx>

Changes (everything else is kept exactly as in the source workbook):
  1. Name: "Plant Scorecard" (titles, dashboard sheet name, file name).
  2. Tracker: new input column H "Lead approved" (Yes / No) — the pillar lead / owner signs off each item.
     Score and Overdue move to I and J; a Complete item that is not yet lead-approved is highlighted amber.
  3. Tracker: each pillar has its own block with SPARE_ROWS empty rows (pillar code and item number pre-set)
     for tasks added later. Empty rows are never counted: dashboard counts need an action item text.
  4. Dashboard: new column L "Lead approved" (count per pillar + total). Overdue now reads Tracker column J.
The 10 doughnut gauges are copied back from the source file unchanged (openpyxl cannot keep charts on save).
"""
import shutil
import sys
import tempfile
import zipfile

from openpyxl import load_workbook
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

SPARE_ROWS = 5
FIRST, LAST = 5, 200
PILLARS = ["AM", "PM", "FSQ", "EHS", "LEAD", "E&T", "VO", "IM", "SC"]
NEW_DASH = "Plant Scorecard"

BROWN, LINE, INPUT = "FFA8662F", "FFD9D3CB", "FFFFFBEA"
thin = Side(style="thin", color=LINE)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
GROUP_TOP = Border(left=thin, right=thin, top=Side(style="medium", color=BROWN), bottom=thin)
F = lambda b=False, color=None, sz=10, i=False: Font(name="Arial", size=sz, bold=b, color=color, italic=i)


def build_tracker(ws, levels=None, last=LAST, extra=None):
    """levels: e.g. ['Bronze','Silver','Gold','Platinum'] adds column K 'Level' (existing items = first level) and
    SPARE_ROWS empty rows per pillar for every level. last: last tracker row."""
    LAST_ = last   # extra: {pillar: {level: [action item text]}} from the maturity assessments
    ncol = 11 if levels else 10
    # read the existing items (rows 5..200, columns A..G) before clearing
    items = {p: [] for p in PILLARS}
    orphans = []
    for r in range(FIRST, LAST + 1):
        p, num, text, status, owner, target, notes = (ws.cell(row=r, column=c).value for c in range(1, 8))
        if text in (None, ""):
            continue
        rec = (num, text, status, owner, target, notes)
        (items[p] if p in items else orphans).append((p, rec))
    for p in PILLARS:
        items[p] = [rec for _, rec in items[p]]
    # clear rows and old rules
    ws.unmerge_cells("A2:I2")
    for r in range(FIRST, LAST_ + 1):
        for c in range(1, ncol + 1):
            cell = ws.cell(row=r, column=c)
            cell.value = None
    ws.conditional_formatting._cf_rules.clear()
    ws.data_validations.dataValidation = []

    ws["A1"] = "Plant Scorecard – GPS Bronze Level Action Item Tracker"
    ws["A2"] = ("How to use: edit only the shaded columns – Status (dropdown), Owner, Target date (e.g. 01/15/2027), "
                "Notes / Evidence and Lead approved (Yes / No, set by the pillar lead / owner when the item is verified). "
                "Score and Overdue calculate automatically. Each pillar has empty rows at the end of its block for new tasks – "
                "type the action item in column C and it is counted; empty rows are never counted. Below the pillar blocks, "
                "pick a Pillar code first (a task without one is highlighted and not counted). Lead approved counts only Complete items.")
    ws.merge_cells("A2:J2")
    ws.row_dimensions[2].height = 44
    headers = ["Pillar", "Item #", "Action item required", "Status", "Owner", "Target date", "Notes / Evidence",
               "Lead approved", "Score", "Overdue"] + (["Level"] if levels else [])
    for c, h in enumerate(headers, start=1):
        cell = ws.cell(row=4, column=c, value=h)
        cell.font = F(True, "FFFFFFFF", 11)
        cell.fill = PatternFill("solid", fgColor=BROWN)
        cell.border = BOX
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    rows = []  # (pillar, item_no, text, status, owner, target, notes, first_of_group, spare_index, level)
    lv0 = levels[0] if levels else None
    for p in PILLARS:
        recs = items[p]
        for k, (num, text, status, owner, target, notes) in enumerate(recs):
            rows.append((p, num or f"{p}-{k + 1}", text, status, owner, target, notes, k == 0, None, lv0))
        ex = (extra or {}).get(p, {})
        mb = ex.get(lv0, []) if levels else []
        for j, text in enumerate(mb):                       # maturity-assessment items for the first level
            rows.append((p, f"{p}-{len(recs) + j + 1}", text, "Not started", None, None, None, len(recs) == 0 and j == 0, None, lv0))
        for s in range(SPARE_ROWS):
            n = len(recs) + len(mb) + s + 1
            rows.append((p, None, None, None, None, None, None, len(recs) + len(mb) == 0 and s == 0, str(n), lv0))
        for lv in (levels or [])[1:]:
            ml = ex.get(lv, [])
            for j, text in enumerate(ml):
                rows.append((p, f"{p}-{lv[0]}{j + 1}", text, "Not started", None, None, None, False, None, lv))
            for s in range(SPARE_ROWS):
                rows.append((p, None, None, None, None, None, None, False, f"{lv[0]}{len(ml) + s + 1}", lv))
    for p, rec in orphans:  # items with an unknown pillar code are kept at the end
        rows.append((p, *rec, False, None, lv0))
    assert FIRST + len(rows) - 1 <= LAST_, "not enough rows"

    for k in range(LAST_ - FIRST + 1):
        r = FIRST + k
        if k < len(rows):
            p, num, text, status, owner, target, notes, first, spare, lv = rows[k]
            if levels:
                ws.cell(row=r, column=11, value=lv)
            ws.cell(row=r, column=1, value=p)
            ws.cell(row=r, column=2, value=num if spare is None else f'=IF(C{r}="","","{p}-{spare}")')
            ws.cell(row=r, column=3, value=text)
            ws.cell(row=r, column=4, value=status)
            ws.cell(row=r, column=5, value=owner)
            ws.cell(row=r, column=6, value=target)
            ws.cell(row=r, column=7, value=notes)
        else:
            first, spare = False, None
        ws.cell(row=r, column=9, value=f'=IF(C{r}="","",IF(D{r}="Complete",1,IF(D{r}="In progress",0.5,0)))')
        ws.cell(row=r, column=10, value=f'=IF(AND(F{r}<>"",F{r}<TODAY(),D{r}<>"Complete"),"Overdue","")')
        for c in range(1, ncol + 1):
            cell = ws.cell(row=r, column=c)
            cell.border = GROUP_TOP if first else BOX
            cell.font = F(c == 1 and k < len(rows) and rows[k][8] is None)
            shaded = c in (4, 5, 6, 7, 8, 11)
            cell.fill = PatternFill("solid", fgColor=INPUT) if shaded else PatternFill(fill_type=None)
            cell.alignment = Alignment(horizontal={1: "center", 2: "center", 4: "center", 6: "center", 8: "center",
                                                   9: "center", 10: "center", 11: "center"}.get(c, "left"),
                                       vertical="top", wrap_text=c in (3, 7))
        ws.cell(row=r, column=6).number_format = "mm/dd/yyyy"
        ws.cell(row=r, column=9).number_format = "0%"
        if k < len(rows) and rows[k][8] is not None:   # spare row: muted item number
            ws.cell(row=r, column=2).font = F(color="FF9A928A", i=True)

    rng = lambda col: f"{col}{FIRST}:{col}{LAST_}"
    for col, formula in (("A", '"' + ",".join(PILLARS) + '"'), ("D", '"Not started,In progress,Complete"'),
                         ("H", '"Yes,No"')) + ((("K", '"' + ",".join(levels) + '"'),) if levels else ()):
        dv = DataValidation(type="list", formula1=formula, allow_blank=True)
        dv.add(rng(col))
        ws.add_data_validation(dv)
    dv = DataValidation(type="date", operator="greaterThan", formula1="36526", allow_blank=True)
    dv.add(rng("F"))
    ws.add_data_validation(dv)
    fill = lambda c: PatternFill("solid", fgColor=c, bgColor=c)
    ws.conditional_formatting.add(rng("D"), CellIsRule(operator="equal", formula=['"Complete"'], fill=fill("FFE3F2E8"), font=Font(color="FF2F8A4F", bold=True)))
    ws.conditional_formatting.add(rng("D"), CellIsRule(operator="equal", formula=['"In progress"'], fill=fill("FFFBF0D9"), font=Font(color="FFC98A12", bold=True)))
    ws.conditional_formatting.add(rng("D"), CellIsRule(operator="equal", formula=['"Not started"'], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add(rng("F"), FormulaRule(formula=[f'$J{FIRST}="Overdue"'], font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add(rng("J"), CellIsRule(operator="equal", formula=['"Overdue"'], font=Font(color="FFC2412D", bold=True)))
    # approval flags first (higher priority): "Yes" on an item that is not Complete, and a Complete item awaiting approval
    ws.conditional_formatting.add(rng("H"), FormulaRule(formula=[f'AND($H{FIRST}="Yes",$D{FIRST}<>"Complete")'], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", bold=True, italic=True)))
    ws.conditional_formatting.add(rng("H"), CellIsRule(operator="equal", formula=['"Yes"'], fill=fill("FFE3F2E8"), font=Font(color="FF2F8A4F", bold=True)))
    ws.conditional_formatting.add(rng("H"), FormulaRule(formula=[f'AND($D{FIRST}="Complete",$H{FIRST}<>"Yes")'], fill=fill("FFFBF0D9"), font=Font(color="FFC98A12", bold=True)))
    ws.conditional_formatting.add(rng("H"), CellIsRule(operator="equal", formula=['"No"'], fill=fill("FFF8E3DF"), font=Font(color="FFC2412D", bold=True)))
    # a task typed without a status, or without a pillar code (it would not be counted) is highlighted
    ws.conditional_formatting.add(rng("D"), FormulaRule(formula=[f'AND($C{FIRST}<>"",$D{FIRST}="")'], fill=fill("FFF8E3DF")))
    ws.conditional_formatting.add(rng("A"), FormulaRule(formula=[f'AND($C{FIRST}<>"",$A{FIRST}="")'], fill=fill("FFF8E3DF")))
    if levels:
        ws.conditional_formatting.add(rng("K"), FormulaRule(formula=[f'AND($C{FIRST}<>"",$K{FIRST}="")'], fill=fill("FFF8E3DF")))
        for lv, (bg, fg) in zip(levels, (("FFF4E6D8", "FFA8662F"), ("FFECEFF3", "FF5B6573"), ("FFFBF1D9", "FF9A7224"), ("FFE1F2F4", "FF2E7D8C"))):
            ws.conditional_formatting.add(rng("K"), CellIsRule(operator="equal", formula=[f'"{lv}"'], fill=fill(bg), font=Font(color=fg, bold=True)))
    for col, w in (("H", 14), ("I", 9), ("J", 10), ("K", 11)):
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "D5"          # same as the source: Pillar, Item # and Action item stay visible
    ws.auto_filter.ref = f"A4:{'K' if levels else 'J'}{LAST_}"
    return len(rows), sum(len(v) for v in items.values()) + len(orphans)


def build_dashboard(ws):
    ws.title = NEW_DASH
    ws["B1"] = "Plant Scorecard – GPS Bronze Level Readiness"
    ws["B3"] = ("Score = (Complete + 0.5 × In progress) ÷ items. Status: At risk <34% · Progressing 34–66% · On track ≥67% · "
                "Bronze achieved = all items complete. Lead approved = completed items signed off by the pillar lead / owner.")
    T = "Tracker!${c}$5:${c}$200"
    a, c_, d, h, j = (T.format(c=x) for x in "ACDHJ")
    for r in range(6, 15):
        ws[f"E{r}"] = f'=COUNTIFS({a},B{r},{c_},"<>")'
        ws[f"F{r}"] = f'=COUNTIFS({a},B{r},{c_},"<>",{d},"Complete")'
        ws[f"G{r}"] = f'=COUNTIFS({a},B{r},{c_},"<>",{d},"In progress")'
        ws[f"I{r}"] = f'=COUNTIFS({a},B{r},{c_},"<>",{j},"Overdue")'
        ws[f"L{r}"] = f'=COUNTIFS({a},B{r},{c_},"<>",{d},"Complete",{h},"Yes")'
        src = ws[f"I{r}"]
        ws[f"L{r}"]._style = src._style
    ws["L15"] = "=SUM(L6:L14)"
    ws["L15"]._style = ws["I15"]._style
    ws["L5"] = "Lead approved"
    ws["L5"]._style = ws["K5"]._style
    ws.column_dimensions["L"].width = 12
    if not ws["C12"].value:
        ws["C12"] = "Value Optimization"


def transplant_charts(src, dst):
    """openpyxl re-writes the gauge charts but drops their data links. Replace its drawing + chart parts with the
    original ones (same part names, same relationship ids), so the 10 gauges stay identical and live."""
    with zipfile.ZipFile(src) as zs:
        orig = {n: zs.read(n) for n in zs.namelist() if n.startswith(("xl/drawings/", "xl/charts/"))}
    tmp = tempfile.mktemp(suffix=".xlsx")
    with zipfile.ZipFile(dst) as zd, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zo:
        mine = {n for n in zd.namelist() if n.startswith(("xl/drawings/", "xl/charts/"))}
        assert mine == set(orig), f"chart parts differ: {sorted(mine ^ set(orig))}"
        for n in zd.namelist():
            zo.writestr(n, orig[n] if n in orig else zd.read(n))
    shutil.move(tmp, dst)


def main(src, dst):
    wb = load_workbook(src)
    assert wb.sheetnames[0] == "Dashboard", wb.sheetnames
    n_rows, n_items = build_tracker(wb["Tracker"])
    build_dashboard(wb["Dashboard"])
    g = wb["Gauge Data"]
    for row in g.iter_rows():
        for cell in row:
            if isinstance(cell.value, str) and "Dashboard!" in cell.value:
                cell.value = cell.value.replace("Dashboard!", f"'{NEW_DASH}'!")
    g.sheet_view.topLeftCell = "A1"
    wb.properties.title = "Plant Scorecard"
    wb.properties.subject = "GPS Bronze Level readiness"
    wb.calculation.fullCalcOnLoad = True
    wb.save(dst)
    transplant_charts(src, dst)
    print(f"wrote {dst}: {n_items} items, {n_rows} tracker rows incl. {SPARE_ROWS} spare rows per pillar")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
