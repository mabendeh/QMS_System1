"""Acceptance tests for Regional_Scorecard.xlsx (LibreOffice headless recalculation).

    python3 -I test_regional_scorecard.py <Regional_Scorecard.xlsx>
"""
import datetime as dt
import os
import shutil
import subprocess
import sys
import tempfile

from openpyxl import load_workbook

FILE = sys.argv[1]
TMP = tempfile.mkdtemp(prefix="rsc_")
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
    wb = load_workbook(FILE)
    for (sheet, ref), v in changes.items():
        wb[sheet][ref] = v
    p = os.path.join(TMP, tag + ".xlsx")
    wb.save(p)
    return recalc(p, tag), p


def table(R):
    """Rows of the 'By plant' table: {plant#: [items, complete, in progress, not started, overdue, approved, score, status]}."""
    h = next(r for r in range(1, 120) if R[f"B{r}"].value == "Plant #")
    out = {}
    for r in range(h + 1, h + 16):
        if R[f"B{r}"].value not in (None, ""):
            out[R[f"B{r}"].value] = [R.cell(row=r, column=c).value for c in range(7, 15)]
    return out, h


def trow(ws, slot, item):
    """Tracker row of item in plant slot (0-based) — blocks are 77 rows (32 items + 45 spare)."""
    return next(r for r in range(5 + slot * 77, 5 + (slot + 1) * 77) if ws[f"C{r}"].value == item)


src = load_workbook(FILE)
base = recalc(FILE, "base")
check("No formula errors", not errors(base), ", ".join(errors(base)[:5]))
check("Visible sheets: Regional Scorecard, Plant Dashboard, Tracker, Plants",
      [ws.title for ws in base if ws.sheet_state == "visible"] == ["Regional Scorecard", "Plant Dashboard", "Tracker", "Plants"])
R = base["Regional Scorecard"]
check("No division table or division wording anywhere",
      not any("ivision" in str(c.value) for ws in base for row in ws.iter_rows() for c in row if c.value))
pl = base["Plants"]
check("7 plants preloaded in 'Region 1' with plant #, location and manager",
      [(pl[f"A{r}"].value, pl[f"B{r}"].value, pl[f"C{r}"].value) for r in range(5, 8)] ==
      [("Region 1", 1100, "San Antonio, TX"), ("Region 1", 1200, "Duncanville, TX"), ("Region 1", 1400, "Prosperity, SC")])
check("Region overall line: 7 plants, 224 items", R["E6"].value == 7 and R["F6"].value == 224, f"{R['E6'].value} {R['F6'].value}")
rows, _ = table(R)
check("By-plant table lists the 7 plants with 32 items each", sorted(rows) == [1100, 1200, 1400, 1600, 2800, 2900, 3100]
      and all(v[0] == 32 for v in rows.values()))
check("Region gauge + 15 plant gauge slots", len(src["Regional Scorecard"]._charts) == 16)
check("40 plant slots on Plants, 10 region names", src["Plants"]["F44"].value is not None and src["Plants"]["I14"].value is None)
check("Tracker has a ready block for every plant slot (40 × 77 rows)", src["Tracker"]["A3084"].value is not None
      and "Plants!$B$44" in str(src["Tracker"]["A3084"].value))

# ------------- scenario: progress, add plants to Region 1 (to 11), add Region 2 with one plant
t = src["Tracker"]
ch = {}
for item in ("AM-1", "AM-2", "AM-3"):
    ch[("Tracker", f"E{trow(t, 1, item)}")] = "Complete"          # slot 1 = 1200
ch[("Tracker", f"I{trow(t, 1, 'AM-1')}")] = "Yes"
ch[("Tracker", f"E{trow(t, 1, 'PM-1')}")] = "In progress"
ch[("Tracker", f"G{trow(t, 1, 'PM-1')}")] = dt.date(2026, 11, 1)
for k, num in enumerate((4100, 4200, 4300, 4400)):                # Region 1 grows to 11 plants
    r = 12 + k
    ch.update({("Plants", f"A{r}"): "Region 1", ("Plants", f"B{r}"): num, ("Plants", f"C{r}"): f"Test {num}",
               ("Plants", f"D{r}"): f"Manager {num}", ("Plants", f"E{r}"): "Yes"})
ch[("Plants", "I6")] = "Region 2"
ch.update({("Plants", "A16"): "Region 2", ("Plants", "B16"): 5100, ("Plants", "C16"): "Europe test",
           ("Plants", "D16"): "Mgr EU", ("Plants", "E16"): "Yes"})
ch[("Tracker", f"E{trow(t, 11, 'AM-1')}")] = "In progress"        # slot 11 = 5100
ch[("Plant Dashboard", "D2")] = 4100
w, wpath = edited(ch, "scen")
R, P = w["Regional Scorecard"], w["Plant Dashboard"]
check("Scenario: no formula errors", not errors(w), ", ".join(errors(w)[:5]))
rows, _ = table(R)
check("Region 1 now shows 11 plants (new plants appear automatically)", len(rows) == 11 and R["E6"].value == 11, str(sorted(rows)))
check("New plant 4100 got its 32 Bronze items automatically", rows.get(4100, [0])[0] == 32)
check("1200: 3 complete, 1 in progress, 1 overdue, 1 lead approved, score 3.5/32",
      rows[1200][:6] == [32, 3, 1, 28, 1, 1] and abs(rows[1200][6] - 3.5 / 32) < 1e-9, str(rows[1200]))
check("Region 2 plant is not in the Region 1 view", 5100 not in rows)
check("Region 1 score = all its plants: (3 + 0.5) / (11 × 32)", abs(R["K6"].value - 3.5 / 352) < 1e-9, str(R["K6"].value))
G = w["Gauge Data"]
check("11 plant gauges filled, slots 12-15 empty", all(G[f"B{x}"].value not in (None, "") for x in range(20, 31))
      and all(G[f"B{x}"].value in (None, "") for x in range(31, 35)))
check("Region gauge = region score", abs(G["B3"].value - R["K6"].value) < 1e-9)
pl = w["Plants"]
check("Regions list: Region 1 = 11 plants, Region 2 = 1 plant with its score", pl["J5"].value == 11 and pl["J6"].value == 1
      and abs(pl["K6"].value - 0.5 / 32) < 1e-9, f"{pl['J5'].value} {pl['J6'].value} {pl['K6'].value}")
check("Plant Dashboard shows new plant 4100 with 32 items", P["E15"].value == 32 and "Test 4100" in P["E2"].value)
w2, _ = edited({**ch, ("Regional Scorecard", "D3"): "Region 2"}, "region2")
R2 = w2["Regional Scorecard"]
rows2, _ = table(R2)
check("Selecting Region 2 switches page to its plants only (5100, score 0.5/32)",
      list(rows2) == [5100] and R2["E6"].value == 1 and abs(R2["K6"].value - 0.5 / 32) < 1e-9, str(rows2))
check("Title follows the selected region", "Region 2" in str(R2["B1"].value))
w3, _ = edited({("Plants", "E5"): "No"}, "inactive")
check("Active = No removes a plant from the region (6 plants, 192 items)", w3["Regional Scorecard"]["E6"].value == 6
      and w3["Regional Scorecard"]["F6"].value == 192)
shutil.copy(wpath, os.path.join(os.path.dirname(os.path.abspath(FILE)), "_scenario_for_render.xlsx"))
print(f"\n{sum(RES)}/{len(RES)} passed")
