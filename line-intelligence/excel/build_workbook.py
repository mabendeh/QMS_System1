"""Build CHG Duncanville Nugget Line Intelligence workbooks (LIVE + DEMO).

    python3 build_workbook.py            -> writes ../CHG_Duncanville_Nugget_Line_Intelligence_LIVE.xlsx
                                                    ../CHG_Duncanville_Nugget_Line_Intelligence_DEMO.xlsx

Design rules
  * No macros, classic functions only (SUMIFS/COUNTIFS/INDEX/MATCH/LARGE) -> Excel 2016+, Microsoft 365, Excel iPad/web.
  * One data model: every register is a fixed-capacity range with static permanent IDs; summaries recalc from it.
  * Missing data returns "" or "Pending Data" -- never 0.  Demo records carry Dataset = "Demo" and are excluded
    from every total unless Settings > Include demo data = Yes (only in the DEMO file).
"""
import os
import datetime as dt

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.drawing.image import Image as XLImage
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, NamedStyle, PatternFill, Protection, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation

import demo_data
import process_preload

HERE = os.path.dirname(os.path.abspath(__file__))
ICONS = os.path.join(HERE, "..", "icons")
OUT = os.path.join(HERE, "..", "archive")

# ============================================================== 1. CONFIGURATION / STYLES
NAVY, CHAR, BLUE = "1F2A44", "343A46", "2F6FB3"
GRAY, CALC, MID, WHITE = "EEF1F5", "F3F5F8", "D5DBE5", "FFFFFF"
RED, AMBER, GREEN = "B3261E", "B26A00", "2E7D32"
RED_F, AMBER_F, GREEN_F, BLUE_F, GRAY_F = "F6D7D5", "FBE8C8", "D8EFD9", "D6E6F7", "E4E7EC"
DEMO_TXT = "DEMONSTRATION DATA — NOT ACTUAL CHG PERFORMANCE"
thin = Side(style="thin", color=MID)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)


def fill(c):
    return PatternFill("solid", fgColor=c)


def add_styles(wb):
    s_in = NamedStyle("in_cell")
    s_in.protection = Protection(locked=False)
    s_in.border = BOX
    s_in.alignment = Alignment(vertical="top")
    s_calc = NamedStyle("calc_cell")
    s_calc.fill = fill(CALC)
    s_calc.border = BOX
    s_calc.font = Font(color=CHAR)
    s_calc.alignment = Alignment(vertical="top")
    s_id = NamedStyle("id_cell")
    s_id.fill = fill(GRAY)
    s_id.border = BOX
    s_id.font = Font(bold=True, color=NAVY)
    for s in (s_in, s_calc, s_id):
        wb.add_named_style(s)


# ============================================================== 2. SHEET ORDER
SHEETS = [
    ("README", "1F2A44"), ("Dashboard", "1F2A44"), ("WOR", "1F2A44"),
    ("Settings", "5A6478"), ("Cost_Rates", "5A6478"),
    ("Process_Map", "2F6FB3"), ("Process_Steps", "2F6FB3"), ("SIPOC", "2F6FB3"), ("Equipment", "2F6FB3"),
    ("Icon_Library", "2F6FB3"), ("Parameters", "2F6FB3"), ("VSM", "2F6FB3"),
    ("OEE_Log", "2E7D32"), ("OEE_Summary", "2E7D32"), ("Material_Balance", "2E7D32"),
    ("Waste_Register", "2E7D32"), ("Loss_Tree", "2E7D32"), ("Pareto", "2E7D32"),
    ("Food_Safety", "B3261E"), ("Safety_Risk", "B3261E"), ("CILT", "B3261E"), ("Defect_Tags", "B3261E"),
    ("Breakdowns", "B3261E"),
    ("Projects", "B26A00"), ("Loss_Allocation", "B26A00"), ("Savings_Monthly", "B26A00"),
    ("Savings_Summary", "B26A00"),
    ("GPS_Pillars", "6A4C93"), ("Pillar_Gates", "6A4C93"), ("Cells", "6A4C93"), ("People", "6A4C93"),
    ("Actions", "6A4C93"), ("Supervisor_Scorecard", "6A4C93"), ("Evidence_Log", "6A4C93"),
    ("Revision_Log", "5A6478"), ("Data_Checks", "5A6478"), ("Lists", "5A6478"),
]

# ============================================================== 3. LISTS (dropdown sources)
AREAS = [("A", "Receiving & Raw Material Storage"), ("B", "Material Handling & Staging"),
         ("C", "Pre-Weigh & Batching"), ("D", "Mixing & Dough Preparation"), ("E", "Dough Forming & Processing"),
         ("F", "Freezing"), ("G", "Product Inspection"), ("H", "Packaging"), ("I", "Finished Goods & Shipping"),
         ("J", "Supporting Processes (swim lane)")]
LEAN = ["Transportation", "Inventory", "Motion", "Waiting", "Overproduction", "Overprocessing", "Defects",
        "Underutilized talent"]
MFG = ["Material yield loss", "Product giveaway", "Ingredient spillage", "Packaging waste", "Startup waste",
       "Shutdown waste", "Changeover waste", "Rework", "Equipment breakdown", "Minor stops", "Reduced speed",
       "Labor inefficiency", "Excess overtime", "Energy loss", "Refrigeration inefficiency", "Compressed air loss",
       "Water consumption", "Sanitation inefficiency", "Inventory expiration", "Quality holds"]
FIN_CATS = ["Hard savings", "Cost avoidance", "Capacity recovery", "Labor productivity", "Working capital reduction",
            "Revenue / contribution opportunity", "Safety & compliance benefit"]
STAGES = ["Identified", "Baseline Established", "Analyzed", "Approved", "Implementation", "Results Measured",
          "Finance Verified", "Sustained", "Closed", "Cancelled"]
FREQ = ["per shift", "per day", "per week", "per month", "per year", "one-time"]
LISTS = {
    "AreaCode": [a for a, _ in AREAS], "AreaName": [n for _, n in AREAS],
    "Lane": ["Main", "Support"],
    "StepStatus": ["Pending Verification", "Active", "Inactive", "Not applicable"],
    "MapState": ["Both", "Current", "Future"],
    "StepType": ["Process", "Inspection", "Decision", "Hold / Release", "Storage", "Transport", "Rework", "Support"],
    "WasteCat": LEAN + MFG,
    "FreqBasis": FREQ,
    "FinCat": FIN_CATS,
    "DataQuality": ["Measured", "Estimated", "Assumed", "Verified"],
    "Confidence": ["High", "Medium", "Low"],
    "FinVal": ["Not reviewed", "Under review", "Validated", "Rejected"],
    "Stage": STAGES,
    "ActionStatus": ["Open", "In progress", "Complete", "Verified effective", "Cancelled"],
    "Priority": ["1 - Critical", "2 - High", "3 - Medium", "4 - Low"],
    "HazardType": ["Biological", "Chemical", "Physical", "Allergen", "Radiological"],
    "ControlType": ["CCP", "PC - Process", "PC - Allergen", "PC - Sanitation", "PC - Supply chain", "PRP", "None"],
    "FSApproval": ["Unverified", "Under FS team review", "Approved by FS team"],
    "ParamClass": ["Engineering operating range", "Quality specification", "Food safety critical limit",
                   "Centerline"],
    "ParamValid": ["Unverified", "Validated", "Approved by FS team"],
    "CILTType": ["Clean", "Inspect", "Lubricate", "Tighten", "Centerline"],
    "DefectType": ["Minor flaw", "Basic condition not met", "Hard-to-access area", "Contamination source",
                   "Quality defect source", "Unsafe condition", "Unnecessary item"],
    "TagOwner": ["Operator (white tag)", "Maintenance (red tag)"],
    "PhotoCat": ["Current-state condition", "Equipment identification / nameplate", "Waste or defect",
                 "Safety concern", "Standard condition", "Before improvement", "After improvement"],
    "Units": ["lb", "kg", "unit", "case", "batch", "hour", "minute", "kWh", "gal", "therm", "event", "$"],
    "YesNo": ["Yes", "No"],
    "SourceType": ["Waste observation", "Project", "Defect tag", "Safety risk", "Food safety", "Audit", "WOR",
                   "Pillar gate", "Line walk", "Other"],
    "Dept": ["Production", "Maintenance", "Quality", "Food Safety", "Safety", "Continuous Improvement",
             "Sanitation", "Warehouse", "Finance", "Engineering", "Planning"],
    "Dataset": ["Live", "Demo"],
    "Overlay": ["Standard", "Status", "Financial loss", "Food safety", "Safety risk", "Equipment reliability",
                "GPS / actions", "Documentation gaps"],
    "MapView": ["Current", "Future"],
    "OverlayPF": ["Standard", "Waste points", "Potential loss ($/yr)", "Status", "Photos & documentation"],
    "WasteVerify": ["Potential - verify on walk", "Confirmed", "Not found"],
    "GateStatus": ["Not started", "In progress", "Complete - awaiting approval", "Approved"],
    "Condition": ["Good", "Fair", "Poor", "Not assessed"],
    "BaseCond": ["Not started", "Initial clean done", "Restoration in progress", "Base condition restored"],
    "RateType": ["Ingredient", "Blended dough", "Finished product (std cost)", "Packaging", "Labor (burdened)",
                 "Overtime", "Electricity", "Water", "Gas / refrigeration", "Waste disposal",
                 "Contribution margin", "Other"],
    "RateStatus": ["Proposed", "Approved by Finance", "Superseded"],
    "SettingStatus": ["Verified", "Assumed - confirm", "Pending", "Calculated"],
    "DataSource": ["Redzone", "SAP / SAC report", "Production record", "Maintenance record", "Quality record",
                   "Paper work order", "Direct observation", "Engineering estimate", "Line-walk checklist"],
    "Criticality": ["A - Critical", "B - Important", "C - Run to fail"],
    "RevStatus": ["Draft", "Approved", "Superseded"],
    "Training": ["Not trained", "In training", "Qualified", "Trainer"],
    "RiskScale": [1, 2, 3, 4, 5],
}
FREQ_FACTOR = ["=S_ShiftsPerDay*S_OpDaysYear", "=S_OpDaysYear", "=S_OpWeeks", "=12", "=1", "=1"]


# ============================================================== 4. REGISTER ENGINE
class Reg:
    """A fixed-capacity register: header on row 5, data rows from row 6."""
    FIRST = 6

    def __init__(self, ws, title, subtitle, cols, n, key):
        self.ws, self.name, self.title, self.subtitle = ws, ws.title, title, subtitle
        self.cols, self.n, self.key = cols, n, key
        self.first, self.last = Reg.FIRST, Reg.FIRST + n - 1
        self.map = {c[0]: L(i + 1) for i, c in enumerate(cols)}
        assert len(self.map) == len(cols), f"duplicate header in {self.name}"

    def c(self, h):
        return self.map[h]

    def x(self, h, r):
        return f"{self.map[h]}{r}"

    def rng(self, h):
        col = self.map[h]
        return f"{self.name}!${col}${self.first}:${col}${self.last}"


R = {}  # sheet name -> Reg


def G(sheet, header):
    return R[sheet].rng(header)


def banner(ws, title, subtitle, demo):
    ws["A1"] = title
    ws["A1"].font = Font(size=16, bold=True, color=NAVY)
    ws["A2"] = subtitle
    ws["A2"].font = Font(size=10, italic=True, color="5A6478")
    ws["A3"] = ("Legend:  white = enter data  ·  gray = calculated (do not overwrite)  ·  "
                "blank or 'Pending Data' = not yet measured, never zero")
    ws["A3"].font = Font(size=9, color="5A6478")
    if demo:
        ws["A4"] = DEMO_TXT
        ws["A4"].font = Font(size=11, bold=True, color=WHITE)
        for col in range(1, 12):
            ws.cell(row=4, column=col).fill = fill(RED)


def write_reg(reg, rows, demo, dv_cache):
    ws = reg.ws
    banner(ws, reg.title, reg.subtitle, demo)
    hdr_font = Font(bold=True, color=WHITE)
    for i, (h, w, kind, ex) in enumerate(reg.cols, start=1):
        col = L(i)
        ws.column_dimensions[col].width = w
        hc = ws.cell(row=5, column=i, value=h)
        hc.font = hdr_font
        hc.fill = fill(NAVY if kind != "calc" else "5A6478")
        hc.alignment = Alignment(wrap_text=True, vertical="center")
        hc.border = BOX
        fmt = ex.get("fmt")
        for r in range(reg.first, reg.last + 1):
            c = ws.cell(row=r, column=i)
            if kind == "id":
                c.value = f"{ex['ids']}{r - reg.first + 1:04d}"
                c.style = "id_cell"
            elif kind == "calc":
                c.value = ex["f"](r)
                c.style = "calc_cell"
            else:
                c.style = "in_cell"
            if fmt:
                c.number_format = fmt
        if "dv" in ex or "tip" in ex:
            if "dv" in ex:
                f1 = ex["dv"]() if callable(ex["dv"]) else ex["dv"]
                dv = DataValidation(type="list", formula1=f1, allow_blank=True, showErrorMessage=False)
            else:
                dv = DataValidation(allow_blank=True)
            if "tip" in ex:
                dv.promptTitle, dv.prompt, dv.showInputMessage = h[:32], ex["tip"][:250], True
            dv.add(f"{col}{reg.first}:{col}{reg.last}")
            ws.add_data_validation(dv)
        if ex.get("hide"):
            ws.column_dimensions[col].hidden = True
    ws.row_dimensions[5].height = 42
    # data rows
    for k, row in enumerate(rows):
        r = reg.first + k
        for h, v in row.items():
            if h not in reg.map:
                raise KeyError(f"{reg.name}: unknown column {h}")
            kind = next(c[2] for c in reg.cols if c[0] == h)
            if kind == "calc":
                raise ValueError(f"{reg.name}: demo/preload writes into calculated column {h}")
            ws[f"{reg.map[h]}{r}"] = v
    ws.freeze_panes = ws[f"{L(min(3, len(reg.cols)))}{reg.first}"]
    print_setup(ws, f"A1:{L(len(reg.cols))}{min(reg.last, reg.first + max(len(rows), 10) + 40)}")
    ws.print_title_rows = "5:5"
    ws.auto_filter.ref = f"A5:{L(len(reg.cols))}{reg.last}"
    ws.sheet_view.zoomScale = 90


def I(w=14, **ex):
    return (w, "in", ex)


def C(f, w=14, **ex):
    ex["f"] = f
    return (w, "calc", ex)


def ID(prefix, w=11):
    return (w, "id", {"ids": prefix})


def cols(*specs):
    return [(h,) + spec for h, spec in specs]


def lst(name):
    return f"=L_{name}"


def inscope(reg, r):
    return (f'=IF({reg.x(reg.key, r)}="","",IF(OR({reg.x("Dataset", r)}<>"Demo",S_IncludeDemo="Yes"),1,0))')


FMT_USD, FMT_PCT, FMT_DATE, FMT_NUM = '"$"#,##0', "0.0%", "mm/dd/yyyy", "#,##0.00"

# ============================================================== 5. SETTINGS
# (name, label, live value, demo value, unit, status, note)
SETTINGS = [
    ("__h", "Document control"),
    ("Company", "Company", "C.H. Guenther & Son (CHG)", None, "", "Verified", ""),
    ("Facility", "Facility", "Duncanville — Langdon Road", None, "", "Verified", ""),
    ("Line", "Line", "Nugget Line (model line)", None, "", "Verified", "Change for Gemini / Rolled Dough copies"),
    ("DocNo", "Document number", "", "DEMO-0001", "", "Pending", "Per site document control"),
    ("Revision", "Revision", "", "A", "", "Pending", ""),
    ("PreparedBy", "Prepared by", "", "Demo CI Manager", "", "Pending", ""),
    ("ReviewedBy", "Reviewed by", "", "", "", "Pending", ""),
    ("ApprovedBy", "Approved by", "", "", "", "Pending", "Reports print as DRAFT until approved"),
    ("__h", "Reporting calendar"),
    ("AsOf", "Report as-of date", "=TODAY()", dt.date(2026, 11, 30), "date", "Calculated", "Overwrite with a fixed date to freeze a report"),
    ("FYStartMonth", "Fiscal year start month (1-12)", 1, None, "month", "Assumed - confirm", "Confirm CHG fiscal calendar"),
    ("FYStart", "Fiscal year start", "=DATE(YEAR(S_AsOf)-IF(MONTH(S_AsOf)<S_FYStartMonth,1,0),S_FYStartMonth,1)", None, "date", "Calculated", ""),
    ("FYEnd", "Fiscal year end", "=EDATE(S_FYStart,12)-1", None, "date", "Calculated", ""),
    ("AnalysisStart", "Analysis window start (OEE / yield)", "=S_FYStart", None, "date", "Calculated", "Overwrite to analyse a specific baseline period"),
    ("AnalysisEnd", "Analysis window end", "=S_AsOf", None, "date", "Calculated", ""),
    ("__h", "Operating pattern"),
    ("ShiftsPerDay", "Shifts per day", 1, None, "shift", "Verified", "Stated by CI Manager: one shift"),
    ("ShiftHours", "Shift length", 10, None, "hours", "Verified", "Stated by CI Manager: 10-hour shift"),
    ("BreakMin", "Paid/unpaid breaks per shift", "", 30, "min", "Pending", "Confirm what the 10 h includes"),
    ("SanitationMin", "Planned sanitation inside the shift", "", 30, "min", "Pending", "Enter 0 if sanitation is outside the 10 h"),
    ("PlannedMin", "Planned production time per shift", '=IF(OR(S_BreakMin="",S_SanitationMin=""),"Pending Data",S_ShiftHours*60-S_BreakMin-S_SanitationMin)', None, "min", "Calculated", "OEE availability base"),
    ("DaysPerWeek", "Scheduled days per week", 5, None, "days", "Verified", "Monday-Friday"),
    ("OpWeeks", "Operating weeks per year", 52, None, "weeks", "Assumed - confirm", "Reduce for planned shutdown weeks"),
    ("Holidays", "Holiday / shutdown weekdays per year", "", 8, "days", "Pending", "Treated as 0 until entered"),
    ("WeekendDays", "Planned weekend days per year", "", 0, "days", "Pending", "Weekends run as needed"),
    ("OpDaysYear", "Annual operating days", "=S_OpWeeks*S_DaysPerWeek-N(S_Holidays)+N(S_WeekendDays)", None, "days", "Calculated", "Annualization base"),
    ("AnnualShifts", "Annual shifts", "=S_OpDaysYear*S_ShiftsPerDay", None, "shifts", "Calculated", ""),
    ("LineRate", "Rated line rate", "", 18000, "units/hr", "Pending", "From engineering / Redzone"),
    ("DailyDemand", "Customer demand per day", "", 120000, "units/day", "Pending", "For takt time (VSM)"),
    ("BaselineDays", "Minimum baseline period", 30, None, "days", "Assumed - confirm", "Projects flag shorter baselines"),
    ("__h", "Savings target"),
    ("Salary", "Annual salary (optional, confidential)", "", "", "$", "Pending", "Leave blank and use the override if preferred"),
    ("Multiplier", "Savings target multiplier", 3, None, "x", "Verified", "Target = 3 x salary"),
    ("TargetOverride", "Annual savings target (direct entry)", "", 300000, "$", "Pending", "Overrides salary x multiplier"),
    ("Target", "Annual savings target in use", '=IF(S_TargetOverride<>"",S_TargetOverride,IF(S_Salary<>"",S_Salary*S_Multiplier,"Pending Data"))', None, "$", "Calculated", "Finance-verified hard savings count toward this"),
    ("__h", "Model controls"),
    ("IncludeDemo", "Include demo data in dashboards", "No", "Yes", "", "Verified", "LIVE file: keep No"),
    ("LineOEEStep", "Step where line OEE is measured", "", "F-02", "Step_ID", "Pending", "Usually the packaging / constraint step"),
    ("LossHigh", "Map overlay: high annual loss threshold", 25000, None, "$", "Assumed - confirm", "Red on financial overlay"),
    ("RiskHigh", "Risk rating: High at or above", 15, None, "score", "Assumed - confirm", "Replace with approved CHG risk matrix"),
    ("RiskMed", "Risk rating: Medium at or above", 8, None, "score", "Assumed - confirm", ""),
    ("LinerMaxLb", "Maximum pre-weigh liner weight", 50, None, "lb", "Pending", "Proposed 50 lb - pending site confirmation"),
    ("ApprovalDays", "Approval validity", 365, None, "days", "Assumed - confirm", "Approvals older than this are flagged"),
]


