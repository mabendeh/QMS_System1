"""CHG Duncanville — NUGGET LINE Process Flow, Waste Points & Finance Validation (single Excel workbook).

    python3 build_nugget_flow.py   ->  ../CHG_Nugget_Line_Process_Flow.xlsx

Six tabs, nothing else:
  START               how to use it (5 steps) + worked example
  PROCESS_MAP         the Nugget Line flow, left to right by area; each step shows its waste points and $/yr
  STEPS               the 32 Nugget Line steps (to confirm on the line walk) and what waste to look for
  WASTE_POINTS        one row per waste seen: where, what, how much, how often -> $/yr, then the controller's decision
  FINANCE_VALIDATION  cost basis + standard costs from the Site Controller, validation summary, sign-off
  SUMMARY             totals, by area, by waste type, top 10, charts
No macros. Classic formulas only (Excel 2016+, Microsoft 365, Excel web / iPad).
"""
import os

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.drawing.image import Image as XLImage
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, NamedStyle, PatternFill, Protection, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.table import Table, TableStyleInfo

HERE = os.path.dirname(os.path.abspath(__file__))
ICONS = os.path.join(HERE, "..", "icons", "png")
OUT = os.path.join(HERE, "..", "CHG_Nugget_Line_Process_Flow.xlsx")

# ----------------------------------------------------------------------------- look & feel
NAVY, INK, GRAYTXT, BLUE = "14213D", "222B3A", "5F6B7A", "2563A6"
CALC_F, LINE, PAPER = "F2F4F7", "C9D1DC", "FFFFFF"
AMBER_F, RED_F, GREEN_F, GRAY_F, YEL_F = "FDEBC8", "F8D3CF", "D9F0DC", "E6E9EE", "FFF7D1"
GRP = {"where": "2563A6", "much": "B26A00", "fin": "2E7D32", "act": "5B3F8C"}
FONT = "Calibri"
thin = Side(style="thin", color=LINE)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)


def fill(c):
    return PatternFill("solid", fgColor=c)


def f(size=10, bold=False, color=INK, italic=False):
    return Font(name=FONT, size=size, bold=bold, color=color, italic=italic)


USD, PCT, DATE = '"$"#,##0', "0%", "mm/dd/yyyy"

# ----------------------------------------------------------------------------- Nugget Line content
AREAS = [  # (code, name, icon)
    ("PW", "Pre-Weigh & Batching", "platform-scale"), ("MX", "Mixing", "mixer"), ("FM", "Forming", "sheeter"),
    ("FZ", "Freezing", "spiral-freezer"), ("IN", "Inspection", "metal-detector"), ("PK", "Packaging", "bagger")]
STEPS = {
    "PW": [("Work order & recipe check", "Check", "Wrong recipe or outdated work order"),
           ("Minor ingredient weighing", "Process", "Spillage at the bench; minors weighed over target; weighing time"),
           ("Major ingredient weighing", "Process", "Bag residue / spillage; handling 50 lb bags"),
           ("Scale check", "Check", "Scale out of calibration causing batch errors"),
           ("Batch kit verification", "Check", "Missing or wrong items; re-kitting"),
           ("Kit transfer to mixer", "Move", "Mixer waiting for the kit; travel distance")],
    "MX": [("Load ingredients", "Process", "Spillage while loading; operator waiting"),
           ("Water / liquid dosing", "Process", "Water temperature off; overfill / meter error"),
           ("Fat / shortening addition", "Process", "Shortening left in totes or lines"),
           ("Mixing cycle", "Process", "First batch scrapped at startup; cycle longer than standard; breakdowns"),
           ("Dough temperature check", "Check", "Batches scrapped for dough temperature"),
           ("Dough discharge & transfer", "Move", "Dough left in the bowl; dough waiting too long")],
    "FM": [("Dough feeding", "Process", "Hopper bridging / starve stops"),
           ("Sheeting / forming", "Process", "Startup scrap until weights are stable; changeover time"),
           ("Cutting", "Process", "Trim and edge scrap; misshapen or double pieces"),
           ("Piece-weight check", "Check", "Pieces over target weight (giveaway)"),
           ("Dough rework", "Rework", "Scrap thrown away instead of approved rework"),
           ("Transfer to freezer", "Move", "Jams and pile-ups at the transfer")],
    "FZ": [("Freezer infeed", "Process", "Jams at infeed; product touching on the belt"),
           ("Spiral freezing", "Process", "Frost build-up / long defrost; belt below rated speed; breakdowns"),
           ("Freezer discharge", "Process", "Broken or chipped product"),
           ("Core temperature check", "Check", "Product held for core temperature")],
    "IN": [("Visual inspection", "Check", "Product rejected for appearance"),
           ("Metal detection / X-ray (confirm which)", "Check", "False rejects — good product rejected"),
           ("Reject handling", "Hold", "Rejects not re-inspected; product on hold")],
    "PK": [("Bagging", "Process", "Film waste at startup and splices; bagger stops"),
           ("Seal check", "Check", "Leakers repacked"),
           ("Date & lot coding", "Process", "Illegible or wrong codes"),
           ("Checkweighing", "Check", "Packs overfilled above declared weight (giveaway)"),
           ("Case packing", "Process", "Damaged cases; manual packing labor"),
           ("Palletizing & stretch wrap", "Process", "Excess stretch film; manual handling"),
           ("To finished-goods freezer", "Move", "Pallets waiting; freezer door open time")],
}
WASTE_TYPES = ["Defects / scrap", "Spillage / yield loss", "Product giveaway", "Startup / changeover waste",
               "Waiting / downtime", "Minor stops / jams", "Overproduction", "Inventory", "Motion", "Transportation",
               "Extra processing", "Energy / utilities", "Unused talent"]
UNITS = ["lb", "case", "unit", "batch", "hour", "minute", "kWh", "gal"]
PER = ["per shift", "per day", "per week", "per month", "per year"]
DECISION = ["Pending", "Validated", "Adjusted", "Rejected"]
STATUS = ["To confirm", "Confirmed", "Not used"]
ACTION = ["Open", "In progress", "Done"]
STEP_TYPE = ["Process", "Check", "Move", "Hold", "Rework"]
COST_ITEMS = [("Blended dough (ingredient cost)", "lb"), ("Flour", "lb"), ("Shortening / fat", "lb"),
              ("Finished product (standard cost)", "lb"), ("Packaging film / bag", "unit"), ("Corrugated case", "case"),
              ("Labor — fully burdened", "hour"), ("Overtime — fully burdened", "hour"), ("Electricity", "kWh"),
              ("Water", "gal")]

N_STEPS, N_WASTE, N_COST = 80, 400, 30
S0, W0 = 7, 7  # first data row on STEPS / WASTE_POINTS (header on row 6)
STEP_LAST, WASTE_LAST = S0 + N_STEPS - 1, W0 + N_WASTE - 1


def styles(wb):
    for name, fl, locked, font in (("inp", None, False, f()), ("calc", CALC_F, True, f(color=INK)),
                                   ("idc", "E9EDF3", True, f(bold=True, color=NAVY))):
        s = NamedStyle(name)
        if fl:
            s.fill = fill(fl)
        s.border = BOX
        s.font = font
        s.protection = Protection(locked=locked)
        s.alignment = Alignment(vertical="center", wrap_text=False)
        wb.add_named_style(s)


def title(ws, text, sub):
    ws.sheet_view.showGridLines = False
    ws["B1"] = text
    ws["B1"].font = f(18, True, NAVY)
    ws["B2"] = sub
    ws["B2"].font = f(10, False, GRAYTXT, True)
    ws.row_dimensions[1].height = 28
    ws.column_dimensions["A"].width = 2


