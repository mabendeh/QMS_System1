"""Acceptance tests for the Process Flow & Waste Points workbook (LibreOffice recalculation).

    python3 test_process_flow.py   -> writes test_results_process_flow.md
"""
import datetime as dt
import os

from openpyxl import load_workbook

import potential_waste
import test_workbook as tw  # reuses recalc / modified / errors / check helpers

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "archive")
LIVE = os.path.join(ROOT, "CHG_Duncanville_Nugget_Line_Process_Flow_LIVE.xlsx")
DEMO = os.path.join(ROOT, "CHG_Duncanville_Nugget_Line_Process_Flow_DEMO.xlsx")
check = tw.check
KPI = dict(conf="C5", pot="C6", notfound="C7", withusd="C8", loss="C9", savings="C10", unverified="C11", progress="C12")


def hdr(ws):
    return {c.value: c.column_letter for c in ws[5] if c.value}


def data_rows(ws, key):
    k = hdr(ws)[key]
    return [r for r in range(6, ws.max_row + 1) if ws[f"{k}{r}"].value not in (None, "")]


def map_row(wb, area_row):
    return " ".join(str(c.value) for c in wb["Process_Map"][area_row] if c.value)


def find(ws, key_col, value, **more):
    h = hdr(ws)
    for r in data_rows(ws, key_col):
        if ws[f"{h[key_col]}{r}"].value == value and all(ws[f"{h[k]}{r}"].value == v for k, v in more.items()):
            return r
    raise KeyError(value)


