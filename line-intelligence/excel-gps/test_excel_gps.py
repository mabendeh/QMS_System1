"""Acceptance tests for the Excel edition (LibreOffice headless recalculation).

    python3 -I test_excel_gps.py <out_dir from build_excel_gps.py>

Power Query is not available here, so `combine()` reproduces what the GPSData query does (read the PlantNumber and
TrackerData names of every Plant_Scorecard_*.xlsx, keep rows with an action item) and writes the result to the Data tab.
"""
import datetime as dt
import glob
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

from openpyxl import load_workbook

OUT = sys.argv[1]
PF = os.path.join(OUT, "Plant Scorecards")
ROLL = os.path.join(OUT, "GPS_Region_Global_Scorecard.xlsx")
TMP = tempfile.mkdtemp(prefix="xgps_")
PROFILE = os.path.join(TMP, "lo")
os.makedirs(os.path.join(PROFILE, "user"))
open(os.path.join(PROFILE, "user", "registrymodifications.xcu"), "w").write(
    '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry">'
    '<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse">'
    '<value>0</value></prop></item></oor:items>')
RES = []
N = [0]


def check(name, ok, detail=""):
    RES.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def recalc(path):
    N[0] += 1
    d = os.path.join(TMP, f"r{N[0]}")
    os.makedirs(d)
    p = os.path.join(d, "in.xlsx")
    shutil.copy(path, p)
    subprocess.run(["soffice", f"-env:UserInstallation=file://{PROFILE}", "--headless", "--calc", "--convert-to", "xlsx",
                    "--outdir", os.path.join(d, "out"), p], check=True, capture_output=True)
    return load_workbook(os.path.join(d, "out", "in.xlsx"), data_only=True)


def errors(wb):
    return [f"{ws.title}!{c.coordinate}" for ws in wb for row in ws.iter_rows() for c in row
            if isinstance(c.value, str) and (c.value.startswith("Err:") or (c.value.startswith("#") and c.value[1:2].isupper()))]


def name_ref(wb, name):
    sheet, ref = next(iter(wb.defined_names[name].destinations))
    return wb[sheet][ref.replace("$", "")]


def combine(folder):
    """Same as the GPSData query: one row per action item of every plant file."""
    rows = []
    for f in sorted(glob.glob(os.path.join(folder, "Plant_Scorecard_*.xlsx"))):
        wb = load_workbook(f, data_only=True)
        plant = name_ref(wb, "PlantNumber").value
        body = name_ref(wb, "TrackerData")[1:]
        for r in body:
            v = [c.value for c in r]
            if plant is None or v[2] in (None, "") or str(v[2]).strip() == "":
                continue
            rows.append([plant, v[0], v[1], v[2], v[3], v[4], v[5], v[7], os.path.basename(f)])
    return rows


def rollup_with(folder, edits=None, tag="x"):
    wb = load_workbook(ROLL)
    ws = wb["Data"]
    for c, h in enumerate(["Plant #", "Pillar", "Item #", "Action item", "Status", "Owner", "Target date", "RM approved", "Source file"], 1):
        ws.cell(row=1, column=c, value=h)
    for i, row in enumerate(combine(folder), start=2):
        for c, v in enumerate(row, 1):
            ws.cell(row=i, column=c, value=v)
    for (sheet, ref), v in (edits or {}).items():
        wb[sheet][ref] = v
    p = os.path.join(TMP, f"roll_{tag}.xlsx")
    wb.save(p)
    return recalc(p)


def trow(ws, item):
    return next(r for r in range(5, 201) if ws[f"B{r}"].value == item)


def edit_plant(path, changes, info=None):
    wb = load_workbook(path)
    t = wb["Tracker"]
    for item, (status, approved, target) in changes.items():
        r = trow(t, item)
        t[f"D{r}"] = status
        t[f"H{r}"] = approved
        t[f"F{r}"] = target
    for ref, v in (info or {}).items():
        wb["Plant Info"][ref] = v
    wb.save(path)


def plant_row(P, num):
    return next(r for r in range(5, 65) if P[f"A{r}"].value == num)


# ===================================================================== plant files
files = sorted(os.path.basename(f) for f in glob.glob(os.path.join(PF, "*.xlsx")))
check("7 plant files named Plant_Scorecard_<plant#>_<city>.xlsx", len(files) == 7 and "Plant_Scorecard_1200_Duncanville.xlsx" in files, str(files))
check("Template for new plants is outside the plant files folder", os.path.exists(os.path.join(OUT, "TEMPLATE_Plant_Scorecard.xlsx")))
P1200 = os.path.join(PF, "Plant_Scorecard_1200_Duncanville.xlsx")
src = load_workbook(P1200)
check("Plant file tabs: Plant Scorecard, Tracker, Plant Info (gauge helper hidden)",
      [ws.title for ws in src if ws.sheet_state == "visible"] == ["Plant Scorecard", "Tracker", "Plant Info"])