def name(wb, nm, ref):
    wb.defined_names[nm] = DefinedName(nm, attr_text=ref)


def dv_list(ws, rng, formula, prompt=None, title_=None):
    dv = DataValidation(type="list", formula1=formula, allow_blank=True, showErrorMessage=False)
    if prompt:
        dv.promptTitle, dv.prompt, dv.showInputMessage = (title_ or "")[:32], prompt[:250], True
    dv.add(rng)
    ws.add_data_validation(dv)


def tip(ws, rng, title_, prompt):
    dv = DataValidation(allow_blank=True)
    dv.promptTitle, dv.prompt, dv.showInputMessage = title_[:32], prompt[:250], True
    dv.add(rng)
    ws.add_data_validation(dv)


def print_landscape(ws, area, header):
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins.left = ws.page_margins.right = 0.4
    ws.print_area = area
    ws.oddHeader.left.text = "CHG Duncanville · Nugget Line"
    ws.oddHeader.right.text = header
    ws.oddFooter.left.text = "Printed &D"
    ws.oddFooter.center.text = "Page &P of &N"
    ws.oddFooter.right.text = "Values are estimates until validated by the Site Controller"


# ----------------------------------------------------------------------------- Lists (hidden)
def build_lists(wb):
    ws = wb["Lists"]
    lists = {"WasteType": WASTE_TYPES, "Unit": UNITS, "Per": PER, "Decision": DECISION, "StepStatus": STATUS,
             "ActionStatus": ACTION, "StepType": STEP_TYPE, "AreaName": [a[1] for a in AREAS], "YesNo": ["Yes", "No"]}
    for c, (nm, items) in enumerate(lists.items(), start=1):
        ws.cell(row=1, column=c, value=nm).font = f(bold=True)
        for k, it in enumerate(items):
            ws.cell(row=2 + k, column=c, value=it)
        name(wb, f"L_{nm}", f"Lists!${L(c)}$2:${L(c)}${1 + len(items)}")
    # times-per-year factors next to "Per"
    c = len(lists) + 1
    ws.cell(row=1, column=c, value="PerFactor").font = f(bold=True)
    for k, fx in enumerate(["=N_Shifts*N_OpDays", "=N_OpDays", "=N_Weeks", "=12", "=1"]):
        ws.cell(row=2 + k, column=c, value=fx)
    name(wb, "L_PerFactor", f"Lists!${L(c)}$2:${L(c)}$6")
    ws.sheet_state = "hidden"