def main():
    tw.ALLOWED_NA.clear()
    live, demo = tw.recalc(LIVE, "pf_live"), tw.recalc(DEMO, "pf_demo")
    src = load_workbook(DEMO)
    for tag, wb in (("LIVE", live), ("DEMO", demo)):
        e = tw.errors(wb)
        check(f"{tag}: no formula errors", not e, "; ".join(e[:6]))
    want = ["README", "Process_Map", "Process_Steps", "Waste_Points", "Waste_Summary", "Equipment", "Icon_Library",
            "Photo_Log", "Cost_Rates", "Settings", "Lists"]
    check("Only process-flow and waste-point sheets (11)", live.sheetnames == want and demo.sheetnames == want)

    # ---------- LIVE
    ps = live["Process_Steps"]
    h = hdr(ps)
    ids = data_rows(ps, "Step_ID")
    check("LIVE: 101 preloaded steps, all Pending Verification",
          len(ids) == 101 and {ps[f"{h['Status']}{r}"].value for r in ids} == {"Pending Verification"})
    names = " ".join(str(ps[f"{h['Step_Name']}{r}"].value).lower() for r in ids)
    check("LIVE: no baking / frying / cooking / protein steps", not any(w in names for w in ("bake", "oven", "fry", "cook", "protein")))
    check("LIVE: no demo records", not any(c.value == "Demo" for ws in live if ws.title != "Lists" for c in ws["B"]))
    npot = len(potential_waste.POINTS)
    pot_steps = {s for s, _, _ in potential_waste.POINTS}
    check("LIVE: every checklist waste point references a real step", pot_steps <= {ps[f"A{r}"].value for r in ids})
    s = live["Waste_Summary"]
    check(f"LIVE: {npot} potential waste points to verify, 0 confirmed, $ = Pending Data (never $0)",
          s[KPI["pot"]].value == npot and s[KPI["conf"]].value == 0 and s[KPI["loss"]].value == "Pending Data"
          and s[KPI["progress"]].value == 0)
    tv = {ps[f"A{r}"].value: ps[f"{h['To_Verify']}{r}"].value for r in ids}
    exp = {}
    for st, _, _ in potential_waste.POINTS:
        exp[st] = exp.get(st, 0) + 1
    check("LIVE: To_Verify count per step = checklist points at that step", all(tv[k] == v for k, v in exp.items())
          and sum(tv.values()) == npot)
    check("LIVE: map opens on the 'Waste points' overlay and shows '? n to verify'",
          live["Process_Map"]["D6"].value == "Waste points" and "? 2 to verify" in map_row(live, 12))
    check("LIVE: area total column filled for all 10 areas", all(live["Process_Map"][f"AF{r}"].value for r in range(9, 19)))

    # ---------- DEMO vs independent math
    W, Wo = src["Waste_Points"], demo["Waste_Points"]
    hw = hdr(W)
    rates = {src["Cost_Rates"][f"A{r}"].value: src["Cost_Rates"][f"F{r}"].value for r in data_rows(src["Cost_Rates"], "Rate_ID")}
    fac = {"per shift": 252, "per day": 252, "per week": 52, "per month": 12, "per year": 1, "one-time": 1}
    tot = rec = 0.0
    nconf = npend = nnf = 0
    per_step, ok = {}, True
    for r in data_rows(W, "Description"):
        g = lambda k: W[f"{hw[k]}{r}"].value
        if g("Duplicate_Of"):
            ok &= Wo[f"{hw['Counted']}{r}"].value == "No - duplicate"
            continue
        if g("Verification") == "Not found":
            nnf += 1
            continue
        if g("Verification") == potential_waste.rows()[0]["Verification"]:
            npend += 1
            continue
        nconf += 1
        per_step[g("Step_ID")] = per_step.get(g("Step_ID"), 0) + 1
        if g("Qty_per_Event") is not None:
            e = g("Qty_per_Event") * g("Frequency") * fac[g("Frequency_Basis")] * rates[g("Rate_ID")]
            ok &= tw.approx(Wo[f"{hw['Annualized_Loss']}{r}"].value, e)
            tot += e
            rec += e * g("Recoverable_Pct")
    check("DEMO: annualized $ = qty x frequency x 252 days x rate; duplicates marked", ok)
    ds = demo["Waste_Summary"]
    check("DEMO: confirmed / to-verify / not-found counts", (ds[KPI["conf"]].value, ds[KPI["pot"]].value, ds[KPI["notfound"]].value)
          == (nconf, npend, nnf), f"{nconf}/{npend}/{nnf}")
    check("DEMO: confirmed loss and recoverable $ (duplicates, potential and not-found excluded)",
          tw.approx(ds[KPI["loss"]].value, tot) and tw.approx(ds[KPI["savings"]].value, rec), f"{ds[KPI['loss']].value} / {ds[KPI['savings']].value}")
    check("DEMO: verification progress = checked checklist points / all checklist points",
          tw.approx(ds[KPI["progress"]].value, (npot - npend) / npot, 1e-9))
    af = 16
    check("DEMO: area table reconciles to totals",
          sum(ds[f"C{r}"].value for r in range(af, af + 10)) == nconf and sum(ds[f"D{r}"].value for r in range(af, af + 10)) == npend
          and tw.approx(sum(ds[f"E{r}"].value or 0 for r in range(af, af + 10)), tot))
    pso = demo["Process_Steps"]
    hp = hdr(pso)
    got = {pso[f"A{r}"].value: pso[f"{hp['Waste_Points']}{r}"].value for r in data_rows(pso, "Step_ID")}
    check("DEMO: confirmed waste points per step match the register", all(got[k] == v for k, v in per_step.items()), str(per_step))
    row12 = map_row(demo, 12)
    check("DEMO map 'Waste points': D-09 shows '⚠ 1 confirmed', D-01 shows '? 2 to verify'",
          "D-09 · ⚠ 1 confirmed" in row12 and "D-01 · ? 2 to verify" in row12)
    check("DEMO map: area D total shows confirmed points and $/yr", demo["Process_Map"]["AF12"].value.startswith("⚠ 3 confirmed")
          and "/yr" in demo["Process_Map"]["AF12"].value, demo["Process_Map"]["AF12"].value)
    top_r = next(r for r in range(1, 150) if str(ds[f"A{r}"].value).startswith("Top 10 potential losses")) + 2
    check("DEMO map: top-10 potential losses panel matches Waste_Summary (largest = WST-0004)",
          demo["Process_Map"]["N23"].value == ds[f"B{top_r}"].value == "WST-0004")

    # ---------- interactions
    t = tw.modified(DEMO, "pf_loss", {"Process_Map": {"D6": "Potential loss ($/yr)"}})
    r12 = map_row(t, 12)
    check("Overlay 'Potential loss ($/yr)': D-09 shows loss and recoverable $", "Loss $24,948/yr · rec. $12,474" in r12, r12[:200])
    rp = find(W, "Description", "Flour over-dosed against recipe")
    edits = {f"{hw['Verification']}{rp}": "Confirmed", f"{hw['Date']}{rp}": dt.date(2026, 12, 1), f"{hw['Qty_per_Event']}{rp}": 2,
             f"{hw['Unit']}{rp}": "lb", f"{hw['Frequency']}{rp}": 12, f"{hw['Frequency_Basis']}{rp}": "per shift",
             f"{hw['Rate_ID']}{rp}": "D-R01", f"{hw['Recoverable_Pct']}{rp}": 0.5}
    t = tw.modified(DEMO, "pf_confirm", {"Waste_Points": edits})
    add = 2 * 12 * 252 * 0.30
    ts = t["Waste_Summary"]
    check("Confirming a checklist point moves it from 'to verify' to confirmed and adds its $ everywhere",
          ts[KPI["conf"]].value == nconf + 1 and ts[KPI["pot"]].value == npend - 1 and tw.approx(ts[KPI["loss"]].value, tot + add)
          and "D-02 · ⚠ 1 confirmed" in map_row(t, 12))
    t = tw.modified(DEMO, "pf_est", {"Waste_Points": {k: v for k, v in edits.items() if k not in (f"{hw['Verification']}{rp}", f"{hw['Date']}{rp}")},
                                     "Process_Map": {"D6": "Potential loss ($/yr)"}})
    check("Estimating $ on an unverified point shows 'est. … unverified' on the map but is NOT added to confirmed $",
          tw.approx(t["Waste_Summary"][KPI["loss"]].value, tot) and tw.approx(t["Waste_Summary"][KPI["unverified"]].value, add)
          and "est. $1,814 unverified" in map_row(t, 12))
    t = tw.modified(DEMO, "pf_nf", {"Waste_Points": {f"{hw['Verification']}{rp}": "Not found"}})
    check("Marking a checklist point 'Not found' removes it from the map and counts",
          t["Waste_Summary"][KPI["pot"]].value == npend - 1 and t["Waste_Summary"][KPI["notfound"]].value == nnf + 1
          and "D-02 · ? " not in map_row(t, 12))
    t = tw.modified(DEMO, "pf_future", {"Process_Map": {"D5": "Future"}})
    check("Map: current-only step C-07 hidden in future state", "C-07" in map_row(demo, 11) and "C-07" not in map_row(t, 11))
    P = src["Process_Steps"]
    r1, r2 = find(P, "Step_ID", "C-02"), find(P, "Step_ID", "C-03")
    t = tw.modified(DEMO, "pf_reorder", {"Process_Steps": {f"F{r1}": 3, f"F{r2}": 2}})
    cc = hdr(t["Process_Steps"])["Connection_Check"]
    check("Reorder: swapping Seq swaps map positions; connections stay valid",
          "C-03" in str(t["Process_Map"]["F11"].value) and "C-02" in str(t["Process_Map"]["H11"].value)
          and not t["Process_Steps"][f"{cc}{r1}"].value)
    t = tw.modified(DEMO, "pf_seq", {"Process_Steps": {f"F{r1}": 15}})
    check("Validation: Seq outside 1-14 is flagged", "Seq outside 1-14" in str(t["Process_Steps"][f"{cc}{r1}"].value))
    blank = max(data_rows(W, "Description")) + 1
    t = tw.modified(DEMO, "pf_add", {"Waste_Points": {f"{hw['Date']}{blank}": dt.date(2026, 12, 1), f"{hw['Step_ID']}{blank}": "H-07",
                                                      f"{hw['Waste_Category']}{blank}": "Defects", f"{hw['Description']}{blank}": "Overweight packs"}})
    check("Adding a new waste point (Verification blank) counts as confirmed, $ stays Pending, flags 'No photo'",
          t["Waste_Summary"][KPI["conf"]].value == nconf + 1 and tw.approx(t["Waste_Summary"][KPI["loss"]].value, tot)
          and t["Waste_Points"][f"{hw['Counted']}{blank}"].value == "Yes - no $ yet"
          and "No photo" in t["Waste_Points"][f"{hw['Flags']}{blank}"].value)
    t = tw.modified(DEMO, "pf_nodemo", {"Settings": {tw.settings_cell(src, "Include demo data in dashboards"): "No"}})
    check("Include demo = No removes demo points; generic checklist points remain",
          t["Waste_Summary"][KPI["conf"]].value == 0 and t["Waste_Summary"][KPI["pot"]].value == npend)
    hidden = [c for c in ("Key_Current", "Key_Future", "Overlay_Text", "Overlay_Level", "Loss_Rank", "Points_Rank")
              if not src["Process_Steps"].column_dimensions[hdr(src["Process_Steps"])[c]].hidden]
    check("Helper columns hidden on Process_Steps", not hidden, str(hidden))

    passed = sum(ok for _, ok, _ in tw.RESULTS)
    lines = [f"# Process Flow & Waste Points workbook — acceptance tests {dt.date.today().isoformat()}", "",
             f"**{passed} of {len(tw.RESULTS)} checks passed** (LibreOffice headless recalculation).", "",
             "| Result | Check | Detail |", "|---|---|---|"]
    lines += [f"| {'PASS' if ok else 'FAIL'} | {nm} | {d.replace('|', '/')[:110]} |" for nm, ok, d in tw.RESULTS]
    lines += ["", "Not tested here: Microsoft Excel rendering (charts, colours, input tips, picture-in-cell), SharePoint co-authoring."]
    open(os.path.join(HERE, "test_results_process_flow.md"), "w").write("\n".join(lines) + "\n")
    print(f"\n{passed}/{len(tw.RESULTS)} passed")


if __name__ == "__main__":
    main()
