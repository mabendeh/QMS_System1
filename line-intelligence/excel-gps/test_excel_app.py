"""Acceptance tests for the app-style Excel edition (LibreOffice headless recalculation).

    python3 -I test_excel_app.py <out_dir from build_excel_app.py>

Power Query is not available here: sim_data.combine() does what the GPSData query does.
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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sim_data  # noqa: E402

ROOT = os.path.join(sys.argv[1], "GPS Scorecard")
PF = os.path.join(ROOT, "Plant Scorecards")
APP = os.path.join(ROOT, "GPS_Scorecard.xlsx")
TMP = tempfile.mkdtemp(prefix="xapp_")
PROFILE = os.path.join(TMP, "lo")
os.makedirs(os.path.join(PROFILE, "user"))
open(os.path.join(PROFILE, "user", "registrymodifications.xcu"), "w").write(
    '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry">'
    '<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse">'
    '<value>0</value></prop></item></oor:items>')
RES, N = [], [0]


def check(name, ok, detail=""):
    RES.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""), flush=True)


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


def app_with(folder, edits=None):
    N[0] += 1
    p = os.path.join(TMP, f"app{N[0]}.xlsx")
    sim_data.fill(APP, folder, p, edits)
    return recalc(p)


def trow(ws, item):
    return next(r for r in range(5, 201) if ws[f"B{r}"].value == item)


def edit_plant(path, changes, info=None):
    wb = load_workbook(path)
    t = wb["Action items"]
    for item, (st, ap, tg) in changes.items():
        r = trow(t, item)
        t[f"D{r}"], t[f"H{r}"], t[f"F{r}"] = st, ap, tg
    for ref, v in (info or {}).items():
        wb["Plant info"][ref] = v
    wb.save(path)


def charts(path):
    with zipfile.ZipFile(path) as z:
        return len([n for n in z.namelist() if n.startswith("xl/charts/chart")])


def site_row(S, num):
    return next(r for r in range(6, 66) if S[f"C{r}"].value == num)


NAV = ["Sign in", "Global overview", "Continents", "Region", "Plant scorecard", "Approvals", "Sites", "Continents & regions",
       "Users & logins", "Settings", "Present", "Connect"]

# ===================================================================== plant file
files = sorted(os.path.basename(f) for f in glob.glob(os.path.join(PF, "*.xlsx")))
check("7 plant files + template outside the folder", len(files) == 7 and os.path.exists(os.path.join(ROOT, "TEMPLATE_Plant_Scorecard.xlsx")))
P1200 = os.path.join(PF, "Plant_Scorecard_1200_Duncanville.xlsx")
w = load_workbook(P1200)
check("Plant file pages like the app: My plant, Action items, Plant info", [s.title for s in w if s.sheet_state == "visible"] == ["My plant", "Action items", "Plant info"])
check("Sidebar menu links to every page", all(w["My plant"][f"A{4 + k}"].hyperlink is not None for k in range(3)))
check("Plant file: overall gauge + 9 pillar gauges", charts(P1200) == 10, str(charts(P1200)))
b = recalc(P1200)
check("Plant file: no formula errors", not errors(b), ", ".join(errors(b)[:6]))
m = b["My plant"]
check("Title shows the plant", "1200 · Duncanville" in str(m["C2"].value), str(m["C2"].value))
check("32 items, 0% to start", m["Z1"].value == 32 and m["Z6"].value == 0)
work = os.path.join(TMP, "plants")
shutil.copytree(PF, work)
W1200 = os.path.join(work, "Plant_Scorecard_1200_Duncanville.xlsx")
edit_plant(W1200, {"AM-1": ("Complete", "Yes", None), "AM-2": ("Complete", None, None), "AM-3": ("Complete", None, None),
                   "PM-1": ("In progress", None, dt.date(2026, 1, 10))}, {"D14": dt.date(2027, 6, 30)})
m = recalc(W1200)["My plant"]
check("Plant: 1 approved, 2 awaiting, 1 in progress → (1+0.5×3)/32", m["Z3"].value == 1 and m["Z2"].value - m["Z3"].value == 2
      and abs(m["Z6"].value - 2.5 / 32) < 1e-9, f"{m['Z2'].value} {m['Z3'].value} {m['Z6'].value}")
check("Plant: overdue counted, Bronze target countdown shown", m["Z5"].value == 1 and isinstance(m["Z8"].value, (int, float)) and m["Z8"].value > 0)

# ===================================================================== app workbook
a = load_workbook(APP)
check("App pages = the app's menu", [s.title for s in a if s.sheet_state == "visible"][:12] == NAV, str([s.title for s in a if s.sheet_state == "visible"]))
check("Every page has the sidebar menu with links", all(a[p][f"A{4 + k}"].hyperlink is not None for p in NAV for k in range(len(NAV))))
check("Status-coloured gauges on every dashboard page", charts(APP) >= 1 + 5 + 1 + 10 + 1 + 15 + 10 + 1 + 5, str(charts(APP)))
base = recalc(APP)
check("Before the first refresh: no formula errors", not errors(base), ", ".join(errors(base)[:6]))
check("7 sites in Region 1, 'No data' until refreshed", base["Global overview"]["Z1"].value == 7 and base["Sites"]["V6"].value == "No data")

W1400 = os.path.join(work, "Plant_Scorecard_1400_Prosperity.xlsx")
edit_plant(W1400, {"AM-1": ("Complete", None, None)})
sc = app_with(work)
g, s = sc["Global overview"], sc["Sites"]
check("Scenario: no formula errors", not errors(sc), ", ".join(errors(sc)[:6]))
r = site_row(s, 1200)
check("Sites 1200: 32 items, 1 approved, 2 awaiting, 1 in progress, 1 overdue, 2.5/32",
      [s[f"{c}{r}"].value for c in "NPQRT"] == [32, 1, 2, 1, 1] and abs(s[f"U{r}"].value - 2.5 / 32) < 1e-9, str([s[f"{c}{r}"].value for c in "NPQRTU"]))
check("Global: 224 items, 1 approved, 3 awaiting, company (1+0.5×4)/224", g["Z2"].value == 224 and g["Z3"].value == 1 and g["Z4"].value == 3
      and abs(g["Z7"].value - 3 / 224) < 1e-9, f"{g['Z2'].value} {g['Z3'].value} {g['Z4'].value} {g['Z7'].value}")
rank = [g.cell(row=r, column=4).value for r in range(56, 63)]
check("Site ranking: 1200 first (highest score)", rank[0] == 1200, str(rank))
check("Approvals (full view): 3 waiting, listed with plant + item", sc["Lists"]["H2"].value == 3 and sc["Approvals"]["C11"].value in ("1200", "1400"))
pl = sc["Plant scorecard"]
check("Plant scorecard defaults to the first plant and lists its 32 action items",
      pl["Z1"].value == 32 and sum(1 for r in range(1, 140) if pl[f"Q{r}"].value in ("Approved", "Awaiting")) >= 1)

# ---- roles: regional manager covering Region 2 only, CI manager of 1400
add = {("Continents & regions", "C7"): "Europe", ("Continents & regions", "D7"): "Region 2", ("Continents & regions", "E7"): "Europe",
       ("Continents & regions", "F7"): "Riley Europe", ("Continents & regions", "G7"): "riley@example.com",
       ("Continents & regions", "F6"): "Casey Central",
       ("Sites", "C13"): 5100, ("Sites", "D13"): "Lyon, France", ("Sites", "E13"): "Region 2", ("Sites", "G13"): "Jordan Lyon",
       ("Sites", "H13"): "jordan@example.com", ("Sites", "J13"): "Yes",
       ("Sites", "G7"): "Morgan Duncanville", ("Sites", "H7"): "morgan@example.com",
       ("Users & logins", "C6"): "Dana Director", ("Users & logins", "D6"): "dana@example.com"}
W5100 = os.path.join(work, "Plant_Scorecard_5100_Lyon.xlsx")
shutil.copy(os.path.join(ROOT, "TEMPLATE_Plant_Scorecard.xlsx"), W5100)
edit_plant(W5100, {"AM-1": ("Complete", None, None)}, {"D6": 5100, "D7": "Lyon, France", "D8": "Region 2"})
x = app_with(work, add)
users = [x["Lists"][f"A{k}"].value for k in range(2, 12) if x["Lists"][f"A{k}"].value]
check("Logins created from regions and sites (Director, 2 RMs, 2 CI Managers)",
      {"Dana Director", "Casey Central", "Riley Europe", "Morgan Duncanville", "Jordan Lyon"} <= set(users), str(users))
u = x["Users & logins"]
row = next(r for r in range(6, 106) if u[f"C{r}"].value == "Jordan Lyon")
check("CI Manager login: role, plant, email, and the access line for IT", u[f"E{row}"].value == "CI Manager" and u[f"H{row}"].value == 5100
      and "Plant_Scorecard_5100" in u[f"L{row}"].value and u[f"D{row}"].value == "jordan@example.com")
eu = x["Global overview"]
check("New continent card shows Europe with 1 site", any(eu[f"Z{40 + k * 3}"].value == 1 for k in range(5)))

rm = app_with(work, {**add, ("Sign in", "E12"): "Riley Europe"})
L_, R_ = rm["Lists"], rm["Region"]
check("Sign in as Regional Manager (Region 2): role and scope", L_["F4"].value == "Regional Manager" and "Region 2" in str(L_["F9"].value), f"{L_['F4'].value} {L_['F9'].value}")
check("…Region page opens on Region 2 with only plant 5100", R_["Z1"].value == 1 and "Region 2" in str(R_["C2"].value))
check("…Approvals shows only their region (1 item from 5100)", L_["H2"].value == 1 and rm["Approvals"]["C11"].value == "5100", f"{L_['H2'].value} {rm['Approvals']['C11'].value}")
check("…their plant list = 5100 only", L_["C2"].value == 5100 and L_["C3"].value in (None, ""))
ci = app_with(work, {**add, ("Sign in", "E12"): "Morgan Duncanville"})
check("Sign in as CI Manager 1200: plant page = 1200, no approvals for them", ci["Lists"]["C2"].value == 1200 and ci["Lists"]["C3"].value in (None, "")
      and ci["Lists"]["H2"].value == 2 and "1200" in str(ci["Plant scorecard"]["C2"].value))
dvf = app_with(work, {**add, ("Global overview", "C6"): "Europe"})
check("Division filter (Europe) → overview shows 1 site", dvf["Global overview"]["Z1"].value == 1)
ina = app_with(work, {("Sites", "J6"): "No"})
check("Active = No takes a site out of every total", ina["Global overview"]["Z1"].value == 6)
c = app_with(PF, {("Connect", "E6"): r"C:\Users\me\GPS Scorecard - Plant Scorecards"})["Connect"]
lines = [c[f"E{k}"].value for k in range(20, 60) if c[f"E{k}"].value is not None]
check("Connect: query uses the folder from E6", any(str(v).strip() == r'FolderSetting = "C:\Users\me\GPS Scorecard - Plant Scorecards",' for v in lines)
      and lines[0] == "let" and lines[-1].strip() == "Result")
print(f"\n{sum(RES)}/{len(RES)} passed")
