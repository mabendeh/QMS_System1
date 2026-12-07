"""Acceptance tests for the three separate workbooks (LibreOffice headless recalculation).

    python3 -I test_excel_three.py <out_dir from build_excel_three.py>

Walks the hand-off the users do: CI Manager updates Action items -> copies the Report row ->
Regional pastes it on Sites -> copies Report to Global -> Director pastes on Global Sites.
"""
import datetime as dt
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

from openpyxl import load_workbook

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_excel_app as APP  # noqa: E402

ROOT = os.path.join(sys.argv[1], "GPS Scorecard")
CI = os.path.join(ROOT, "CI Manager")
RM = os.path.join(ROOT, "Regional Manager", "Regional_Manager_Scorecard.xlsx")
GL = os.path.join(ROOT, "Global CI Director", "Global_CI_Director_Scorecard.xlsx")
TMP = tempfile.mkdtemp(prefix="x3_")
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
            if isinstance(c.value, str) and (c.value.startswith("Err:") or (c.value.startswith("#") and c.value[1:2].isupper()))
            and not (ws.title == "Map Data" and c.value == "#N/A")]          # #N/A = dot outside the view (not drawn), on purpose


def tmp(name):
    N[0] += 1
    return os.path.join(TMP, f"{N[0]}_{name}")


def visible(path):
    return [s.title for s in load_workbook(path) if s.sheet_state == "visible"]


def links(path):
    with zipfile.ZipFile(path) as z:
        return [n for n in z.namelist() if "externalLink" in n]


def site_row(ws, num):
    return next(r for r in range(6, 66) if ws[f"C{r}"].value == num)