# ----------------------------------------------------------------------------- FINANCE_VALIDATION
def build_finance(wb):
    ws = wb["FINANCE_VALIDATION"]
    title(ws, "Finance Validation — Site Controller",
          "The Site Controller confirms the calculation basis and the standard costs, then validates each waste point's $/yr "
          "on the WASTE_POINTS tab (decision columns). Only validated $ is reported as validated.")
    for col, w in zip("BCDEFGHI", (40, 16, 12, 24, 22, 14, 30, 4)):
        ws.column_dimensions[col].width = w

    def head(r, text, color=NAVY):
        ws.merge_cells(f"B{r}:H{r}")
        ws[f"B{r}"] = text
        ws[f"B{r}"].font = f(12, True, "FFFFFF")
        ws[f"B{r}"].fill = fill(color)
        ws.row_dimensions[r].height = 20

    def hdr(r, labels):
        for k, t in enumerate(labels):
            c = ws.cell(row=r, column=2 + k, value=t)
            c.font = f(9, True, NAVY)
            c.fill = fill("E9EDF3")
            c.border = BOX
            c.alignment = Alignment(wrap_text=True, vertical="center")

    # A — calculation basis
    head(4, "A · Calculation basis (how $/yr is annualized) — controller to confirm")
    hdr(5, ["Item", "Value", "Unit", "Source", "Controller confirmed", "", "Note"])
    basis = [("N_Shifts", "Shifts per day", 1, "shift", "CI Manager (line runs one shift)", "One 10-hour shift"),
             ("N_Hours", "Hours per shift", 10, "hours", "CI Manager", ""),
             ("N_Days", "Production days per week", 5, "days", "CI Manager", "Monday–Friday; weekends as needed"),
             ("N_Weeks", "Production weeks per year", 52, "weeks", "To confirm", "Reduce for planned shutdown weeks"),
             ("N_Hol", "Holiday / shutdown weekdays per year", None, "days", "To confirm", "Blank = 0 until entered"),
             ("N_Extra", "Planned weekend days per year", None, "days", "To confirm", "Blank = 0"),
             ("N_OpDays", "Production days per year", "=N_Weeks*N_Days-N(N_Hol)+N(N_Extra)", "days", "Calculated", ""),
             ("N_High", "Red flag on the map at ($/yr per step)", 25000, "$/yr", "CI Manager", "Change to suit")]
    for k, (nm, lab, val, unit, src, note) in enumerate(basis):
        r = 6 + k
        ws[f"B{r}"] = lab
        c = ws[f"C{r}"]
        c.value = val
        c.style = "calc" if isinstance(val, str) else "inp"
        if unit == "$/yr":
            c.number_format = USD
        ws[f"D{r}"], ws[f"E{r}"], ws[f"H{r}"] = unit, src, note
        ws[f"F{r}"].style = "inp"
        for col in "BDEH":
            ws[f"{col}{r}"].font = f(10, col == "B", INK if col != "H" else GRAYTXT)
            ws[f"{col}{r}"].border = BOX
        name(wb, nm, f"FINANCE_VALIDATION!$C${r}")
        if nm != "N_OpDays":
            dv_list(ws, f"F{r}", "=L_YesNo")
    # B — standard costs
    c0 = 16
    head(c0, "B · Standard costs from the Site Controller (used to put $ on waste points)")
    hdr(c0 + 1, ["Cost item", "Cost per unit ($)", "Per unit", "Source (e.g. SAP standard cost)", "Validated by (controller)", "Date", "Comment"])
    first = c0 + 2
    for k in range(N_COST):
        r = first + k
        item, unit = COST_ITEMS[k] if k < len(COST_ITEMS) else (None, None)
        ws[f"B{r}"], ws[f"D{r}"] = item, unit
        for col in "BCDEFGH":
            ws[f"{col}{r}"].style = "inp"
        ws[f"C{r}"].number_format = '"$"#,##0.0000'
        ws[f"G{r}"].number_format = DATE
    dv_list(ws, f"D{first}:D{first + N_COST - 1}", "=L_Unit")
    tip(ws, f"C{first}:C{first + N_COST - 1}", "Cost per unit", "From the Site Controller (standard cost). Leave blank until provided — waste points then show 'Cost missing'.")
    name(wb, "C_Item", f"FINANCE_VALIDATION!$B${first}:$B${first + N_COST - 1}")
    name(wb, "C_Cost", f"FINANCE_VALIDATION!$C${first}:$C${first + N_COST - 1}")
    name(wb, "C_Unit", f"FINANCE_VALIDATION!$D${first}:$D${first + N_COST - 1}")
    name(wb, "C_By", f"FINANCE_VALIDATION!$F${first}:$F${first + N_COST - 1}")
    # C — validation summary
    s0 = first + N_COST + 1
    head(s0, "C · Validation summary", GRP["fin"])
    hdr(s0 + 1, ["", "Waste points", "", "$ per year", "", "", ""])
    W = "WASTE_POINTS"
    rows = [("Waste points logged", f'COUNTIF({W}!$H${W0}:$H${WASTE_LAST},"?*")', None),
            ("Need a $ estimate (qty, frequency or cost missing)", f'COUNTIF({W}!$AB${W0}:$AB${WASTE_LAST},"Needs $ estimate")', None),
            ("Ready to send to controller", f'COUNTIF({W}!$AB${W0}:$AB${WASTE_LAST},"Ready to send")',
             f'SUMIFS({W}!$S${W0}:$S${WASTE_LAST},{W}!$AB${W0}:$AB${WASTE_LAST},"Ready to send")'),
            ("Awaiting controller decision", f'COUNTIF({W}!$AB${W0}:$AB${WASTE_LAST},"Awaiting controller")',
             f'SUMIFS({W}!$S${W0}:$S${WASTE_LAST},{W}!$AB${W0}:$AB${WASTE_LAST},"Awaiting controller")'),
            ("Validated by controller (incl. adjusted)", f'COUNTIF({W}!$AB${W0}:$AB${WASTE_LAST},"Validated*")',
             f'SUM({W}!$AC${W0}:$AC${WASTE_LAST})'),
            ("Rejected by controller", f'COUNTIF({W}!$AB${W0}:$AB${WASTE_LAST},"Rejected")',
             f'SUMIFS({W}!$S${W0}:$S${WASTE_LAST},{W}!$AB${W0}:$AB${WASTE_LAST},"Rejected")'),
            ("Total estimated (excluding rejected)", f'COUNTIFS({W}!$H${W0}:$H${WASTE_LAST},"?*",{W}!$AB${W0}:$AB${WASTE_LAST},"<>Rejected")',
             f'SUMIFS({W}!$S${W0}:$S${WASTE_LAST},{W}!$AB${W0}:$AB${WASTE_LAST},"<>Rejected")')]
    for k, (lab, cnt, usd) in enumerate(rows):
        r = s0 + 2 + k
        ws[f"B{r}"] = lab
        ws[f"B{r}"].font = f(10, k in (4, 6))
        ws[f"C{r}"] = "=" + cnt
        ws[f"C{r}"].style = "calc"
        if usd:
            ws[f"E{r}"] = f'=IF(C{r}=0,"—",{usd})'
            ws[f"E{r}"].style = "calc"
            ws[f"E{r}"].number_format = USD
    r = s0 + 2 + len(rows)
    ws[f"B{r}"] = "Share of estimated $ validated by the controller"
    ws[f"B{r}"].font = f(10, True)
    ws[f"E{r}"] = f'=IF(N(E{r - 1})=0,"—",N(E{r - 3})/N(E{r - 1}))'
    ws[f"E{r}"].style = "calc"
    ws[f"E{r}"].number_format = PCT
    name(wb, "F_Validated", f"FINANCE_VALIDATION!$E${s0 + 6}")
    name(wb, "F_Estimated", f"FINANCE_VALIDATION!$E${s0 + 8}")
    name(wb, "F_Share", f"FINANCE_VALIDATION!$E${r}")
    # D — for controller review
    q0 = r + 2
    head(q0, "D · Waste points for the controller to review (largest $ first)", GRP["fin"])
    hdr(q0 + 1, ["Waste point · step", "ID", "", "Estimated $/yr", "Finance status", "", "What was seen"])
    for k in range(15):
        rr = q0 + 2 + k
        v = f"LARGE({W}!$AJ${W0}:$AJ${WASTE_LAST},{k + 1})"
        ws[f"C{rr}"] = f'=IF({v}<=0,"",INDEX({W}!$A${W0}:$A${WASTE_LAST},MATCH({v},{W}!$AJ${W0}:$AJ${WASTE_LAST},0)))'
        ws[f"B{rr}"] = f'=IF(C{rr}="","",INDEX({W}!$E${W0}:$E${WASTE_LAST},MATCH(C{rr},{W}!$A${W0}:$A${WASTE_LAST},0)))'
        ws[f"E{rr}"] = f'=IF(C{rr}="","",INDEX({W}!$S${W0}:$S${WASTE_LAST},MATCH(C{rr},{W}!$A${W0}:$A${WASTE_LAST},0)))'
        ws[f"F{rr}"] = f'=IF(C{rr}="","",INDEX({W}!$AB${W0}:$AB${WASTE_LAST},MATCH(C{rr},{W}!$A${W0}:$A${WASTE_LAST},0)))'
        ws[f"H{rr}"] = f'=IF(C{rr}="","",INDEX({W}!$H${W0}:$H${WASTE_LAST},MATCH(C{rr},{W}!$A${W0}:$A${WASTE_LAST},0)))'
        for col in "BCEFH":
            ws[f"{col}{rr}"].style = "calc"
        ws[f"E{rr}"].number_format = USD
    # E — sign-off
    g0 = q0 + 18
    head(g0, "E · Sign-off")
    ws[f"B{g0 + 1}"] = ("Statement: I have reviewed the calculation basis (A), the standard costs (B) and the waste points marked "
                        "Validated or Adjusted on the WASTE_POINTS tab, and I agree the validated $ per year shown above.")
    ws.merge_cells(f"B{g0 + 1}:H{g0 + 1}")
    ws[f"B{g0 + 1}"].alignment = Alignment(wrap_text=True, vertical="top")
    ws[f"B{g0 + 1}"].font = f(10, False, INK, True)
    ws.row_dimensions[g0 + 1].height = 34
    hdr(g0 + 3, ["Role", "Name", "", "Signature", "", "Date", "Validated $/yr at sign-off"])
    for k, role in enumerate(["Prepared by — Continuous Improvement Manager", "Validated by — Site Controller",
                              "Acknowledged by — Plant Manager (optional)"]):
        rr = g0 + 4 + k
        ws[f"B{rr}"] = role
        ws[f"B{rr}"].font = f(10, True)
        ws.row_dimensions[rr].height = 30
        for col in "CDEFGH":
            ws[f"{col}{rr}"].style = "inp"
        ws[f"G{rr}"].number_format = DATE
        ws[f"H{rr}"].number_format = USD
    print_landscape(ws, f"A1:H{g0 + 7}", "Finance Validation")
    ws.freeze_panes = "A4"


# ----------------------------------------------------------------------------- STEPS
STEP_COLS = [("Step ID", 9), ("Area", 20), ("Order in area", 8), ("Step", 32), ("Step type", 10),
             ("Equipment / asset no.", 18), ("Status", 12), ("Owner", 16), ("What waste to look for", 52),
             ("Notes", 26), ("Waste points", 9), ("Estimated $/yr", 13), ("Validated $/yr", 13), ("Map key", 6)]