check("Approval column is 'Regional Manager approved'", src["Tracker"]["H4"].value == "Regional Manager approved")
check("Names the roll-up reads: PlantNumber, TrackerData", {"PlantNumber", "TrackerData"} <= set(src.defined_names.keys()))
with zipfile.ZipFile(P1200) as z:
    check("10 gauges kept in the plant file", len([n for n in z.namelist() if n.startswith("xl/charts/chart")]) == 10)
b = recalc(P1200)
check("Plant file: no formula errors", not errors(b), ", ".join(errors(b)[:5]))
d = b["Plant Scorecard"]
check("Title shows plant # and location", "1200 · Duncanville" in str(d["B1"].value), str(d["B1"].value))
check("Plant Info filled (1200, Duncanville, Region 1)", [b["Plant Info"][f"C{r}"].value for r in (4, 5, 6)] == [1200, "Duncanville, TX", "Region 1"])
check("32 Bronze items, 0% to start", d["E15"].value == 32 and d["J15"].value == 0)

work = os.path.join(TMP, "plants")
shutil.copytree(PF, work)
W1200 = os.path.join(work, "Plant_Scorecard_1200_Duncanville.xlsx")
edit_plant(W1200, {"AM-1": ("Complete", "Yes", None), "AM-2": ("Complete", None, None), "AM-3": ("Complete", "No", None),
                   "PM-1": ("In progress", None, dt.date(2027, 6, 1))})
b = recalc(W1200)
d = b["Plant Scorecard"]
check("3 complete, 1 approved, 1 in progress → score (1 + 0.5×(2+1))/32", d["F15"].value == 3 and d["L15"].value == 1
      and abs(d["J15"].value - 2.5 / 32) < 1e-9, f"{d['F15'].value} {d['L15'].value} {d['J15'].value}")
check("Tracker row score: approved 1, awaiting 0.5", b["Tracker"][f"I{trow(b['Tracker'], 'AM-1')}"].value == 1
      and b["Tracker"][f"I{trow(b['Tracker'], 'AM-2')}"].value == 0.5)
am = [f"AM-{k}" for k in range(1, 20) if any(load_workbook(W1200)["Tracker"][f"B{r}"].value == f"AM-{k}" for r in range(5, 201))]
tmp1 = os.path.join(TMP, "bronze.xlsx")
shutil.copy(W1200, tmp1)
edit_plant(tmp1, {i: ("Complete", "Yes", None) for i in am})
check("A pillar is Bronze only when every item is complete AND approved", recalc(tmp1)["Plant Scorecard"]["K6"].value == "Bronze achieved")
edit_plant(tmp1, {am[-1]: ("Complete", None, None)})
check("…one item still waiting for approval → not Bronze", recalc(tmp1)["Plant Scorecard"]["K6"].value != "Bronze achieved")
t = recalc(os.path.join(OUT, "TEMPLATE_Plant_Scorecard.xlsx"))
check("Template: empty Plant Info, title asks to fill it in", t["Plant Info"]["C4"].value is None and "fill in Plant Info" in str(t["Plant Scorecard"]["B1"].value))

# ===================================================================== roll-up
r0 = load_workbook(ROLL)
check("Roll-up tabs: Global, Region, Plant View, Plants, Regions, Data, Setup",
      [ws.title for ws in r0 if ws.sheet_state == "visible"] == ["Global Scorecard", "Region Scorecard", "Plant View", "Plants", "Regions", "Data", "Setup"])
with zipfile.ZipFile(ROLL) as z:
    check("Gauges: company + 5 continents, region + 15 plants, plant + 9 pillars (32)", len([n for n in z.namelist() if n.startswith("xl/charts/chart")]) == 32)
base = recalc(ROLL)
check("Roll-up before the first refresh: no formula errors", not errors(base), ", ".join(errors(base)[:5]))
check("7 plants listed in Region 1, status 'No data' until refreshed", base["Global Scorecard"]["C6"].value == 7 and base["Global Scorecard"]["D6"].value == 0
      and base["Plants"]["R6"].value == "No data")

fresh = rollup_with(PF, tag="fresh")
G, P, RS = fresh["Global Scorecard"], fresh["Plants"], fresh["Region Scorecard"]
check("After refresh: 7 plants reporting, 224 items, 0%", G["D6"].value == 7 and G["E6"].value == 224 and G["B6"].value == 0, f"{G['D6'].value} {G['E6'].value}")
check("Fresh roll-up: no formula errors", not errors(fresh), ", ".join(errors(fresh)[:5]))

W1400 = os.path.join(work, "Plant_Scorecard_1400_Prosperity.xlsx")
edit_plant(W1400, {"AM-1": ("In progress", None, dt.date(2026, 1, 15))})
sc = rollup_with(work, {("Plant View", "D2"): 1200}, tag="scen")
G, P, RS, PV, RG = sc["Global Scorecard"], sc["Plants"], sc["Region Scorecard"], sc["Plant View"], sc["Regions"]
check("Scenario: no formula errors", not errors(sc), ", ".join(errors(sc)[:5]))
r = plant_row(P, 1200)
check("Plants 1200: 32 items, 3 complete, 1 approved, 2 awaiting, 1 in progress, score 2.5/32",
      [P[f"{c}{r}"].value for c in "JKLMN"] == [32, 3, 1, 2, 1] and abs(P[f"Q{r}"].value - 2.5 / 32) < 1e-9, str([P[f"{c}{r}"].value for c in "JKLMNQ"]))
