"""Acceptance tests for Plant_Scorecard.xlsx against the source GPS Bronze tracker.

    python3 -I test_plant_scorecard.py <source_tracker.xlsx> <Plant_Scorecard.xlsx>
Recalculates copies with LibreOffice (headless) and checks the numbers; prints PASS / FAIL per check.
"""
import datetime as dt
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

from openpyxl import load_workbook

SRC, OUT = sys.argv[1], sys.argv[2]
TMP = tempfile.mkdtemp(prefix="psc_")
PROFILE = os.path.join(TMP, "lo")
os.makedirs(os.path.join(PROFILE, "user"))
open(os.path.join(PROFILE, "user", "registrymodifications.xcu"), "w").write(
    '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry">'
    '<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse">'
    '<value>0</value></prop></item></oor:items>')
RES = []


def check(name, ok, detail=""):
    RES.append(ok)
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def recalc(path, tag):
    d = os.path.join(TMP, tag)
    os.makedirs(d)
    p = os.path.join(d, "in.xlsx")
    shutil.copy(path, p)
    subprocess.run(["soffice", f"-env:UserInstallation=file://{PROFILE}", "--headless", "--calc", "--convert-to", "xlsx",
                    "--outdir", os.path.join(d, "out"), p], check=True, capture_output=True)
    return load_workbook(os.path.join(d, "out", "in.xlsx"), data_only=True)


def errors(wb):
    return [f"{ws.title}!{c.coordinate}" for ws in wb for row in ws.iter_rows() for c in row
            if isinstance(c.value, str) and (c.value.startswith("Err:") or (c.value.startswith("#") and c.value[1:2].isupper()))]


def edited(changes, tag):
    wb = load_workbook(OUT)
    for ref, v in changes.items():
        wb["Tracker"][ref] = v
    p = os.path.join(TMP, tag + ".xlsx")
    wb.save(p)
    # keep the original charts in the edited copy too (openpyxl drops their data links)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from build_plant_scorecard import transplant_charts
    transplant_charts(SRC, p)
    return recalc(p, tag)


def row_of(ws, item):
    return next(r for r in range(5, 201) if ws[f"B{r}"].value == item)


src = load_workbook(SRC)
out_f = load_workbook(OUT)
base = recalc(OUT, "base")
orig = recalc(SRC, "orig")

check("No formula errors", not errors(base), ", ".join(errors(base)[:5]))
check("Sheets: Plant Scorecard, Tracker, Gauge Data", base.sheetnames == ["Plant Scorecard", "Tracker", "Gauge Data"])
# every source item kept, same pillar, same text, same status
s_items = [(src["Tracker"][f"A{r}"].value, src["Tracker"][f"B{r}"].value, src["Tracker"][f"C{r}"].value, src["Tracker"][f"D{r}"].value)
           for r in range(5, 201) if src["Tracker"][f"C{r}"].value]
o_items = [(out_f["Tracker"][f"A{r}"].value, out_f["Tracker"][f"B{r}"].value, out_f["Tracker"][f"C{r}"].value, out_f["Tracker"][f"D{r}"].value)
           for r in range(5, 201) if out_f["Tracker"][f"C{r}"].value]
check("All 32 source action items kept in order with pillar, item # and status", s_items == o_items and len(o_items) == 32)
d0, db = orig["Dashboard"], base["Plant Scorecard"]
same = all([d0.cell(row=r, column=c).value for c in range(5, 12)] == [db.cell(row=r, column=c).value for c in range(5, 12)]
           for r in range(6, 16) if r != 12)
check("Dashboard numbers identical to the source (Items … Status)", same)
check("Gauge Data values identical to the source", [orig["Gauge Data"][f"B{r}"].value for r in range(3, 13)] ==
      [base["Gauge Data"][f"B{r}"].value for r in range(3, 13)])