def build_steps(wb):
    ws = wb["STEPS"]
    title(ws, "Nugget Line — Process Steps", "Confirm each step on the line walk (Status). Add a missing step in an empty row; "
          "change 'Order in area' to move it on the map. The gray columns fill in from WASTE_POINTS.")
    for k, (h, w) in enumerate(STEP_COLS, start=1):
        c = ws.cell(row=6, column=k, value=h)
        c.font = f(10, True, "FFFFFF")
        c.fill = fill(NAVY if k <= 10 else "5F6B7A")
        c.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[L(k)].width = w
    ws.row_dimensions[6].height = 32
    r = S0
    for code, area, _icon in AREAS:
        for k, (step, typ, look) in enumerate(STEPS[code], start=1):
            ws[f"A{r}"], ws[f"B{r}"], ws[f"C{r}"], ws[f"D{r}"], ws[f"E{r}"] = f"{code}-{k:02d}", area, k, step, typ
            ws[f"G{r}"], ws[f"I{r}"] = "To confirm", look
            r += 1
    W = "WASTE_POINTS"
    for r in range(S0, STEP_LAST + 1):
        for col in "ABCDEFGHIJ":
            ws[f"{col}{r}"].style = "inp"
        ws[f"I{r}"].alignment = Alignment(wrap_text=True, vertical="center")
        ws[f"K{r}"] = f'=IF(A{r}="","",COUNTIFS({W}!$D${W0}:$D${WASTE_LAST},A{r},{W}!$H${W0}:$H${WASTE_LAST},"?*",{W}!$AB${W0}:$AB${WASTE_LAST},"<>Rejected"))'
        ws[f"L{r}"] = f'=IF(OR(A{r}="",K{r}=0),"",IF(SUMIFS({W}!$S${W0}:$S${WASTE_LAST},{W}!$D${W0}:$D${WASTE_LAST},A{r},{W}!$AB${W0}:$AB${WASTE_LAST},"<>Rejected")=0,"",SUMIFS({W}!$S${W0}:$S${WASTE_LAST},{W}!$D${W0}:$D${WASTE_LAST},A{r},{W}!$AB${W0}:$AB${WASTE_LAST},"<>Rejected")))'
        ws[f"M{r}"] = f'=IF(OR(A{r}="",K{r}=0),"",IF(SUMIFS({W}!$AC${W0}:$AC${WASTE_LAST},{W}!$D${W0}:$D${WASTE_LAST},A{r})=0,"",SUMIFS({W}!$AC${W0}:$AC${WASTE_LAST},{W}!$D${W0}:$D${WASTE_LAST},A{r})))'
        ws[f"N{r}"] = f'=IF(OR(A{r}="",B{r}="",C{r}=""),"",B{r}&"|"&C{r})'
        for col in "KLMN":
            ws[f"{col}{r}"].style = "calc"
        ws[f"L{r}"].number_format = ws[f"M{r}"].number_format = USD
        ws.row_dimensions[r].height = 30
    ws.column_dimensions["N"].hidden = True
    dv_list(ws, f"B{S0}:B{STEP_LAST}", "=L_AreaName")
    dv_list(ws, f"E{S0}:E{STEP_LAST}", "=L_StepType", "Map symbol: ✓ check, → move, ■ hold, ◄ rework.", "Step type")
    dv_list(ws, f"G{S0}:G{STEP_LAST}", "=L_StepStatus", "Set on the line walk. 'Not used' greys the step out on the map.", "Status")
    tip(ws, f"C{S0}:C{STEP_LAST}", "Order in area", "1 = first step of the area (top of the map column). Change the number to move the step.")
    tip(ws, f"A{S0}:A{STEP_LAST}", "Step ID", "Area code + number, e.g. MX-04. Keep it unique; waste points link to it.")
    ws.conditional_formatting.add(f"G{S0}:G{STEP_LAST}", FormulaRule(formula=[f'G{S0}="Confirmed"'], fill=fill(GREEN_F)))
    ws.conditional_formatting.add(f"G{S0}:G{STEP_LAST}", FormulaRule(formula=[f'G{S0}="To confirm"'], fill=fill(YEL_F)))
    ws.conditional_formatting.add(f"G{S0}:G{STEP_LAST}", FormulaRule(formula=[f'G{S0}="Not used"'], fill=fill(GRAY_F)))
    ws.conditional_formatting.add(f"K{S0}:K{STEP_LAST}", FormulaRule(formula=[f'N(K{S0})>0'], fill=fill(AMBER_F), font=Font(bold=True)))
    ws.conditional_formatting.add(f"A{S0}:A{STEP_LAST}", FormulaRule(formula=[f'AND(A{S0}<>"",COUNTIF($A${S0}:$A${STEP_LAST},A{S0})>1)'], fill=fill(RED_F)))
    ws.conditional_formatting.add(f"C{S0}:C{STEP_LAST}", FormulaRule(formula=[f'AND(C{S0}<>"",COUNTIF($N${S0}:$N${STEP_LAST},N{S0})>1)'], fill=fill(RED_F)))
    ws["L4"] = "Red Step ID = duplicate ID · red order number = two steps in the same position"
    ws["L4"].font = f(8, False, GRAYTXT, True)
    ws.freeze_panes = f"E{S0}"
    ws.auto_filter.ref = f"A6:M{STEP_LAST}"
    print_landscape(ws, f"A1:M{S0 + 40}", "Process Steps")
    ws.print_title_rows = "6:6"


# ----------------------------------------------------------------------------- WASTE_POINTS
WCOLS = [  # (letter, header, width, kind, group)
    ("A", "ID", 8, "id", "where"), ("B", "Date seen", 11, "in", "where"), ("C", "Seen by", 14, "in", "where"),
    ("D", "Step ID", 9, "in", "where"), ("E", "Step", 26, "calc", "where"), ("F", "Area", 16, "calc", "where"),
    ("G", "Waste type", 22, "in", "where"), ("H", "What did you see", 40, "in", "where"), ("I", "Photo link", 16, "in", "where"),
    ("J", "How much each time", 10, "in", "much"), ("K", "Unit", 8, "in", "much"), ("L", "How often", 8, "in", "much"),
    ("M", "Per", 10, "in", "much"), ("N", "Cost item (controller standard cost)", 26, "in", "much"),
    ("O", "Or estimated cost per unit ($)", 11, "in", "much"), ("P", "Cost used ($/unit)", 10, "calc", "much"),
    ("Q", "Cost basis", 15, "calc", "much"), ("R", "Times per year", 10, "calc", "much"),
    ("S", "Estimated loss $/yr", 13, "calc", "much"), ("T", "Recoverable %", 9, "in", "much"),
    ("U", "Potential savings $/yr", 13, "calc", "much"),
    ("V", "Sent to controller (date)", 11, "in", "fin"), ("W", "Controller decision", 12, "in", "fin"),
    ("X", "Controller $/yr (if adjusted)", 12, "in", "fin"), ("Y", "Controller name", 15, "in", "fin"),
    ("Z", "Decision date", 11, "in", "fin"), ("AA", "Controller comment", 24, "in", "fin"),
    ("AB", "Finance status", 18, "calc", "fin"), ("AC", "Validated $/yr", 13, "calc", "fin"),
    ("AD", "Fix / countermeasure", 26, "in", "act"), ("AE", "Owner", 14, "in", "act"), ("AF", "Due date", 11, "in", "act"),
    ("AG", "Action status", 11, "in", "act"), ("AH", "Check", 30, "calc", "act"),
    ("AI", "rank_est", 6, "calc", None), ("AJ", "rank_review", 6, "calc", None)]