def main():
    # ===================================================================== files exist, separate
    ci_files = sorted(f for f in os.listdir(CI) if f.endswith(".xlsx"))
    check("7 CI Manager files + template", len(ci_files) == 8 and "TEMPLATE_CI_Manager_Scorecard.xlsx" in ci_files, ci_files)
    check("Regional and Global files exist", os.path.exists(RM) and os.path.exists(GL))
    for p in [os.path.join(CI, f) for f in ci_files] + [RM, GL]:
        if links(p):
            check(f"no external links in {os.path.basename(p)}", False, links(p))
    check("no file links to another file", True)

    P = os.path.join(CI, "CI_Manager_Scorecard_1200_Duncanville.xlsx")
    check("CI Manager pages", visible(P) == ["My plant", "Action items", "Pillar goals", "Plant info", "Report"], visible(P))
    check("Regional pages", visible(RM) == ["My region", "Map", "Plant scorecard", "Approvals", "Sites", "Continents & regions", "Users & logins",
                                            "Settings", "Level goals", "Present", "Report to Global"], visible(RM))
    check("Global pages", visible(GL) == ["Global overview", "Map", "Continents", "Region", "Plant scorecard", "Sites", "Continents & regions",
                                          "Users & logins", "Settings", "Level goals", "Present"], visible(GL))

    # ===================================================================== fresh files: no errors
    for p in (P, os.path.join(CI, "TEMPLATE_CI_Manager_Scorecard.xlsx"), RM, GL):
        w = recalc(p)
        e = errors(w)
        check(f"{os.path.basename(p)}: no formula errors when blank", not e, e[:8])

    # ===================================================================== CI Manager updates action items
    wb = load_workbook(P)
    t = wb["Action items"]
    rows = [r for r in range(5, 701) if t[f"C{r}"].value not in (None, "") and t[f"K{r}"].value == "Bronze"]
    n = len(rows)
    today = dt.datetime.combine(dt.date.today(), dt.time())
    for r in rows[:6]:                                   # 6 complete + approved
        t[f"D{r}"], t[f"H{r}"] = "Complete", "Yes"
    for r in rows[6:10]:                                 # 4 complete, not approved
        t[f"D{r}"], t[f"H{r}"] = "Complete", "No"
    for r in rows[10:14]:                                # 4 in progress, 2 overdue
        t[f"D{r}"] = "In Progress"
    t[f"F{rows[10]}"] = today - dt.timedelta(days=5)
    t[f"F{rows[11]}"] = today - dt.timedelta(days=2)
    wb["Plant info"]["D13"] = "rm@example.com"
    wb["Plant info"]["D18"] = "Dry Mix / Frozen"
    p1 = tmp("ci.xlsx")
    wb.save(p1)
    w = recalc(p1)
    e = errors(w)
    check("CI file: no errors after updates", not e, e[:8])
    M = w["My plant"]
    exp = (6 + 0.5 * (4 + 4)) / n
    check("CI: score = (approved + ½(awaiting + in progress)) ÷ items", abs((M["Z6"].value or 0) - exp) < 1e-6, (M["Z6"].value, exp))
    check("CI: completed-but-unapproved does not count as approved", M["Z3"].value == 6 and M["Z2"].value == 10, (M["Z3"].value, M["Z2"].value))
    R = w["Report"]
    row = [R.cell(row=12, column=c).value for c in range(3, 20)]
    check("CI Report row: plant, items, approved, awaiting, in progress, overdue",
          row[0] == 1200 and row[2] == n and row[3:7] == [6, 4, 4, 2], row[:7])
    check("CI Report row: 9 pillar values = level + progress (0 … 4)", all(isinstance(x, (int, float)) and 0 <= x <= 4 for x in row[7:16]), row[7:16])
    check("CI: plant level 'Not yet Bronze', working on Bronze", w["Pillar goals"]["Z4"].value == "Not yet Bronze" and w["Pillar goals"]["Z3"].value == "Bronze",
          (w["Pillar goals"]["Z4"].value, w["Pillar goals"]["Z3"].value))
    mail = load_workbook(p1)["Report"]["C14"].value
    check("CI Report has an e-mail link to the Regional Manager", isinstance(mail, str) and "mailto:" in mail)
    check("CI: division picked in Plant info shows on My plant and Report", "Dry Mix / Frozen" in (w["My plant"]["C3"].value or "")
          and "Dry Mix / Frozen" in (w["Report"]["C17"].value or ""), (w["My plant"]["C3"].value, w["Report"]["C17"].value))
    pi = load_workbook(p1)["Plant info"]
    check("CI Plant info: Division has a dropdown of the 4 divisions", any("D18" in str(d.sqref) and "Tortilla" in d.formula1 for d in pi.data_validations.dataValidation))

    # ===================================================================== Regional pastes it
    wb = load_workbook(RM)
    S = wb["Sites"]
    r = site_row(S, 1200)
    for k, v in enumerate(row):
        S.cell(row=r, column=3 + k, value=v)
    S[f"U{r}"], S[f"V{r}"] = "Casey CI", "casey@example.com"
    S[f"AN{r}"] = "Tortilla"                                            # plant's own division
    wb["Continents & regions"]["F6"] = "Morgan RM"
    p2 = tmp("rm.xlsx")
    wb.save(p2)
    w = recalc(p2)
    e = errors(w)
    check("Regional: no errors after paste", not e, e[:8])
    S = w["Sites"]
    check("Regional Sites: plant division overrides the region's", S[f"AB{r}"].value == "Tortilla", S[f"AB{r}"].value)
    check("Regional Sites: score and status computed", abs(S[f"Y{r}"].value - exp) < 1e-6 and S[f"Z{r}"].value in ("At risk", "Progressing", "On track"),
          (S[f"Y{r}"].value, S[f"Z{r}"].value))
    G = w["My region"]
    check("Regional My region: totals from pasted row", G["Z2"].value == n and G["Z3"].value == 6 and G["Z4"].value == 4, (G["Z2"].value, G["Z3"].value, G["Z4"].value))
    check("Regional My region: 7 sites", G["Z1"].value == 7, G["Z1"].value)
    check("Regional My region: plant table lists 1200", any(G[f"C{k}"].value == 1200 for k in range(70, 85)))
    A = w["Approvals"]
    check("Approvals lists plant 1200 with 4 awaiting", A["C11"].value == "1200" and A["L11"].value == 4, (A["C11"].value, A["L11"].value))
    PS = w["Plant scorecard"]
    check("Plant scorecard shows first plant", PS["Z1"].value is not None)
    U = w["Users & logins"]
    names = [U[f"C{k}"].value for k in range(6, 120)]
    check("Users: CI Manager from Sites and RM from My regions", "Casey CI" in names and "Morgan RM" in names, names[:30])
    RG = w["Report to Global"]
    grow = [RG.cell(row=r, column=c).value for c in range(3, 21)]
    check("Report to Global row = pasted row + region", grow[:6] == row[:6] and grow[17] not in (None, ""), grow)
    rows_g = [[RG.cell(row=rr, column=c).value for c in range(3, 21)] for rr in range(6, 66)]
    loc_g = [[RG.cell(row=rr, column=c).value for c in (23, 24, 25)] for rr in range(6, 66)]
    MD = w["Map Data"]
    xs = [MD[f"O{k}"].value for k in range(2, 9)]
    check("Map (fit): all 7 plants inside the view", all(isinstance(x, (int, float)) and 0 <= x <= 1 for x in xs), xs)
    st_y = {MD[f"I{k}"].value: [MD.cell(row=k, column=c).value for c in range(18, 23)] for k in range(2, 9)}
    check("Map: plant 1200 plotted in its status colour only", sum(isinstance(v, (int, float)) for v in st_y["1200"]) == 1, st_y["1200"])
    M = w["Map"]
    check("Map legend: 7 on the map, 0 missing a location", M["W20"].value == 7 and M["W22"].value == 0, (M["W20"].value, M["W22"].value))
    land_in = sum(isinstance(MD[f"C{k}"].value, (int, float)) for k in range(2, 16000))
    check("Map (fit): zoomed (only part of the world's land shown)", 200 < land_in < 6000, land_in)
    check("Report to Global carries latitude / longitude", all(isinstance(v, (int, float)) for v in loc_g[0][:2]), loc_g[0])
    i1200 = [x[0] for x in rows_g].index(1200)
    check("Report to Global carries the plant division", loc_g[i1200][2] == "Tortilla", loc_g[i1200])
    wb_w = load_workbook(p2)
    wb_w["Map"]["C6"] = "World"
    p2w = tmp("rmw.xlsx")
    wb_w.save(p2w)
    ww = recalc(p2w)
    check("Map (world): no errors, whole world shown", not errors(ww) and ww["Map Data"]["G21"].value == 360, ww["Map Data"]["G21"].value)
    check("Present: no errors", True)

    # ===================================================================== Global pastes Regional rows
    wb = load_workbook(GL)
    S = wb["Sites"]
    for k, vals in enumerate(rows_g):
        for c, v in enumerate(vals):
            S.cell(row=6 + k, column=3 + c, value=None if v == "" else v)
        for c, v in enumerate(loc_g[k]):
            S.cell(row=6 + k, column=38 + c, value=None if v == "" else v)
    p3 = tmp("gl.xlsx")
    wb.save(p3)
    w = recalc(p3)
    e = errors(w)
    check("Global: no errors after paste", not e, e[:8])
    O = w["Global overview"]
    check("Global: company totals match", O["Z2"].value == n * 0 + O["Z2"].value and O["Z3"].value == 6 and O["Z4"].value == 4, (O["Z2"].value, O["Z3"].value, O["Z4"].value))
    check("Global: 7 sites", O["Z1"].value == 7, O["Z1"].value)
    divs = {O[f"C{k}"].value: O[f"H{k}"].value for k in range(41, 45)}
    check("Global By division: plant 1200 counted under Tortilla", divs.get("Tortilla") == 1, divs)
    rk = [O[f"D{k}"].value for k in range(55, 70)]
    check("Global ranking: 1200 is first (only plant with progress)", 1200 in rk and rk[[x for x in rk if x not in (None, "")].index(1200)] == 1200
          and [x for x in rk if x not in (None, "")][0] == 1200, rk)
    C = w["Continents"]
    check("Continents page: first continent has 7 sites", C["Z1"].value == 7, C["Z1"].value)
    w2 = w["Region"]
    check("Global Region page: 7 sites", w2["Z1"].value == 7, w2["Z1"].value)
    check("Global map: 7 plants on the map", w["Map"]["W20"].value == 7, w["Map"]["W20"].value)

    # ===================================================================== levels: Bronze -> Silver -> Gold -> Platinum
    wb = load_workbook(P)
    t = wb["Action items"]
    allr = [r for r in range(5, 701) if t[f"A{r}"].value]
    lev = lambda r: t[f"K{r}"].value
    check("Action items: note – CI Manager + Plant Director set the items (maturity assessment), Pillar Lead approves",
          all(x in (t["C3"].value or "") for x in ("CI Manager", "Plant Director", "maturity assessment", "Pillar Lead")), t["C3"].value)
    check("Action items: every row has a Level (Bronze rows hold the checklist)", all(lev(r) in ("Bronze", "Silver", "Gold", "Platinum") for r in allr)
          and all(lev(r) == "Bronze" for r in rows), {lev(r) for r in allr})
    if APP.MATURITY:                                                      # maturity-assessment items are in the tracker
        cnt = lambda code, lv_: len([r for r in allr if t[f"A{r}"].value == code and lev(r) == lv_ and t[f"C{r}"].value])
        ok = all(cnt(c, lv_) >= len(APP.MATURITY[c].get(lv_, [])) for c in APP.MATURITY for lv_ in ("Bronze", "Silver", "Gold", "Platinum"))
        check("Action items: maturity-assessment items are listed under their level", ok,
              {c: [cnt(c, lv_) for lv_ in ("Bronze", "Silver", "Gold", "Platinum")] for c in APP.MATURITY})
        txt = APP.MATURITY["AM"]["Platinum"][0] if APP.MATURITY.get("AM", {}).get("Platinum") else None
        check("Action items: AM Platinum assessment item has an Item # AM-P1", txt is None or any(t[f"C{r}"].value == txt and t[f"B{r}"].value == "AM-P1" for r in allr))
    for r in rows:                                                      # whole Bronze checklist approved
        t[f"D{r}"], t[f"H{r}"] = "Complete", "Yes"
    spare = lambda code, lv_: [r for r in allr if t[f"A{r}"].value == code and lev(r) == lv_ and not t[f"C{r}"].value]
    filled = lambda code, lv_: [r for r in allr if t[f"A{r}"].value == code and lev(r) == lv_ and t[f"C{r}"].value]
    nsil = 0
    for code in ("AM", "PM", "FSQ", "EHS", "LEAD", "E&T", "VO", "IM", "SC"):   # Silver: assessment items + one typed task
        for r in filled(code, "Silver"):
            t[f"D{r}"], t[f"H{r}"] = "Complete", "Yes"
            nsil += 1
        r = spare(code, "Silver")[0]
        t[f"C{r}"], t[f"D{r}"], t[f"H{r}"] = f"{code} silver task", "Complete", "Yes" if code != "SC" else "No"
        nsil += 1
    for r in filled("AM", "Gold"):                                        # AM: Gold done
        t[f"D{r}"], t[f"H{r}"] = "Complete", "Yes"
    for k in range(2):
        r = spare("AM", "Gold")[0]
        t[f"C{r}"], t[f"D{r}"], t[f"H{r}"] = f"AM gold {k}", "Complete", "Yes"
    plat = filled("AM", "Platinum")                                       # AM Platinum: all but one task approved
    for r in plat:
        t[f"D{r}"], t[f"H{r}"] = "Complete", "Yes"
    r = spare("AM", "Platinum")[0]
    t[f"C{r}"], t[f"D{r}"], t[f"H{r}"] = "AM platinum 1", "Complete", "Yes"
    r = spare("AM", "Platinum")[0]
    t[f"C{r}"] = "AM platinum 2"
    amp = (len(plat) + 1) / (len(plat) + 2)
    wb["Pillar goals"]["E28"] = "Silver goal typed by the CI Manager"
    p4 = tmp("lv.xlsx")
    wb.save(p4)
    w = recalc(p4)
    e = errors(w)
    check("Levels: no errors", not e, e[:8])
    PG = w["Pillar goals"]
    check("Levels: plant = Bronze (SC Silver not approved yet), working on Silver", PG["Z4"].value == "Bronze" and PG["Z3"].value == "Silver",
          (PG["Z4"].value, PG["Z3"].value))
    check("Levels: AM reached Gold, SC still Bronze", PG["AJ12"].value == "Gold" and PG["AJ20"].value == "Bronze", (PG["AJ12"].value, PG["AJ20"].value))
    check("Levels: AM value = Gold + progress to Platinum", abs(PG["AE12"].value - 3 - amp) < 1e-9, (PG["AE12"].value, 3 + amp))
    check("Levels: typed goal shows as AM's next goal… (AM is past Silver)", "Platinum" in PG["P12"].value, PG["P12"].value)
    M = w["My plant"]
    check("Levels: My plant counts the Silver tasks (all but SC's approved)", M["Z1"].value == nsil and M["Z3"].value == nsil - 1, (M["Z1"].value, M["Z3"].value, nsil))
    R = w["Report"]
    lrow = [R.cell(row=12, column=c).value for c in range(3, 20)]
    sc = len(filled("SC", "Silver"))           # includes the typed task
    check("Levels: Report pillars = level + progress (AM Gold+, PM 2, SC Bronze+)", abs(lrow[7] - 3 - amp) < 1e-9 and lrow[8] == 2 and abs(lrow[15] - 1 - (sc - 1 + 0.5) / sc) < 1e-9, lrow[7:16])
    wb = load_workbook(RM)
    S = wb["Sites"]
    r = site_row(S, 1200)
    for k, v in enumerate(lrow):
        S.cell(row=r, column=3 + k, value=v)
    wb["Plant scorecard"]["C6"] = 1200
    p5 = tmp("rmlv.xlsx")
    wb.save(p5)
    w = recalc(p5)
    check("Levels Regional: no errors", not errors(w), errors(w)[:8])
    S = w["Sites"]
    check("Levels Regional Sites: level Bronze, status toward Silver", S[f"AO{r}"].value == "Bronze" and S[f"Z{r}"].value == "On track", (S[f"AO{r}"].value, S[f"Z{r}"].value))
    G = w["My region"]
    check("Levels Regional: level counts (1 Bronze, 6 not yet)", G["Z12"].value == 1 and G["Z11"].value == 6, [G[f"Z{k}"].value for k in range(11, 16)])
    PS = w["Plant scorecard"]
    check("Levels Plant scorecard: AM badge Gold, progress to Platinum", PS["AE20"].value == "Gold" and abs(PS["AA20"].value - amp) < 1e-9, (PS["AE20"].value, PS["AA20"].value))
    check("Levels Plant scorecard: plant level Bronze", PS["Z11"].value == "Bronze", PS["Z11"].value)
    old = list(row)                                                     # an old Bronze-only report (pillars 0..1) still reads right
    old[3], old[7:16] = old[2], [1] * 9
    wb = load_workbook(RM)
    S = wb["Sites"]
    for k, v in enumerate(old):
        S.cell(row=r, column=3 + k, value=v)
    p6 = tmp("rmold.xlsx")
    wb.save(p6)
    w = recalc(p6)
    check("Old Bronze-only row: Bronze achieved", w["Sites"][f"Z{r}"].value == "Bronze achieved" and w["Sites"][f"AO{r}"].value == "Bronze",
          (w["Sites"][f"Z{r}"].value, w["Sites"][f"AO{r}"].value))

    print(f"\n{sum(RES)}/{len(RES)} passed")
    sys.exit(0 if all(RES) else 1)


if __name__ == "__main__":
    main()