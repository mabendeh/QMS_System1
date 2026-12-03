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


def hdr_rows(ws):
    return [r for r in range(1, 200) if ws[f"B{r}"].value == "Plant #"]


def trow(ws, plant, item):
    return next(r for r in range(5, 1201) if ws[f"A{r}"].value == plant and ws[f"C{r}"].value == item)


src = load_workbook(FILE)
base = recalc(FILE, "base")
check("No formula errors", not errors(base), ", ".join(errors(base)[:5]))
check("Visible sheets: Regional Scorecard, Plant Dashboard, Tracker, Plants",
      [ws.title for ws in base if ws.sheet_state == "visible"] == ["Regional Scorecard", "Plant Dashboard", "Tracker", "Plants"])
pl = base["Plants"]
check("7 plants with numbers, locations and plant managers from the list",
      [(pl[f"A{r}"].value, pl[f"B{r}"].value) for r in range(5, 12)] ==
      [(1100, "San Antonio, TX"), (1200, "Duncanville, TX"), (1400, "Prosperity, SC"), (1600, "Denton, TX"),
       (2800, "Carlstadt, NJ"), (2900, "Dallas, TX"), (3100, "SLC, UT")])
R = base["Regional Scorecard"]
check("Region: 7 plants, 224 items (32 per plant)", R["E11"].value == 7 and R["F11"].value == 224)
PF = hdr_rows(R)[0] + 1
HF = hdr_rows(R)[1] + 1
check("Each plant row shows 32 items", all(R[f"I{r}"].value == 32 for r in range(PF, PF + 7)))
check("Unassigned plants visible as 'Unassigned' until a division is picked", R["E10"].value == 7 and R[f"G{PF}"].value == "Unassigned")
check("Spare rows not counted (5 per pillar per plant exist)",
      sum(1 for r in range(5, 1201) if src["Tracker"][f"A{r}"].value == 1200 and not src["Tracker"][f"D{r}"].value) == 45)
check("Plant Dashboard opens on 1200 Duncanville with 32 items", base["Plant Dashboard"]["E15"].value == 32
      and "Duncanville" in base["Plant Dashboard"]["E2"].value)

t = src["Tracker"]
ch = {("Plants", "D5"): "Dry Mix / Frozen", ("Plants", "D6"): "North America Bakery & PDC", ("Plants", "D7"): "Tortilla",
      ("Plants", "D8"): "North America Bakery & PDC", ("Plants", "D9"): "Dry Mix / Frozen", ("Plants", "D10"): "Tortilla",
      ("Plants", "D11"): "North America Bakery & PDC",
      ("Plants", "A12"): 4100, ("Plants", "B12"): "Test plant, EU", ("Plants", "D12"): "Europe", ("Plants", "E12"): "Yes"}
for item in ("AM-1", "AM-2", "AM-3"):                       # 1200: AM complete (2 approved)
    ch[("Tracker", f"E{trow(t, 1200, item)}")] = "Complete"
ch[("Tracker", f"I{trow(t, 1200, 'AM-1')}")] = "Yes"
ch[("Tracker", f"I{trow(t, 1200, 'AM-2')}")] = "Yes"
ch[("Tracker", f"E{trow(t, 1200, 'PM-1')}")] = "In progress"
ch[("Tracker", f"G{trow(t, 1200, 'PM-1')}")] = dt.date(2026, 11, 1)
ch[("Tracker", f"E{trow(t, 1100, 'FSQ-1')}")] = "Complete"
spare = next(r for r in range(5, 1201) if t[f"A{r}"].value == 1100 and t[f"B{r}"].value == "AM" and not t[f"D{r}"].value)
ch[("Tracker", f"D{spare}")] = "New 1100 AM task"
ch[("Tracker", f"E{spare}")] = "Not started"
ch[("Tracker", "A700")] = 4100
ch[("Tracker", "B700")] = "AM"
ch[("Tracker", "D700")] = "Europe plant first task"
ch[("Tracker", "E700")] = "In progress"
ch[("Plant Dashboard", "D2")] = 1100
w, wpath = edited(ch, "scen")
R, P = w["Regional Scorecard"], w["Plant Dashboard"]
check("Scenario: no formula errors", not errors(w), ", ".join(errors(w)[:5]))
row = {R[f"B{r}"].value: [R.cell(row=r, column=c).value for c in range(9, 17)] for r in range(PF, PF + 15) if R[f"B{r}"].value}
check("1200: 32 items, 3 complete, 1 in progress, 1 overdue, 2 lead approved, score (3+0.5)/32",
      row[1200][:6] == [32, 3, 1, 28, 1, 2] and abs(row[1200][6] - 3.5 / 32) < 1e-9, str(row[1200]))