with zipfile.ZipFile(SRC) as a, zipfile.ZipFile(OUT) as b:
    charts_same = all(a.read(n) == b.read(n) for n in a.namelist() if n.startswith(("xl/charts/", "xl/drawings/")))
check("All 10 gauge charts byte-identical to the source (still linked to Gauge Data)", charts_same)
t = out_f["Tracker"]
check("Tracker header has 'Lead approved' between Notes and Score",
      [t.cell(row=4, column=c).value for c in range(7, 11)] == ["Notes / Evidence", "Lead approved", "Score", "Overdue"])
check("Freeze panes = D5 (Pillar, Item #, Action item and header stay visible), as in the source", t.freeze_panes == "D5")
blocks = {}
for r in range(5, 201):
    p = t[f"A{r}"].value
    if p and not t[f"C{r}"].value:
        blocks[p] = blocks.get(p, 0) + 1
check("5 spare rows reserved for every one of the 9 pillars", blocks == {p: 5 for p in ["AM", "PM", "FSQ", "EHS", "LEAD", "E&T", "VO", "IM", "SC"]}, str(blocks))
check("Empty spare rows are not counted as items (total still 32)", db["E15"].value == 32)
dvs = {str(dv.sqref): dv.formula1 for dv in t.data_validations.dataValidation}
check("Dropdowns: Pillar, Status, Lead approved (Yes/No), date check", dvs.get("H5:H200") == '"Yes,No"' and "D5:D200" in dvs
      and "A5:A200" in dvs and "F5:F200" in dvs, str(dvs))
check("Only one sheet tab selected (no accidental sheet grouping)",
      sum(bool(ws.sheet_view.tabSelected) for ws in out_f) <= 1)

# --------------------------------------------------------------- scenarios
w = edited({"D5": "Complete", "H5": "Yes",                    # AM-1 complete + approved
            "D6": "Complete",                                  # AM-2 complete, not approved
            "D7": "In progress", "H7": "Yes", "F7": dt.date(2026, 11, 1),   # approved but not complete + overdue
            "C8": "New AM task", "D8": "Not started",          # spare row used
            "C90": "Task with no pillar code", "D90": "Complete"}, "scen")
d, tt = w["Plant Scorecard"], w["Tracker"]
check("Scenario: no formula errors", not errors(w), ", ".join(errors(w)[:5]))
am = [d.cell(row=6, column=c).value for c in (5, 6, 7, 8, 9, 10, 12)]
check("AM: 4 items (spare-row task counted), 2 complete, 1 in progress, 1 not started, 1 overdue",
      am[:5] == [4, 2, 1, 1, 1], str(am))
check("AM score = (2 + 0.5 × 1) ÷ 4 = 62.5%", abs(am[5] - 0.625) < 1e-9, str(am[5]))
check("Lead approved counts only completed + approved items (1, not 2)", am[6] == 1, str(am[6]))
check("Spare-row task numbered automatically (AM-4)", tt["B8"].value == "AM-4", str(tt["B8"].value))
check("Task without a pillar code is not counted (total 33 = 32 + 1 spare-row task)", d["E15"].value == 33, str(d["E15"].value))
check("Overdue flag on past target date", tt["J7"].value == "Overdue")
check("Gauges follow: AM gauge 62.5%", abs(w["Gauge Data"]["B4"].value - 0.625) < 1e-9)
check("Total lead approved = 1", d["L15"].value == 1)
w2 = edited({f"D{r}": "Complete" for r in range(5, 8)}, "bronze")
check("All AM items complete -> 'Bronze achieved'", w2["Plant Scorecard"]["K6"].value == "Bronze achieved")
cf = {str(r.sqref): len(r.rules) for r in out_f["Tracker"].conditional_formatting}
check("Highlight rules present: status, overdue, lead approval flags, missing status / pillar",
      cf.get("H5:H200") == 4 and cf.get("D5:D200") == 4 and cf.get("A5:A200") == 1, str(cf))
print(f"\n{sum(RES)}/{len(RES)} passed")
