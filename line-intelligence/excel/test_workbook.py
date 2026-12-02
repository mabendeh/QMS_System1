"""Acceptance tests: recalculate both workbooks in LibreOffice and check formulas against independent Python math.

    python3 test_workbook.py      (needs LibreOffice `soffice` on PATH)
Writes test_results.md next to this file.
"""
import datetime as dt
import os
import shutil
import subprocess
import tempfile

from openpyxl import load_workbook

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "archive")
LIVE = os.path.join(ROOT, "CHG_Duncanville_Nugget_Line_Intelligence_LIVE.xlsx")
DEMO = os.path.join(ROOT, "CHG_Duncanville_Nugget_Line_Intelligence_DEMO.xlsx")
TMP = tempfile.mkdtemp(prefix="lit_")
PROFILE = os.path.join(TMP, "lo")
os.makedirs(os.path.join(PROFILE, "user"))
with open(os.path.join(PROFILE, "user", "registrymodifications.xcu"), "w") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry">'
            '<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse">'
            '<value>0</value></prop></item></oor:items>')

RESULTS = []
ALLOWED_NA = {("OEE_Summary", "AD"), ("Pareto", "E"), ("Pareto", "F"), ("Supervisor_Scorecard", "Q"),
              ("Savings_Summary", "D")}  # chart helpers use NA() so missing months plot as gaps


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def recalc(src, tag):
    d = os.path.join(TMP, tag)
    os.makedirs(d, exist_ok=True)
    tmp_src = os.path.join(d, "in_" + os.path.basename(src))
    shutil.copy(src, tmp_src)
    subprocess.run(["soffice", f"-env:UserInstallation=file://{PROFILE}", "--headless", "--calc", "--convert-to", "xlsx",
                    "--outdir", os.path.join(d, "out"), tmp_src], check=True, capture_output=True)
    return load_workbook(os.path.join(d, "out", os.path.basename(tmp_src)), data_only=True)


def modified(src, tag, edits):
    """Copy src, apply {sheet: {cell: value}} edits, recalc."""
    wb = load_workbook(src)
    for sheet, cells in edits.items():
        for ref, v in cells.items():
            wb[sheet][ref] = v
    p = os.path.join(TMP, f"{tag}.xlsx")
    wb.save(p)
    return recalc(p, tag)


def errors(wb):
    bad = []
    for ws in wb:
        for row in ws.iter_rows():
            for c in row:
                v = c.value
                if isinstance(v, str) and (v.startswith("#") and v[1:2].isupper() or v.startswith("Err:")):
                    if v == "#N/A" and (ws.title, c.column_letter) in ALLOWED_NA:
                        continue
                    bad.append(f"{ws.title}!{c.coordinate}={v}")
    return bad


def col_of(ws, header, row=5):
    for c in ws[row]:
        if c.value == header:
            return c.column_letter
    raise KeyError(header)


def rows(ws, key):
    k = col_of(ws, key)
    return [r for r in range(6, ws.max_row + 1) if ws[f"{k}{r}"].value not in (None, "")]


def approx(a, b, tol=0.01):
    return isinstance(a, (int, float)) and abs(a - b) <= tol


def settings(wb):
    ws = wb["Settings"]
    return {ws[f"B{r}"].value: ws[f"C{r}"].value for r in range(6, ws.max_row + 1) if ws[f"B{r}"].value}


