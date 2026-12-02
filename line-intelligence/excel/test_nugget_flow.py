"""Acceptance tests for CHG_Nugget_Line_Process_Flow.xlsx (LibreOffice headless recalculation).

Fills a copy with test waste points, standard costs and controller decisions, recalculates, and checks every
number against independent Python math.      python3 test_nugget_flow.py  -> test_results_nugget_flow.md
"""
import datetime as dt
import os

from openpyxl import load_workbook

import test_workbook as tw

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, "..", "CHG_Nugget_Line_Process_Flow.xlsx")
check = tw.check
W0 = 7
DAYS = 52 * 5   # default calendar: 52 weeks x 5 days, no holidays entered


def finance_rows(wb):
    ws = wb["FINANCE_VALIDATION"]
    items = {ws[f"B{r}"].value: r for r in range(18, 48) if ws[f"B{r}"].value}
    return ws, items


def main():
    tw.ALLOWED_NA.clear()
    blank = tw.recalc(FILE, "ng_blank")
    check("Blank file: no formula errors", not tw.errors(blank), "; ".join(tw.errors(blank)[:5]))
    check("Seven visible tabs (START, LINE_DIAGRAM, PROCESS_MAP, STEPS, WASTE_POINTS, FINANCE_VALIDATION, SUMMARY)",
          [ws.title for ws in blank if ws.sheet_state == "visible"] ==
          ["START", "LINE_DIAGRAM", "PROCESS_MAP", "STEPS", "WASTE_POINTS", "FINANCE_VALIDATION", "SUMMARY"])
    st = blank["STEPS"]
    ids = [st[f"A{r}"].value for r in range(7, 87) if st[f"A{r}"].value]
    areas = {st[f"B{r}"].value for r in range(7, 87) if st[f"A{r}"].value}
    check("Nugget Line only: 32 steps in 6 areas, all 'To confirm'",
          len(ids) == 32 and areas == {"Pre-Weigh & Batching", "Mixing", "Forming", "Freezing", "Inspection", "Packaging"}
          and {st[f"G{r}"].value for r in range(7, 39)} == {"To confirm"})
    names = " ".join(str(st[f"D{r}"].value).lower() for r in range(7, 39))
    check("No receiving, shipping, baking, frying or cooking steps",
          not any(w in names for w in ("receiv", "shipping", "truck", "bake", "oven", "fry", "cook")))
    s = blank["SUMMARY"]
    check("Blank file shows 'Not estimated yet' / 'None yet', never $0",
          s["J5"].value == "Not estimated yet" and s["B9"].value == "None yet" and s["B5"].value == 0)
    m = blank["PROCESS_MAP"]
    check("Map shows all 6 areas with every step in order", all(m.cell(row=11, column=3 + 2 * i).value for i in range(6))
          and str(m["C11"].value).find("PW-01") > 0 and str(m["C21"].value).find("PW-06") > 0 and m["C23"].value in (None, ""))

    # ---------- fill a copy with test data
    wb = load_workbook(FILE)
    fin, items = finance_rows(wb)
    fin[f"C{items['Blended dough (ingredient cost)']}"] = 0.55
    fin[f"C{items['Finished product (standard cost)']}"] = 1.10
    fin[f"C{items['Labor — fully burdened']}"] = 32
    W = wb["WASTE_POINTS"]
    rows = [  # step, type, what, qty, unit, often, per, cost item, estimate, rec, sent, decision, ctrl$, name, date
        ("MX-06", "Spillage / yield loss", "Dough left in bowl", 15, "lb", 12, "per shift", "Blended dough (ingredient cost)", None, 0.5,
         dt.date(2026, 12, 1), "Validated", None, "Site Controller", dt.date(2026, 12, 2)),
        ("MX-04", "Startup / changeover waste", "First batch scrapped", 120, "lb", 1, "per day", "Blended dough (ingredient cost)", None, 0.6,
         dt.date(2026, 12, 1), "Adjusted", 12000, "Site Controller", dt.date(2026, 12, 2)),
        ("FZ-03", "Defects / scrap", "Broken nuggets at discharge", 40, "lb", 1, "per shift", "Finished product (standard cost)", None, 0.5,
         dt.date(2026, 12, 1), None, None, None, None),
        ("PW-05", "Extra processing", "Re-kitting missing minors", 0.5, "hour", 1, "per shift", "Labor — fully burdened", None, 0.8,
         None, None, None, None, None),
        ("PK-04", "Product giveaway", "Packs overfilled", 2, "lb", 1, "per week", None, 0.9, None, None, None, None, None, None),
        ("FM-03", "Defects / scrap", "Double pieces", None, None, None, None, None, None, None, None, None, None, None, None),
        ("FZ-02", "Waiting / downtime", "Duplicate of a jam - rejected", 1, "hour", 1, "per day", "Labor — fully burdened", None, None,
         dt.date(2026, 12, 1), "Rejected", None, "Site Controller", dt.date(2026, 12, 2)),
    ]
    cols = "DGHJKLMNOTVWXYZ"
    for k, row in enumerate(rows):
        r = W0 + k
        W[f"B{r}"] = dt.date(2026, 12, 1)
        for c, v in zip(cols, row):
            if v is not None:
                W[f"{c}{r}"] = v
    W[f"I{W0}"] = "https://sharepoint/photo1.jpg"
    wb["STEPS"][f"G{7 + 1}"] = "Not used"          # PW-02 not used
    p = os.path.join(tw.TMP, "ng_filled.xlsx")
    wb.save(p)
    t = tw.recalc(p, "ng_filled")
    check("Filled file: no formula errors", not tw.errors(t), "; ".join(tw.errors(t)[:5]))
    Wt = t["WASTE_POINTS"]
    exp = [15 * 12 * DAYS * 0.55, 120 * DAYS * 0.55, 40 * DAYS * 1.10, 0.5 * DAYS * 32, 2 * 52 * 0.9, None, 1 * DAYS * 32]
    got = [Wt[f"S{W0 + k}"].value for k in range(7)]
    check("Estimated $/yr = how much × how often × days × cost (controller cost or estimate)",
          all((e is None and g in (None, "")) or tw.approx(g, e) for e, g in zip(exp, got)), str(got))
    check("Cost basis shows 'Controller standard' vs 'Estimate'",
          Wt[f"Q{W0}"].value == "Controller standard" and Wt[f"Q{W0 + 4}"].value == "Estimate")
    status = [Wt[f"AB{W0 + k}"].value for k in range(7)]
    check("Finance status flow: Validated / Validated (adjusted) / Awaiting / Ready to send / Needs $ / Rejected",
          status == ["Validated", "Validated (adjusted)", "Awaiting controller", "Ready to send", "Ready to send",
                     "Needs $ estimate", "Rejected"], str(status))
    val = exp[0] + 12000
    check("Validated $/yr = estimate if Validated, controller's $ if Adjusted",
          tw.approx(Wt[f"AC{W0}"].value, exp[0]) and Wt[f"AC{W0 + 1}"].value == 12000)
    est_total = sum(e for e in exp[:5])          # rejected excluded
    f = t["FINANCE_VALIDATION"]
    vals = {f[f"B{r}"].value: (f[f"C{r}"].value, f[f"E{r}"].value) for r in range(49, 62) if f[f"B{r}"].value}
    check("Controller summary: validated $ and count", vals["Validated by controller (incl. adjusted)"] == (2, val) or
          (vals["Validated by controller (incl. adjusted)"][0] == 2 and tw.approx(vals["Validated by controller (incl. adjusted)"][1], val)),
          str(vals.get("Validated by controller (incl. adjusted)")))
    check("Controller summary: total estimated excludes rejected",
          tw.approx(vals["Total estimated (excluding rejected)"][1], est_total), str(vals["Total estimated (excluding rejected)"]))
    check("Controller summary: share validated = validated $ / estimated $",
          tw.approx(vals["Share of estimated $ validated by the controller"][1], val / est_total, 1e-9))
    rev = [f[f"C{r}"].value for r in range(62, 77) if f[f"C{r}"].value]
    check("Controller review list = Ready to send + Awaiting, largest $ first",
          rev == ["WP-003", "WP-004", "WP-005"], str(rev))
    s = t["SUMMARY"]
    check("Summary tiles: points (rejected excluded), estimated $, validated $, potential savings",
          s["B5"].value == 6 and tw.approx(s["J5"].value, est_total) and tw.approx(s["B9"].value, val)
          and tw.approx(s["J9"].value, exp[0] * .5 + exp[1] * .6 + exp[2] * .5 + exp[3] * .8))
    check("Summary 'Steps with waste' counts steps, excludes 'Not used'", s["F5"].value == "6 of 31", s["F5"].value)
    area = {s[f"B{r}"].value: s[f"D{r}"].value for r in range(14, 20)}
    check("By-area $ reconciles", tw.approx(sum(area.values()), est_total) and tw.approx(area["Mixing"], exp[0] + exp[1]))
    m = t["PROCESS_MAP"]
    mx = m.cell(row=9, column=5).value
    check("Map area total for Mixing shows points, estimated and validated $",
          mx.startswith("2 waste point(s)") and "/yr estimated" in mx and "/yr validated" in mx, mx.replace("\n", " | "))
    box = m.cell(row=11 + 2 * 5, column=5).value       # MX-06 is the 6th Mixing step
    check("Map step box shows waste count, $/yr and ✔ validated", "⚠ 1 waste · $25,740/yr · ✔ $25,740" in box, box.replace("\n", " | "))
    check("Map greys out a 'Not used' step", "Not used" in m["C13"].value)
    flags = Wt[f"AH{W0 + 4}"].value or ""
    check("Checks: missing photo flagged; good rows clean", "Add photo link" in flags and not (Wt[f"AH{W0}"].value or ""))
    # error handling
    wb2 = load_workbook(p)
    wb2["WASTE_POINTS"][f"W{W0 + 3}"] = "Adjusted"     # adjusted, no $, not sent, no name
    wb2["WASTE_POINTS"][f"K{W0}"] = "case"             # unit mismatch with cost item
    p2 = os.path.join(tw.TMP, "ng_err.xlsx")
    wb2.save(p2)
    e = tw.recalc(p2, "ng_err")
    fl = e["WASTE_POINTS"][f"AH{W0 + 3}"].value
    check("Checks: adjusted without $ / name / date-sent are flagged",
          all(x in fl for x in ("Enter controller $/yr", "Controller name and date needed", "Enter date sent")), fl)
    check("Checks: unit not matching the cost item is flagged", "Unit does not match" in e["WASTE_POINTS"][f"AH{W0}"].value)
    wb3 = load_workbook(p)
    fin3, it3 = finance_rows(wb3)
    fin3["C9"] = 50                                   # weeks per year 52 -> 50
    p3 = os.path.join(tw.TMP, "ng_cal.xlsx")
    wb3.save(p3)
    c = tw.recalc(p3, "ng_cal")
    check("Changing the calendar on FINANCE_VALIDATION re-annualizes every waste point",
          tw.approx(c["WASTE_POINTS"][f"S{W0}"].value, 15 * 12 * 250 * 0.55))

    passed = sum(ok for _, ok, _ in tw.RESULTS)
    lines = [f"# Nugget Line Process Flow workbook — acceptance tests {dt.date.today().isoformat()}", "",
             f"**{passed} of {len(tw.RESULTS)} checks passed** (LibreOffice headless recalculation).", "",
             "| Result | Check | Detail |", "|---|---|---|"]
    lines += [f"| {'PASS' if ok else 'FAIL'} | {n} | {d.replace('|', '/')[:110]} |" for n, ok, d in tw.RESULTS]
    lines += ["", "Not tested here: Microsoft Excel rendering (colours, symbols, charts, input tips), SharePoint co-authoring."]
    open(os.path.join(HERE, "test_results_nugget_flow.md"), "w").write("\n".join(lines) + "\n")
    print(f"\n{passed}/{len(tw.RESULTS)} passed")


if __name__ == "__main__":
    main()
