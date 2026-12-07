"""Checks for the DEMO set (LibreOffice recalculation).

    python3 -I test_excel_demo.py <out_dir from build_excel_demo.py>
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from openpyxl import load_workbook  # noqa: E402

import test_excel_three as X  # noqa: E402  (recalc / errors / check helpers; does not run its tests when imported)

ROOT = os.path.join(sys.argv[1], "GPS Scorecard DEMO")
CI, RM, GL = (os.path.join(ROOT, d) for d in ("CI Manager", "Regional Manager", "Global CI Director"))
check = X.check

ci = sorted(os.listdir(CI))
rm = sorted(os.listdir(RM))
check("48 CI Manager files", len(ci) == 48, len(ci))
check("12 Regional files", len(rm) == 12, rm)
check("file names are plain ASCII", all(f.isascii() for f in ci + rm), [f for f in ci + rm if not f.isascii()])

g = X.recalc(os.path.join(GL, "Global_CI_Director_Scorecard.xlsx"))
e = X.errors(g)
check("Global: no formula errors", not e, e[:8])
O = g["Global overview"]
check("Global: 48 sites", O["Z1"].value == 48, O["Z1"].value)
cr = g["Continents & regions"]
check("Global: every region has 4 plants", all(cr[f"I{r}"].value == 4 for r in range(6, 18)), [cr[f"I{r}"].value for r in range(6, 18)])
divs = {O[f"C{r}"].value: O[f"H{r}"].value for r in range(41, 45)}
check("Global: all 4 divisions have plants", len(divs) == 4 and all((v or 0) > 0 for v in divs.values()), divs)
sts = {O[f"V{r}"].value for r in range(55, 103)} - {None, ""}
check("Global: every status appears (At risk … achieved)", {"At risk", "Progressing", "On track", "Platinum achieved"} <= sts, sts)
lv = [O[f"Z{r}"].value for r in range(11, 16)]
check("Global: plants at every level (Not yet Bronze … Platinum)", all((v or 0) > 0 for v in lv) and sum(lv) == 48, lv)
lvl = {O[f"T{r}"].value for r in range(55, 103)} - {None, ""}
check("Global ranking shows the level of each plant", lvl == {"Not yet Bronze", "Bronze", "Silver", "Gold", "Platinum"}, lvl)
rk = [O[f"T{r}"].value for r in range(55, 103)]
check("Global ranking: highest level first", rk[0] == "Platinum" and rk[47] == "Not yet Bronze", (rk[0], rk[47]))
check("Global map: 48 plants on the map", g["Map"]["W20"].value == 48, g["Map"]["W20"].value)
users = [g["Users & logins"][f"C{r}"].value for r in range(6, 120)]
check("Global users: director + 12 RMs + 48 CI Managers", len([u for u in users if u]) == 61, len([u for u in users if u]))
gsum = {g["Sites"][f"C{r}"].value: g["Sites"][f"F{r}"].value for r in range(6, 54)}

ok_all, bad = True, []
for f in rm:
    w = X.recalc(os.path.join(RM, f))
    e = X.errors(w)
    M = w["My region"]
    good = not e and M["Z1"].value == 4 and w["Map"]["W20"].value == 4
    for r in range(6, 10):
        num = w["Sites"][f"C{r}"].value
        good &= gsum.get(num) == w["Sites"][f"F{r}"].value
    if not good:
        ok_all = False
        bad.append((f, e[:3], M["Z1"].value))
check("12 Regional files: no errors, 4 plants, map, same numbers as Global", ok_all, bad)

w = X.recalc(os.path.join(CI, "CI_Manager_Scorecard_1200_Duncanville.xlsx"))
e = X.errors(w)
R = w["Report"]
check("CI file 1200: no errors, report matches Global", not e and R["F12"].value == gsum[1200], (e[:3], R["F12"].value, gsum[1200]))
PG = w["Pillar goals"]
check("CI file 1200: Pillar goals has the demo goals and a plant level", ("Sustain" in (PG["E25"].value or "") or "maturity assessment" in (PG["E25"].value or "")) and PG["Z4"].value in ("Not yet Bronze", "Bronze", "Silver", "Gold", "Platinum"),
      (PG["E25"].value, PG["Z4"].value))
print(f"\n{sum(X.RES)}/{len(X.RES)} passed")
sys.exit(0 if all(X.RES) else 1)