check("Plants 1400: past target date and not complete → 1 overdue", P[f"P{plant_row(P, 1400)}"].value == 1)
check("Global: 1 approved, 2 awaiting RM approval, 2 in progress, 1 overdue",
      [G[f"{c}6"].value for c in "FGHI"] == [1, 2, 2, 1], str([G[f"{c}6"].value for c in "FGHI"]))
check("Company score = (1 + 0.5×(2+2)) / 224", abs(G["B6"].value - 3 / 224) < 1e-9, str(G["B6"].value))
check("Region 1 = same totals on the Regions tab", RG["F5"].value == 7 and RG["H5"].value == 1 and abs(RG["L5"].value - 3 / 224) < 1e-9)
rs_rows = {RS[f"B{k}"].value: k for k in range(53, 68) if RS[f"B{k}"].value not in (None, "")}
check("Region Scorecard lists the 7 plants with their gauges", len(rs_rows) == 7 and RS["E6"].value == 7, str(rs_rows))
k = rs_rows.get(1200)
check("Region Scorecard 1200: approved 1, awaiting 2, score 2.5/32", k and RS[f"H{k}"].value == 1 and RS[f"I{k}"].value == 2
      and abs(RS[f"M{k}"].value - 2.5 / 32) < 1e-9)
check("Plant View 1200 AM: 3 complete, 1 approved", PV["F6"].value == 3 and PV["G6"].value == 1 and PV["E15"].value == 32)
check("Continent table: North America 7 plants", G["B13"].value == "North America" and G["E13"].value == 7)

# add a region + plant
W5100 = os.path.join(work, "Plant_Scorecard_5100_Lyon.xlsx")
shutil.copy(os.path.join(OUT, "TEMPLATE_Plant_Scorecard.xlsx"), W5100)
edit_plant(W5100, {"AM-1": ("In progress", None, None)}, {"C4": 5100, "C5": "Lyon, France", "C6": "Region 2"})
add = {("Regions", "A6"): "Europe", ("Regions", "B6"): "Region 2", ("Regions", "C6"): "Europe",
       ("Plants", "A12"): 5100, ("Plants", "B12"): "Lyon, France", ("Plants", "C12"): "Region 2", ("Plants", "G12"): "Yes"}
ad = rollup_with(work, add, tag="add")
G = ad["Global Scorecard"]
eu = next(k for k in range(13, 23) if G[f"B{k}"].value == "Europe")
check("New region + plant: Europe continent shows 1 plant, 32 items", G[f"E{eu}"].value == 1 and G[f"F{eu}"].value == 32)
dv = next((k for k in range(1, 120) if G[f"B{k}"].value == "By division"), None)
divrow = next(k for k in range(dv + 2, dv + 12) if G[f"B{k}"].value == "Europe")
check("…and the Europe division shows it", G[f"E{divrow}"].value == 1)
check("Global now 8 plants, 2 regions", G["C6"].value == 8 and G["K6"].value == 2)
r2 = rollup_with(work, {**add, ("Region Scorecard", "D3"): "Region 2"}, tag="r2")
RS = r2["Region Scorecard"]
check("Region selector → Region 2 shows only 5100 (score 0.5/32)", RS["B53"].value == 5100 and RS["B54"].value in (None, "")
      and abs(RS["K6"].value - 0.5 / 32) < 1e-9, f"{RS['B53'].value} {RS['B54'].value} {RS['K6'].value}")
ina = rollup_with(work, {("Plants", "G5"): "No"}, tag="inactive")
check("Active = No takes a plant out of every total", ina["Global Scorecard"]["C6"].value == 6 and ina["Global Scorecard"]["E6"].value == 192)

# setup / query
s = rollup_with(PF, {("Setup", "C4"): r"C:\Users\me\CHG\GPS Scorecard - Plant Scorecards"}, tag="setup")["Setup"]
lines = [s[f"C{k}"].value for k in range(20, 60) if s[f"C{k}"].value is not None]
check("Setup: query lines include the folder from C4", any('FolderSetting = "C:\\Users\\me\\CHG\\GPS Scorecard - Plant Scorecards",' == str(x).strip() for x in lines))
check("Setup: query starts with 'let' and ends with 'Result'", lines[0] == "let" and lines[-1].strip() == "Result")
q = open(os.path.join(OUT, "GPS_PowerQuery.txt")).read()
check("Query reads the PlantNumber and TrackerData names", "PlantNumber" in q and "TrackerData" in q and q.count("(") == q.count(")") and q.count("{") == q.count("}"))
print(f"\n{sum(RES)}/{len(RES)} passed")