check("1100: spare-row task counted (33 items), 1 complete", row[1100][:2] == [33, 1], str(row[1100]))
check("New Europe plant 4100 appears with its task (1 item, in progress)", row.get(4100, [None])[:3] == [1, 0, 1], str(row.get(4100)))
div = {R[f"B{r}"].value: [R.cell(row=r, column=c).value for c in range(5, 13)] for r in range(6, 12)}
check("Division 'North America Bakery & PDC' = 3 plants, 96 items, 3 complete",
      div["North America Bakery & PDC"][:3] == [3, 96, 3], str(div["North America Bakery & PDC"]))
check("Division 'Dry Mix / Frozen' = 2 plants, 65 items", div["Dry Mix / Frozen"][:2] == [2, 65], str(div["Dry Mix / Frozen"]))
check("Division 'Europe' = 1 plant", div["Europe"][0] == 1)
check("Unassigned now 0 plants", div["Unassigned"][0] == 0)
check("Region total = sum of divisions (8 plants, 226 items)", div["REGION TOTAL"][:2] == [8, 226], str(div["REGION TOTAL"]))
heat = {R[f"B{r}"].value: [R.cell(row=r, column=c).value for c in range(5, 16)] for r in range(HF, HF + 15) if R[f"B{r}"].value}
check("Heat map: 1200 AM = 100% and pillars at Bronze '1 of 9'", heat[1200][0] == 1 and heat[1200][10] == "1 of 9", str(heat[1200]))
check("Heat map: 1200 PM = (0.5)/3", abs(heat[1200][1] - 0.5 / 3) < 1e-9)
check("Plant Dashboard switches to 1100 San Antonio (33 items, AM has 4)", P["E15"].value == 33 and P["E6"].value == 4
      and "San Antonio" in P["E2"].value, str(P["E15"].value))
check("Gauges follow the selected plant and the region", abs(w["Gauge Data"]["B8"].value - P["J15"].value) < 1e-9
      and abs(w["Gauge Data"]["B3"].value - R["L11"].value) < 1e-9)
G = w["Gauge Data"]
check("Plant gauges: one gauge per plant, value = plant score (1200 and new plant 4100)",
      abs(G["B21"].value - 3.5 / 32) < 1e-9 and abs(G["B27"].value - 0.5) < 1e-9 and G["B28"].value in (None, ""), str([G[f"B{x}"].value for x in range(20, 29)]))
check("Plant gauge labels show plant and status", str(R["F17"].value).startswith("1200 · Duncanville") and R["F18"].value == "At risk",
      f"{R['F17'].value} / {R['F18'].value}")
cs = len(load_workbook(FILE)["Regional Scorecard"]._charts)
check("Regional page has the region gauge + 15 plant gauge slots (16 charts)", cs == 16, str(cs))
w2, _ = edited({("Plants", "E5"): "No"}, "inactive")
check("Active = No removes a plant from every total (6 plants, 192 items)",
      w2["Regional Scorecard"]["E11"].value == 6 and w2["Regional Scorecard"]["F11"].value == 192)
shutil.copy(wpath, os.path.join(os.path.dirname(os.path.abspath(FILE)), "_scenario_for_render.xlsx"))
print(f"\n{sum(RES)}/{len(RES)} passed")