def build_settings(wb, demo):
    ws = wb["Settings"]
    banner(ws, "Settings & Plant Assumptions", "Single source for calendar, rates basis, target and model controls. "
           "Every value shows its status; 'Assumed' and 'Pending' values must be confirmed.", demo)
    hdr = ["Setting", "Value", "Unit", "Status", "Source / approver", "Effective date", "Notes"]
    widths = [42, 24, 12, 18, 26, 14, 52]
    for i, (h, w) in enumerate(zip(hdr, widths), start=2):
        c = ws.cell(row=5, column=i, value=h)
        c.font = Font(bold=True, color=WHITE)
        c.fill = fill(NAVY)
        ws.column_dimensions[L(i)].width = w
    ws.column_dimensions["A"].width = 3
    r = 6
    dv = DataValidation(type="list", formula1=lst("SettingStatus"), allow_blank=True)
    ws.add_data_validation(dv)
    for s in SETTINGS:
        if s[0] == "__h":
            ws.cell(row=r, column=2, value=s[1]).font = Font(bold=True, color=BLUE, size=12)
            r += 1
            continue
        name, label, live, demo_v, unit, status, note = s
        val = demo_v if (demo and demo_v is not None) else live
        ws.cell(row=r, column=2, value=label)
        vc = ws.cell(row=r, column=3, value=val)
        calc = isinstance(val, str) and val.startswith("=")
        vc.style = "calc_cell" if calc else "in_cell"
        if unit == "date":
            vc.number_format = FMT_DATE
        elif unit == "$":
            vc.number_format = FMT_USD
        ws.cell(row=r, column=4, value=unit)
        sc = ws.cell(row=r, column=5, value=status)
        sc.style = "in_cell"
        sc.font = Font(bold=True, color={"Verified": GREEN, "Calculated": CHAR}.get(status, AMBER))
        dv.add(f"E{r}")
        for col in (6, 7):
            ws.cell(row=r, column=col).style = "in_cell"
        ws.cell(row=r, column=8, value=note).alignment = Alignment(wrap_text=True)
        wb.defined_names[f"S_{name}"] = DefinedName(f"S_{name}", attr_text=f"Settings!$C${r}")
        r += 1
    ws.freeze_panes = "B6"
    print_setup(ws, f"A1:H{r}")


def build_lists(wb):
    ws = wb["Lists"]
    ws["A1"] = "Lists — dropdown sources (edit items here; keep the order of Project stages)"
    ws["A1"].font = Font(bold=True, size=14, color=NAVY)
    col = 1
    for name, items in LISTS.items():
        ws.cell(row=3, column=col, value=name).font = Font(bold=True, color=WHITE)
        ws.cell(row=3, column=col).fill = fill(NAVY)
        for k, it in enumerate(items):
            ws.cell(row=4 + k, column=col, value=it)
        ws.column_dimensions[L(col)].width = max(14, min(36, max(len(str(i)) for i in items) + 2))
        wb.defined_names[f"L_{name}"] = DefinedName(
            f"L_{name}", attr_text=f"Lists!${L(col)}$4:${L(col)}${3 + len(items)}")
        if name == "FreqBasis":
            col += 1
            ws.cell(row=3, column=col, value="FreqFactor (events/yr)").font = Font(bold=True, color=WHITE)
            ws.cell(row=3, column=col).fill = fill(NAVY)
            for k, f in enumerate(FREQ_FACTOR):
                ws.cell(row=4 + k, column=col, value=f)
            wb.defined_names["L_FreqFactor"] = DefinedName(
                "L_FreqFactor", attr_text=f"Lists!${L(col)}$4:${L(col)}${3 + len(FREQ_FACTOR)}")
            ws.column_dimensions[L(col)].width = 20
        col += 1