def main():
    src_demo = load_workbook(DEMO)  # inputs (formulas not evaluated)
    demo = recalc(DEMO, "demo")
    live = recalc(LIVE, "live")

    # 1 - no formula errors
    for tag, wb in (("LIVE", live), ("DEMO", demo)):
        e = errors(wb)
        check(f"{tag}: no formula errors (except NA() chart gaps)", not e, "; ".join(e[:8]))

    # 2 - sheet inventory
    expected = ["README", "Dashboard", "WOR", "Settings", "Cost_Rates", "Process_Map", "Process_Steps", "SIPOC",
                "Equipment", "Icon_Library", "Parameters", "VSM", "OEE_Log", "OEE_Summary", "Material_Balance",
                "Waste_Register", "Loss_Tree", "Pareto", "Food_Safety", "Safety_Risk", "CILT", "Defect_Tags",
                "Breakdowns", "Projects", "Loss_Allocation", "Savings_Monthly", "Savings_Summary", "GPS_Pillars",
                "Pillar_Gates", "Cells", "People", "Actions", "Supervisor_Scorecard", "Evidence_Log", "Revision_Log",
                "Data_Checks", "Lists"]
    check("All 37 sheets present in both files", live.sheetnames == expected and demo.sheetnames == expected)

    # 3 - LIVE file: no demo data, missing data never shown as zero
    lw = live["Waste_Register"]
    check("LIVE: no demo records in any register",
          all(not any(c.value == "Demo" for c in ws["B"]) for ws in live if ws.title not in ("Lists",)))
    d = live["Dashboard"]
    pend = [d.cell(row=r, column=c).value for r in (6, 11, 16) for c in range(2, 20, 3)]
    check("LIVE: loss / savings / OEE / yield tiles read 'Pending Data' (not 0)",
          all(v == "Pending Data" for v in pend[:13]), str(pend[:13]))
    ps = live["Process_Steps"]
    st = [ps[f"P{r}"].value for r in rows(ps, "Step_ID")]
    check("LIVE: 101 preloaded steps, all Pending Verification", len(st) == 101 and set(st) == {"Pending Verification"},
          f"{len(st)} steps")
    names = " ".join(str(ps[f"G{r}"].value).lower() for r in rows(ps, "Step_ID"))
    check("LIVE: no baking / frying / cooking / protein steps preloaded",
          not any(w in names for w in ("bake", "oven", "fry", "fryer", "cook", "protein")))
    s = settings(live)
    check("LIVE: one 10-hour shift, Mon-Fri; annual days = 52x5 = 260",
          s["Shifts per day"] == 1 and s["Shift length"] == 10 and s["Scheduled days per week"] == 5
          and s["Annual operating days"] == 260)

    # 4 - DEMO: waste register annualization vs independent math
    sd = settings(demo)
    days = sd["Annual operating days"]
    check("DEMO: annual operating days = 52x5 - 8 holidays = 252", days == 252, str(days))
    rates = {}
    cr = src_demo["Cost_Rates"]
    for r in rows(cr, "Rate_ID"):
        rates[cr[f"A{r}"].value] = cr[f"F{r}"].value
    factor = {"per shift": days, "per day": days, "per week": 52, "per month": 12, "per year": 1, "one-time": 1}
    W_in, W_out = src_demo["Waste_Register"], demo["Waste_Register"]
    hdr = {c.value: c.column_letter for c in W_in[5]}
    tot = pot = 0
    ok = True
    for r in rows(W_in, "Description"):
        g = lambda h: W_in[f"{hdr[h]}{r}"].value
        exp = g("Qty_per_Event") * g("Frequency") * factor[g("Frequency_Basis")] * rates[g("Rate_ID")]
        got = W_out[f"{hdr['Annualized_Loss']}{r}"].value
        ok &= approx(got, exp)
        if not g("Duplicate_Of"):
            tot += exp
            pot += exp * g("Recoverable_Pct")
        else:
            ok &= W_out[f"{hdr['Counted']}{r}"].value == "No - duplicate"
    check("DEMO: every annualized loss = qty x frequency x days x rate", ok)
    dash = demo["Dashboard"]
    check("DEMO: identified losses exclude the duplicate record (LOS-0008)", approx(dash["B6"].value, tot),
          f"{dash['B6'].value} vs {tot:.2f}")
    check("DEMO: potential savings = sum(loss x recoverable %)", approx(dash["E6"].value, pot), f"{dash['E6'].value} vs {pot:.2f}")
    lt = demo["Loss_Tree"]
    area_sum = sum(lt[f"D{r}"].value or 0 for r in range(9, 19))
    check("DEMO: loss tree areas reconcile to total", approx(area_sum, tot), f"{area_sum}")
    cat_sum = sum(lt[f"D{r}"].value or 0 for r in range(23, 51))
    check("DEMO: loss tree categories reconcile to total", approx(cat_sum, tot))
    par = demo["Pareto"]
    vals = [par[f"F{r}"].value for r in range(8, 18) if par[f"F{r}"].value not in (None, "")]
    check("DEMO: Pareto top losses sorted descending, cumulative ends at 100%",
          vals == sorted(vals, reverse=True) and approx(par[f"H{7 + len(vals)}"].value, 1.0, 1e-6), f"{len(vals)} losses")

    # 5 - OEE vs independent math
    OL = src_demo["OEE_Log"]
    agg = {}
    for r in rows(OL, "Date"):
        sid = OL[f"D{r}"].value
        a = agg.setdefault(sid, [0, 0, 0, 0, 0, 0])
        pl, dn, ct, tt, gd, lb = (OL[f"{c}{r}"].value for c in "IJLMNP")
        a[0] += pl; a[1] += pl - dn; a[2] += ct * tt / 60; a[3] += tt; a[4] += gd; a[5] += gd * lb
    os_ = demo["OEE_Summary"]
    ok, rates_lb = True, {}
    for r in range(10, 260):
        sid = os_[f"A{r}"].value
        if sid in agg:
            p, o, i, t, g, glb = agg[sid]
            A, P, Q = o / p, i / o, g / t
            ok &= approx(os_[f"K{r}"].value, A, 1e-9) and approx(os_[f"L{r}"].value, P, 1e-9) \
                and approx(os_[f"M{r}"].value, Q, 1e-9) and approx(os_[f"N{r}"].value, A * P * Q, 1e-9)
            rates_lb[sid] = glb / (o / 60)
    check("DEMO: OEE = A x P x Q matches independent calculation for each step", ok and len(rates_lb) == 2)
    bn = min(rates_lb, key=rates_lb.get)
    oee = {os_[f"A{r}"].value: os_[f"N{r}"].value for r in range(10, 260) if os_[f"A{r}"].value in agg}
    check("DEMO: bottleneck = lowest demonstrated lb/hr (F-02), not lowest OEE (D-06)",
          os_["C5"].value == bn == "F-02" and min(oee, key=oee.get) == "D-06", f"OEE {oee}")
    check("DEMO: Line OEE tile = OEE at Settings step F-02", approx(dash["K11"].value, oee["F-02"], 1e-9), str(dash["K11"].value))

    # 6 - material balance
    mb = demo["Material_Balance"]
    raw = good = 0
    ok = True
    for r in rows(src_demo["Material_Balance"], "Period_Start"):
        F, H, I, J, M = (src_demo["Material_Balance"][f"{c}{r}"].value for c in "FHIJM")
        ok &= approx(mb[f"O{r}"].value, F - H - I - J - M)
        raw += F; good += H
    check("DEMO: unexplained variance = raw - good - scrap - giveaway - dWIP (rework excluded)", ok)
    check("DEMO: yield tile = total good / total raw", approx(dash["B16"].value, good / raw, 1e-9),
          f"{dash['B16'].value}")

    # 7 - projects, allocation and savings
    pj, pj_in = demo["Projects"], src_demo["Projects"]
    h = {c.value: c.column_letter for c in pj_in[5]}
    g = lambda r, k: pj[f"{h[k]}{r}"].value
    check("DEMO: PRJ-0001 measured savings = (15-8) x 3024 x $0.55", approx(g(6, "Measured_Annual_$"), 7 * 3024 * 0.55))
    check("DEMO: PRJ-0001 payback = 4500 / 11642 x 12 months", approx(g(6, "Payback_Months"), 4500 / 11642 * 12, 1e-6))
    check("DEMO: only PRJ-0001 counts to target (verified, hard, reviewer, evidence)",
          [g(r, "Counts_To_Target") for r in range(6, 11)] == ["Yes", "No", "No", "No", "No"])
    la = demo["Loss_Allocation"]
    flags = [la[f"I{r}"].value or "" for r in range(6, 11)]
    check("DEMO: LOS-0006 claimed 75% + 40% is flagged as over-allocated",
          "Over-allocated" in flags[3] and "Over-allocated" in flags[4] and not flags[0])
    ss = demo["Savings_Summary"]
    check("DEMO: hard savings projected 31,331 / approved 31,331 / implemented 27,642 / verified 11,642",
          [ss[f"{c}8"].value for c in "BCDE"] == [31331, 31331, 27642, 11642])
    check("DEMO: realized FYTD counts only Finance-verified months (4 x 970)", ss["F8"].value == 3880)
    check("DEMO: capacity recovery reported separately, not in hard savings", ss["B10"].value == 60480)
    check("DEMO: target achievement = 11,642 / 300,000", approx(ss["B20"].value, 11642 / 300000, 1e-9))

    # 8 - actions & reliability
    ac = demo["Actions"]
    asof = dt.date(2026, 11, 30)
    open_, over = 0, 0
    for r in rows(src_demo["Actions"], "Required_Action"):
        stt, due = src_demo["Actions"][f"M{r}"].value, src_demo["Actions"][f"L{r}"].value
        if stt not in ("Complete", "Verified effective", "Cancelled"):
            open_ += 1
            over += due.date() < asof if isinstance(due, dt.datetime) else due < asof
    check("DEMO: open / overdue action counts", dash["H16"].value == open_ and f"Overdue: {over}" == dash["H18"].value,
          f"{dash['H16'].value} / {dash['H18'].value}")
    eq = demo["Equipment"]
    sf = next(r for r in rows(eq, "Asset_No") if eq[f"A{r}"].value == "DEMO-SF-01")
    check("DEMO: spiral freezer MTBF = (2000 - 5 h) / 3 and MTTR = 5/3 h",
          approx(eq[f"V{sf}"].value, (2000 - 5) / 3, 1e-6) and approx(eq[f"W{sf}"].value, 5 / 3, 1e-6))
    pm = demo["Process_Map"]
    check("DEMO: process map shows first receiving step and arrows", str(pm["D9"].value).startswith("Supplier delivery")
          and pm["E9"].value == "→")
    sc = demo["Supervisor_Scorecard"]
    check("DEMO: scorecard row for Demo Supervisor populated", sc["A6"].value == "Demo Supervisor" and sc["C6"].value >= 1)
    check("DEMO: Data_Checks counts flags (> 0 with demo issues)", (demo["Data_Checks"]["C24"].value or 0) > 0,
          str(demo["Data_Checks"]["C24"].value))

    # 9 - interaction tests (edit inputs, recalc, verify everything follows)
    t = modified(DEMO, "nodemo", {"Settings": {settings_cell(src_demo, "Include demo data in dashboards"): "No"}})
    check("Toggle: Include demo = No removes demo records from every total",
          t["Dashboard"]["B6"].value == "Pending Data" and t["Savings_Summary"]["E8"].value in ("", None))
    t = modified(DEMO, "future", {"Process_Map": {"D5": "Future"}})
    cur_txt = " ".join(str(c.value) for c in demo["Process_Map"][11] if c.value)
    fut_txt = " ".join(str(c.value) for c in t["Process_Map"][11] if c.value)
    check("Map: C-07 (current-only) disappears from the future-state map", "C-07" in cur_txt and "C-07" not in fut_txt)
    t = modified(DEMO, "overlay", {"Process_Map": {"D6": "Financial loss"}})
    row12 = " ".join(str(c.value) for c in t["Process_Map"][12] if c.value)
    check("Map: financial overlay shows $ per step (D-09 = $24,948/yr)", "$24,948/yr" in row12, row12[:160])
    ps_in = src_demo["Process_Steps"]
    r1 = next(r for r in rows(ps_in, "Step_ID") if ps_in[f"A{r}"].value == "C-02")
    r2 = next(r for r in rows(ps_in, "Step_ID") if ps_in[f"A{r}"].value == "C-03")
    t = modified(DEMO, "reorder", {"Process_Steps": {f"F{r1}": 3, f"F{r2}": 2}})
    m = t["Process_Map"]
    check("Reorder: swapping Seq moves steps on the map; connections stay valid",
          "C-03" in str(m["F11"].value) and "C-02" in str(m["H11"].value)
          and not t["Process_Steps"][f"AS{r1}"].value and not t["Process_Steps"][f"AS{r2}"].value)
    t = modified(DEMO, "dupseq", {"Process_Steps": {f"F{r1}": 3}})
    check("Validation: duplicate Seq in an area is flagged", "Duplicate Seq" in str(t["Process_Steps"][f"AS{r1}"].value))
    wr = next(r for r in rows(W_in, "Description") if W_in[f"A{r}"].value == "LOS-0001")
    t = modified(DEMO, "edit", {"Waste_Register": {f"K{wr}": 240}})
    check("Edit once, update everywhere: doubling LOS-0001 qty updates register, step, tree, dashboard",
          approx(t["Dashboard"]["B6"].value, tot + 120 * 252 * 0.55)
          and approx(t["Loss_Tree"]["D12"].value, demo["Loss_Tree"]["D12"].value + 120 * 252 * 0.55))
    t = modified(DEMO, "neg", {"Waste_Register": {f"K{wr}": -5}, "OEE_Log": {"N6": 999999}})
    check("Validation: negative quantity excluded and flagged; good > total flagged",
          t["Waste_Register"][f"AM{wr}"].value == "No - pending data" and "Negative qty" in t["Waste_Register"][f"AQ{wr}"].value
          and "Good > total" in t["OEE_Log"]["AD6"].value)
    t = modified(LIVE, "liveedit", {"Settings": {settings_cell(load_workbook(LIVE), "Annual savings target (direct entry)"): 250000}})
    check("LIVE: entering the target fills the target tile; achievement stays Pending until projects exist",
          t["Dashboard"]["H11"].value == "Pending Data" and t["Dashboard"]["E11"].value == 250000)

    write_report()


def settings_cell(wb, label):
    ws = wb["Settings"]
    for r in range(6, ws.max_row + 1):
        if ws[f"B{r}"].value == label:
            return f"C{r}"
    raise KeyError(label)


def write_report():
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    lines = [f"# Workbook acceptance test results — {dt.date.today().isoformat()}", "",
             f"**{passed} of {len(RESULTS)} checks passed.** Recalculated with LibreOffice "
             f"{subprocess.run(['soffice', '--version'], capture_output=True, text=True).stdout.split()[1]} (headless).", "",
             "| Result | Check | Detail |", "|---|---|---|"]
    lines += [f"| {'PASS' if ok else 'FAIL'} | {n} | {d.replace('|', '/')[:120]} |" for n, ok, d in RESULTS]
    lines += ["", "Not tested here: rendering in Microsoft Excel desktop / iPad / web (charts, conditional formatting, "
              "picture-in-cell), SharePoint co-authoring, printing to paper."]
    with open(os.path.join(HERE, "test_results.md"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print(f"\n{passed}/{len(RESULTS)} passed")


if __name__ == "__main__":
    main()