def wformulas(r):
    return {
        "E": f'=IF(D{r}="","",IFERROR(INDEX(STEPS!$D${S0}:$D${STEP_LAST},MATCH(D{r},STEPS!$A${S0}:$A${STEP_LAST},0)),"Step ID not found"))',
        "F": f'=IF(D{r}="","",IFERROR(INDEX(STEPS!$B${S0}:$B${STEP_LAST},MATCH(D{r},STEPS!$A${S0}:$A${STEP_LAST},0)),""))',
        "P": f'=IF(H{r}="","",IF(N{r}<>"",IFERROR(IF(INDEX(C_Cost,MATCH(N{r},C_Item,0))="","",INDEX(C_Cost,MATCH(N{r},C_Item,0))),""),IF(O{r}="","",O{r})))',
        "Q": f'=IF(H{r}="","",IF(N{r}<>"",IF(P{r}="","Controller cost missing","Controller standard"),IF(O{r}<>"","Estimate","Cost missing")))',
        "R": f'=IF(OR(H{r}="",L{r}="",M{r}=""),"",L{r}*INDEX(L_PerFactor,MATCH(M{r},L_Per,0)))',
        "S": f'=IF(OR(H{r}="",J{r}="",R{r}="",P{r}=""),"",IF(OR(N(J{r})<0,N(P{r})<0),"",J{r}*R{r}*P{r}))',
        "U": f'=IF(OR(S{r}="",T{r}=""),"",S{r}*T{r})',
        "AB": (f'=IF(H{r}="","",IF(W{r}="Rejected","Rejected",IF(W{r}="Validated","Validated",IF(W{r}="Adjusted","Validated (adjusted)",'
               f'IF(S{r}="","Needs $ estimate",IF(V{r}="","Ready to send","Awaiting controller"))))))'),
        "AC": f'=IF(H{r}="","",IF(W{r}="Validated",IF(S{r}="","",S{r}),IF(AND(W{r}="Adjusted",X{r}<>""),X{r},"")))',
        "AH": (f'=IF(H{r}="","",TRIM(IF(D{r}="","No step; ",IF(E{r}="Step ID not found","Step ID not found; ",""))&'
               f'IF(G{r}="","No waste type; ","")&IF(AND(J{r}<>"",N(J{r})<0),"Negative quantity; ","")&'
               f'IF(AND(N{r}<>"",K{r}<>"",IFERROR(INDEX(C_Unit,MATCH(N{r},C_Item,0)),K{r})<>K{r}),"Unit does not match cost item; ","")&'
               f'IF(AND(T{r}<>"",OR(N(T{r})<0,N(T{r})>1)),"Recoverable % must be 0-100; ","")&'
               f'IF(AND(OR(W{r}="Validated",W{r}="Adjusted"),OR(Y{r}="",Z{r}="")),"Controller name and date needed; ","")&'
               f'IF(AND(W{r}="Adjusted",X{r}=""),"Enter controller $/yr; ","")&'
               f'IF(AND(W{r}="Validated",S{r}=""),"Validated without a $ estimate; ","")&'
               f'IF(AND(W{r}<>"",W{r}<>"Pending",V{r}=""),"Enter date sent to controller; ","")&'
               f'IF(AND(I{r}="",B{r}<>""),"Add photo link; ","")))'),
        "AI": f'=IF(AND(S{r}<>"",AB{r}<>"Rejected"),S{r}+ROW()/1E9,-1)',
        "AJ": f'=IF(OR(AB{r}="Ready to send",AB{r}="Awaiting controller"),S{r}+ROW()/1E9,-1)',
    }