# ============================================================== 6. REGISTER DEFINITIONS
def define_registers(wb):
    def mk(name, title, subtitle, specs, n, key):
        R[name] = Reg(wb[name], title, subtitle, cols(*specs), n, key)

    lk = lambda tgt_rng, key_rng, k: f'IFERROR(IF(INDEX({tgt_rng},MATCH({k},{key_rng},0))="","",INDEX({tgt_rng},MATCH({k},{key_rng},0))),"")'

    # ---------------- Cost rates
    mk("Cost_Rates", "Cost Rates & Financial Assumptions",
       "Finance-owned rates used by every loss and savings calculation. Value blank = Pending Data.",
       [("Rate_ID", I(11)), ("Dataset", I(9, dv=lst("Dataset"))), ("Description", I(34)),
        ("Rate_Type", I(22, dv=lst("RateType"))), ("Per_Unit", I(9, dv=lst("Units"))),
        ("Value_$", I(12, fmt='"$"#,##0.0000')), ("Effective_From", I(13, fmt=FMT_DATE)),
        ("Effective_To", I(13, fmt=FMT_DATE)), ("Source", I(22)), ("Finance_Approver", I(18)),
        ("Status", I(18, dv=lst("RateStatus"))),
        ("Label", C(lambda r: f'=IF(A{r}="","",A{r}&" · "&C{r}&" ($/"&E{r}&")")', 34)),
        ("Validity", C(lambda r: f'=IF(A{r}="","",IF(F{r}="","Pending Data",IF(AND(H{r}<>"",H{r}<S_AsOf),"Expired",IF(K{r}<>"Approved by Finance","Not approved","Current"))))', 14)),
        ], 120, "Rate_ID")

    # ---------------- Process steps
    PS = "Process_Steps"
    mk(PS, "Process Steps — Digital Profiles (single source for the process map & SIPOC)",
       "Every preloaded step is Pending Verification until confirmed on the line walk. Reorder by editing Seq; "
       "connections use Step_IDs so they survive reordering.",
       [("Step_ID", I(9)), ("Dataset", I(8, dv=lst("Dataset"))), ("Area_Code", I(7, dv=lst("AreaCode"))),
        ("Area_Name", C(lambda r: f'=IF(C{r}="","",IFERROR(INDEX(L_AreaName,MATCH(C{r},L_AreaCode,0)),"Unknown area"))', 22)),
        ("Lane", I(8, dv=lst("Lane"))), ("Seq", I(6)), ("Step_Name", I(30)), ("Description", I(30)),
        ("Step_Type", I(12, dv=lst("StepType"))), ("Room", I(10)), ("Asset_No", I(12)),
        ("Icon_ID", I(16)), ("Department", I(14, dv=lst("Dept"))), ("Process_Owner", I(16)), ("SKUs", I(14)),
        ("Status", I(18, dv=lst("StepStatus"))), ("Map_State", I(9, dv=lst("MapState"))),
        ("Upstream_Step", I(10)), ("Downstream_Step", I(11)), ("Rework_To", I(10)),
        ("Supplier", I(18)), ("Input", I(18)), ("Input_Req", I(18)), ("Output", I(18)), ("Output_Req", I(18)),
        ("Customer", I(18)), ("Customer_Expectation", I(20)), ("SOP_No", I(10)), ("SOP_Rev", I(7)),
        ("Last_Updated", I(12, fmt=FMT_DATE)), ("Verified_By", I(14)),
        ("Doc_Completion", C(lambda r: f'=IF(A{r}="","",(--(H{r}<>"")+--(N{r}<>"")+--(U{r}<>"")+--(V{r}<>"")+--(X{r}<>"")+--(Z{r}<>"")+--(AB{r}<>"")+--(AE{r}<>"")+--(AND(P{r}<>"",P{r}<>"Pending Verification")))/9)', 11, fmt="0%")),
        ("Waste_Obs", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Waste_Register","Step_ID")},A{r},{G("Waste_Register","In_Scope")},1))', 9)),
        ("Annual_Loss", C(lambda r: f'=IF(A{r}="","",IF(COUNTIFS({G("Waste_Register","Step_ID")},A{r},{G("Waste_Register","Counted")},"Yes",{G("Waste_Register","In_Scope")},1)=0,"",SUMIFS({G("Waste_Register","Annualized_Loss")},{G("Waste_Register","Step_ID")},A{r},{G("Waste_Register","Counted")},"Yes",{G("Waste_Register","In_Scope")},1)))', 12, fmt=FMT_USD)),
        ("Potential_Savings", C(lambda r: f'=IF(OR(A{r}="",AH{r}=""),"",SUMIFS({G("Waste_Register","Potential_Savings")},{G("Waste_Register","Step_ID")},A{r},{G("Waste_Register","Counted")},"Yes",{G("Waste_Register","In_Scope")},1))', 12, fmt=FMT_USD)),
        ("Open_Actions", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Actions","Step_ID")},A{r},{G("Actions","Is_Open")},"Yes",{G("Actions","In_Scope")},1))', 9)),
        ("Hazards", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Food_Safety","Step_ID")},A{r},{G("Food_Safety","In_Scope")},1))', 8)),
        ("Approved_CCP", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Food_Safety","Step_ID")},A{r},{G("Food_Safety","Control_Type")},"CCP",{G("Food_Safety","Approval_Status")},"Approved by FS team",{G("Food_Safety","In_Scope")},1))', 9)),
        ("High_Risks", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Safety_Risk","Step_ID")},A{r},{G("Safety_Risk","Risk_Level")},"High",{G("Safety_Risk","Is_Open")},"Yes",{G("Safety_Risk","In_Scope")},1))', 8)),
        ("Med_Risks", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Safety_Risk","Step_ID")},A{r},{G("Safety_Risk","Risk_Level")},"Medium",{G("Safety_Risk","Is_Open")},"Yes",{G("Safety_Risk","In_Scope")},1))', 8)),
        ("Open_Tags", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Defect_Tags","Step_ID")},A{r},{G("Defect_Tags","Tag_Status")},"<>Closed",{G("Defect_Tags","In_Scope")},1))', 8)),
        ("Breakdowns", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Breakdowns","Step_ID")},A{r},{G("Breakdowns","In_Scope")},1))', 9)),
        ("Projects", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Projects","Step_ID")},A{r},{G("Projects","In_Scope")},1))', 8)),
        ("Bottleneck", C(lambda r: f'=IF(A{r}="","",IF(A{r}=OEE_Summary!$C$5,"BOTTLENECK",""))', 12)),
        ("Connection_Check", C(lambda r: f'=IF(A{r}="","",TRIM(IF(AND(R{r}<>"",COUNTIF($A${R[PS].first}:$A${R[PS].last},R{r})=0),"Upstream ID not found; ","")&IF(AND(S{r}<>"",COUNTIF($A${R[PS].first}:$A${R[PS].last},S{r})=0),"Downstream ID not found; ","")&IF(AND(T{r}<>"",COUNTIF($A${R[PS].first}:$A${R[PS].last},T{r})=0),"Rework ID not found; ","")&IF(COUNTIFS($C${R[PS].first}:$C${R[PS].last},C{r},$F${R[PS].first}:$F${R[PS].last},F{r},$Q${R[PS].first}:$Q${R[PS].last},Q{r},$A${R[PS].first}:$A${R[PS].last},"<>")>1,"Duplicate Seq in area; ","")&IF(COUNTIF($A${R[PS].first}:$A${R[PS].last},A{r})>1,"Duplicate Step_ID; ","")))', 26)),
        ("Key_Current", C(lambda r: f'=IF(OR(A{r}="",P{r}="Not applicable",Q{r}="Future"),"",C{r}&"|"&F{r})', 9)),
        ("Key_Future", C(lambda r: f'=IF(OR(A{r}="",P{r}="Not applicable",Q{r}="Current"),"",C{r}&"|"&F{r})', 9)),
        ("Overlay_Text", C(lambda r: (
            f'=IF(A{r}="","",IF(M_Overlay="Status",P{r},IF(M_Overlay="Financial loss",IF(AH{r}="","No loss data",TEXT(AH{r},"$#,##0")&"/yr"),'
            f'IF(M_Overlay="Food safety","Hazards "&AK{r}&" · CCP "&AL{r},IF(M_Overlay="Safety risk","High "&AM{r}&" · Med "&AN{r},'
            f'IF(M_Overlay="Equipment reliability","Tags "&AO{r}&" · BDs "&AP{r},IF(M_Overlay="GPS / actions","Actions "&AJ{r}&" · Projects "&AQ{r},'
            f'IF(M_Overlay="Documentation gaps","Docs "&TEXT(AF{r},"0%"),I{r}&IF(K{r}<>""," · "&K{r},""))))))))&IF(AR{r}<>""," ⚑ BOTTLENECK",""))'), 24)),
        ("Overlay_Level", C(lambda r: (
            f'=IF(A{r}="","",IF(M_Overlay="Status",IF(P{r}="Active",1,IF(P{r}="Pending Verification",2,4)),'
            f'IF(M_Overlay="Financial loss",IF(AH{r}="",0,IF(AH{r}>=S_LossHigh,3,2)),'
            f'IF(M_Overlay="Food safety",IF(AL{r}>0,5,IF(AK{r}>0,2,0)),'
            f'IF(M_Overlay="Safety risk",IF(AM{r}>0,3,IF(AN{r}>0,2,0)),'
            f'IF(M_Overlay="Equipment reliability",IF(AO{r}>=3,3,IF(OR(AO{r}>0,AP{r}>0),2,0)),'
            f'IF(M_Overlay="GPS / actions",IF(AJ{r}+AQ{r}>0,5,0),'
            f'IF(M_Overlay="Documentation gaps",IF(AF{r}<0.5,3,IF(AF{r}<1,2,1)),IF(P{r}="Active",0,6)))))))))'), 9)),
        ("Loss_Rank", C(lambda r: f'=IF(AH{r}="",-1,AH{r}+ROW()/1E9)', 9)),
        ], 250, "Step_ID")

    # ---------------- Equipment
    EQ = "Equipment"
    mk(EQ, "Equipment & Asset Register", "Asset numbers from nameplates; icons from Icon_Library; photos via Evidence_Log.",
       [("Asset_No", I(12)), ("Dataset", I(8, dv=lst("Dataset"))), ("Equipment_Name", I(26)),
        ("Icon_ID", I(18, dv=lambda: "="+G('Icon_Library', "Icon_ID"))),
        ("Asset_Type", C(lambda r: f'=IF(D{r}="","",{lk(G("Icon_Library","Asset_Type"),G("Icon_Library","Icon_ID"),"D"+str(r))})', 22)),
        ("Step_ID", I(9, dv=lambda: "="+G(PS, "Step_ID"))),
        ("Area", C(lambda r: f'=IF(F{r}="","",{lk(G(PS,"Area_Code"),G(PS,"Step_ID"),"F"+str(r))})', 7)),
        ("Owner", I(16)), ("Manufacturer_Model", I(20)), ("Criticality", I(13, dv=lst("Criticality"))),
        ("Condition", I(12, dv=lst("Condition"))), ("Base_Condition", I(20, dv=lst("BaseCond"))),
        ("Operator_Training", I(13, dv=lst("Training"))), ("PM_Plan_Ref", I(12)),
        ("Op_Hours_Period", I(11, fmt="#,##0")), ("Photo_ID", I(11)),
        ("Verification", I(18, dv=lst("StepStatus"))),
        ("Waste_Obs", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Waste_Register","Asset_No")},A{r},{G("Waste_Register","In_Scope")},1))', 9)),
        ("Annual_Loss", C(lambda r: f'=IF(A{r}="","",IF(COUNTIFS({G("Waste_Register","Asset_No")},A{r},{G("Waste_Register","Counted")},"Yes",{G("Waste_Register","In_Scope")},1)=0,"",SUMIFS({G("Waste_Register","Annualized_Loss")},{G("Waste_Register","Asset_No")},A{r},{G("Waste_Register","Counted")},"Yes",{G("Waste_Register","In_Scope")},1)))', 12, fmt=FMT_USD)),
        ("Failures", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Breakdowns","Asset_No")},A{r},{G("Breakdowns","In_Scope")},1))', 8)),
        ("Repair_Hrs", C(lambda r: f'=IF(A{r}="","",SUMIFS({G("Breakdowns","Repair_Hrs")},{G("Breakdowns","Asset_No")},A{r},{G("Breakdowns","In_Scope")},1))', 9, fmt="0.0")),
        ("MTBF_Hrs", C(lambda r: f'=IF(A{r}="","",IF(O{r}="","Pending Data",IF(T{r}=0,"No failures logged",(O{r}-U{r})/T{r})))', 11, fmt="0.0")),
        ("MTTR_Hrs", C(lambda r: f'=IF(A{r}="","",IF(T{r}=0,"No failures logged",U{r}/T{r}))', 11, fmt="0.00")),
        ("Open_Tags", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Defect_Tags","Asset_No")},A{r},{G("Defect_Tags","Tag_Status")},"<>Closed",{G("Defect_Tags","In_Scope")},1))', 8)),
        ("CILT_Points", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("CILT","Asset_No")},A{r}))', 8)),
        ("CILT_Overdue", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("CILT","Asset_No")},A{r},{G("CILT","CILT_Status")},"Overdue"))', 9)),
        ("Loss_Rank", C(lambda r: f'=IF(S{r}="",-1,S{r}+ROW()/1E9)', 9)),
        ("Flags", C(lambda r: f'=IF(A{r}="","",TRIM(IF(AND(D{r}<>"",E{r}=""),"Unknown icon; ","")&IF(F{r}="","No step; ",IF(G{r}="","Unknown step; ",""))&IF(COUNTIF($A${R[EQ].first}:$A${R[EQ].last},A{r})>1,"Duplicate asset no; ","")))', 22)),
        ], 200, "Asset_No")

    # ---------------- Icon library (rows written by build_icon_library)
    mk("Icon_Library", "Asset Icon Library", "Icon_ID drives the Equipment and Process_Steps dropdowns. SVG/PNG files in /icons.",
       [("Icon_ID", I(22)), ("Icon", I(8)), ("Asset_Type", I(32)), ("Process_Area", I(26)), ("Keywords", I(46))],
       60, "Icon_ID")

    # ---------------- Parameters
    mk("Parameters", "Engineering & Process Parameters",
       "Engineering ranges, quality specs and food-safety critical limits are kept as separate classes. "
       "Critical limits stay 'Unverified' until approved by the site food safety team.",
       [("Param_ID", ID("PAR-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Step_ID", I(9, dv=lambda: "="+G(PS, "Step_ID"))),
        ("Asset_No", I(11)), ("Parameter", I(26)), ("Class", I(24, dv=lst("ParamClass"))),
        ("Target", I(9)), ("LSL", I(8)), ("USL", I(8)), ("Unit", I(8)), ("Actual", I(9)),
        ("Method", I(18)), ("Frequency", I(12)), ("Record_Ref", I(12)), ("Responsible", I(14)),
        ("Reaction_Plan", I(26)), ("Validation", I(18, dv=lst("ParamValid"))),
        ("In_Spec", C(lambda r: f'=IF(E{r}="","",IF(K{r}="","Pending Data",IF(AND(H{r}="",I{r}=""),"No limits",IF(OR(AND(H{r}<>"",K{r}<H{r}),AND(I{r}<>"",K{r}>I{r})),"OUT OF RANGE","In range"))))', 13)),
        ("In_Scope", C(lambda r: inscope(R["Parameters"], r), 7)),
        ("Flags", C(lambda r: f'=IF(E{r}="","",TRIM(IF(AND(H{r}<>"",I{r}<>"",H{r}>I{r}),"LSL > USL; ","")&IF(AND(G{r}<>"",OR(AND(H{r}<>"",G{r}<H{r}),AND(I{r}<>"",G{r}>I{r}))),"Target outside limits; ","")&IF(AND(F{r}="Food safety critical limit",Q{r}<>"Approved by FS team"),"Critical limit not FS-approved; ","")&IF(J{r}="","No unit; ","")))', 26)),
        ], 300, "Parameter")

    # ---------------- OEE log
    OL = "OEE_Log"
    mk(OL, "OEE & Performance Log", "One row per step per day (or per work order). Sources: Redzone, production records. "
       "Components above 100% are flagged for investigation, not corrected.",
       [("Record_ID", ID("OEE-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Date", I(11, fmt=FMT_DATE)),
        ("Step_ID", I(9, dv=lambda: "="+G(PS, "Step_ID"))), ("Asset_No", I(11)), ("SKU", I(11)), ("Work_Order", I(11)),
        ("Supervisor", I(14)), ("Planned_Min", I(9)), ("Downtime_Min", I(10)), ("Changeover_Min", I(10)),
        ("Ideal_CT_Sec", I(9)), ("Total_Count", I(10, fmt="#,##0")), ("Good_Count", I(10, fmt="#,##0")),
        ("Count_Unit", I(8, dv=lst("Units"))), ("Lb_per_Unit", I(9)), ("Labor_Hrs", I(8)),
        ("Data_Source", I(14, dv=lst("DataSource"))),
        ("Operating_Min", C(lambda r: f'=IF(OR(C{r}="",I{r}=""),"",I{r}-N(J{r}))', 10)),
        ("Reject_Count", C(lambda r: f'=IF(OR(M{r}="",N{r}=""),"",M{r}-N{r})', 10, fmt="#,##0")),
        ("Ideal_Min", C(lambda r: f'=IF(OR(L{r}="",M{r}=""),"",L{r}*M{r}/60)', 9, fmt="0.0")),
        ("Availability", C(lambda r: f'=IF(OR(S{r}="",I{r}=""),"",IF(I{r}<=0,"",S{r}/I{r}))', 10, fmt=FMT_PCT)),
        ("Performance", C(lambda r: f'=IF(OR(U{r}="",S{r}=""),"",IF(S{r}<=0,"",U{r}/S{r}))', 10, fmt=FMT_PCT)),
        ("Quality", C(lambda r: f'=IF(OR(M{r}="",N{r}=""),"",IF(M{r}<=0,"",N{r}/M{r}))', 9, fmt=FMT_PCT)),
        ("OEE", C(lambda r: f'=IF(OR(V{r}="",W{r}="",X{r}=""),"",V{r}*W{r}*X{r})', 9, fmt=FMT_PCT)),
        ("Good_Lb", C(lambda r: f'=IF(OR(N{r}="",P{r}=""),"",N{r}*P{r})', 10, fmt="#,##0")),
        ("Month", C(lambda r: f'=IF(C{r}="","",DATE(YEAR(C{r}),MONTH(C{r}),1))', 10, fmt="mmm yyyy")),
        ("In_Scope", C(lambda r: inscope(R[OL], r), 7)),
        ("In_Window", C(lambda r: f'=IF(C{r}="","",IF(AND(AB{r}=1,C{r}>=S_AnalysisStart,C{r}<=S_AnalysisEnd),1,0))', 8)),
        ("Flags", C(lambda r: f'=IF(C{r}="","",TRIM(IF(D{r}="","No step; ","")&IF(I{r}="","Planned time missing; ",IF(I{r}>S_ShiftHours*60*S_ShiftsPerDay,"Planned > scheduled shift; ",""))&IF(N(J{r})>N(I{r}),"Downtime > planned; ","")&IF(N(K{r})>N(J{r}),"Changeover > downtime; ","")&IF(AND(N{r}<>"",M{r}<>"",N{r}>M{r}),"Good > total; ","")&IF(AND(W{r}<>"",W{r}>1),"Performance >100% - check ideal CT; ","")&IF(OR(N(I{r})<0,N(J{r})<0,N(M{r})<0,N(N{r})<0),"Negative value; ","")&IF(L{r}="","Ideal CT missing; ","")&IF(R{r}="","No data source; ","")))', 30)),
        ], 1000, "Date")

    # ---------------- Material balance
    MB = "Material_Balance"
    mk(MB, "Material Balance & Yield Reconciliation",
       "Rework is an internal transfer: record it for visibility, but disposed rework goes in Scrap and rework on hand in WIP change — never both.",
       [("Period_ID", ID("MB-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Period_Start", I(11, fmt=FMT_DATE)),
        ("Period_End", I(11, fmt=FMT_DATE)), ("Product_Family", I(16)), ("Raw_Input_Lb", I(12, fmt="#,##0")),
        ("Dough_Produced_Lb", I(12, fmt="#,##0")), ("Good_Product_Lb", I(12, fmt="#,##0")),
        ("Scrap_Lb", I(10, fmt="#,##0")), ("Giveaway_Lb", I(10, fmt="#,##0")),
        ("Rework_Generated_Lb", I(11, fmt="#,##0")), ("Rework_Reused_Lb", I(11, fmt="#,##0")),
        ("WIP_Change_Lb", I(10, fmt="#,##0")), ("Data_Source", I(14, dv=lst("DataSource"))),
        ("Unexplained_Lb", C(lambda r: f'=IF(OR(C{r}="",F{r}="",H{r}=""),"",F{r}-H{r}-N(I{r})-N(J{r})-N(M{r}))', 12, fmt="#,##0")),
        ("Yield", C(lambda r: f'=IF(OR(O{r}="",F{r}<=0),"",H{r}/F{r})', 9, fmt=FMT_PCT)),
        ("Scrap_Pct", C(lambda r: f'=IF(OR(O{r}="",I{r}=""),"",I{r}/F{r})', 9, fmt=FMT_PCT)),
        ("Giveaway_Pct", C(lambda r: f'=IF(OR(O{r}="",J{r}=""),"",J{r}/F{r})', 9, fmt=FMT_PCT)),
        ("Unexplained_Pct", C(lambda r: f'=IF(O{r}="","",O{r}/F{r})', 10, fmt=FMT_PCT)),
        ("Rework_Net_Lb", C(lambda r: f'=IF(OR(K{r}="",L{r}=""),"",K{r}-L{r})', 10, fmt="#,##0")),
        ("In_Scope", C(lambda r: inscope(R[MB], r), 7)),
        ("In_Window", C(lambda r: f'=IF(C{r}="","",IF(AND(U{r}=1,D{r}>=S_AnalysisStart,D{r}<=S_AnalysisEnd),1,0))', 8)),
        ("Flags", C(lambda r: f'=IF(C{r}="","",TRIM(IF(F{r}="","Raw input missing; ","")&IF(AND(F{r}<>"",H{r}<>"",N(H{r})+N(I{r})+N(J{r})>F{r}),"Outputs exceed input; ","")&IF(AND(L{r}<>"",K{r}<>"",L{r}>K{r}+N(M{r})),"Reused rework > generated; ","")&IF(AND(S{r}<>"",ABS(S{r})>0.03),"Unexplained variance >3%; ","")&IF(D{r}<C{r},"End before start; ","")&IF(N{r}="","No data source; ","")))', 30)),
        ], 120, "Period_Start")

    # ---------------- Waste register
    W = "Waste_Register"
    mk(W, "Waste & Loss Register", "One row per observed loss. Annualized loss = Qty per event x Events per year x Cost rate. "
       "Record a second view of the same event with Duplicate_Of so it is never counted twice.",
       [("Loss_ID", ID("LOS-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Date", I(11, fmt=FMT_DATE)),
        ("Observed_By", I(14)), ("Step_ID", I(9, dv=lambda: "="+G(PS, "Step_ID"))),
        ("Area", C(lambda r: f'=IF(E{r}="","",{lk(G(PS,"Area_Code"),G(PS,"Step_ID"),"E"+str(r))})', 6)),
        ("Asset_No", I(11, dv=lambda: "="+G(EQ, "Asset_No"))), ("SKU", I(10)),
        ("Waste_Category", I(20, dv=lst("WasteCat"))), ("Description", I(30)),
        ("Qty_per_Event", I(9)), ("Unit", I(7, dv=lst("Units"))), ("Frequency", I(8)),
        ("Frequency_Basis", I(10, dv=lst("FreqBasis"))),
        ("Events_per_Year", C(lambda r: f'=IF(OR(J{r}="",M{r}="",N{r}=""),"",M{r}*INDEX(L_FreqFactor,MATCH(N{r},L_FreqBasis,0)))', 10, fmt="#,##0")),
        ("Rate_ID", I(10, dv=lambda: "="+G('Cost_Rates', "Rate_ID"))),
        ("Rate_Value", C(lambda r: f'=IF(P{r}="","",{lk(G("Cost_Rates","Value_$"),G("Cost_Rates","Rate_ID"),"P"+str(r))})', 10, fmt='"$"#,##0.000')),
        ("Annualized_Loss", C(lambda r: f'=IF(OR(K{r}="",O{r}="",Q{r}=""),"",IF(K{r}<0,"",K{r}*O{r}*Q{r}))', 12, fmt=FMT_USD)),
        ("Recoverable_Pct", I(9, fmt="0%")),
        ("Potential_Savings", C(lambda r: f'=IF(OR(R{r}="",S{r}=""),"",R{r}*S{r})', 12, fmt=FMT_USD)),
        ("Financial_Category", I(18, dv=lst("FinCat"))), ("Data_Source", I(14, dv=lst("DataSource"))),
        ("Data_Quality", I(10, dv=lst("DataQuality"))), ("Confidence", I(9, dv=lst("Confidence"))),
        ("Duplicate_Of", I(10)), ("Root_Cause", I(22)),
        ("Why_1", I(16)), ("Why_2", I(16)), ("Why_3", I(16)), ("Why_4", I(16)), ("Why_5", I(16)),
        ("Countermeasure", I(22)), ("Owner", I(14)), ("Due_Date", I(11, fmt=FMT_DATE)),
        ("GPS_Pillar", I(14, dv=lambda: "="+G('GPS_Pillars', "Pillar"))), ("Status", I(11, dv=lst("ActionStatus"))),
        ("Finance_Validation", I(13, dv=lst("FinVal"))), ("Photo_ID", I(10)),
        ("Counted", C(lambda r: f'=IF(J{r}="","",IF(Y{r}<>"","No - duplicate",IF(R{r}="","No - pending data","Yes")))', 13)),
        ("In_Scope", C(lambda r: inscope(R[W], r), 7)),
        ("Loss_Rank", C(lambda r: f'=IF(AND(AM{r}="Yes",AN{r}=1),R{r}+ROW()/1E9,-1)', 9)),
        ("Weekday", C(lambda r: f'=IF(C{r}="","",WEEKDAY(C{r},2))', 8)),
        ("Flags", C(lambda r: f'=IF(J{r}="","",TRIM(IF(E{r}="","No step; ","")&IF(K{r}="","Qty missing; ",IF(K{r}<0,"Negative qty; ",""))&IF(OR(M{r}="",N{r}=""),"Frequency missing; ","")&IF(P{r}="","No cost rate; ",IF(Q{r}="","Rate value pending; ",""))&IF(AND(P{r}<>"",L{r}<>"",IFERROR(INDEX({G("Cost_Rates","Per_Unit")},MATCH(P{r},{G("Cost_Rates","Rate_ID")},0)),L{r})<>L{r}),"Unit mismatch with rate; ","")&IF(IFERROR(INDEX({G("Cost_Rates","Validity")},MATCH(P{r},{G("Cost_Rates","Rate_ID")},0)),"")="Expired","Rate expired; ","")&IF(AND(S{r}<>"",OR(S{r}<0,S{r}>1)),"Recoverable % outside 0-100; ","")&IF(AND(AK{r}="Validated",V{r}=""),"Validated without data source; ","")&IF(AND(Y{r}<>"",COUNTIF($A${R[W].first}:$A${R[W].last},Y{r})=0),"Duplicate_Of ID not found; ","")&IF(AND(Y{r}="",COUNTIFS($J${R[W].first}:$J${R[W].last},J{r},$E${R[W].first}:$E${R[W].last},E{r},$Y${R[W].first}:$Y${R[W].last},"")>1),"Possible duplicate - same step & description; ","")&IF(U{r}="","No financial category; ","")))', 34)),
        ], 500, "Description")

    # ---------------- Food safety
    FS = "Food_Safety"
    mk(FS, "Food Safety & Quality Controls (HACCP-style hazard register)",
       "NOT an approved HACCP / Food Safety Plan. All classifications, limits and SQF references remain Unverified "
       "until approved by the authorized site food safety team.",
       [("Hazard_ID", ID("HAZ-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Step_ID", I(9, dv=lambda: "="+G(PS, "Step_ID"))),
        ("Hazard_Type", I(11, dv=lst("HazardType"))), ("Hazard_Description", I(30)),
        ("Significant", I(10, dv=lst("YesNo"))), ("Justification", I(24)),
        ("Control_Type", I(16, dv=lst("ControlType"))), ("Control_Ref", I(10)), ("Critical_Limit", I(18)),
        ("Monitoring_Method", I(20)), ("Monitoring_Freq", I(12)), ("Corrective_Action", I(22)),
        ("Verification", I(20)), ("Validation_Evidence", I(20)), ("Records", I(14)), ("SQF_Edition", I(10)),
        ("SQF_Clause", I(10)), ("Customer_Req", I(16)), ("CTQ_Characteristic", I(16)),
        ("Hold_Release_Req", I(16)), ("Approval_Status", I(18, dv=lst("FSApproval"))), ("Approved_By", I(14)),
        ("Approval_Date", I(11, fmt=FMT_DATE)),
        ("Review_Due", C(lambda r: f'=IF(X{r}="","",X{r}+S_ApprovalDays)', 11, fmt=FMT_DATE)),
        ("In_Scope", C(lambda r: inscope(R[FS], r), 7)),
        ("Critical_Gap", C(lambda r: f'=IF(E{r}="","",IF(OR(AND(F{r}="Yes",OR(H{r}="",H{r}="None")),AND(H{r}="CCP",J{r}=""),AND(H{r}="CCP",V{r}<>"Approved by FS team"),AND(Y{r}<>"",Y{r}<S_AsOf)),"Yes","No"))', 10)),
        ("Flags", C(lambda r: f'=IF(E{r}="","",TRIM(IF(D{r}="","No hazard type; ","")&IF(F{r}="","Significance not assessed; ","")&IF(AND(F{r}="Yes",OR(H{r}="",H{r}="None")),"Significant hazard without control; ","")&IF(AND(H{r}="CCP",J{r}=""),"CCP without critical limit; ","")&IF(AND(H{r}="CCP",V{r}<>"Approved by FS team"),"CCP not FS-approved; ","")&IF(AND(V{r}="Approved by FS team",OR(W{r}="",X{r}="")),"Approval without approver/date; ","")&IF(AND(Y{r}<>"",Y{r}<S_AsOf),"Annual review overdue; ","")&IF(AND(H{r}<>"",H{r}<>"None",K{r}=""),"No monitoring method; ","")))', 34)),
        ], 300, "Hazard_Description")

    # ---------------- Safety risk
    SR = "Safety_Risk"
    mk(SR, "Safety Risk Register", "Rating = Severity x Likelihood (1-5 each). Thresholds in Settings - replace with the approved CHG methodology.",
       [("Risk_ID", ID("RSK-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Step_ID", I(9, dv=lambda: "="+G(PS, "Step_ID"))),
        ("Asset_No", I(11)), ("Safety_Map_Ref", I(10)), ("Hazard_Location", I(16)), ("Hazard_Description", I(28)),
        ("Potential_Consequence", I(22)), ("Severity", I(8, dv=lst("RiskScale"))),
        ("Likelihood", I(9, dv=lst("RiskScale"))),
        ("Risk_Rating", C(lambda r: f'=IF(OR(I{r}="",J{r}=""),"",I{r}*J{r})', 8)),
        ("Risk_Level", C(lambda r: f'=IF(K{r}="","",IF(K{r}>=S_RiskHigh,"High",IF(K{r}>=S_RiskMed,"Medium","Low")))', 9)),
        ("Existing_Controls", I(20)), ("Recommended_Controls", I(20)), ("LOTO_Required", I(9, dv=lst("YesNo"))),
        ("PPE", I(14)), ("Ergonomic", I(9, dv=lst("YesNo"))), ("Forklift_Interaction", I(9, dv=lst("YesNo"))),
        ("Slip_Trip_Fall", I(9, dv=lst("YesNo"))), ("Corrective_Action", I(22)), ("Owner", I(14)),
        ("Due_Date", I(11, fmt=FMT_DATE)), ("Status", I(11, dv=lst("ActionStatus"))),
        ("Is_Open", C(lambda r: f'=IF(G{r}="","",IF(OR(W{r}="Complete",W{r}="Verified effective",W{r}="Cancelled"),"No","Yes"))', 7)),
        ("In_Scope", C(lambda r: inscope(R[SR], r), 7)),
        ("Flags", C(lambda r: f'=IF(G{r}="","",TRIM(IF(K{r}="","Not rated; ","")&IF(AND(L{r}="High",T{r}=""),"High risk without corrective action; ","")&IF(AND(X{r}="Yes",V{r}<>"",V{r}<S_AsOf),"Overdue; ","")&IF(U{r}="","No owner; ","")))', 28)),
        ], 300, "Hazard_Description")

    # ---------------- CILT
    CL = "CILT"
    mk(CL, "CILT Standards (Clean · Inspect · Lubricate · Tighten · Centerline)",
       "Autonomous Maintenance standards per asset. Next due = Last done + Frequency (days).",
       [("CILT_ID", ID("CIL-")), ("Asset_No", I(11, dv=lambda: "="+G(EQ, "Asset_No"))), ("Step_ID", I(9)),
        ("Type", I(11, dv=lst("CILTType"))), ("Point_Description", I(28)), ("Standard_Method", I(24)),
        ("Tool_Material", I(14)), ("Frequency_Days", I(9)), ("Time_Min", I(8)),
        ("Responsible", I(16, dv=lst("TagOwner"))), ("Last_Done", I(11, fmt=FMT_DATE)),
        ("Hard_to_Access", I(9, dv=lst("YesNo"))), ("Contamination_Source", I(11, dv=lst("YesNo"))),
        ("Photo_ID", I(10)),
        ("Next_Due", C(lambda r: f'=IF(OR(K{r}="",H{r}=""),"",K{r}+H{r})', 11, fmt=FMT_DATE)),
        ("CILT_Status", C(lambda r: f'=IF(E{r}="","",IF(O{r}="","Pending Data",IF(O{r}<S_AsOf,"Overdue",IF(O{r}-S_AsOf<=2,"Due soon","OK"))))', 11)),
        ], 300, "Point_Description")

    # ---------------- Defect tags
    DT = "Defect_Tags"
    mk(DT, "Defect Tags (Equipment Abnormalities)", "Operator (white) and Maintenance (red) tags. Status calculated from close and due dates.",
       [("Tag_ID", ID("TAG-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Date_Found", I(11, fmt=FMT_DATE)),
        ("Asset_No", I(11, dv=lambda: "="+G(EQ, "Asset_No"))), ("Step_ID", I(9)), ("Tag_Type", I(18, dv=lst("TagOwner"))),
        ("Abnormality", I(20, dv=lst("DefectType"))), ("Description", I(28)), ("Found_By", I(14)),
        ("Owner", I(14)), ("Due_Date", I(11, fmt=FMT_DATE)), ("Closed_Date", I(11, fmt=FMT_DATE)),
        ("Photo_ID", I(10)), ("Action_ID", I(10)),
        ("Tag_Status", C(lambda r: f'=IF(H{r}="","",IF(L{r}<>"","Closed",IF(AND(K{r}<>"",K{r}<S_AsOf),"Overdue","Open")))', 9)),
        ("Days_Open", C(lambda r: f'=IF(OR(H{r}="",C{r}=""),"",IF(L{r}<>"",L{r},S_AsOf)-C{r})', 8)),
        ("In_Scope", C(lambda r: inscope(R[DT], r), 7)),
        ], 300, "Description")

    # ---------------- Breakdowns
    BD = "Breakdowns"
    mk(BD, "Breakdown History (feeds MTBF / MTTR)", "Enter start and end as date + time. Source: Redzone downtime, maintenance work orders.",
       [("BD_ID", ID("BD-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Asset_No", I(11, dv=lambda: "="+G(EQ, "Asset_No"))),
        ("Step_ID", I(9)), ("Start", I(16, fmt="mm/dd/yyyy hh:mm")), ("End", I(16, fmt="mm/dd/yyyy hh:mm")),
        ("Failure_Mode", I(22)), ("Root_Cause", I(22)), ("Work_Order", I(11)), ("Data_Source", I(14, dv=lst("DataSource"))),
        ("Repair_Hrs", C(lambda r: f'=IF(OR(E{r}="",F{r}=""),"",IF(F{r}<E{r},"",(F{r}-E{r})*24))', 9, fmt="0.00")),
        ("In_Scope", C(lambda r: inscope(R[BD], r), 7)),
        ("Flags", C(lambda r: f'=IF(C{r}="","",TRIM(IF(E{r}="","Start missing; ","")&IF(F{r}="","End missing; ",IF(F{r}<E{r},"End before start; ",""))))', 18)),
        ], 300, "Asset_No")

    # ---------------- Projects
    PJ = "Projects"
    stage_ok = 'MATCH({s},L_Stage,0)'
    mk(PJ, "Improvement Projects & Savings Validation",
       "Lifecycle: Identified > Baseline > Analyzed > Approved > Implementation > Results Measured > Finance Verified > Sustained > Closed. "
       "Only Finance-verified HARD savings with reviewer + evidence count toward the target.",
       [("Project_ID", ID("PRJ-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Title", I(28)), ("Problem_Statement", I(30)),
        ("Step_ID", I(9, dv=lambda: "="+G(PS, "Step_ID"))), ("Asset_No", I(11)),
        ("GPS_Pillar", I(14, dv=lambda: "="+G('GPS_Pillars', "Pillar"))), ("Owner", I(14)),
        ("Stage", I(17, dv=lst("Stage"))), ("Financial_Category", I(20, dv=lst("FinCat"))),
        ("Baseline_Start", I(11, fmt=FMT_DATE)), ("Baseline_End", I(11, fmt=FMT_DATE)),
        ("Perf_Measure", I(18)), ("Baseline_Perf", I(10)), ("Target_Perf", I(9)),
        ("Post_Start", I(11, fmt=FMT_DATE)), ("Post_End", I(11, fmt=FMT_DATE)), ("Actual_Perf", I(9)),
        ("Annual_Volume_Normalized", I(12, fmt="#,##0")), ("Rate_ID", I(10, dv=lambda: "="+G('Cost_Rates', "Rate_ID"))),
        ("Rate_Value", C(lambda r: f'=IF(T{r}="","",{lk(G("Cost_Rates","Value_$"),G("Cost_Rates","Rate_ID"),"T"+str(r))})', 10, fmt='"$"#,##0.000')),
        ("Measured_Annual_$", C(lambda r: f'=IF(OR(C{r}="",N{r}="",R{r}="",S{r}="",U{r}=""),"",(N{r}-R{r})*S{r}*U{r})', 12, fmt=FMT_USD)),
        ("Estimated_Annual_$", I(12, fmt=FMT_USD)), ("Implemented_Annualized_$", I(12, fmt=FMT_USD)),
        ("Verified_Annualized_$", I(12, fmt=FMT_USD)),
        ("Realized_$", C(lambda r: f'=IF(C{r}="","",SUMIFS({G("Savings_Monthly","Realized_$")},{G("Savings_Monthly","Project_ID")},A{r}))', 11, fmt=FMT_USD)),
        ("One_Off_Cost_$", I(11, fmt=FMT_USD)), ("Recurring_Cost_$", I(11, fmt=FMT_USD)),
        ("Basis", C(lambda r: f'=IF(C{r}="","",IF(N(Y{r})>0,"Verified",IF(N(X{r})>0,"Implemented",IF(N(W{r})>0,"Estimated","Pending Data"))))', 11)),
        ("Net_Annual_$", C(lambda r: f'=IF(OR(C{r}="",AC{r}="Pending Data"),"",IF(AC{r}="Verified",Y{r},IF(AC{r}="Implemented",X{r},W{r}))-N(AB{r}))', 12, fmt=FMT_USD)),
        ("Payback_Months", C(lambda r: f'=IF(OR(AD{r}="",N(AA{r})=0),"",IF(AD{r}<=0,"No payback",AA{r}/AD{r}*12))', 10, fmt="0.0")),
        ("First_Year_ROI", C(lambda r: f'=IF(OR(AD{r}="",N(AA{r})=0),"",(AD{r}-AA{r})/AA{r})', 10, fmt="0%")),
        ("Finance_Reviewer", I(14)), ("Validation_Date", I(11, fmt=FMT_DATE)), ("Evidence", I(20)),
        ("Sustain_Review_Date", I(11, fmt=FMT_DATE)),
        ("Stage_No", C(lambda r: f'=IF(OR(C{r}="",I{r}=""),"",IFERROR(MATCH(I{r},L_Stage,0),""))', 7)),
        ("Allocated_Potential_$", C(lambda r: f'=IF(C{r}="","",SUMIFS({G("Loss_Allocation","Allocated_Potential_$")},{G("Loss_Allocation","Project_ID")},A{r}))', 12, fmt=FMT_USD)),
        ("Counts_To_Target", C(lambda r: f'=IF(C{r}="","",IF(AND(AN{r}=1,J{r}="Hard savings",N(AK{r})>=7,N(AK{r})<=9,N(Y{r})>0,AG{r}<>"",AH{r}<>"",AI{r}<>""),"Yes","No"))', 10)),
        ("In_Scope", C(lambda r: inscope(R[PJ], r), 7)),
        ("Flags", C(lambda r: f'=IF(C{r}="","",TRIM(IF(I{r}="","No stage; ","")&IF(J{r}="","No financial category; ","")&IF(AND(N(Y{r})>0,OR(AG{r}="",AH{r}="",AI{r}="")),"Verified $ without reviewer/date/evidence; ","")&IF(AND(N(AK{r})>=7,N(AK{r})<=9,N(Y{r})=0),"Stage verified but no verified $; ","")&IF(AND(N(Y{r})>0,N(AK{r})<7),"Verified $ before Finance Verified stage; ","")&IF(COUNTIFS({G("Loss_Allocation","Project_ID")},A{r})=0,"No linked Loss_ID (double-count risk); ",IF(AND(N(AL{r})>0,N(W{r})>AL{r}*1.0001),"Estimate exceeds linked recoverable loss; ",""))&IF(AND(K{r}<>"",L{r}<>"",L{r}-K{r}+1<S_BaselineDays),"Baseline shorter than minimum; ","")&IF(AND(N(Y{r})>0,V{r}<>"",ABS(N(Y{r})-N(V{r}))>0.1*ABS(N(V{r}))),"Verified differs >10% from measured; ","")&IF(AND(J{r}<>"Hard savings",J{r}<>"",N(Y{r})>0),"Non-hard category: excluded from target; ","")))', 36)),
        ], 200, "Title")

    # ---------------- Loss allocation
    LA = "Loss_Allocation"
    mk(LA, "Loss Allocation (prevents double counting across projects)",
       "Link each project to the Loss_IDs it attacks. The total claimed on any loss cannot exceed 100%.",
       [("Alloc_ID", ID("ALC-")), ("Project_ID", I(11, dv=lambda: "="+G(PJ, "Project_ID"))),
        ("Loss_ID", I(11, dv=lambda: "="+G(W, "Loss_ID"))), ("Allocation_Pct", I(10, fmt="0%")), ("Notes", I(28)),
        ("Loss_Potential_$", C(lambda r: f'=IF(C{r}="","",{lk(G(W,"Potential_Savings"),G(W,"Loss_ID"),"C"+str(r))})', 12, fmt=FMT_USD)),
        ("Allocated_Potential_$", C(lambda r: f'=IF(OR(F{r}="",D{r}=""),"",F{r}*D{r})', 12, fmt=FMT_USD)),
        ("Total_Pct_on_Loss", C(lambda r: f'=IF(C{r}="","",SUMIFS($D${R[LA].first}:$D${R[LA].last},$C${R[LA].first}:$C${R[LA].last},C{r}))', 10, fmt="0%")),
        ("Flags", C(lambda r: f'=IF(OR(B{r}="",C{r}=""),"",TRIM(IF(H{r}>1.0001,"Over-allocated: loss claimed >100% across projects; ","")&IF(COUNTIF({G(W,"Loss_ID")},C{r})=0,"Loss_ID not found; ",IF({lk(G(W,"Counted"),G(W,"Loss_ID"),"C"+str(r))}="No - duplicate","Linked loss is a duplicate record; ",""))&IF(D{r}="","Allocation % missing; ","")))', 34)),
        ], 300, "Project_ID")

    # ---------------- Savings monthly
    SM = "Savings_Monthly"
    mk(SM, "Realized Savings by Month", "Actual savings realized per project per month (Finance-confirmed). Month = first day of the month.",
       [("Entry_ID", ID("SAV-")), ("Project_ID", I(11, dv=lambda: "="+G(PJ, "Project_ID"))),
        ("Month", I(11, fmt="mmm yyyy")), ("Realized_$", I(11, fmt=FMT_USD)), ("Evidence", I(22)),
        ("Verified_By", I(14)), ("Notes", I(22)),
        ("Category", C(lambda r: f'=IF(B{r}="","",{lk(G(PJ,"Financial_Category"),G(PJ,"Project_ID"),"B"+str(r))})', 18)),
        ("Pillar", C(lambda r: f'=IF(B{r}="","",{lk(G(PJ,"GPS_Pillar"),G(PJ,"Project_ID"),"B"+str(r))})', 16)),
        ("In_Scope", C(lambda r: f'=IF(B{r}="","",IFERROR(INDEX({G(PJ,"In_Scope")},MATCH(B{r},{G(PJ,"Project_ID")},0)),0))', 7)),
        ("Month_Key", C(lambda r: f'=IF(C{r}="","",DATE(YEAR(C{r}),MONTH(C{r}),1))', 10, fmt="mmm yyyy")),
        ("Flags", C(lambda r: f'=IF(B{r}="","",TRIM(IF(C{r}="","Month missing; ","")&IF(F{r}="","Not verified by Finance; ","")&IF(E{r}="","No evidence; ","")&IF(N(D{r})<0,"Negative value - confirm; ","")))', 24)),
        ], 600, "Project_ID")

    # ---------------- GPS pillars
    GP = "GPS_Pillars"
    mk(GP, "GPS Pillar Deployment", "Pillar names, steps and criteria are templates until loaded from approved CHG GPS documentation. "
       "Task completion is NOT official pillar maturity.",
       [("Pillar", I(26)), ("Abbrev", I(7)), ("Owner", I(14)), ("Deployment_Scope", I(22)), ("Model_Equipment", I(16)),
        ("Current_Step", I(8)), ("Total_Steps", I(8)), ("Next_Milestone", I(22)), ("Target_Date", I(11, fmt=FMT_DATE)),
        ("Approval_Status", I(16, dv=lst("GateStatus"))), ("Official_Maturity", I(16)), ("Content_Source", I(30)),
        ("Deliverables", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Pillar_Gates","Pillar")},A{r},{G("Pillar_Gates","Deliverable")},"<>"))', 10)),
        ("Approved", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Pillar_Gates","Pillar")},A{r},{G("Pillar_Gates","Status")},"Approved"))', 9)),
        ("Task_Completion", C(lambda r: f'=IF(A{r}="","",IF(M{r}=0,"Pending Data",N{r}/M{r}))', 10, fmt="0%")),
        ("Open_Gaps", C(lambda r: f'=IF(A{r}="","",M{r}-N{r})', 8)),
        ("Gate_Check", C(lambda r: f'=IF(OR(A{r}="",F{r}=""),"",IF(COUNTIFS({G("Pillar_Gates","Pillar")},A{r},{G("Pillar_Gates","Step_No")},"<"&F{r},{G("Pillar_Gates","Status")},"<>Approved",{G("Pillar_Gates","Deliverable")},"<>")>0,"Prior-step gates not approved","OK"))', 18)),
        ("Open_Actions", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G("Actions","GPS_Pillar")},A{r},{G("Actions","Is_Open")},"Yes",{G("Actions","In_Scope")},1))', 9)),
        ("Projects", C(lambda r: f'=IF(A{r}="","",COUNTIFS({G(PJ,"GPS_Pillar")},A{r},{G(PJ,"In_Scope")},1))', 8)),
        ("Projected_$", C(lambda r: f'=IF(A{r}="","",SUMIFS({G(PJ,"Estimated_Annual_$")},{G(PJ,"GPS_Pillar")},A{r},{G(PJ,"In_Scope")},1,{G(PJ,"Stage")},"<>Cancelled"))', 12, fmt=FMT_USD)),
        ("Verified_Hard_$", C(lambda r: f'=IF(A{r}="","",SUMIFS({G(PJ,"Verified_Annualized_$")},{G(PJ,"GPS_Pillar")},A{r},{G(PJ,"Counts_To_Target")},"Yes"))', 12, fmt=FMT_USD)),
        ], 12, "Pillar")

    mk("Pillar_Gates", "Pillar Steps, Deliverables & Approval Gates",
       "A pillar may only advance when every deliverable of the earlier steps is Approved. Template rows are marked UNVERIFIED.",
       [("Gate_ID", ID("GAT-")), ("Pillar", I(26, dv=lambda: "="+G(GP, "Pillar"))), ("Step_No", I(7)), ("Step_Name", I(30)),
        ("Deliverable", I(34)), ("Completion_Criteria", I(26)), ("Bronze_Milestone", I(9, dv=lst("YesNo"))),
        ("Evidence_Link", I(22)), ("Owner", I(14)), ("Target_Date", I(11, fmt=FMT_DATE)),
        ("Status", I(20, dv=lst("GateStatus"))), ("Approved_By", I(14)), ("Approval_Date", I(11, fmt=FMT_DATE)),
        ("Content_Source", I(30)),
        ("Flags", C(lambda r: f'=IF(E{r}="","",TRIM(IF(AND(K{r}="Approved",OR(L{r}="",M{r}="")),"Approved without approver/date; ","")&IF(AND(K{r}="Approved",H{r}=""),"No evidence; ","")&IF(AND(J{r}<>"",J{r}<S_AsOf,K{r}<>"Approved"),"Past target date; ","")))', 26)),
        ], 200, "Deliverable")

    mk("Cells", "Line Improvement Cell", "One 10-hour shift: one line cell with members by function; assignments by area, equipment, waste category or pillar.",
       [("Cell_Name", I(26)), ("Function", I(18, dv=lst("Dept"))), ("Member", I(18, dv=lambda: "="+G('People', "Name"))),
        ("Role", I(18)), ("Scope_Type", I(14)), ("Scope_Value", I(20)), ("Meeting_Cadence", I(16)), ("Notes", I(26))],
       60, "Cell_Name")

    mk("People", "People (owner dropdowns)", "Names here feed every owner field. No access control - interface only.",
       [("Name", I(22)), ("Role", I(20)), ("Department", I(16, dv=lst("Dept"))), ("Is_Supervisor", I(10, dv=lst("YesNo"))),
        ("Active", I(8, dv=lst("YesNo"))), ("Dataset", I(8, dv=lst("Dataset")))], 100, "Name")

    # ---------------- Actions
    AC = "Actions"
    mk(AC, "Action Register", "Every corrective action from any source. Overdue = not closed and due date before the as-of date.",
       [("Action_ID", ID("ACT-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Source_Type", I(16, dv=lst("SourceType"))),
        ("Source_ID", I(10)), ("Problem_Statement", I(28)), ("Required_Action", I(28)), ("Owner", I(14)),
        ("Supporting_Dept", I(14, dv=lst("Dept"))), ("Step_ID", I(9)), ("Priority", I(11, dv=lst("Priority"))),
        ("Assigned_Date", I(11, fmt=FMT_DATE)), ("Due_Date", I(11, fmt=FMT_DATE)),
        ("Status", I(14, dv=lst("ActionStatus"))), ("Completion_Date", I(11, fmt=FMT_DATE)), ("Evidence", I(20)),
        ("Effectiveness_Verified_By", I(14)), ("Financial_Impact_$", I(11, fmt=FMT_USD)),
        ("GPS_Pillar", I(14, dv=lambda: "="+G(GP, "Pillar"))),
        ("Is_Open", C(lambda r: f'=IF(F{r}="","",IF(OR(M{r}="Complete",M{r}="Verified effective",M{r}="Cancelled"),"No","Yes"))', 7)),
        ("Days_Overdue", C(lambda r: f'=IF(OR(S{r}<>"Yes",L{r}=""),"",IF(L{r}<S_AsOf,S_AsOf-L{r},""))', 8)),
        ("Overdue", C(lambda r: f'=IF(F{r}="","",IF(T{r}<>"","Yes","No"))', 8)),
        ("In_Scope", C(lambda r: inscope(R[AC], r), 7)),
        ("Overdue_Rank", C(lambda r: f'=IF(AND(U{r}="Yes",V{r}=1),T{r}+ROW()/1E6,-1)', 8)),
        ("Flags", C(lambda r: f'=IF(F{r}="","",TRIM(IF(G{r}="","No owner; ","")&IF(L{r}="","No due date; ","")&IF(AND(OR(M{r}="Complete",M{r}="Verified effective"),N{r}=""),"Closed without completion date; ","")&IF(AND(M{r}="Verified effective",OR(O{r}="",P{r}="")),"Effectiveness without evidence/verifier; ","")&IF(AND(L{r}<>"",K{r}<>"",L{r}<K{r}),"Due before assigned; ","")))', 28)),
        ], 500, "Required_Action")

    mk("Evidence_Log", "Evidence & Photo Library",
       "Line-walk photos: place the 400 px thumbnail in the Thumbnail cell (Insert > Picture > Place in Cell) and link the full photo in SharePoint.",
       [("Photo_ID", I(11)), ("Dataset", I(8, dv=lst("Dataset"))), ("Linked_Record_Type", I(16, dv=lst("SourceType"))),
        ("Linked_Record_ID", I(12)), ("Asset_No", I(11)), ("Icon_ID", I(16)), ("Step_ID", I(9)),
        ("Category", I(22, dv=lst("PhotoCat"))), ("Caption", I(28)), ("Date_Taken", I(11, fmt=FMT_DATE)),
        ("Taken_By", I(14)), ("Responsible", I(14)), ("Verification_Status", I(18, dv=lst("StepStatus"))),
        ("File_Link", I(30)), ("Thumbnail", I(18)),
        ("Asset_Type", C(lambda r: f'=IF(F{r}="","",{lk(G("Icon_Library","Asset_Type"),G("Icon_Library","Icon_ID"),"F"+str(r))})', 20)),
        ("Flags", C(lambda r: f'=IF(A{r}="","",TRIM(IF(H{r}="","No category; ","")&IF(I{r}="","No caption; ","")&IF(J{r}="","No date; ","")&IF(L{r}="","No responsible; ","")&IF(N{r}="","No file link; ","")&IF(AND(E{r}="",G{r}=""),"Not linked to asset or step; ","")))', 28)),
        ], 500, "Photo_ID")

    mk("Revision_Log", "Revision & Approval Log", "Every approved change to standards, maps, limits or savings. Approvals expire after Settings > Approval validity.",
       [("Rev_ID", ID("REV-")), ("Date", I(11, fmt=FMT_DATE)), ("Sheet", I(16)), ("Record_ID", I(12)),
        ("Change_Summary", I(36)), ("Changed_By", I(14)), ("Status", I(11, dv=lst("RevStatus"))),
        ("Approver", I(14)), ("Approval_Date", I(11, fmt=FMT_DATE)),
        ("Approval_Expiry", C(lambda r: f'=IF(I{r}="","",I{r}+S_ApprovalDays)', 11, fmt=FMT_DATE)),
        ("Flags", C(lambda r: f'=IF(E{r}="","",TRIM(IF(AND(G{r}="Approved",OR(H{r}="",I{r}="")),"Approved without approver/date; ","")&IF(AND(J{r}<>"",J{r}<S_AsOf,G{r}="Approved"),"Approval expired; ","")))', 24)),
        ], 300, "Change_Summary")


# ============================================================== 7. SUMMARY / REPORT SHEETS
def hdr_row(ws, r, c0, labels, widths=None, color=NAVY):
    for k, h in enumerate(labels):
        c = ws.cell(row=r, column=c0 + k, value=h)
        c.font = Font(bold=True, color=WHITE)
        c.fill = fill(color)
        c.alignment = Alignment(wrap_text=True, vertical="center")
        c.border = BOX
        if widths:
            ws.column_dimensions[L(c0 + k)].width = widths[k]


def calc(ws, ref, f, fmt=None, bold=False):
    c = ws[ref]
    c.value = f
    c.style = "calc_cell"
    if fmt:
        c.number_format = fmt
    if bold:
        c.font = Font(bold=True, color=NAVY)
    return c


def section(ws, ref, text):
    ws[ref] = text
    ws[ref].font = Font(bold=True, size=12, color=BLUE)


def doc_block(ws, row=1, col=8):
    """Document-control block for printed reports (company, line, doc no, approvals, draft status)."""
    items = [("Company", "S_Company"), ("Facility / line", 'S_Facility&" · "&S_Line'), ("Document no. / rev", 'S_DocNo&" / "&S_Revision'),
             ("Prepared / reviewed", 'S_PreparedBy&" / "&S_ReviewedBy'), ("Approved by", "S_ApprovedBy"),
             ("Period", 'TEXT(S_AnalysisStart,"mm/dd/yyyy")&" – "&TEXT(S_AnalysisEnd,"mm/dd/yyyy")'),
             ("Status", 'IF(S_ApprovedBy="","DRAFT — not an approved record","APPROVED")')]
    for k, (lab, f) in enumerate(items):
        ws.cell(row=row + k, column=col, value=lab).font = Font(size=8, color="5A6478")
        c = ws.cell(row=row + k, column=col + 1, value=f"={f}")
        c.font = Font(size=8, bold=(lab == "Status"), color=RED if lab == "Status" else CHAR)


def print_setup(ws, area=None):
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_options.horizontalCentered = True
    ws.page_margins.left = ws.page_margins.right = 0.4
    ws.oddHeader.left.text = "CHG Duncanville · Nugget Line Intelligence"
    ws.oddHeader.right.text = "&A"
    ws.oddFooter.left.text = "Printed &D &T"
    ws.oddFooter.center.text = "Page &P of &N"
    ws.oddFooter.right.text = "DRAFT unless approved in Revision_Log"
    if area:
        ws.print_area = area


def build_oee_summary(wb, demo):
    ws = wb["OEE_Summary"]
    banner(ws, "OEE & Capacity Summary", "Aggregated from OEE_Log over the Settings analysis window. Bottleneck = main-line step "
           "with the lowest demonstrated good lb per operating hour (not the lowest OEE).", demo)
    ws["A5"] = "Bottleneck step:"
    ws["A5"].font = Font(bold=True)
    PSr, OL = R["Process_Steps"], R["OEE_Log"]
    calc(ws, "C5", f'=IF(MIN(Q10:Q{9 + PSr.n})>=1E+99,"",IFERROR(INDEX(A10:A{9 + PSr.n},MATCH(MIN(Q10:Q{9 + PSr.n}),Q10:Q{9 + PSr.n},0)),""))', bold=True)
    calc(ws, "D5", '=IF(C5="","Pending Data - needs OEE records with Lb_per_Unit on main-line steps","Demonstrated "&TEXT(INDEX(P10:P' + str(9 + PSr.n) + ',MATCH(C5,A10:A' + str(9 + PSr.n) + ',0)),"#,##0")&" good lb/operating hr")')
    for c in ("C5", "D5"):
        ws[c].style = "calc_cell"
    ws["A6"] = "Line OEE (at Settings > LineOEEStep):"
    ws["A6"].font = Font(bold=True)
    calc(ws, "C6", f'=IF(S_LineOEEStep="","Pending Data",IFERROR(IF(INDEX(N10:N{9 + PSr.n},MATCH(S_LineOEEStep,A10:A{9 + PSr.n},0))="","Pending Data",INDEX(N10:N{9 + PSr.n},MATCH(S_LineOEEStep,A10:A{9 + PSr.n},0))),"Step not found"))', FMT_PCT, True)
    hdr_row(ws, 9, 1, ["Step_ID", "Step_Name", "Lane", "Records", "Planned_Min", "Operating_Min", "Ideal_Min",
                       "Total", "Good", "Good_Lb", "Availability", "Performance", "Quality", "OEE",
                       "Flags", "Good_Lb_per_Op_Hr", "Rate_Helper", "Bottleneck"],
            [9, 28, 8, 8, 11, 11, 10, 11, 11, 11, 11, 11, 10, 9, 22, 13, 10, 12])
    S = lambda col: f'SUMIFS({G("OEE_Log", col)},{G("OEE_Log","Step_ID")},$A{{r}},{G("OEE_Log","In_Window")},1)'
    for k in range(PSr.n):
        r, pr = 10 + k, PSr.first + k
        f = {
            "A": f'=IF(Process_Steps!A{pr}="","",Process_Steps!A{pr})',
            "B": f'=IF(A{r}="","",Process_Steps!G{pr})',
            "C": f'=IF(A{r}="","",Process_Steps!E{pr})',
            "D": f'=IF(A{r}="","",COUNTIFS({G("OEE_Log","Step_ID")},A{r},{G("OEE_Log","In_Window")},1))',
            "E": f'=IF(OR(A{r}="",D{r}=0),"",{S("Planned_Min").format(r=r)})',
            "F": f'=IF(E{r}="","",{S("Operating_Min").format(r=r)})',
            "G": f'=IF(E{r}="","",{S("Ideal_Min").format(r=r)})',
            "H": f'=IF(E{r}="","",{S("Total_Count").format(r=r)})',
            "I": f'=IF(E{r}="","",{S("Good_Count").format(r=r)})',
            "J": f'=IF(E{r}="","",IF(COUNTIFS({G("OEE_Log","Step_ID")},A{r},{G("OEE_Log","In_Window")},1,{G("OEE_Log","Lb_per_Unit")},"")>0,"",{S("Good_Lb").format(r=r)}))',
            "K": f'=IF(OR(E{r}="",N(E{r})=0),"",F{r}/E{r})',
            "L": f'=IF(OR(F{r}="",N(F{r})=0),"",G{r}/F{r})',
            "M": f'=IF(OR(H{r}="",N(H{r})=0),"",I{r}/H{r})',
            "N": f'=IF(OR(K{r}="",L{r}="",M{r}=""),"",K{r}*L{r}*M{r})',
            "O": f'=IF(N{r}="","",TRIM(IF(K{r}>1,"A>100%; ","")&IF(L{r}>1,"P>100% - check ideal CT; ","")&IF(M{r}>1,"Q>100%; ","")))',
            "P": f'=IF(OR(J{r}="",N(F{r})=0),"",J{r}/(F{r}/60))',
            "Q": f'=IF(AND(C{r}="Main",ISNUMBER(P{r})),P{r},1E+99)',
            "R": f'=IF(AND(A{r}<>"",A{r}=$C$5),"BOTTLENECK","")',
        }
        for col, v in f.items():
            c = ws[f"{col}{r}"]
            c.value = v
            c.style = "calc_cell"
            if col in "KLMN":
                c.number_format = FMT_PCT
            elif col in "EFGHIJP":
                c.number_format = "#,##0"
    # Monthly trend at line OEE step
    section(ws, "T8", "Monthly trend at line OEE step (fiscal year)")
    hdr_row(ws, 9, 20, ["Month", "Planned", "Operating", "Ideal", "Total", "Good", "Availability", "Performance",
                        "Quality", "OEE", "OEE_chart"], [11, 10, 10, 10, 10, 10, 11, 11, 10, 9, 10])
    for k in range(12):
        r = 10 + k
        crit = f'{G("OEE_Log","Step_ID")},S_LineOEEStep,{G("OEE_Log","Month")},$T{r},{G("OEE_Log","In_Scope")},1'
        cells = {
            "T": (f"=EDATE(S_FYStart,{k})", "mmm yyyy"),
            "U": (f'=IF(COUNTIFS({crit})=0,"",SUMIFS({G("OEE_Log","Planned_Min")},{crit}))', "#,##0"),
            "V": (f'=IF(U{r}="","",SUMIFS({G("OEE_Log","Operating_Min")},{crit}))', "#,##0"),
            "W": (f'=IF(U{r}="","",SUMIFS({G("OEE_Log","Ideal_Min")},{crit}))', "#,##0"),
            "X": (f'=IF(U{r}="","",SUMIFS({G("OEE_Log","Total_Count")},{crit}))', "#,##0"),
            "Y": (f'=IF(U{r}="","",SUMIFS({G("OEE_Log","Good_Count")},{crit}))', "#,##0"),
            "Z": (f'=IF(OR(U{r}="",N(U{r})=0),"",V{r}/U{r})', FMT_PCT),
            "AA": (f'=IF(OR(V{r}="",N(V{r})=0),"",W{r}/V{r})', FMT_PCT),
            "AB": (f'=IF(OR(X{r}="",N(X{r})=0),"",Y{r}/X{r})', FMT_PCT),
            "AC": (f'=IF(OR(Z{r}="",AA{r}="",AB{r}=""),"",Z{r}*AA{r}*AB{r})', FMT_PCT),
            "AD": (f'=IF(AC{r}="",NA(),AC{r})', FMT_PCT),
        }
        for col, (v, fmt) in cells.items():
            calc(ws, f"{col}{r}", v, fmt)
    ws.freeze_panes = "C10"


def build_loss_tree(wb, demo):
    ws = wb["Loss_Tree"]
    banner(ws, "Financial Loss Tree", "Counted, in-scope losses only (duplicates excluded). Annualized $ by area, category, "
           "equipment, pillar, weekday and financial category. Categories are never merged into one savings total.", demo)
    W = "Waste_Register"
    base = f'{G(W,"Counted")},"Yes",{G(W,"In_Scope")},1'
    calc(ws, "B5", f'=IF(COUNTIFS({base})=0,"Pending Data",SUMIFS({G(W,"Annualized_Loss")},{base}))', FMT_USD, True)
    ws["A5"] = "Total identified:"
    # 1 by area
    section(ws, "A7", "1 · By process area")
    hdr_row(ws, 8, 1, ["Area", "Area name", "Observations", "Annualized loss", "Potential savings", "% of total", "Chart $"],
            [8, 30, 12, 15, 15, 10, 12])
    for k, (code, name) in enumerate(AREAS):
        r = 9 + k
        ws[f"A{r}"], ws[f"B{r}"] = code, name
        calc(ws, f"C{r}", f'=COUNTIFS({G(W,"Area")},A{r},{G(W,"In_Scope")},1)')
        calc(ws, f"D{r}", f'=IF(COUNTIFS({G(W,"Area")},A{r},{base})=0,"",SUMIFS({G(W,"Annualized_Loss")},{G(W,"Area")},A{r},{base}))', FMT_USD)
        calc(ws, f"E{r}", f'=IF(D{r}="","",SUMIFS({G(W,"Potential_Savings")},{G(W,"Area")},A{r},{base}))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(OR(D{r}="",NOT(ISNUMBER($B$5))),"",D{r}/$B$5)', FMT_PCT)
        calc(ws, f"G{r}", f'=N(D{r})', FMT_USD)
    # 2 by category (with area x category matrix)
    section(ws, "A21", "2 · By waste category (rows) × process area (columns) — the drill-down tree")
    hdr_row(ws, 22, 1, ["Category", "Type", "Observations", "Annualized loss", "Potential savings", "% of total", "Rank helper"])
    hdr_row(ws, 22, 8, [a for a, _ in AREAS], [9] * 10, color="5A6478")
    cats = LISTS["WasteCat"]
    for k, cat in enumerate(cats):
        r = 23 + k
        ws[f"A{r}"], ws[f"B{r}"] = cat, ("Lean" if cat in LEAN else "Manufacturing")
        calc(ws, f"C{r}", f'=COUNTIFS({G(W,"Waste_Category")},A{r},{G(W,"In_Scope")},1)')
        calc(ws, f"D{r}", f'=IF(COUNTIFS({G(W,"Waste_Category")},A{r},{base})=0,"",SUMIFS({G(W,"Annualized_Loss")},{G(W,"Waste_Category")},A{r},{base}))', FMT_USD)
        calc(ws, f"E{r}", f'=IF(D{r}="","",SUMIFS({G(W,"Potential_Savings")},{G(W,"Waste_Category")},A{r},{base}))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(OR(D{r}="",NOT(ISNUMBER($B$5))),"",D{r}/$B$5)', FMT_PCT)
        calc(ws, f"G{r}", f'=IF(D{r}="",-1,D{r}+ROW()/1E9)')
        for j, (code, _) in enumerate(AREAS):
            col = L(8 + j)
            calc(ws, f"{col}{r}", f'=IF(COUNTIFS({G(W,"Waste_Category")},$A{r},{G(W,"Area")},"{code}",{base})=0,"",SUMIFS({G(W,"Annualized_Loss")},{G(W,"Waste_Category")},$A{r},{G(W,"Area")},"{code}",{base}))', FMT_USD)
    end = 23 + len(cats)
    # 3 by financial category
    r0 = end + 2
    section(ws, f"A{r0}", "3 · By financial category (kept separate)")
    hdr_row(ws, r0 + 1, 1, ["Financial category", "", "Observations", "Annualized loss", "Potential savings", "% of total"])
    for k, cat in enumerate(FIN_CATS):
        r = r0 + 2 + k
        ws[f"A{r}"] = cat
        calc(ws, f"C{r}", f'=COUNTIFS({G(W,"Financial_Category")},A{r},{G(W,"In_Scope")},1)')
        calc(ws, f"D{r}", f'=IF(COUNTIFS({G(W,"Financial_Category")},A{r},{base})=0,"",SUMIFS({G(W,"Annualized_Loss")},{G(W,"Financial_Category")},A{r},{base}))', FMT_USD)
        calc(ws, f"E{r}", f'=IF(D{r}="","",SUMIFS({G(W,"Potential_Savings")},{G(W,"Financial_Category")},A{r},{base}))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(OR(D{r}="",NOT(ISNUMBER($B$5))),"",D{r}/$B$5)', FMT_PCT)
    # 4 by weekday
    r1 = r0 + 2 + len(FIN_CATS) + 1
    section(ws, f"A{r1}", "4 · By day of week (single 10-hour shift)")
    hdr_row(ws, r1 + 1, 1, ["Weekday", "No.", "Observations", "Annualized loss", "Chart $"])
    for k, d in enumerate(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]):
        r = r1 + 2 + k
        ws[f"A{r}"], ws[f"B{r}"] = d, k + 1
        calc(ws, f"C{r}", f'=COUNTIFS({G(W,"Weekday")},B{r},{G(W,"In_Scope")},1)')
        calc(ws, f"D{r}", f'=IF(COUNTIFS({G(W,"Weekday")},B{r},{base})=0,"",SUMIFS({G(W,"Annualized_Loss")},{G(W,"Weekday")},B{r},{base}))', FMT_USD)
        calc(ws, f"E{r}", f'=N(D{r})', FMT_USD)
    # 5 by pillar
    r2 = r1 + 10
    section(ws, f"A{r2}", "5 · By GPS pillar")
    hdr_row(ws, r2 + 1, 1, ["Pillar", "", "Observations", "Annualized loss", "Potential savings"])
    GPr = R["GPS_Pillars"]
    for k in range(GPr.n):
        r = r2 + 2 + k
        calc(ws, f"A{r}", f'=IF(GPS_Pillars!A{GPr.first + k}="","",GPS_Pillars!A{GPr.first + k})')
        calc(ws, f"C{r}", f'=IF(A{r}="","",COUNTIFS({G(W,"GPS_Pillar")},A{r},{G(W,"In_Scope")},1))')
        calc(ws, f"D{r}", f'=IF(A{r}="","",IF(COUNTIFS({G(W,"GPS_Pillar")},A{r},{base})=0,"",SUMIFS({G(W,"Annualized_Loss")},{G(W,"GPS_Pillar")},A{r},{base})))', FMT_USD)
        calc(ws, f"E{r}", f'=IF(D{r}="","",SUMIFS({G(W,"Potential_Savings")},{G(W,"GPS_Pillar")},A{r},{base}))', FMT_USD)
    # 6 top equipment / steps
    r3 = r2 + 2 + GPr.n + 1
    section(ws, f"A{r3}", "6 · Top 10 equipment and top 10 process steps by annualized loss")
    hdr_row(ws, r3 + 1, 1, ["#", "Asset_No", "Equipment", "Annualized loss", "", "Step_ID", "Step", "Annualized loss"])
    EQr, PSr = R["Equipment"], R["Process_Steps"]
    for k in range(10):
        r = r3 + 2 + k
        ws[f"A{r}"] = k + 1
        eq_v = f'LARGE({EQr.rng("Loss_Rank")},{k + 1})'
        calc(ws, f"B{r}", f'=IF({eq_v}<=0,"",INDEX({EQr.rng("Asset_No")},MATCH({eq_v},{EQr.rng("Loss_Rank")},0)))')
        calc(ws, f"C{r}", f'=IF(B{r}="","",INDEX({EQr.rng("Equipment_Name")},MATCH(B{r},{EQr.rng("Asset_No")},0)))')
        calc(ws, f"D{r}", f'=IF(B{r}="","",INT({eq_v}))', FMT_USD)
        ps_v = f'LARGE({PSr.rng("Loss_Rank")},{k + 1})'
        calc(ws, f"F{r}", f'=IF({ps_v}<=0,"",INDEX({PSr.rng("Step_ID")},MATCH({ps_v},{PSr.rng("Loss_Rank")},0)))')
        calc(ws, f"G{r}", f'=IF(F{r}="","",INDEX({PSr.rng("Step_Name")},MATCH(F{r},{PSr.rng("Step_ID")},0)))')
        calc(ws, f"H{r}", f'=IF(F{r}="","",INT({ps_v}))', FMT_USD)
    print_setup(ws)
    return {"area": (9, 18), "cat_first": 23, "cat_n": len(cats), "weekday": (r1 + 2, r1 + 8), "pillar": (r2 + 2, r2 + 1 + GPr.n)}


def build_pareto(wb, demo, lt):
    ws = wb["Pareto"]
    banner(ws, "Pareto Analysis", "Top 10 individual losses and sorted category Pareto. Recalculates automatically.", demo)
    doc_block(ws, 1, 10)
    W = R["Waste_Register"]
    section(ws, "A6", "Top 10 individual losses (counted, in scope)")
    hdr_row(ws, 7, 1, ["Rank", "Loss_ID", "Step", "Category", "Description", "Annualized loss", "Potential savings",
                       "Cumulative %", "Chart label"], [6, 11, 8, 20, 40, 15, 15, 12, 30])
    for k in range(10):
        r = 8 + k
        ws[f"A{r}"] = k + 1
        v = f'LARGE({W.rng("Loss_Rank")},{k + 1})'
        calc(ws, f"B{r}", f'=IF({v}<=0,"",INDEX({W.rng("Loss_ID")},MATCH({v},{W.rng("Loss_Rank")},0)))')
        for col, h in (("C", "Step_ID"), ("D", "Waste_Category"), ("E", "Description")):
            calc(ws, f"{col}{r}", f'=IF($B{r}="","",INDEX({W.rng(h)},MATCH($B{r},{W.rng("Loss_ID")},0)))')
        calc(ws, f"F{r}", f'=IF($B{r}="","",INDEX({W.rng("Annualized_Loss")},MATCH($B{r},{W.rng("Loss_ID")},0)))', FMT_USD)
        calc(ws, f"G{r}", f'=IF($B{r}="","",INDEX({W.rng("Potential_Savings")},MATCH($B{r},{W.rng("Loss_ID")},0)))', FMT_USD)
        calc(ws, f"H{r}", f'=IF(OR(F{r}="",NOT(ISNUMBER(Loss_Tree!$B$5))),"",SUM($F$8:F{r})/Loss_Tree!$B$5)', FMT_PCT)
        calc(ws, f"I{r}", f'=IF(B{r}="","",B{r}&" "&LEFT(E{r},28))')
    section(ws, "A20", "Category Pareto (sorted)")
    hdr_row(ws, 21, 1, ["Rank", "Category", "Annualized loss", "Cumulative %", "Chart $", "Chart cum %"])
    n = lt["cat_n"]
    f0, f1 = lt["cat_first"], lt["cat_first"] + n - 1
    for k in range(n):
        r = 22 + k
        ws[f"A{r}"] = k + 1
        v = f"LARGE(Loss_Tree!$G${f0}:$G${f1},{k + 1})"
        calc(ws, f"B{r}", f'=IF({v}<=0,"",INDEX(Loss_Tree!$A${f0}:$A${f1},MATCH({v},Loss_Tree!$G${f0}:$G${f1},0)))')
        calc(ws, f"C{r}", f'=IF(B{r}="","",INT({v}))', FMT_USD)
        calc(ws, f"D{r}", f'=IF(OR(C{r}="",NOT(ISNUMBER(Loss_Tree!$B$5))),"",SUM($C$22:C{r})/Loss_Tree!$B$5)', FMT_PCT)
        calc(ws, f"E{r}", f'=IF(C{r}="",NA(),C{r})', FMT_USD)
        calc(ws, f"F{r}", f'=IF(D{r}="",NA(),D{r})', FMT_PCT)
    # chart: top 10 categories
    bar = BarChart()
    bar.title = "Loss Pareto by category (top 10)"
    bar.add_data(Reference(ws, min_col=5, min_row=21, max_row=31), titles_from_data=True)
    bar.set_categories(Reference(ws, min_col=2, min_row=22, max_row=31))
    bar.y_axis.title = "Annualized $"
    line = LineChart()
    line.add_data(Reference(ws, min_col=6, min_row=21, max_row=31), titles_from_data=True)
    line.y_axis.axId = 200
    line.y_axis.title = "Cumulative %"
    line.y_axis.crosses = "max"
    line.y_axis.number_format = "0%"
    bar.x_axis.delete = False
    bar.y_axis.delete = False
    line.y_axis.delete = False
    bar += line
    bar.width, bar.height = 24, 10
    ws.add_chart(bar, "H20")
    print_setup(ws, f"A1:P{22 + n}")


def build_savings_summary(wb, demo):
    ws = wb["Savings_Summary"]
    banner(ws, "Savings Summary & Target Tracking", "Projected, approved, implemented, Finance-verified and realized savings by "
           "financial category. Categories are reported separately; only verified HARD savings count toward the target.", demo)
    doc_block(ws, 1, 10)
    P = "Projects"
    sc = f'{G(P,"In_Scope")},1'
    section(ws, "A6", "By financial category (annualized $; realized = fiscal YTD)")
    hdr_row(ws, 7, 1, ["Financial category", "Projected (estimated)", "Approved", "Implemented annualized",
                       "Finance-verified annualized", "Realized FYTD", "Counts to target"],
            [30, 16, 14, 16, 16, 14, 14])
    for k, cat in enumerate(FIN_CATS):
        r = 8 + k
        ws[f"A{r}"] = cat
        cc = f'{G(P,"Financial_Category")},$A{r},{sc}'
        calc(ws, f"B{r}", f'=IF(COUNTIFS({cc})=0,"",SUMIFS({G(P,"Estimated_Annual_$")},{cc},{G(P,"Stage")},"<>Cancelled"))', FMT_USD)
        calc(ws, f"C{r}", f'=IF(B{r}="","",SUMIFS({G(P,"Estimated_Annual_$")},{cc},{G(P,"Stage_No")},">=4",{G(P,"Stage_No")},"<=9"))', FMT_USD)
        calc(ws, f"D{r}", f'=IF(B{r}="","",SUMIFS({G(P,"Implemented_Annualized_$")},{cc},{G(P,"Stage_No")},">=5",{G(P,"Stage_No")},"<=9"))', FMT_USD)
        calc(ws, f"E{r}", f'=IF(B{r}="","",SUMIFS({G(P,"Verified_Annualized_$")},{cc},{G(P,"Stage_No")},">=7",{G(P,"Stage_No")},"<=9"))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(COUNTIFS({G("Savings_Monthly","Category")},$A{r},{G("Savings_Monthly","In_Scope")},1)=0,"",SUMIFS({G("Savings_Monthly","Realized_$")},{G("Savings_Monthly","Category")},$A{r},{G("Savings_Monthly","In_Scope")},1,{G("Savings_Monthly","Month_Key")},">="&S_FYStart,{G("Savings_Monthly","Month_Key")},"<="&S_AsOf,{G("Savings_Monthly","Verified_By")},"<>"))', FMT_USD)
        ws[f"G{r}"] = "Yes" if cat == "Hard savings" else "No — reported separately"
    section(ws, "A17", "Target")
    rows = [("Annual savings target", "=S_Target", FMT_USD),
            ("Finance-verified hard savings counting to target", f'=IF(COUNTIFS({G(P,"In_Scope")},1)=0,"Pending Data",SUMIFS({G(P,"Verified_Annualized_$")},{G(P,"Counts_To_Target")},"Yes"))', FMT_USD),
            ("Target achievement", '=IF(AND(ISNUMBER(B18),ISNUMBER(B19)),B19/B18,"Pending Data")', FMT_PCT),
            ("Realized hard savings FYTD", '=IF(F8="","Pending Data",F8)', FMT_USD),
            ("Remaining to target (verified basis)", '=IF(AND(ISNUMBER(B18),ISNUMBER(B19)),MAX(0,B18-B19),"Pending Data")', FMT_USD)]
    for k, (lab, f, fmt) in enumerate(rows):
        ws[f"A{18 + k}"] = lab
        calc(ws, f"B{18 + k}", f, fmt, True)
    section(ws, "A25", "Monthly realized hard savings (fiscal year)")
    hdr_row(ws, 26, 1, ["Month", "Realized hard $", "Cumulative", "Target run-rate (cumulative)", "Realized all categories"])
    for k in range(12):
        r = 27 + k
        calc(ws, f"A{r}", f"=EDATE(S_FYStart,{k})", "mmm yyyy")
        calc(ws, f"B{r}", f'=SUMIFS({G("Savings_Monthly","Realized_$")},{G("Savings_Monthly","Month_Key")},A{r},{G("Savings_Monthly","Category")},"Hard savings",{G("Savings_Monthly","In_Scope")},1,{G("Savings_Monthly","Verified_By")},"<>")', FMT_USD)
        calc(ws, f"C{r}", f"=SUM($B$27:B{r})", FMT_USD)
        calc(ws, f"D{r}", f'=IF(ISNUMBER(S_Target),S_Target/12*{k + 1},NA())', FMT_USD)
        calc(ws, f"E{r}", f'=SUMIFS({G("Savings_Monthly","Realized_$")},{G("Savings_Monthly","Month_Key")},A{r},{G("Savings_Monthly","In_Scope")},1,{G("Savings_Monthly","Verified_By")},"<>")', FMT_USD)
    section(ws, "A41", "By GPS pillar")
    hdr_row(ws, 42, 1, ["Pillar", "Projected $", "Verified hard $"])
    GPr = R["GPS_Pillars"]
    for k in range(GPr.n):
        r = 43 + k
        calc(ws, f"A{r}", f'=IF(GPS_Pillars!A{GPr.first + k}="","",GPS_Pillars!{GPr.c("Abbrev")}{GPr.first + k})')
        calc(ws, f"B{r}", f'=IF(A{r}="","",N(GPS_Pillars!{GPr.c("Projected_$")}{GPr.first + k}))', FMT_USD)
        calc(ws, f"C{r}", f'=IF(A{r}="","",N(GPS_Pillars!{GPr.c("Verified_Hard_$")}{GPr.first + k}))', FMT_USD)
    section(ws, "E41", "Projects by stage")
    hdr_row(ws, 42, 5, ["Stage", "Projects", "Estimated $"])
    for k, st in enumerate(STAGES):
        r = 43 + k
        ws[f"E{r}"] = st
        calc(ws, f"F{r}", f'=COUNTIFS({G(P,"Stage")},E{r},{sc})')
        calc(ws, f"G{r}", f'=SUMIFS({G(P,"Estimated_Annual_$")},{G(P,"Stage")},E{r},{sc})', FMT_USD)
    # chart
    ch = BarChart()
    ch.title = "Realized hard savings by month vs target run-rate"
    ch.add_data(Reference(ws, min_col=3, min_row=26, max_row=38), titles_from_data=True)
    ch.set_categories(Reference(ws, min_col=1, min_row=27, max_row=38))
    ln = LineChart()
    ln.add_data(Reference(ws, min_col=4, min_row=26, max_row=38), titles_from_data=True)
    ch += ln
    ch.x_axis.number_format = "mmm"
    ch.x_axis.delete = ch.y_axis.delete = False
    ch.width, ch.height = 20, 9
    ws.add_chart(ch, "I17")
    print_setup(ws, "A1:R55")


def build_scorecard(wb, demo):
    ws = wb["Supervisor_Scorecard"]
    banner(ws, "Supervisor & Owner Scorecard", "Accountability view for the WOR: actions, observations, projects and verified results per person.", demo)
    hdr_row(ws, 5, 1, ["Name", "Role", "Actions assigned", "Open", "Completed", "Overdue", "Completion %",
                       "Waste obs submitted", "Loss $ identified", "Projects owned", "Verified hard $", "Defect tags found"],
            [22, 18, 10, 8, 10, 9, 11, 11, 13, 9, 13, 10])
    A, Wr, P, D = "Actions", "Waste_Register", "Projects", "Defect_Tags"
    PEr = R["People"]
    for k in range(PEr.n):
        r, pr = 6 + k, PEr.first + k
        f = {
            "A": f'=IF(People!A{pr}="","",People!A{pr})',
            "B": f'=IF(A{r}="","",People!B{pr})',
            "C": f'=IF(A{r}="","",COUNTIFS({G(A,"Owner")},A{r},{G(A,"In_Scope")},1))',
            "D": f'=IF(A{r}="","",COUNTIFS({G(A,"Owner")},A{r},{G(A,"Is_Open")},"Yes",{G(A,"In_Scope")},1))',
            "E": f'=IF(A{r}="","",COUNTIFS({G(A,"Owner")},A{r},{G(A,"Is_Open")},"No",{G(A,"Status")},"<>Cancelled",{G(A,"In_Scope")},1))',
            "F": f'=IF(A{r}="","",COUNTIFS({G(A,"Owner")},A{r},{G(A,"Overdue")},"Yes",{G(A,"In_Scope")},1))',
            "G": f'=IF(OR(A{r}="",N(C{r})=0),"",E{r}/C{r})',
            "H": f'=IF(A{r}="","",COUNTIFS({G(Wr,"Observed_By")},A{r},{G(Wr,"In_Scope")},1))',
            "I": f'=IF(A{r}="","",SUMIFS({G(Wr,"Annualized_Loss")},{G(Wr,"Observed_By")},A{r},{G(Wr,"Counted")},"Yes",{G(Wr,"In_Scope")},1))',
            "J": f'=IF(A{r}="","",COUNTIFS({G(P,"Owner")},A{r},{G(P,"In_Scope")},1))',
            "K": f'=IF(A{r}="","",SUMIFS({G(P,"Verified_Annualized_$")},{G(P,"Owner")},A{r},{G(P,"Counts_To_Target")},"Yes"))',
            "L": f'=IF(A{r}="","",COUNTIFS({G(D,"Found_By")},A{r},{G(D,"In_Scope")},1))',
        }
        for col, v in f.items():
            calc(ws, f"{col}{r}", v, {"G": FMT_PCT, "I": FMT_USD, "K": FMT_USD}.get(col))
    section(ws, "N4", "Action completion trend (fiscal year)")
    hdr_row(ws, 5, 14, ["Month", "Actions assigned", "Actions completed", "Open at month end"], [11, 12, 12, 12])
    for k in range(12):
        r = 6 + k
        calc(ws, f"N{r}", f"=EDATE(S_FYStart,{k})", "mmm yyyy")
        calc(ws, f"O{r}", f'=COUNTIFS({G(A,"Assigned_Date")},">="&N{r},{G(A,"Assigned_Date")},"<"&EDATE(N{r},1),{G(A,"In_Scope")},1)')
        calc(ws, f"P{r}", f'=COUNTIFS({G(A,"Completion_Date")},">="&N{r},{G(A,"Completion_Date")},"<"&EDATE(N{r},1),{G(A,"In_Scope")},1)')
        calc(ws, f"Q{r}", f'=IF(N{r}>S_AsOf,NA(),COUNTIFS({G(A,"Assigned_Date")},"<"&EDATE(N{r},1),{G(A,"In_Scope")},1)-COUNTIFS({G(A,"Completion_Date")},"<"&EDATE(N{r},1),{G(A,"In_Scope")},1)-COUNTIFS({G(A,"Assigned_Date")},"<"&EDATE(N{r},1),{G(A,"Status")},"Cancelled",{G(A,"In_Scope")},1))')
    ws.freeze_panes = "B6"


def build_sipoc(wb, demo):
    ws = wb["SIPOC"]
    banner(ws, "SIPOC — line level (consolidated automatically from Process_Steps)",
           "Edit SIPOC fields on Process_Steps. Filter Status = Active for the confirmed line SIPOC.", demo)
    PSr = R["Process_Steps"]
    heads = [("Step_ID", 9), ("Area_Code", 6), ("Step_Name", 30), ("Status", 18), ("Supplier", 22), ("Input", 22),
             ("Input_Req", 22), ("Output", 22), ("Output_Req", 22), ("Customer", 22), ("Customer_Expectation", 24)]
    hdr_row(ws, 5, 1, [h for h, _ in heads], [w for _, w in heads])
    for k in range(PSr.n):
        r, pr = 6 + k, PSr.first + k
        for j, (h, _) in enumerate(heads):
            col = PSr.c(h)
            calc(ws, f"{L(j + 1)}{r}", f'=IF(Process_Steps!$A{pr}="","",IF(Process_Steps!{col}{pr}="","",Process_Steps!{col}{pr}))')
    ws.freeze_panes = "D6"
    ws.auto_filter.ref = f"A5:K{5 + PSr.n}"
    print_setup(ws)


def build_vsm(wb, demo):
    ws = wb["VSM"]
    banner(ws, "Value Stream Map — Current vs Future State",
           "Takt = available time ÷ demand. Lead time = inventory days + process time. PCE = value-added time ÷ lead time.", demo)
    top = [("Daily customer demand (units)", "=S_DailyDemand", "#,##0"),
           ("Available time per day (sec)", '=IF(ISNUMBER(S_PlannedMin),S_PlannedMin*60*S_ShiftsPerDay,"Pending Data")', "#,##0"),
           ("Takt time (sec/unit)", '=IF(AND(ISNUMBER(C6),ISNUMBER(C5),N(C5)>0),C6/C5,"Pending Data")', "0.000")]
    for k, (lab, f, fmt) in enumerate(top):
        ws[f"A{5 + k}"] = lab
        calc(ws, f"C{5 + k}", f, fmt, True)
    heads = ["Process box", "Step_ID", "Info flow / signal", "Transport ft"]
    state_cols = ["CT sec/unit", "C/O min", "Uptime %", "Operators", "Inventory before (units)", "VA sec/unit",
                  "Necessary NVA sec", "Inventory days", "CT > takt?"]
    hdr_row(ws, 9, 1, heads, [24, 9, 22, 10])
    hdr_row(ws, 9, 5, ["CUR " + s for s in state_cols], [10] * 9, color="5A6478")
    hdr_row(ws, 9, 14, ["FUT " + s for s in state_cols], [10] * 9, color=BLUE)
    n = 14
    for k in range(n):
        r = 10 + k
        for col in "ABCD":
            ws[f"{col}{r}"].style = "in_cell"
        for base in (5, 14):
            for j in range(7):
                ws.cell(row=r, column=base + j).style = "in_cell"
            ct, inv = L(base), L(base + 4)
            calc(ws, f"{L(base + 7)}{r}", f'=IF(OR({inv}{r}="",NOT(ISNUMBER($C$5)),N($C$5)=0),"",{inv}{r}/$C$5)', "0.00")
            calc(ws, f"{L(base + 8)}{r}", f'=IF(OR({ct}{r}="",NOT(ISNUMBER($C$7))),"",IF({ct}{r}>$C$7,"YES - exceeds takt","No"))')
    tr = 10 + n + 1
    ws[f"A{tr}"] = "TOTALS"
    ws[f"A{tr}"].font = Font(bold=True)
    labels = ["Total inventory days", "Total process time (sec)", "Value-added time (sec)", "Lead time (sec)",
              "Process cycle efficiency (PCE)", "Non-value-added time (sec)"]
    for k, lab in enumerate(labels):
        ws[f"C{tr + 1 + k}"] = lab
    for base, label_col in ((5, "E"), (14, "N")):
        ct, va, inv_d = L(base), L(base + 5), L(base + 7)
        r0, r1 = 10, 10 + n - 1
        calc(ws, f"{label_col}{tr + 1}", f'=IF(COUNT({inv_d}{r0}:{inv_d}{r1})=0,"Pending Data",SUM({inv_d}{r0}:{inv_d}{r1}))', "0.00")
        calc(ws, f"{label_col}{tr + 2}", f'=IF(COUNT({ct}{r0}:{ct}{r1})=0,"Pending Data",SUM({ct}{r0}:{ct}{r1}))', "#,##0.0")
        calc(ws, f"{label_col}{tr + 3}", f'=IF(COUNT({va}{r0}:{va}{r1})=0,"Pending Data",SUM({va}{r0}:{va}{r1}))', "#,##0.0")
        calc(ws, f"{label_col}{tr + 4}", f'=IF(OR(NOT(ISNUMBER({label_col}{tr + 1})),NOT(ISNUMBER({label_col}{tr + 2}))),"Pending Data",{label_col}{tr + 1}*IF(ISNUMBER($C$6),$C$6,86400)+{label_col}{tr + 2})', "#,##0")
        calc(ws, f"{label_col}{tr + 5}", f'=IF(OR(NOT(ISNUMBER({label_col}{tr + 3})),NOT(ISNUMBER({label_col}{tr + 4})),N({label_col}{tr + 4})=0),"Pending Data",{label_col}{tr + 3}/{label_col}{tr + 4})', "0.000%")
        calc(ws, f"{label_col}{tr + 6}", f'=IF(OR(NOT(ISNUMBER({label_col}{tr + 3})),NOT(ISNUMBER({label_col}{tr + 4}))),"Pending Data",{label_col}{tr + 4}-{label_col}{tr + 3})', "#,##0")
    ws[f"A{tr + 8}"] = ("Inventory days convert to seconds using available production seconds per day "
                        "(the line runs one 10-hour shift, so a calendar-day basis would overstate lead time).")
    ws[f"A{tr + 8}"].font = Font(italic=True, size=9, color="5A6478")
    ws.freeze_panes = "B10"
    print_setup(ws)
    return n


def build_process_map(wb, demo, overlay_list="Overlay", legend_formula=None, legend=None):
    ws = wb["Process_Map"]
    banner(ws, "Interactive Process Map", "Select the map state and overlay below. Steps come from Process_Steps (Area + Seq). "
           "Arrows show flow within an area; areas flow top to bottom; row J is the support swim lane.", demo)
    ws["B5"], ws["B6"] = "Map state:", "Overlay:"
    for ref in ("B5", "B6"):
        ws[ref].font = Font(bold=True)
    ws["D5"], ws["D6"] = "Current", "Standard"
    for ref, name, lst_name in (("D5", "M_State", "MapView"), ("D6", "M_Overlay", overlay_list)):
        ws[ref].style = "in_cell"
        ws[ref].font = Font(bold=True, color=BLUE, size=12)
        ws[ref].fill = fill(BLUE_F)
        dv = DataValidation(type="list", formula1=lst(lst_name), allow_blank=False)
        dv.add(ref)
        ws.add_data_validation(dv)
        wb.defined_names[name] = DefinedName(name, attr_text=f"Process_Map!${ref[0]}${ref[1:]}")
    ws["H5"] = "Legend:"
    legend = legend or [("Green = OK / active", GREEN_F), ("Amber = attention", AMBER_F), ("Red = high", RED_F),
              ("Blue = confirmed CCP / activity", BLUE_F), ("Gray = inactive / pending", GRAY_F)]
    for k, (t, c) in enumerate(legend):
        cell = ws.cell(row=5, column=9 + 2 * k, value=t)
        cell.fill = fill(c)
        cell.font = Font(size=8)
    calc(ws, "H6", legend_formula or '=IF(M_Overlay="Financial loss","Annualized loss per step; red at or above "&TEXT(S_LossHigh,"$#,##0"),IF(M_Overlay="Food safety","Hazards and FS-approved CCPs only (unverified CCPs are never shown as confirmed)",IF(M_Overlay="Documentation gaps","Docs % = description, owner, SIPOC, SOP, verifier, verified status",IF(M_Overlay="Status","Status from the line walk","Step type and asset; ⚑ marks the bottleneck"))))')
    PSr = R["Process_Steps"]
    NSTEP, FIRST_ROW, STEP_COL0, OFF_IDX, OFF_LVL = 14, 9, 4, 32, 62
    ws.column_dimensions["A"].width = 2
    ws.column_dimensions["B"].width = 24
    ws.column_dimensions["C"].width = 7
    for k in range(NSTEP):
        ws.column_dimensions[L(STEP_COL0 + 2 * k)].width = 19
        ws.column_dimensions[L(STEP_COL0 + 2 * k + 1)].width = 4
    hdr_row(ws, 8, 2, ["Area", "Icon"])
    for k in range(NSTEP):
        c = ws.cell(row=8, column=STEP_COL0 + 2 * k, value=f"Seq {k + 1}")
        c.font = Font(bold=True, color=WHITE)
        c.fill = fill(NAVY)
        c.alignment = Alignment(horizontal="center")
    area_icons = ["silo", "forklift", "platform-scale", "mixer", "sheeter", "spiral-freezer", "metal-detector",
                  "bagger", "reefer-truck", "maintenance"]
    for a, (code, name) in enumerate(AREAS):
        r = FIRST_ROW + a
        ws.row_dimensions[r].height = 58
        lab = ws.cell(row=r, column=2, value=f"{code} · {name}" + ("" if code == "J" else "  ▼"))
        lab.font = Font(bold=True, color=WHITE)
        lab.fill = fill(BLUE if code == "J" else NAVY)
        lab.alignment = Alignment(wrap_text=True, vertical="center")
        png = os.path.join(ICONS, "png", f"{area_icons[a]}.png")
        if os.path.exists(png):
            img = XLImage(png)
            img.width = img.height = 40
            ws.add_image(img, f"C{r}")
        for k in range(NSTEP):
            sc = STEP_COL0 + 2 * k
            idx_ref = f"{L(sc + OFF_IDX)}{r}"
            ws[idx_ref] = (f'=IF(M_State="Future",IFERROR(MATCH("{code}|{k + 1}",{PSr.rng("Key_Future")},0),""),'
                           f'IFERROR(MATCH("{code}|{k + 1}",{PSr.rng("Key_Current")},0),""))')
            ws[f"{L(sc + OFF_LVL)}{r}"] = f'=IF({idx_ref}="","",INDEX({PSr.rng("Overlay_Level")},{idx_ref}))'
            cell = ws.cell(row=r, column=sc)
            cell.value = (f'=IF({idx_ref}="","",INDEX({PSr.rng("Step_Name")},{idx_ref})&CHAR(10)&'
                          f'INDEX({PSr.rng("Step_ID")},{idx_ref})&" · "&INDEX({PSr.rng("Overlay_Text")},{idx_ref}))')
            cell.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
            cell.font = Font(size=8, color=NAVY)
            cell.border = Border(left=Side("thin", color=NAVY), right=Side("thin", color=NAVY),
                                 top=Side("thin", color=NAVY), bottom=Side("thin", color=NAVY))
            if k < NSTEP - 1:
                nxt = f"{L(sc + 2 + OFF_IDX)}{r}"
                ar = ws.cell(row=r, column=sc + 1, value=f'=IF(AND({idx_ref}<>"",{nxt}<>""),"→","")')
                ar.alignment = Alignment(horizontal="center", vertical="center")
                ar.font = Font(bold=True, size=14, color=BLUE)
    map_rng = f"{L(STEP_COL0)}{FIRST_ROW}:{L(STEP_COL0 + 2 * NSTEP - 2)}{FIRST_ROW + len(AREAS) - 1}"
    lvl = f"{L(STEP_COL0 + OFF_LVL)}{FIRST_ROW}"
    for val, color in ((1, GREEN_F), (2, AMBER_F), (3, RED_F), (4, GRAY_F), (5, BLUE_F), (6, "F7F8FA"), (7, "FFF6CC")):
        ws.conditional_formatting.add(map_rng, FormulaRule(formula=[f'AND(ISNUMBER({lvl}),{lvl}={val})'], fill=fill(color)))
    for col in range(STEP_COL0 + OFF_IDX, STEP_COL0 + OFF_LVL + 2 * NSTEP):
        ws.column_dimensions[L(col)].hidden = True
    # documentation completion by area (dashboard chart source)
    r0 = FIRST_ROW + len(AREAS) + 2
    section(ws, f"B{r0}", "Documentation & verification by area")
    for col, lab in (("B", "Area"), ("D", "Steps"), ("F", "Verified (Active / N/A)"), ("H", "Avg doc completion"), ("J", "Chart doc %")):
        hdr_row(ws, r0 + 1, ord(col) - 64, [lab])
    for a, (code, name) in enumerate(AREAS):
        r = r0 + 2 + a
        ws[f"B{r}"] = f"{code} · {name}"
        calc(ws, f"D{r}", f'=COUNTIFS({PSr.rng("Area_Code")},"{code}",{PSr.rng("Step_ID")},"<>")')
        calc(ws, f"F{r}", f'=COUNTIFS({PSr.rng("Area_Code")},"{code}",{PSr.rng("Status")},"Active")+COUNTIFS({PSr.rng("Area_Code")},"{code}",{PSr.rng("Status")},"Not applicable")')
        calc(ws, f"H{r}", f'=IF(D{r}=0,"",AVERAGEIFS({PSr.rng("Doc_Completion")},{PSr.rng("Area_Code")},"{code}",{PSr.rng("Step_ID")},"<>"))', "0%")
        calc(ws, f"J{r}", f"=N(H{r})", "0%")
    ws.freeze_panes = "D9"
    print_setup(ws, f"A1:{L(STEP_COL0 + 2 * NSTEP - 2)}{r0 + 12}")
    return r0 + 2


def build_wor(wb, demo):
    ws = wb["WOR"]
    banner(ws, "Weekly Operational Review (WOR)", "Supervisors present from this page. Week = Monday–Friday ending on the Friday of the as-of week.", demo)
    doc_block(ws, 1, 9)
    ws["A5"], ws["A6"] = "Week ending (Fri):", "Week starting (Mon):"
    calc(ws, "C5", "=S_AsOf+(5-WEEKDAY(S_AsOf,2))", FMT_DATE, True)
    calc(ws, "C6", "=C5-4", FMT_DATE, True)
    Wr, A = "Waste_Register", "Actions"
    section(ws, "A8", "1 · This week")
    k = [("New loss observations", f'=COUNTIFS({G(Wr,"Date")},">="&C6,{G(Wr,"Date")},"<="&C5,{G(Wr,"In_Scope")},1)', None),
         ("Annualized $ identified this week", f'=SUMIFS({G(Wr,"Annualized_Loss")},{G(Wr,"Date")},">="&C6,{G(Wr,"Date")},"<="&C5,{G(Wr,"Counted")},"Yes",{G(Wr,"In_Scope")},1)', FMT_USD),
         ("Actions completed this week", f'=COUNTIFS({G(A,"Completion_Date")},">="&C6,{G(A,"Completion_Date")},"<="&C5,{G(A,"In_Scope")},1)', None),
         ("Actions due this week", f'=COUNTIFS({G(A,"Due_Date")},">="&C6,{G(A,"Due_Date")},"<="&C5,{G(A,"In_Scope")},1)', None),
         ("Overdue actions (total)", f'=COUNTIFS({G(A,"Overdue")},"Yes",{G(A,"In_Scope")},1)', None),
         ("Finance-verified hard savings (annualized)", "=Savings_Summary!B19", FMT_USD),
         ("Target achievement", "=Savings_Summary!B20", FMT_PCT)]
    for i, (lab, f, fmt) in enumerate(k):
        ws[f"A{9 + i}"] = lab
        calc(ws, f"D{9 + i}", f, fmt, True)
    section(ws, "A17", "2 · Overdue actions (most overdue first)")
    hdr_row(ws, 18, 1, ["Action_ID", "Problem", "Owner", "Due", "Days overdue", "Priority"], [11, 40, 16, 11, 10, 12])
    ACr = R["Actions"]
    for i in range(10):
        r = 19 + i
        v = f'LARGE({ACr.rng("Overdue_Rank")},{i + 1})'
        calc(ws, f"A{r}", f'=IF({v}<=0,"",INDEX({ACr.rng("Action_ID")},MATCH({v},{ACr.rng("Overdue_Rank")},0)))')
        for col, h, fmt in (("B", "Problem_Statement", None), ("C", "Owner", None), ("D", "Due_Date", FMT_DATE),
                            ("E", "Days_Overdue", None), ("F", "Priority", None)):
            calc(ws, f"{col}{r}", f'=IF($A{r}="","",INDEX({ACr.rng(h)},MATCH($A{r},{ACr.rng("Action_ID")},0)))', fmt)
    section(ws, "A30", "3 · Top 5 losses")
    hdr_row(ws, 31, 1, ["Loss_ID", "Description", "Step", "Annualized $", "Cumulative %"])
    for i in range(5):
        r = 32 + i
        for col, src, fmt in (("A", "B", None), ("B", "E", None), ("C", "C", None), ("D", "F", FMT_USD), ("E", "H", FMT_PCT)):
            calc(ws, f"{col}{r}", f'=Pareto!{src}{8 + i}', fmt)
    section(ws, "A38", "4 · Projects by stage")
    hdr_row(ws, 39, 1, ["Stage", "Projects", "Estimated $"])
    for i in range(len(STAGES)):
        for col, src, fmt in (("A", "E", None), ("B", "F", None), ("C", "G", FMT_USD)):
            calc(ws, f"{col}{40 + i}", f"=Savings_Summary!{src}{43 + i}", fmt)
    section(ws, "A51", "5 · Owner accountability")
    hdr_row(ws, 52, 1, ["Name", "Open", "Overdue", "Completed", "Waste obs", "Verified hard $"])
    for i in range(12):
        r = 53 + i
        for col, src, fmt in (("A", "A", None), ("B", "D", None), ("C", "F", None), ("D", "E", None), ("E", "H", None), ("F", "K", FMT_USD)):
            calc(ws, f"{col}{r}", f'=IF(Supervisor_Scorecard!A{6 + i}="","",Supervisor_Scorecard!{src}{6 + i})', fmt)
    print_setup(ws, "A1:N65")


def build_data_checks(wb, demo):
    ws = wb["Data_Checks"]
    banner(ws, "Data Checks", "Every validation flag in the workbook, counted. Resolve before Finance review and WOR.", demo)
    hdr_row(ws, 5, 1, ["Check", "Sheet", "Rows flagged", "Status"], [46, 20, 12, 14])
    checks = [("Process step connections / duplicates", "Process_Steps", "Connection_Check"),
              ("Equipment register issues", "Equipment", "Flags"), ("Parameter limit issues", "Parameters", "Flags"),
              ("OEE log issues (incl. components >100%)", "OEE_Log", "Flags"),
              ("Material balance issues", "Material_Balance", "Flags"), ("Waste register issues", "Waste_Register", "Flags"),
              ("Food safety gaps", "Food_Safety", "Flags"), ("Safety risk issues", "Safety_Risk", "Flags"),
              ("Breakdown time issues", "Breakdowns", "Flags"), ("Project validation issues", "Projects", "Flags"),
              ("Loss over-allocation (double counting)", "Loss_Allocation", "Flags"),
              ("Realized savings without verification", "Savings_Monthly", "Flags"),
              ("Pillar gate issues", "Pillar_Gates", "Flags"), ("Action issues", "Actions", "Flags"),
              ("Evidence issues", "Evidence_Log", "Flags"), ("Expired / incomplete approvals", "Revision_Log", "Flags")]
    for i, (lab, sh, col) in enumerate(checks):
        r = 6 + i
        ws[f"A{r}"], ws[f"B{r}"] = lab, sh
        calc(ws, f"C{r}", f'=COUNTIF({G(sh, col)},"?*")')
        calc(ws, f"D{r}", f'=IF(C{r}=0,"OK","Review")')
    r = 6 + len(checks)
    ws[f"A{r}"], ws[f"B{r}"] = "Cost rates expired or not Finance-approved (used or not)", "Cost_Rates"
    calc(ws, f"C{r}", f'=COUNTIF({G("Cost_Rates","Validity")},"Expired")+COUNTIF({G("Cost_Rates","Validity")},"Not approved")')
    calc(ws, f"D{r}", f'=IF(C{r}=0,"OK","Review")')
    ws[f"A{r + 1}"], ws[f"B{r + 1}"] = "Settings still Assumed or Pending", "Settings"
    calc(ws, f"C{r + 1}", '=COUNTIF(Settings!E:E,"Assumed - confirm")+COUNTIF(Settings!E:E,"Pending")')
    calc(ws, f"D{r + 1}", f'=IF(C{r + 1}=0,"OK","Confirm")')
    ws[f"A{r + 2}"] = "TOTAL"
    ws[f"A{r + 2}"].font = Font(bold=True)
    calc(ws, f"C{r + 2}", f"=SUM(C6:C{r + 1})", bold=True)
    ws.conditional_formatting.add(f"D6:D{r + 1}", FormulaRule(formula=['D6="OK"'], fill=fill(GREEN_F)))
    ws.conditional_formatting.add(f"D6:D{r + 1}", FormulaRule(formula=['D6<>"OK"'], fill=fill(AMBER_F)))
    return f"C{r + 2}"


def build_dashboard(wb, demo, lt, doc_row):
    ws = wb["Dashboard"]
    ws.sheet_view.showGridLines = False
    ws["B1"] = "CHG LINE INTELLIGENCE — Executive Command Center"
    ws["B1"].font = Font(size=20, bold=True, color=NAVY)
    ws["B2"] = "=S_Facility&\" · \"&S_Line&\"   |   Process Mapping · Loss Elimination · GPS Deployment · Food Safety · Financial Performance\""
    ws["B2"].font = Font(size=10, color="5A6478")
    ws["B3"] = ('=IF(S_IncludeDemo="Yes","' + DEMO_TXT + ' — demo records are included in these figures",'
                '"LIVE DATA ONLY · as of "&TEXT(S_AsOf,"mm/dd/yyyy")&" · analysis window "&TEXT(S_AnalysisStart,"mm/dd/yyyy")&" – "&TEXT(S_AnalysisEnd,"mm/dd/yyyy"))')
    ws["B3"].font = Font(bold=True, color=RED if demo else GREEN)
    doc_block(ws, 1, 20)
    for c in range(2, 20):
        ws.column_dimensions[L(c)].width = 11.5
    ws.column_dimensions["A"].width = 2
    W, P, A = "Waste_Register", "Projects", "Actions"
    wb_ = f'{G(W,"Counted")},"Yes",{G(W,"In_Scope")},1'
    tot = f'SUMIFS({G(W,"Annualized_Loss")},{wb_})'
    fy = 'TEXT(S_FYStart,"mm/dd/yy")&"–"&TEXT(S_AsOf,"mm/dd/yy")'
    win = 'TEXT(S_AnalysisStart,"mm/dd/yy")&"–"&TEXT(S_AnalysisEnd,"mm/dd/yy")'
    tiles = [
        ("Identified annual losses", f'=IF(COUNTIFS({wb_})=0,"Pending Data",{tot})', FMT_USD,
         '"Annualized · as of "&TEXT(S_AsOf,"mm/dd/yy")', '"Waste_Register (duplicates excluded)"',
         f'=IF(COUNTIFS({wb_})=0,"No data",TEXT(SUMIFS({G(W,"Annualized_Loss")},{wb_},{G(W,"Finance_Validation")},"Validated")/{tot},"0%")&" Finance-validated")'),
        ("Potential annual savings", f'=IF(COUNTIFS({wb_})=0,"Pending Data",SUMIFS({G(W,"Potential_Savings")},{wb_}))', FMT_USD,
         '"Annualized, recoverable share"', '"Waste_Register"', '="All categories — see Loss_Tree section 3"'),
        ("Projected hard savings", '=IF(Savings_Summary!B8="","Pending Data",Savings_Summary!B8)', FMT_USD, '"Annualized, all open stages"', '"Projects"', '="Estimate — not verified"'),
        ("Approved hard savings", '=IF(Savings_Summary!C8="","Pending Data",Savings_Summary!C8)', FMT_USD, '"Annualized, stage ≥ Approved"', '"Projects"', '="Approved estimate"'),
        ("Implemented hard (annualized)", '=IF(Savings_Summary!D8="","Pending Data",Savings_Summary!D8)', FMT_USD, '"Annualized run-rate"', '"Projects"', '="Not yet Finance-verified"'),
        ("Finance-verified hard (annualized)", '=IF(Savings_Summary!E8="","Pending Data",Savings_Summary!E8)', FMT_USD, '"Annualized run-rate"', '"Projects (Finance Verified+)"', '="Finance verified"'),
        ("Realized hard savings FYTD", '=IF(Savings_Summary!F8="","Pending Data",Savings_Summary!F8)', FMT_USD, f'"FYTD "&{fy}', '"Savings_Monthly"', '="Finance-confirmed months only"'),
        ("Annual savings target", "=S_Target", FMT_USD, '"Fiscal year"', '"Settings"', '=IF(ISNUMBER(S_Target),"3 × salary basis or override","Enter target in Settings")'),
        ("Target achievement", "=Savings_Summary!B20", FMT_PCT, '"Verified hard ÷ target"', '"Savings_Summary"', '="Verified basis only"'),
        ("Line OEE", "=OEE_Summary!C6", FMT_PCT, f'"Window "&{win}', '"OEE_Log @ "&IF(S_LineOEEStep="","(step not set)",S_LineOEEStep)', '=IF(ISNUMBER(OEE_Summary!C6),"Measured","Pending Data")'),
        ("Availability · Performance · Quality", '=IF(S_LineOEEStep="","Pending Data",IFERROR(TEXT(INDEX(OEE_Summary!K10:K300,MATCH(S_LineOEEStep,OEE_Summary!A10:A300,0)),"0%")&" · "&TEXT(INDEX(OEE_Summary!L10:L300,MATCH(S_LineOEEStep,OEE_Summary!A10:A300,0)),"0%")&" · "&TEXT(INDEX(OEE_Summary!M10:M300,MATCH(S_LineOEEStep,OEE_Summary!A10:A300,0)),"0%"),"Pending Data"))', None,
         f'"Window "&{win}', '"OEE_Log"', '="Components >100% flagged in OEE_Summary"'),
        ("Bottleneck (demonstrated capacity)", '=IF(OEE_Summary!C5="","Pending Data",OEE_Summary!C5)', None, f'"Window "&{win}', '"OEE_Summary"', '=OEE_Summary!D5'),
        ("Material yield", f'=IF(SUMIFS({G("Material_Balance","Raw_Input_Lb")},{G("Material_Balance","In_Window")},1)=0,"Pending Data",SUMIFS({G("Material_Balance","Good_Product_Lb")},{G("Material_Balance","In_Window")},1)/SUMIFS({G("Material_Balance","Raw_Input_Lb")},{G("Material_Balance","In_Window")},1))', FMT_PCT,
         f'"Window "&{win}', '"Material_Balance"', f'="Unexplained: "&IF(SUMIFS({G("Material_Balance","Raw_Input_Lb")},{G("Material_Balance","In_Window")},1)=0,"n/a",TEXT(SUMIFS({G("Material_Balance","Unexplained_Lb")},{G("Material_Balance","In_Window")},1)/SUMIFS({G("Material_Balance","Raw_Input_Lb")},{G("Material_Balance","In_Window")},1),"0.0%"))'),
        ("Scrap % · Giveaway %", f'=IF(SUMIFS({G("Material_Balance","Raw_Input_Lb")},{G("Material_Balance","In_Window")},1)=0,"Pending Data",TEXT(SUMIFS({G("Material_Balance","Scrap_Lb")},{G("Material_Balance","In_Window")},1)/SUMIFS({G("Material_Balance","Raw_Input_Lb")},{G("Material_Balance","In_Window")},1),"0.0%")&" · "&TEXT(SUMIFS({G("Material_Balance","Giveaway_Lb")},{G("Material_Balance","In_Window")},1)/SUMIFS({G("Material_Balance","Raw_Input_Lb")},{G("Material_Balance","In_Window")},1),"0.0%"))', None,
         f'"Window "&{win}', '"Material_Balance"', '="% of raw input"'),
        ("Open actions", f'=COUNTIFS({G(A,"Is_Open")},"Yes",{G(A,"In_Scope")},1)', "0", '"Current"', '"Actions"',
         f'="Overdue: "&COUNTIFS({G(A,"Overdue")},"Yes",{G(A,"In_Scope")},1)'),
        ("Process mapping completion", f'=IF(COUNTIF({G("Process_Steps","Step_ID")},"?*")=0,"Pending Data",AVERAGEIFS({G("Process_Steps","Doc_Completion")},{G("Process_Steps","Step_ID")},"<>",{G("Process_Steps","Status")},"<>Not applicable"))', "0%",
         '"Current"', '"Process_Steps"', f'="Verified steps: "&(COUNTIF({G("Process_Steps","Status")},"Active")+COUNTIF({G("Process_Steps","Status")},"Not applicable"))&" / "&COUNTIF({G("Process_Steps","Step_ID")},"?*")'),
        ("GPS deployment (task completion)", f'=IF(SUM({G("GPS_Pillars","Deliverables")})=0,"Pending Data",SUM({G("GPS_Pillars","Approved")})/SUM({G("GPS_Pillars","Deliverables")}))', "0%",
         '"Current"', '"Pillar_Gates"', '="Not official maturity"'),
        ("Critical FS / quality gaps", f'=COUNTIFS({G("Food_Safety","Critical_Gap")},"Yes",{G("Food_Safety","In_Scope")},1)', "0", '"Current"', '"Food_Safety"',
         f'="Open defect tags: "&COUNTIFS({G("Defect_Tags","Tag_Status")},"<>Closed",{G("Defect_Tags","In_Scope")},1)'),
    ]
    TW = 3  # tile width in columns
    for i, (label, f, fmt, period, source, status) in enumerate(tiles):
        row = 5 + (i // 6) * 5
        col = 2 + (i % 6) * TW
        c0, c1 = L(col), L(col + TW - 1)
        for rr in range(row, row + 4):
            ws.merge_cells(f"{c0}{rr}:{c1}{rr}")
            for cc in range(col, col + TW):
                ws.cell(row=rr, column=cc).fill = fill(GRAY if rr != row + 1 else WHITE)
                ws.cell(row=rr, column=cc).border = Border(left=Side("thin", color=MID) if cc == col else None,
                                                           right=Side("thin", color=MID) if cc == col + TW - 1 else None,
                                                           top=Side("thin", color=MID) if rr == row else None,
                                                           bottom=Side("thin", color=MID) if rr == row + 3 else None)
        a = ws[f"{c0}{row}"]
        a.value = label
        a.font = Font(bold=True, size=9, color="5A6478")
        v = ws[f"{c0}{row + 1}"]
        v.value = f
        v.font = Font(bold=True, size=18 if fmt else 11, color=NAVY)
        v.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        if fmt:
            v.number_format = fmt
        p = ws[f"{c0}{row + 2}"]
        p.value = f"={period}&\" · \"&{source}"
        p.font = Font(size=7, color="5A6478")
        s = ws[f"{c0}{row + 3}"]
        s.value = status
        s.font = Font(size=8, italic=True, color=BLUE)
        ws.row_dimensions[row + 1].height = 30
    # savings by category table
    r0 = 21
    ws[f"B{r0}"] = "Savings by financial category (never combined into one total)"
    ws[f"B{r0}"].font = Font(bold=True, size=12, color=BLUE)
    hdr_row(ws, r0 + 1, 2, ["Category", "", "", "Projected", "", "Approved", "", "Implemented", "", "Verified", "", "Realized FYTD", ""])
    for a_, b_ in (("B", "D"), ("E", "F"), ("G", "H"), ("I", "J"), ("K", "L"), ("M", "N")):
        ws.merge_cells(f"{a_}{r0 + 1}:{b_}{r0 + 1}")
    for k in range(len(FIN_CATS)):
        r = r0 + 2 + k
        ws.merge_cells(f"B{r}:D{r}")
        calc(ws, f"B{r}", f"=Savings_Summary!A{8 + k}")
        for j, src in enumerate("BCDEF"):
            col = L(5 + 2 * j)
            ws.merge_cells(f"{col}{r}:{L(6 + 2 * j)}{r}")
            calc(ws, f"{col}{r}", f"=Savings_Summary!{src}{8 + k}", FMT_USD)
    # pillar heatmap
    h0 = r0 + 11
    ws[f"B{h0}"] = "GPS pillar heatmap (gate status by step — templates until CHG GPS content is loaded)"
    ws[f"B{h0}"].font = Font(bold=True, size=12, color=BLUE)
    hdr_row(ws, h0 + 1, 2, ["Pillar", "", ""] + [f"Step {s}" for s in range(8)])
    GPr, PG = R["GPS_Pillars"], R["Pillar_Gates"]
    for k in range(GPr.n):
        r = h0 + 2 + k
        ws.merge_cells(f"B{r}:D{r}")
        calc(ws, f"B{r}", f'=IF(GPS_Pillars!A{GPr.first + k}="","",GPS_Pillars!A{GPr.first + k})')
        for s in range(8):
            col = L(5 + s)
            crit = f'{PG.rng("Pillar")},$B{r},{PG.rng("Step_No")},{s},{PG.rng("Deliverable")},"<>"'
            calc(ws, f"{col}{r}", f'=IF($B{r}="","",IF(COUNTIFS({crit})=0,"",IF(COUNTIFS({crit},{PG.rng("Status")},"Approved")=COUNTIFS({crit}),"Approved",IF(COUNTIFS({crit},{PG.rng("Status")},"Not started")+COUNTIFS({crit},{PG.rng("Status")},"")=COUNTIFS({crit}),"Not started","In progress"))))')
    hm = f"E{h0 + 2}:L{h0 + 1 + GPr.n}"
    ws.conditional_formatting.add(hm, FormulaRule(formula=[f'E{h0 + 2}="Approved"'], fill=fill(GREEN_F)))
    ws.conditional_formatting.add(hm, FormulaRule(formula=[f'E{h0 + 2}="In progress"'], fill=fill(AMBER_F)))
    ws.conditional_formatting.add(hm, FormulaRule(formula=[f'E{h0 + 2}="Not started"'], fill=fill(GRAY_F)))
    # data checks
    ws[f"N{r0}"] = "Open data-quality flags:"
    ws[f"N{r0}"].font = Font(bold=True, color=AMBER)
    calc(ws, f"Q{r0}", "=" + "Data_Checks!" + wb["Data_Checks"]._dc_total, bold=True)
    # charts
    ch_row = h0 + 5 + GPr.n

    def bar(title, sheet, val_col, r_from, r_to, cat_col, anchor, horizontal=False, fmt='"$"#,##0', series_title=None):
        sh = wb[sheet]
        c = BarChart()
        c.type = "bar" if horizontal else "col"
        c.title = title
        c.legend = None
        c.add_data(Reference(sh, min_col=val_col, min_row=r_from, max_row=r_to), titles_from_data=False)
        c.set_categories(Reference(sh, min_col=cat_col, min_row=r_from, max_row=r_to))
        c.y_axis.number_format = fmt
        if horizontal:
            c.x_axis.scaling.orientation = "maxMin"
        c.x_axis.delete = c.y_axis.delete = False
        c.width, c.height = 16, 8
        ws.add_chart(c, anchor)
        return c

    bar("Top 10 financial losses", "Pareto", 6, 8, 17, 9, f"B{ch_row}", horizontal=True)
    bar("Losses by process area", "Loss_Tree", 7, lt["area"][0], lt["area"][1], 1, f"K{ch_row}")
    bar("Losses by waste category (top 10)", "Pareto", 5, 22, 31, 2, f"B{ch_row + 17}", horizontal=True)
    bar("Losses by day of week (single shift)", "Loss_Tree", 5, lt["weekday"][0], lt["weekday"][1], 1, f"K{ch_row + 17}")
    c = BarChart()
    c.title = "Savings by pillar: projected vs verified hard"
    ss = wb["Savings_Summary"]
    c.add_data(Reference(ss, min_col=2, max_col=3, min_row=42, max_row=42 + GPr.n), titles_from_data=True)
    c.set_categories(Reference(ss, min_col=1, min_row=43, max_row=42 + GPr.n))
    c.x_axis.delete = c.y_axis.delete = False
    c.width, c.height = 16, 8
    ws.add_chart(c, f"B{ch_row + 34}")
    c = BarChart()
    c.title = "Monthly realized hard savings (cumulative) vs target"
    c.add_data(Reference(ss, min_col=3, min_row=26, max_row=38), titles_from_data=True)
    c.set_categories(Reference(ss, min_col=1, min_row=27, max_row=38))
    ln = LineChart()
    ln.add_data(Reference(ss, min_col=4, min_row=26, max_row=38), titles_from_data=True)
    c += ln
    c.x_axis.number_format = "mmm"
    c.x_axis.delete = c.y_axis.delete = False
    c.width, c.height = 16, 8
    ws.add_chart(c, f"K{ch_row + 34}")
    oe = wb["OEE_Summary"]
    c = LineChart()
    c.title = "OEE trend at line OEE step"
    c.add_data(Reference(oe, min_col=30, min_row=9, max_row=21), titles_from_data=True)
    c.set_categories(Reference(oe, min_col=20, min_row=10, max_row=21))
    c.y_axis.number_format = "0%"
    c.x_axis.number_format = "mmm"
    c.x_axis.delete = c.y_axis.delete = False
    c.width, c.height = 16, 8
    ws.add_chart(c, f"B{ch_row + 51}")
    sc = wb["Supervisor_Scorecard"]
    c = BarChart()
    c.title = "Action completion trend"
    c.add_data(Reference(sc, min_col=15, max_col=16, min_row=5, max_row=17), titles_from_data=True)
    c.set_categories(Reference(sc, min_col=14, min_row=6, max_row=17))
    c.x_axis.number_format = "mmm"
    c.x_axis.delete = c.y_axis.delete = False
    c.width, c.height = 16, 8
    ws.add_chart(c, f"K{ch_row + 51}")
    pm = wb["Process_Map"]
    c = BarChart()
    c.title = "Process documentation completion by area"
    c.legend = None
    c.add_data(Reference(pm, min_col=10, min_row=doc_row, max_row=doc_row + 9), titles_from_data=False)
    c.set_categories(Reference(pm, min_col=2, min_row=doc_row, max_row=doc_row + 9))
    c.y_axis.number_format = "0%"
    c.y_axis.scaling.max = 1
    c.x_axis.delete = c.y_axis.delete = False
    c.width, c.height = 16, 8
    ws.add_chart(c, f"B{ch_row + 68}")
    print_setup(ws, f"A1:S{ch_row + 85}")
    ws.freeze_panes = "A5"


def build_icon_library(wb, demo):
    import csv
    reg = R["Icon_Library"]
    rows = list(csv.DictReader(open(os.path.join(ICONS, "icon_catalog.csv"))))
    data = [{"Icon_ID": x["Icon_ID"], "Asset_Type": x["Asset_Type"], "Process_Area": x["Process_Area"],
             "Keywords": x["Keywords"]} for x in rows]
    write_reg(reg, data, demo, None)
    ws = reg.ws
    for k, x in enumerate(rows):
        r = reg.first + k
        ws.row_dimensions[r].height = 34
        png = os.path.join(ICONS, "png", f"{x['Icon_ID']}.png")
        img = XLImage(png)
        img.width = img.height = 40
        ws.add_image(img, f"B{r}")


def build_readme(wb, demo):
    ws = wb["README"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 120
    lines = [
        ("h1", "CHG LINE INTELLIGENCE SYSTEM — Duncanville · Nugget Model Line"),
        ("sub", "Process Mapping | Loss Elimination | GPS Deployment | Food Safety | Financial Performance"),
        ("demo" if demo else "live", DEMO_TXT + " — this file exists to learn and test the workbook. Use the LIVE file for real data."
         if demo else "LIVE FILE — contains no demonstration data. Every preloaded process step is 'Pending Verification' until confirmed on the line walk."),
        ("h2", "Line facts built in"),
        ("p", "• Frozen bakery line. No baking, frying, cooking or protein processing is modelled; any unconfirmed equipment or control is marked Pending Verification."),
        ("p", "• One 10-hour shift, Monday–Friday, weekends as needed (Settings). Annualization = events × annual operating days from Settings."),
        ("h2", "How the workbook fits together (enter once, everything updates)"),
        ("p", "1. Settings & Cost_Rates — calendar, target, Finance-approved rates (blank = Pending Data, never zero)."),
        ("p", "2. Process_Steps — one row per step: profile, SIPOC, owner, status. Process_Map and SIPOC read from it. Reorder by changing Seq."),
        ("p", "3. Equipment (+ Icon_Library, Evidence_Log photos), Parameters, CILT, Defect_Tags, Breakdowns — reliability and standards."),
        ("p", "4. OEE_Log, Material_Balance — performance data from Redzone / SAP / records. OEE_Summary finds the bottleneck by demonstrated capacity."),
        ("p", "5. Waste_Register — every loss with qty, frequency and cost rate → annualized $. Duplicate_Of prevents double counting. Loss_Tree and Pareto update."),
        ("p", "6. Projects + Loss_Allocation + Savings_Monthly — lifecycle, baseline vs actual, Finance validation, realized $. No loss can be claimed >100% across projects."),
        ("p", "7. GPS_Pillars + Pillar_Gates — deployment, evidence, approval gates (templates until CHG GPS content is loaded)."),
        ("p", "8. Actions, People, Cells, Supervisor_Scorecard, WOR — ownership and the weekly review. Dashboard = executive command center."),
        ("p", "9. Data_Checks — every validation flag counted. Clear it before Finance review."),
        ("h2", "Rules that protect the numbers"),
        ("p", "• Gray cells are formulas — do not type over them. White cells are inputs. Protect sheets (Review > Protect Sheet) to lock formulas; inputs stay editable."),
        ("p", "• Hard savings, cost avoidance, capacity, labor productivity, working capital, contribution and safety/compliance are reported separately and never summed together."),
        ("p", "• Only Finance-verified HARD savings with reviewer, validation date and evidence count toward the 3× salary target."),
        ("p", "• Recovered labor or capacity is not savings until the business case is validated by Finance."),
        ("p", "• CCPs, critical limits and SQF references stay 'Unverified' until the site food safety team approves them. This workbook is not an approved HACCP plan."),
        ("p", "• Task completion % on pillars is not official pillar maturity. Pillar names, steps and Bronze criteria must be loaded from approved CHG GPS documentation."),
        ("p", "• Rows with Dataset = Demo are excluded from every total unless Settings > Include demo data = Yes."),
        ("h2", "Photos from the line walk"),
        ("p", "• Shot list: line-intelligence/photos/line_walk_shot_list.csv (nameplate, current state, standard, waste/defect, safety for each asset)."),
        ("p", "• In Microsoft 365: Evidence_Log > Thumbnail cell > Insert > Picture > Place in Cell; store the full photo in the SharePoint photo folder and paste the link in File_Link."),
        ("p", "• Or upload batches to the photo tool (process_photos.py): resizes, strips GPS/metadata, assigns PHO- IDs and produces rows to paste into Evidence_Log."),
        ("p", "• Check the site camera policy (glass / foreign material and confidentiality) before photographing the production floor."),
        ("h2", "Storage, sharing and backup"),
        ("p", "• Keep ONE shared copy on SharePoint / Teams (co-authoring works because there are no macros). Version history is the backup; save a dated copy monthly."),
        ("p", "• Mode, owner names and sheet protection are interface conveniences, not security. Keep the salary field blank if the file is widely shared — use the direct target instead."),
        ("p", "• Capacity: Waste 500 rows, Actions 500, OEE_Log 1,000, Process_Steps 250. Extend by copying the last row's formulas down before you run out."),
        ("h2", "One-page rollout guide"),
        ("p", "Week 1 — Understand the process: walk the line with supervisors, operators, Quality and Maintenance. Confirm each step (Active / Not applicable), assets, flow, owners; take the shot list photos."),
        ("p", "Week 2 — Establish the baseline: load 30 days of Redzone / production data into OEE_Log and Material_Balance; staffing, downtime, yield and quality losses. Get Finance-approved Cost_Rates."),
        ("p", "Week 3 — Identify and prioritize: waste walks into Waste_Register; review Loss_Tree and Pareto; pick the top 10 losses; open Projects, link Loss_IDs, assign owners in Actions."),
        ("p", "Week 4 — Implement and validate: countermeasures, measure post-period vs baseline, record Implemented $, and review with Finance for Verified $."),
        ("p", "Ongoing — Weekly Pareto and WOR, coach supervisors, verify effectiveness, maintain pillar evidence, monthly realized savings. Replicate the standard to Gemini and Rolled Dough lines by copying the workbook and changing Settings > Line."),
        ("h2", "Known limitations"),
        ("p", "• The process map is a formula-driven cell grid (no zoom/pan); branches and rework loops are recorded as Rework_To / Up-/Downstream IDs and validated, not drawn as curved arrows."),
        ("p", "• Fixed register capacity (see above). Charts show zero bars for categories without data; KPI tiles show 'Pending Data'."),
        ("p", "• Built and formula-tested with LibreOffice; open in Microsoft Excel 365 and confirm charts render on first use."),
    ]
    r = 2
    for kind, text in lines:
        c = ws.cell(row=r, column=2, value=text)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        if kind == "h1":
            c.font = Font(size=20, bold=True, color=NAVY)
        elif kind == "sub":
            c.font = Font(size=11, italic=True, color="5A6478")
        elif kind == "h2":
            c.font = Font(size=13, bold=True, color=BLUE)
            r += 1
            ws.cell(row=r - 1, column=2)
            c.value = None
            c = ws.cell(row=r, column=2, value=text)
            c.font = Font(size=13, bold=True, color=BLUE)
        elif kind in ("demo", "live"):
            c.font = Font(bold=True, color=WHITE)
            c.fill = fill(RED if kind == "demo" else GREEN)
            ws.row_dimensions[r].height = 30
        else:
            c.font = Font(size=10, color=CHAR)
        r += 1
    print_setup(ws, f"A1:B{r}")


# ============================================================== 8. BUILD
def build(demo):
    R.clear()
    wb = Workbook()
    wb.remove(wb.active)
    add_styles(wb)
    for name, color in SHEETS:
        ws = wb.create_sheet(name)
        ws.sheet_properties.tabColor = color
    build_lists(wb)
    build_settings(wb, demo)
    define_registers(wb)

    pre = process_preload.steps()
    pillars, gates = process_preload.pillars(), process_preload.gates()
    cells = process_preload.cells()
    rates = process_preload.cost_rates()
    D = demo_data.build() if demo else {}

    if demo:
        pre = demo_data.enrich_steps(pre)
    write_reg(R["Process_Steps"], pre, demo, None)
    write_reg(R["Cost_Rates"], rates + D.get("Cost_Rates", []), demo, None)
    write_reg(R["GPS_Pillars"], demo_data.enrich_pillars(pillars) if demo else pillars, demo, None)
    write_reg(R["Pillar_Gates"], demo_data.enrich_gates(gates) if demo else gates, demo, None)
    write_reg(R["Cells"], cells + D.get("Cells", []), demo, None)
    for name in ("Equipment", "Parameters", "OEE_Log", "Material_Balance", "Waste_Register", "Food_Safety",
                 "Safety_Risk", "CILT", "Defect_Tags", "Breakdowns", "Projects", "Loss_Allocation",
                 "Savings_Monthly", "People", "Actions", "Evidence_Log", "Revision_Log"):
        write_reg(R[name], D.get(name, []), demo, None)
    build_icon_library(wb, demo)

    doc_row = build_process_map(wb, demo)
    build_oee_summary(wb, demo)
    lt = build_loss_tree(wb, demo)
    build_pareto(wb, demo, lt)
    build_savings_summary(wb, demo)
    build_scorecard(wb, demo)
    build_sipoc(wb, demo)
    vsm_n = build_vsm(wb, demo)
    if demo:
        demo_data.fill_vsm(wb["VSM"])
    wb["Data_Checks"]._dc_total = build_data_checks(wb, demo)
    build_wor(wb, demo)
    build_dashboard(wb, demo, lt, doc_row)
    build_readme(wb, demo)
    wb.active = 1
    wb.calculation.fullCalcOnLoad = True
    fn = os.path.join(OUT, f"CHG_Duncanville_Nugget_Line_Intelligence_{'DEMO' if demo else 'LIVE'}.xlsx")
    wb.save(fn)
    print("wrote", fn)
    return fn


if __name__ == "__main__":
    build(False)
    build(True)
