"""Acceptance tests for the Process Flow & Waste Points workbook (LibreOffice recalculation).

    python3 test_process_flow.py   -> writes test_results_process_flow.md
"""
import datetime as dt
import os

from openpyxl import load_workbook

import test_workbook as tw  # reuses recalc / modified / errors / check helpers

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
LIVE = os.path.join(ROOT, "CHG_Duncanville_Nugget_Line_Process_Flow_LIVE.xlsx")
DEMO = os.path.join(ROOT, "CHG_Duncanville_Nugget_Line_Process_Flow_DEMO.xlsx")
check = tw.check


def hdr(ws):
    return {c.value: c.column_letter for c in ws[5] if c.value}


def data_rows(ws, key):
    k = hdr(ws)[key]
    return [r for r in range(6, ws.max_row + 1) if ws[f"{k}{r}"].value not in (None, "")]


def main():
    tw.ALLOWED_NA.clear()
    live, demo = tw.recalc(LIVE, "pf_live"), tw.recalc(DEMO, "pf_demo")
    src = load_workbook(DEMO)
    for tag, wb in (("LIVE", live), ("DEMO", demo)):
        e = tw.errors(wb)
        check(f"{tag}: no formula errors", not e, "; ".join(e[:6]))
    want = ["README", "Process_Map", "Process_Steps", "Waste_Points", "Waste_Summary", "Equipment", "Icon_Library",
            "Photo_Log", "Cost_Rates", "Settings", "Lists"]
    check("Only process-flow and waste-point sheets (11)", live.sheetnames == want and demo.sheetnames == want,
          ", ".join(live.sheetnames))
    ps = live["Process_Steps"]
    h = hdr(ps)
    ids = data_rows(ps, "Step_ID")
    check("LIVE: 101 preloaded steps, all Pending Verification",
          len(ids) == 101 and {ps[f"{h['Status']}{r}"].value for r in ids} == {"Pending Verification"})
    names = " ".join(str(ps[f"{h['Step_Name']}{r}"].value).lower() for r in ids)
    check("LIVE: no baking / frying / cooking / protein steps", not any(w in names for w in ("bake", "oven", "fry", "cook", "protein")))
    check("LIVE: no demo records", not any(c.value == "Demo" for ws in live if ws.title != "Lists" for c in ws["B"]))
    s = live["Waste_Summary"]
    check("LIVE: empty waste summary shows 0 points and 'Pending Data' $ (not $0)", s["C5"].value == 0 and s["C7"].value == "Pending Data")
    check("LIVE: map draws all 10 areas", all(live["Process_Map"][f"D{r}"].value for r in range(9, 19)))

    # DEMO waste points vs independent math
    W, Wo = src["Waste_Points"], demo["Waste_Points"]
    hw = hdr(W)
    rates = {src["Cost_Rates"][f"A{r}"].value: src["Cost_Rates"][f"F{r}"].value for r in data_rows(src["Cost_Rates"], "Rate_ID")}
    days = 252
    fac = {"per shift": days, "per day": days, "per week": 52, "per month": 12, "per year": 1, "one-time": 1}
    tot, n, ok = 0, 0, True
    per_step = {}
    for r in data_rows(W, "Description"):
        g = lambda k: W[f"{hw[k]}{r}"].value
        exp = g("Qty_per_Event") * g("Frequency") * fac[g("Frequency_Basis")] * rates[g("Rate_ID")]
        ok &= tw.approx(Wo[f"{hw['Annualized_Loss']}{r}"].value, exp)
        if not g("Duplicate_Of"):
            tot += exp
            n += 1
            per_step[g("Step_ID")] = per_step.get(g("Step_ID"), 0) + 1
        else:
            ok &= Wo[f"{hw['Counted']}{r}"].value == "No - duplicate"
    check("DEMO: annualized $ = qty x frequency x 252 days x rate for every point", ok)
    ds = demo["Waste_Summary"]
    check("DEMO: duplicate excluded from count and $", ds["C5"].value == n and tw.approx(ds["C7"].value, tot),
          f"{ds['C5'].value} points, {ds['C7'].value}")
    check("DEMO: area totals reconcile", sum(ds[f"C{r}"].value for r in range(11, 21)) == n
          and tw.approx(sum(ds[f"D{r}"].value or 0 for r in range(11, 21)), tot))
    pso = demo["Process_Steps"]
    hp = hdr(pso)
    got = {pso[f"A{r}"].value: pso[f"{hp['Waste_Points']}{r}"].value for r in data_rows(pso, "Step_ID")}
    check("DEMO: waste-point count per step matches the register", all(got[k] == v for k, v in per_step.items()), str(per_step))

    # interactions
    t = tw.modified(DEMO, "pf_overlay", {"Process_Map": {"D6": "Waste points"}})
    row12 = " ".join(str(c.value) for c in t["Process_Map"][12] if c.value)
    check("Map overlay 'Waste points' shows the count on D-09 (duplicate excluded -> 1)",
          "⚠ 1 waste point(s)" in row12 and "No waste points yet" in row12)
    t = tw.modified(DEMO, "pf_usd", {"Process_Map": {"D6": "Waste $ per year"}})
    check("Map overlay 'Waste $ per year' shows $ per step", "$24,948/yr" in " ".join(str(c.value) for c in t["Process_Map"][12] if c.value))
    t = tw.modified(DEMO, "pf_future", {"Process_Map": {"D5": "Future"}})
    check("Map: current-only step C-07 hidden in future state",
          "C-07" in " ".join(str(c.value) for c in demo["Process_Map"][11] if c.value)
          and "C-07" not in " ".join(str(c.value) for c in t["Process_Map"][11] if c.value))
    r1 = next(r for r in data_rows(src["Process_Steps"], "Step_ID") if src["Process_Steps"][f"A{r}"].value == "C-02")
    r2 = next(r for r in data_rows(src["Process_Steps"], "Step_ID") if src["Process_Steps"][f"A{r}"].value == "C-03")
    t = tw.modified(DEMO, "pf_reorder", {"Process_Steps": {f"F{r1}": 3, f"F{r2}": 2}})
    cc = hdr(t["Process_Steps"])["Connection_Check"]
    check("Reorder: swapping Seq swaps map positions; connections stay valid",
          "C-03" in str(t["Process_Map"]["F11"].value) and "C-02" in str(t["Process_Map"]["H11"].value)
          and not t["Process_Steps"][f"{cc}{r1}"].value)
    wr = data_rows(src["Waste_Points"], "Description")[0]
    t = tw.modified(DEMO, "pf_add", {"Waste_Points": {f"C{wr + 20}": dt.date(2026, 12, 1), f"E{wr + 20}": "H-07",
                                                      f"J{wr + 20}": "Defects", f"K{wr + 20}": "Overweight packs at checkweigher"}})
    check("Adding a waste point without $ counts it on the step and map, $ stays Pending",
          t["Waste_Summary"]["C5"].value == n + 1 and tw.approx(t["Waste_Summary"]["C7"].value, tot)
          and t["Waste_Points"][f"{hw['Counted']}{wr + 20}"].value == "Yes - no $ yet")
    t = tw.modified(DEMO, "pf_nodemo", {"Settings": {tw.settings_cell(src, "Include demo data in dashboards"): "No"}})
    check("Include demo = No removes demo points from the summary", t["Waste_Summary"]["C5"].value == 0)

    tw.RESULTS[:] = tw.RESULTS  # keep
    passed = sum(ok for _, ok, _ in tw.RESULTS)
    lines = [f"# Process Flow workbook — acceptance tests {dt.date.today().isoformat()}", "",
             f"**{passed} of {len(tw.RESULTS)} checks passed** (LibreOffice headless recalculation).", "",
             "| Result | Check | Detail |", "|---|---|---|"]
    lines += [f"| {'PASS' if ok else 'FAIL'} | {nm} | {d.replace('|', '/')[:110]} |" for nm, ok, d in tw.RESULTS]
    lines += ["", "Not tested here: Microsoft Excel rendering (charts, colours, picture-in-cell), SharePoint co-authoring."]
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_results_process_flow.md"), "w").write("\n".join(lines) + "\n")
    print(f"\n{passed}/{len(tw.RESULTS)} passed")


if __name__ == "__main__":
    main()