def build_waste(wb):
    ws = wb["WASTE_POINTS"]
    title(ws, "Nugget Line — Waste Points",
          "One row per waste you see on the line walk. Fill the blue block (where & what) on the floor; add the orange block "
          "(how much) to get $/yr; the Site Controller fills the green block. Gray cells calculate — do not type in them.")
    groups = [("where", "1 · WHERE & WHAT — fill on the line walk", "A", "I"),
              ("much", "2 · HOW MUCH — estimate $ per year", "J", "U"),
              ("fin", "3 · FINANCE VALIDATION — Site Controller", "V", "AC"),
              ("act", "4 · ACTION", "AD", "AH")]
    for key, text, a, b in groups:
        ws.merge_cells(f"{a}5:{b}5")
        ws[f"{a}5"] = text
        ws[f"{a}5"].font = f(10, True, "FFFFFF")
        ws[f"{a}5"].fill = fill(GRP[key])
        ws[f"{a}5"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[5].height = 20
    for col, h, w, kind, grp in WCOLS:
        c = ws[f"{col}6"]
        c.value = h
        c.font = f(9, True, "FFFFFF")
        c.fill = fill(GRP[grp] if (grp and kind != "calc") else "5F6B7A")
        c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
        ws.column_dimensions[col].width = w
    ws.row_dimensions[6].height = 44
    for k in range(N_WASTE):
        r = W0 + k
        fx = wformulas(r)
        for col, _h, _w, kind, _g in WCOLS:
            c = ws[f"{col}{r}"]
            if kind == "id":
                c.value = f"WP-{k + 1:03d}"
                c.style = "idc"
            elif kind == "calc":
                c.value = fx[col]
                c.style = "calc"
            else:
                c.style = "inp"
        for col in ("B", "V", "Z", "AF"):
            ws[f"{col}{r}"].number_format = DATE
        for col in ("S", "U", "AC", "X"):
            ws[f"{col}{r}"].number_format = USD
        ws[f"P{r}"].number_format = '"$"#,##0.000'
        ws[f"O{r}"].number_format = '"$"#,##0.000'
        ws[f"T{r}"].number_format = PCT
        ws[f"R{r}"].number_format = "#,##0"
    ws.column_dimensions["AI"].hidden = ws.column_dimensions["AJ"].hidden = True
    rng = lambda col: f"{col}{W0}:{col}{WASTE_LAST}"
    dv_list(ws, rng("D"), f"=STEPS!$A${S0}:$A${STEP_LAST}", "Pick the step where the waste happens (see STEPS / PROCESS_MAP).", "Step ID")
    dv_list(ws, rng("G"), "=L_WasteType", "Pick the type of waste.", "Waste type")
    dv_list(ws, rng("K"), "=L_Unit")
    dv_list(ws, rng("M"), "=L_Per")
    dv_list(ws, rng("N"), "=C_Item", "Pick a standard cost from FINANCE_VALIDATION (preferred). If none fits, leave blank and type an estimate in the next column.", "Cost item")
    dv_list(ws, rng("W"), "=L_Decision", "Site Controller: Validated = agree the estimate; Adjusted = enter your own $/yr; Rejected = do not count.", "Controller decision")
    dv_list(ws, rng("AG"), "=L_ActionStatus")
    tip(ws, rng("H"), "What did you see", "Describe the waste in plain words, e.g. 'Dough left in the mixer bowl after every batch'.")
    tip(ws, rng("J"), "How much each time", "Amount lost each time it happens, e.g. 15 (lb) or 0.5 (hour).")
    tip(ws, rng("L"), "How often", "Number of times, e.g. 12 — then choose 'per shift' in the next column.")
    tip(ws, rng("O"), "Estimated cost", "Only if no controller cost item fits. Shown as 'Estimate' until the controller validates it.")
    tip(ws, rng("T"), "Recoverable %", "Share of the loss you believe can be eliminated, 0-100%.")
    tip(ws, rng("V"), "Sent to controller", "Date the waste point was sent to the Site Controller for validation.")
    status = f"AB{W0}"
    for txt, color in (("Validated*", GREEN_F), ("Awaiting controller", YEL_F), ("Ready to send", "DCE8F7"),
                       ("Needs $ estimate", AMBER_F), ("Rejected", GRAY_F)):
        cond = f'LEFT({status},9)="Validated"' if txt == "Validated*" else f'{status}="{txt}"'
        ws.conditional_formatting.add(rng("AB"), FormulaRule(formula=[cond], fill=fill(color), font=Font(bold=True)))
    ws.conditional_formatting.add(rng("AH"), FormulaRule(formula=[f"LEN(AH{W0})>0"], font=Font(color="B3261E")))
    ws.conditional_formatting.add(rng("Q"), FormulaRule(formula=[f'RIGHT(Q{W0},7)="missing"'], font=Font(color="B3261E", bold=True)))
    ws.freeze_panes = f"E{W0}"
    ws.auto_filter.ref = f"A6:AH{WASTE_LAST}"
    print_landscape(ws, f"A1:AH{W0 + 60}", "Waste Points")
    ws.page_setup.fitToWidth = 2
    ws.print_title_rows = "5:6"


# ----------------------------------------------------------------------------- PROCESS_MAP
MAP_ROW0, SLOTS = 11, 8


def build_map(wb):
    ws = wb["PROCESS_MAP"]
    title(ws, "Nugget Line — Process Flow & Waste Points",
          "Flow runs left to right by area and top to bottom inside each area. Each step shows how many waste points were logged "
          "and their estimated $/yr; green figures are validated by the Site Controller.")
    legend = [("No waste logged", PAPER), ("Waste found", AMBER_F), ("High: 3+ points or ≥ red-flag $", RED_F),
              ("Validated by controller", GREEN_F), ("Step not used", GRAY_F)]
    for k, (t, c) in enumerate(legend):
        cell = ws.cell(row=4, column=3 + 2 * k, value=t)
        cell.fill, cell.font, cell.border = fill(c), f(8), BOX
        cell.alignment = Alignment(horizontal="center")
    ws["C5"] = "Symbols:   ✓ check    → move    ■ hold    ◄ rework    ⚠ waste points    ✔ validated $"
    ws["C5"].font = f(9, False, GRAYTXT)
    ws.column_dimensions["B"].width = 2
    PSI, PSA, PSO = (f"STEPS!${c}${S0}:${c}${STEP_LAST}" for c in ("A", "B", "C"))
    key = f"STEPS!$N${S0}:$N${STEP_LAST}"
    W = "WASTE_POINTS"
    for i, (code, area, icon) in enumerate(AREAS):
        col = 3 + 2 * i
        cl = L(col)
        ws.column_dimensions[cl].width = 27
        if i < len(AREAS) - 1:
            ws.column_dimensions[L(col + 1)].width = 4
            a = ws.cell(row=7, column=col + 1, value="→")
            a.font, a.alignment = f(16, True, BLUE), Alignment(horizontal="center", vertical="center")
        h = ws.cell(row=7, column=col, value=f"{i + 1} · {area.upper()}")
        h.font, h.fill = f(11, True, "FFFFFF"), fill(NAVY)
        h.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        png = os.path.join(ICONS, f"{icon}.png")
        if os.path.exists(png):
            img = XLImage(png)
            img.width = img.height = 44
            ws.add_image(img, f"{cl}8")
        t = ws.cell(row=9, column=col)
        wp = f'COUNTIFS({W}!$F${W0}:$F${WASTE_LAST},"{area}",{W}!$H${W0}:$H${WASTE_LAST},"?*",{W}!$AB${W0}:$AB${WASTE_LAST},"<>Rejected")'
        est = f'SUMIFS({W}!$S${W0}:$S${WASTE_LAST},{W}!$F${W0}:$F${WASTE_LAST},"{area}",{W}!$AB${W0}:$AB${WASTE_LAST},"<>Rejected")'
        val = f'SUMIFS({W}!$AC${W0}:$AC${WASTE_LAST},{W}!$F${W0}:$F${WASTE_LAST},"{area}")'
        t.value = (f'=IF({wp}=0,"No waste logged",{wp}&" waste point(s)"&CHAR(10)&IF({est}=0,"$ not estimated yet",'
                   f'TEXT({est},"$#,##0")&"/yr estimated")&IF({val}>0,CHAR(10)&TEXT({val},"$#,##0")&"/yr validated",""))')
        t.font, t.border = f(9, True, NAVY), BOX
        t.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.conditional_formatting.add(f"{cl}9", FormulaRule(formula=[f"{val}>0"], fill=fill(GREEN_F)))
        ws.conditional_formatting.add(f"{cl}9", FormulaRule(formula=[f"OR({est}>=N_High,{wp}>=3)"], fill=fill(RED_F)))
        ws.conditional_formatting.add(f"{cl}9", FormulaRule(formula=[f"{wp}>0"], fill=fill(AMBER_F)))
        # step slots
        for k in range(SLOTS):
            r = MAP_ROW0 + 2 * k
            idx = f"{L(40 + i)}{r}"                      # hidden helper: row index of the step
            ws[idx] = f'=IFERROR(MATCH("{area}|{k + 1}",{key},0),"")'
            g = lambda c: f'INDEX(STEPS!${c}${S0}:${c}${STEP_LAST},{idx})'
            sym = (f'IF({g("E")}="Check","✓ ",IF({g("E")}="Move","→ ",IF({g("E")}="Hold","■ ",IF({g("E")}="Rework","◄ ",""))))')
            box = ws.cell(row=r, column=col)
            box.value = (f'=IF({idx}="","",{sym}&{g("D")}&CHAR(10)&{g("A")}&IF({g("F")}<>""," · "&{g("F")},"")&CHAR(10)&'
                         f'IF({g("G")}="Not used","Not used",IF(N({g("K")})=0,"no waste logged","⚠ "&{g("K")}&" waste · "&'
                         f'IF({g("L")}="","$ tbd",TEXT({g("L")},"$#,##0")&"/yr")&IF(N({g("M")})>0," · ✔ "&TEXT({g("M")},"$#,##0"),""))))')
            box.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            box.font = f(9, False, INK)
            ws.row_dimensions[r].height = 50
            lvl = f"{L(50 + i)}{r}"                      # hidden helper: colour level
            ws[lvl] = (f'=IF({idx}="","",IF({g("G")}="Not used",4,IF(N({g("M")})>0,3,IF(OR(N({g("L")})>=N_High,N({g("K")})>=3),2,'
                       f'IF(N({g("K")})>0,1,0)))))')
            ref = f"{cl}{r}"
            for v, color in ((1, AMBER_F), (2, RED_F), (3, GREEN_F), (4, GRAY_F), (0, PAPER)):
                ws.conditional_formatting.add(ref, FormulaRule(formula=[f'AND(ISNUMBER({lvl}),{lvl}={v})'], fill=fill(color),
                                                               border=Border(left=Side("thin", color=NAVY), right=Side("thin", color=NAVY),
                                                                             top=Side("thin", color=NAVY), bottom=Side("thin", color=NAVY))))
            if k < SLOTS - 1:
                nxt = f"{L(40 + i)}{r + 2}"
                ar = ws.cell(row=r + 1, column=col, value=f'=IF(AND({idx}<>"",{nxt}<>""),"↓","")')
                ar.font, ar.alignment = f(12, True, BLUE), Alignment(horizontal="center", vertical="center")
                ws.row_dimensions[r + 1].height = 14
    for c in range(40, 56):
        ws.column_dimensions[L(c)].hidden = True
    ws.row_dimensions[7].height = 30
    ws.row_dimensions[8].height = 38
    ws.row_dimensions[9].height = 44
    # top 5 under the map
    t0 = MAP_ROW0 + 2 * SLOTS + 1
    ws[f"C{t0}"] = "Top 5 waste points by estimated $/yr"
    ws[f"C{t0}"].font = f(12, True, BLUE)
    hdrs = {"C": "ID · step", "E": "What was seen", "K": "Estimated $/yr", "M": "Finance status"}
    for col in "CDEFGHIJKLM":
        ws[f"{col}{t0 + 1}"].value = hdrs.get(col)
        ws[f"{col}{t0 + 1}"].fill = fill("E9EDF3")
        ws[f"{col}{t0 + 1}"].font = f(9, True, NAVY)
    for k in range(5):
        r = t0 + 2 + k
        v = f"LARGE({W}!$AI${W0}:$AI${WASTE_LAST},{k + 1})"
        m = f"MATCH({v},{W}!$AI${W0}:$AI${WASTE_LAST},0)"
        ws[f"C{r}"] = f'=IF({v}<=0,"",INDEX({W}!$A${W0}:$A${WASTE_LAST},{m})&" · "&INDEX({W}!$E${W0}:$E${WASTE_LAST},{m}))'
        ws[f"E{r}"] = f'=IF({v}<=0,"",INDEX({W}!$H${W0}:$H${WASTE_LAST},{m}))'
        ws[f"K{r}"] = f'=IF({v}<=0,"",INDEX({W}!$S${W0}:$S${WASTE_LAST},{m}))'
        ws[f"M{r}"] = f'=IF({v}<=0,"",INDEX({W}!$AB${W0}:$AB${WASTE_LAST},{m}))'
        ws.merge_cells(f"E{r}:J{r}")
        for col in "CEKM":
            ws[f"{col}{r}"].font = f(9)
        ws[f"K{r}"].number_format = USD
    print_landscape(ws, f"A1:M{t0 + 7}", "Process Flow")
    ws.freeze_panes = "A7"


# ----------------------------------------------------------------------------- SUMMARY
def build_summary(wb):
    ws = wb["SUMMARY"]
    title(ws, "Nugget Line — Waste Summary", "Everything here calculates from WASTE_POINTS. Rejected waste points are excluded.")
    for col in "BCDEFGHIJKLMN":
        ws.column_dimensions[col].width = 13
    ws.column_dimensions["B"].width = 30
    W = "WASTE_POINTS"
    WR = lambda c: f"{W}!${c}${W0}:${c}${WASTE_LAST}"
    nrej = f'{WR("AB")},"<>Rejected"'
    tiles = [("Waste points logged", f'=COUNTIFS({WR("H")},"?*",{nrej})', "0"),
             ("Steps with waste", f'=COUNTIF(STEPS!$K${S0}:$K${STEP_LAST},">0")&" of "&COUNTIFS(STEPS!$A${S0}:$A${STEP_LAST},"?*",STEPS!$G${S0}:$G${STEP_LAST},"<>Not used")', None),
             ("Estimated loss $/yr", f'=IF(COUNTIFS({WR("S")},">0",{nrej})=0,"Not estimated yet",SUMIFS({WR("S")},{nrej}))', USD),
             ("Validated by Site Controller $/yr", '=IF(N(F_Validated)=0,"None yet",F_Validated)', USD),
             ("Share of $ validated", '=F_Share', PCT),
             ("Potential savings $/yr (estimate)", f'=IF(COUNTIFS({WR("U")},">0",{nrej})=0,"Not estimated yet",SUMIFS({WR("U")},{nrej}))', USD)]
    for k, (lab, fx, fmt) in enumerate(tiles):
        col = [2, 6, 10][k % 3]
        row = 4 + (k // 3) * 4
        a, b = L(col), L(col + 2)
        for rr in range(row, row + 3):
            ws.merge_cells(f"{a}{rr}:{b}{rr}")
            for cc in range(col, col + 3):
                ws.cell(row=rr, column=cc).fill = fill("F5F7FA" if rr != row + 1 else PAPER)
                ws.cell(row=rr, column=cc).border = BOX
        ws[f"{a}{row}"] = lab
        ws[f"{a}{row}"].font = f(9, True, GRAYTXT)
        ws[f"{a}{row + 1}"] = fx
        ws[f"{a}{row + 1}"].font = f(20, True, GREEN_TXT if "Validated" in lab else NAVY)
        if fmt:
            ws[f"{a}{row + 1}"].number_format = fmt
        ws[f"{a}{row + 2}"] = {"Estimated loss $/yr": "Estimate — not yet validated", "Validated by Site Controller $/yr": "Only Validated / Adjusted decisions",
                               "Potential savings $/yr (estimate)": "Estimated loss × recoverable %"}.get(lab, "")
        ws[f"{a}{row + 2}"].font = f(8, False, GRAYTXT, True)
        ws.row_dimensions[row + 1].height = 32
    # by area
    r0 = 13
    hdr = ["Area", "Waste points", "Estimated $/yr", "Validated $/yr", "Potential savings $/yr", "% of estimated $"]
    for k, h in enumerate(hdr):
        c = ws.cell(row=r0, column=2 + k, value=h)
        c.font, c.fill, c.alignment = f(9, True, "FFFFFF"), fill(NAVY), Alignment(wrap_text=True, vertical="center")
    ws.row_dimensions[r0].height = 30
    for k, (_c, area, _i) in enumerate(AREAS):
        r = r0 + 1 + k
        ws[f"B{r}"] = area
        ws[f"C{r}"] = f'=COUNTIFS({WR("F")},B{r},{WR("H")},"?*",{nrej})'
        ws[f"D{r}"] = f'=SUMIFS({WR("S")},{WR("F")},B{r},{nrej})'
        ws[f"E{r}"] = f'=SUMIFS({WR("AC")},{WR("F")},B{r})'
        ws[f"F{r}"] = f'=SUMIFS({WR("U")},{WR("F")},B{r},{nrej})'
        ws[f"G{r}"] = f'=IF(SUM($D${r0 + 1}:$D${r0 + 6})=0,"",D{r}/SUM($D${r0 + 1}:$D${r0 + 6}))'
        for col in "BCDEFG":
            ws[f"{col}{r}"].style = "calc"
        for col in "DEF":
            ws[f"{col}{r}"].number_format = USD
        ws[f"G{r}"].number_format = PCT
    r = r0 + 7
    ws[f"B{r}"] = "Total"
    for col in "CDEF":
        ws[f"{col}{r}"] = f"=SUM({col}{r0 + 1}:{col}{r0 + 6})"
        ws[f"{col}{r}"].style = "calc"
        ws[f"{col}{r}"].font = f(10, True, NAVY)
        if col != "C":
            ws[f"{col}{r}"].number_format = USD
    ws[f"B{r}"].font = f(10, True, NAVY)
    # by waste type
    t0 = r0 + 10
    for k, h in enumerate(["Waste type", "Waste points", "Estimated $/yr", "Validated $/yr"]):
        c = ws.cell(row=t0, column=2 + k, value=h)
        c.font, c.fill = f(9, True, "FFFFFF"), fill(NAVY)
    for k, wt in enumerate(WASTE_TYPES):
        r = t0 + 1 + k
        ws[f"B{r}"] = wt
        ws[f"C{r}"] = f'=COUNTIFS({WR("G")},B{r},{WR("H")},"?*",{nrej})'
        ws[f"D{r}"] = f'=SUMIFS({WR("S")},{WR("G")},B{r},{nrej})'
        ws[f"E{r}"] = f'=SUMIFS({WR("AC")},{WR("G")},B{r})'
        for col in "BCDE":
            ws[f"{col}{r}"].style = "calc"
        ws[f"D{r}"].number_format = ws[f"E{r}"].number_format = USD
    # top 10
    p0 = t0 + len(WASTE_TYPES) + 3
    for k, h in enumerate(["Top 10 waste points", "ID", "Step", "", "Estimated $/yr", "Validated $/yr", "Finance status", "Chart label"]):
        c = ws.cell(row=p0, column=2 + k, value=h)
        c.font, c.fill = f(9, True, "FFFFFF"), fill(NAVY)
    for k in range(10):
        r = p0 + 1 + k
        v = f"LARGE({WR('AI')},{k + 1})"
        m = f"MATCH({v},{WR('AI')},0)"
        ws[f"C{r}"] = f'=IF({v}<=0,"",INDEX({WR("A")},{m}))'
        ws[f"B{r}"] = f'=IF(C{r}="","",INDEX({WR("H")},{m}))'
        ws[f"D{r}"] = f'=IF(C{r}="","",INDEX({WR("E")},{m}))'
        ws[f"F{r}"] = f'=IF(C{r}="","",INDEX({WR("S")},{m}))'
        ws[f"G{r}"] = f'=IF(C{r}="","",INDEX({WR("AC")},{m}))'
        ws[f"H{r}"] = f'=IF(C{r}="","",INDEX({WR("AB")},{m}))'
        ws[f"I{r}"] = f'=IF(C{r}="","",C{r}&" "&LEFT(B{r},30))'
        for col in "BCDFGHI":
            ws[f"{col}{r}"].style = "calc"
        ws[f"F{r}"].number_format = ws[f"G{r}"].number_format = USD
    # charts
    ch = BarChart()
    ch.title = "Estimated vs validated $/yr by area"
    ch.add_data(Reference(ws, min_col=4, max_col=5, min_row=r0, max_row=r0 + 6), titles_from_data=True)
    ch.set_categories(Reference(ws, min_col=2, min_row=r0 + 1, max_row=r0 + 6))
    ch.y_axis.number_format = '"$"#,##0'
    ch.x_axis.delete = ch.y_axis.delete = False
    ch.width, ch.height = 17, 8
    ws.add_chart(ch, "I13")
    ch = BarChart()
    ch.type = "bar"
    ch.title = "Top 10 waste points ($/yr estimated)"
    ch.legend = None
    ch.add_data(Reference(ws, min_col=6, min_row=p0 + 1, max_row=p0 + 10), titles_from_data=False)
    ch.set_categories(Reference(ws, min_col=9, min_row=p0 + 1, max_row=p0 + 10))
    ch.x_axis.scaling.orientation = "maxMin"
    ch.y_axis.number_format = '"$"#,##0'
    ch.x_axis.delete = ch.y_axis.delete = False
    ch.width, ch.height = 17, 8
    ws.add_chart(ch, "I30")
    print_landscape(ws, f"A1:N{p0 + 11}", "Summary")


GREEN_TXT = "2E7D32"


# ----------------------------------------------------------------------------- START
def build_start(wb):
    ws = wb["START"]
    title(ws, "CHG Duncanville · Nugget Line — Process Flow & Waste Points",
          "Map the Nugget Line, log every waste you see, put a $ value on it, and get it validated by the Site Controller.")
    ws.column_dimensions["B"].width = 6
    ws.column_dimensions["C"].width = 110
    steps = [
        ("1", "Walk the line with LINE_DIAGRAM and PROCESS_MAP.", "LINE_DIAGRAM shows the equipment; PROCESS_MAP shows every step with its waste points and $. Pre-Weigh → Mixing → Forming → Freezing → Inspection → Packaging."),
        ("2", "Confirm the steps on STEPS.", "Set Status to Confirmed or Not used; add any missing step. 'What waste to look for' lists what to check at each step."),
        ("3", "Log each waste on WASTE_POINTS (blue block).", "Step ID, waste type, what you saw, photo link. One row per waste."),
        ("4", "Put a $ value on it (orange block).", "How much each time × how often × cost per unit = $/yr. Pick a controller cost item when one fits."),
        ("5", "Send it to the Site Controller (green block).", "Enter the date sent. The controller picks Validated, Adjusted (own $/yr) or Rejected and signs off on FINANCE_VALIDATION."),
    ]
    r = 4
    for n, head, body in steps:
        ws[f"B{r}"] = n
        ws[f"B{r}"].font = f(20, True, "FFFFFF")
        ws[f"B{r}"].fill = fill(BLUE)
        ws[f"B{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"C{r}"] = f"{head}\n{body}"
        ws[f"C{r}"].font = f(11, False, INK)
        ws[f"C{r}"].alignment = Alignment(wrap_text=True, vertical="center", indent=1)
        ws[f"C{r}"].fill = fill("F5F7FA")
        ws.row_dimensions[r].height = 40
        r += 2
    ws[f"B{r}"] = "Worked example (how one waste point becomes $ per year)"
    ws[f"B{r}"].font = f(13, True, NAVY)
    ex = [("Step", "MX-06 · Dough discharge & transfer"), ("What did you see", "Dough left in the mixer bowl after every batch"),
          ("How much each time", "15 lb"), ("How often", "12 per shift  →  12 × 1 shift × production days per year"),
          ("Cost per unit", "Blended dough cost from the controller, e.g. $0.55 / lb"),
          ("Estimated loss", "15 lb × (12 × 252 days) × $0.55 = $24,948 per year"),
          ("Recoverable %", "50%  →  potential savings $12,474 per year"),
          ("Controller decision", "Validated (or Adjusted with the controller's own $/yr, or Rejected)")]
    for k, (a, b) in enumerate(ex):
        rr = r + 1 + k
        ws[f"C{rr}"] = f"{a}:  {b}"
        ws[f"C{rr}"].font = f(10, a == "Estimated loss", INK)
    r = r + len(ex) + 3
    ws[f"B{r}"] = "Good to know"
    ws[f"B{r}"].font = f(13, True, NAVY)
    notes = ["Type only in white cells. Gray cells calculate; hover over a column for a tip.",
             "Calculation basis: one 10-hour shift, Monday–Friday, 52 weeks — the controller confirms it on FINANCE_VALIDATION (section A).",
             "Blank means 'not known yet', never zero. The $ only counts as validated after the Site Controller's decision.",
             "Scope: Nugget Line only, from pre-weigh to pallets into the finished-goods freezer. All 32 steps start as 'To confirm'.",
             "Keep one shared copy on SharePoint / Teams (no macros, so several people can edit at once). Check the site camera policy before taking photos."]
    for k, t in enumerate(notes):
        ws[f"C{r + 1 + k}"] = "• " + t
        ws[f"C{r + 1 + k}"].font = f(10, False, INK)
    print_landscape(ws, f"A1:C{r + 1 + len(notes)}", "Start here")
    ws.page_setup.fitToHeight = 1


RED_TAB = "B3261E"
DIAGRAM = os.path.join(HERE, "..", "diagram", "nugget_line_diagram_excel.png")


def build_diagram(wb):
    ws = wb["LINE_DIAGRAM"]
    title(ws, "Nugget Line — Equipment Flow Diagram",
          "Numbered stations match the Step IDs on STEPS. Green ✓ = quality check point, amber ⚠ = waste watch point. "
          "Illustrative, not to scale — confirm equipment on the line walk.")
    img = XLImage(DIAGRAM)
    img.width, img.height = 1500, round(1500 * 2010 / 2400)
    ws.add_image(img, "B4")
    print_landscape(ws, "A1:Z70", "Equipment Flow Diagram")
    ws.page_setup.fitToHeight = 1


def build():
    wb = Workbook()
    wb.remove(wb.active)
    styles(wb)
    for nm, color in (("START", BLUE), ("LINE_DIAGRAM", RED_TAB), ("PROCESS_MAP", NAVY), ("STEPS", NAVY), ("WASTE_POINTS", "B26A00"),
                      ("FINANCE_VALIDATION", "2E7D32"), ("SUMMARY", "5B3F8C"), ("Lists", "999999")):
        wb.create_sheet(nm).sheet_properties.tabColor = color
    build_lists(wb)
    build_finance(wb)
    build_steps(wb)
    build_waste(wb)
    build_map(wb)
    build_summary(wb)
    build_start(wb)
    build_diagram(wb)
    wb.active = 0
    wb.calculation.fullCalcOnLoad = True
    wb.save(OUT)
    print("wrote", OUT)


if __name__ == "__main__":
    build()
