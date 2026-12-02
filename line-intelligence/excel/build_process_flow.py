"""Build the CHG Duncanville Nugget Line PROCESS FLOW & WASTE POINTS workbook (LIVE + DEMO).

    python3 build_process_flow.py  ->  ../CHG_Duncanville_Nugget_Line_Process_Flow_LIVE.xlsx
                                       ../CHG_Duncanville_Nugget_Line_Process_Flow_DEMO.xlsx

Scope: process flow + waste points (with potential loss on the flow).
  Process_Map · Process_Steps · Waste_Points · Waste_Summary · Equipment + Icon_Library · Photo_Log ·
  Cost_Rates · Settings · Lists
Waste points carry a Verification status:
  Potential - verify on walk  -> preloaded checklist item; shown on the map as "? to verify"; never counted in $
  Confirmed (or blank)        -> counted; annualized when qty, frequency and a cost rate are entered
  Not found                   -> checked on the walk and ruled out; kept for the record, not counted
Reuses the register engine, styles and map builder from build_workbook.py. No macros.
"""
import os

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Font

import build_workbook as bw
import demo_data
import potential_waste
import process_preload
from build_workbook import (C, FMT_DATE, FMT_PCT, FMT_USD, ID, I, R, Reg, calc, cols, fill, hdr_row, inscope, lst,
                            print_setup, section, write_reg, G)

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "archive")
SHEETS = [("README", "1F2A44"), ("Process_Map", "2F6FB3"), ("Process_Steps", "2F6FB3"), ("Waste_Points", "2E7D32"),
          ("Waste_Summary", "2E7D32"), ("Equipment", "2F6FB3"), ("Icon_Library", "2F6FB3"), ("Photo_Log", "6A4C93"),
          ("Cost_Rates", "5A6478"), ("Settings", "5A6478"), ("Lists", "5A6478")]
KEEP_SETTINGS = {"Company", "Facility", "Line", "DocNo", "Revision", "PreparedBy", "ReviewedBy", "ApprovedBy", "AsOf",
                 "ShiftsPerDay", "ShiftHours", "DaysPerWeek", "OpWeeks", "Holidays", "WeekendDays", "OpDaysYear",
                 "IncludeDemo", "LossHigh", "LinerMaxLb"}
POT = "Potential - verify on walk"
YELLOW_F = "FFF6CC"


def mk(wb, name, title, subtitle, specs, n, key):
    R[name] = Reg(wb[name], title, subtitle, cols(*specs), n, key)


def define(wb):
    PS, W, EQ, PH = "Process_Steps", "Waste_Points", "Equipment", "Photo_Log"
    x = lambda sheet, h, r: R[sheet].x(h, r)
    lk = lambda tgt, key, k: f'IFERROR(IF(INDEX({tgt},MATCH({k},{key},0))="","",INDEX({tgt},MATCH({k},{key},0))),"")'

    mk(wb, "Cost_Rates", "Cost Rates (optional — only needed to put $ on waste points)",
       "Finance-provided rates. Leave blank and waste points still count; $ shows Pending Data.",
       [("Rate_ID", I(11)), ("Dataset", I(9, dv=lst("Dataset"))), ("Description", I(34)),
        ("Rate_Type", I(22, dv=lst("RateType"))), ("Per_Unit", I(9, dv=lst("Units"), tip="Unit the rate is per, e.g. lb, hour, kWh. Must match the waste point Unit.")),
        ("Value_$", I(12, fmt='"$"#,##0.0000', tip="Dollars per unit, from Finance.")), ("Effective_From", I(13, fmt=FMT_DATE)),
        ("Effective_To", I(13, fmt=FMT_DATE)), ("Source", I(22)), ("Finance_Approver", I(18)),
        ("Status", I(18, dv=lst("RateStatus"))),
        ("Validity", C(lambda r: f'=IF(A{r}="","",IF(F{r}="","Pending Data",IF(AND(H{r}<>"",H{r}<S_AsOf),"Expired",IF(K{r}<>"Approved by Finance","Not approved","Current"))))', 14))],
       60, "Rate_ID")

    def ps(h, r):
        return x(PS, h, r)

    sid = lambda r: ps("Step_ID", r)
    class _Crit:  # deferred: Waste_Points is defined after Process_Steps
        def __init__(self, v):
            self.v = v

        def __format__(self, spec):
            return f'{G(W, "Counted")},"{self.v}",{G(W, "In_Scope")},1'
    conf, usd, potc = _Crit("Yes*"), _Crit("Yes"), _Crit("Potential - verify")   # confirmed / with $ / to verify
    sym = ('IF({t}="Inspection","✓ ",IF({t}="Storage","▽ ",IF({t}="Transport","➜ ",IF(OR({t}="Decision",{t}="Hold / Release"),"◆ ",'
           'IF({t}="Rework","↺ ","")))))')
    mk(wb, PS, "Process Steps — one row per step (feeds the process map)",
       "Every preloaded step is Pending Verification until confirmed on the line walk. Reorder by editing Seq. "
       "Connections use Step_IDs, so they survive reordering. Gray columns roll up the waste points of each step.",
       [("Step_ID", I(9, tip="Unique ID: area letter + number, e.g. D-06. Never reuse an ID.")),
        ("Dataset", I(8, dv=lst("Dataset"))),
        ("Area_Code", I(7, dv=lst("AreaCode"), tip="A-J. Decides the map row.")),
        ("Area_Name", C(lambda r: f'=IF({ps("Area_Code", r)}="","",IFERROR(INDEX(L_AreaName,MATCH({ps("Area_Code", r)},L_AreaCode,0)),"Unknown area"))', 22)),
        ("Lane", I(8, dv=lst("Lane"))),
        ("Seq", I(6, tip="Position in the area, 1-14, left to right on the map. Change it to reorder.")),
        ("Step_Name", I(30)), ("Description", I(30)),
        ("Step_Type", I(12, dv=lst("StepType"), tip="Map symbol: ✓ inspection, ▽ storage, ➜ transport, ◆ decision/hold, ↺ rework.")),
        ("Room", I(10)), ("Asset_No", I(12, dv=lambda: "=" + G(EQ, "Asset_No"))),
        ("Icon_ID", I(16, dv=lambda: "=" + G("Icon_Library", "Icon_ID"))), ("Department", I(14, dv=lst("Dept"))),
        ("Process_Owner", I(16)), ("SKUs", I(14)),
        ("Status", I(18, dv=lst("StepStatus"), tip="Set on the line walk: Active, Not applicable (hidden from map) or Inactive.")),
        ("Map_State", I(9, dv=lst("MapState"), tip="Both, Current only or Future only.")),
        ("Upstream_Step", I(10)), ("Downstream_Step", I(11)),
        ("Rework_To", I(10, tip="Step_ID the rework loop returns to. Shown on the map as ↺.")),
        ("Supplier", I(18)), ("Input", I(18)), ("Output", I(18)), ("Customer", I(18)),
        ("SOP_No", I(10)), ("Last_Updated", I(12, fmt=FMT_DATE)), ("Verified_By", I(14)), ("Notes", I(24)),
        ("Doc_Completion", C(lambda r: '=IF({a}="","",(--({d}<>"")+--({o}<>"")+--({s}<>"")+--({i}<>"")+--({u}<>"")+--({c}<>"")+--({v}<>"")+--(AND({st}<>"",{st}<>"Pending Verification")))/8)'.format(
            a=sid(r), d=ps("Description", r), o=ps("Process_Owner", r), s=ps("Supplier", r), i=ps("Input", r),
            u=ps("Output", r), c=ps("Customer", r), v=ps("Verified_By", r), st=ps("Status", r)), 11, fmt="0%")),
        ("Waste_Points", C(lambda r: f'=IF({sid(r)}="","",COUNTIFS({G(W, "Step_ID")},{sid(r)},{conf}))', 9)),
        ("To_Verify", C(lambda r: f'=IF({sid(r)}="","",COUNTIFS({G(W, "Step_ID")},{sid(r)},{potc}))', 8)),
        ("Annual_Loss", C(lambda r: f'=IF({sid(r)}="","",IF(COUNTIFS({G(W, "Step_ID")},{sid(r)},{usd})=0,"",SUMIFS({G(W, "Annualized_Loss")},{G(W, "Step_ID")},{sid(r)},{usd})))', 12, fmt=FMT_USD)),
        ("Potential_Savings", C(lambda r: f'=IF({ps("Annual_Loss", r)}="","",IF(COUNTIFS({G(W, "Step_ID")},{sid(r)},{usd},{G(W, "Recoverable_Pct")},"<>")=0,"",SUMIFS({G(W, "Potential_Savings")},{G(W, "Step_ID")},{sid(r)},{usd})))', 12, fmt=FMT_USD)),
        ("Unverified_Est", C(lambda r: f'=IF({sid(r)}="","",IF(SUMIFS({G(W, "Annualized_Loss")},{G(W, "Step_ID")},{sid(r)},{potc})=0,"",SUMIFS({G(W, "Annualized_Loss")},{G(W, "Step_ID")},{sid(r)},{potc})))', 12, fmt=FMT_USD)),
        ("Photos", C(lambda r: f'=IF({sid(r)}="","",COUNTIFS({G(PH, "Step_ID")},{sid(r)}))', 7)),
        ("Connection_Check", C(lambda r: (lambda a, rng: f'=IF({a}="","",TRIM('
            f'IF(AND({ps("Upstream_Step", r)}<>"",COUNTIF({rng("Step_ID")},{ps("Upstream_Step", r)})=0),"Upstream ID not found; ","")&'
            f'IF(AND({ps("Downstream_Step", r)}<>"",COUNTIF({rng("Step_ID")},{ps("Downstream_Step", r)})=0),"Downstream ID not found; ","")&'
            f'IF(AND({ps("Rework_To", r)}<>"",COUNTIF({rng("Step_ID")},{ps("Rework_To", r)})=0),"Rework ID not found; ","")&'
            f'IF(COUNTIFS({rng("Area_Code")},{ps("Area_Code", r)},{rng("Seq")},{ps("Seq", r)},{rng("Map_State")},{ps("Map_State", r)},{rng("Step_ID")},"<>")>1,"Duplicate Seq in area; ","")&'
            f'IF(AND({ps("Seq", r)}<>"",OR(N({ps("Seq", r)})<1,N({ps("Seq", r)})>14)),"Seq outside 1-14 (not on map); ","")&'
            f'IF(COUNTIF({rng("Step_ID")},{a})>1,"Duplicate Step_ID; ","")))')(sid(r), lambda h: R[PS].rng(h)), 26)),
        ("Key_Current", C(lambda r: f'=IF(OR({sid(r)}="",{ps("Status", r)}="Not applicable",{ps("Map_State", r)}="Future"),"",{ps("Area_Code", r)}&"|"&{ps("Seq", r)})', 9, hide=True)),
        ("Key_Future", C(lambda r: f'=IF(OR({sid(r)}="",{ps("Status", r)}="Not applicable",{ps("Map_State", r)}="Current"),"",{ps("Area_Code", r)}&"|"&{ps("Seq", r)})', 9, hide=True)),
        ("Overlay_Text", C(lambda r: (
            '=IF({a}="","",IF(M_Overlay="Status",{st},'
            'IF(M_Overlay="Waste points",IF(N({wp})+N({tv})=0,"No waste points",IF(N({wp})>0,"⚠ "&{wp}&" confirmed","")&IF(AND(N({wp})>0,N({tv})>0)," · ","")&IF(N({tv})>0,"? "&{tv}&" to verify","")),'
            'IF(M_Overlay="Potential loss ($/yr)",IF(AND({al}="",{ue}=""),IF(N({wp})>0,"⚠ "&{wp}&" confirmed - add qty & rate","No $ yet"),'
            'IF({al}<>"","Loss "&TEXT({al},"$#,##0")&"/yr","")&IF({pv}<>""," · rec. "&TEXT({pv},"$#,##0"),"")&IF({ue}<>"",IF({al}<>""," · ","")&"est. "&TEXT({ue},"$#,##0")&" unverified","")),'
            'IF(M_Overlay="Photos & documentation","Docs "&TEXT({dc},"0%")&" · Photos "&{ph},'
            '{sy}{ty}&IF({an}<>""," · "&{an},"")&IF({rw}<>""," · ↺ "&{rw},"")&IF(N({wp})>0," · ⚠"&{wp},"")&IF(N({tv})>0," · ?"&{tv},""))))))').format(
            a=sid(r), st=ps("Status", r), wp=ps("Waste_Points", r), tv=ps("To_Verify", r), al=ps("Annual_Loss", r),
            pv=ps("Potential_Savings", r), ue=ps("Unverified_Est", r), dc=ps("Doc_Completion", r), ph=ps("Photos", r),
            ty=ps("Step_Type", r), an=ps("Asset_No", r), rw=ps("Rework_To", r), sy=sym.format(t=ps("Step_Type", r)) + "&"), 24, hide=True)),
        ("Overlay_Level", C(lambda r: (
            '=IF({a}="","",IF(M_Overlay="Status",IF({st}="Active",1,IF({st}="Pending Verification",2,4)),'
            'IF(M_Overlay="Waste points",IF(N({wp})>=3,3,IF(N({wp})>0,2,IF(N({tv})>0,7,0))),'
            'IF(M_Overlay="Potential loss ($/yr)",IF({al}<>"",IF({al}>=S_LossHigh,3,2),IF({ue}<>"",7,0)),'
            'IF(M_Overlay="Photos & documentation",IF(OR({dc}<0.5,N({ph})=0),3,IF({dc}<1,2,1)),'
            'IF(N({wp})>0,2,IF({st}="Active",0,6)))))))').format(
            a=sid(r), st=ps("Status", r), wp=ps("Waste_Points", r), tv=ps("To_Verify", r), al=ps("Annual_Loss", r),
            ue=ps("Unverified_Est", r), dc=ps("Doc_Completion", r), ph=ps("Photos", r)), 9, hide=True)),
        ("Loss_Rank", C(lambda r: f'=IF({ps("Annual_Loss", r)}="",-1,{ps("Annual_Loss", r)}+ROW()/1E9)', 9, hide=True)),
        ("Points_Rank", C(lambda r: f'=IF(N({ps("Waste_Points", r)})=0,-1,{ps("Waste_Points", r)}+ROW()/1E6)', 9, hide=True)),
        ], 250, "Step_ID")

    def eq(h, r):
        return x(EQ, h, r)
    mk(wb, EQ, "Equipment & Assets", "Assets found on the line walk, with icon and photo. Asset numbers from nameplates.",
       [("Asset_No", I(12, tip="Asset number from the nameplate / CMMS.")), ("Dataset", I(8, dv=lst("Dataset"))),
        ("Equipment_Name", I(26)),
        ("Icon_ID", I(18, dv=lambda: "=" + G("Icon_Library", "Icon_ID"), tip="Pick the icon: silo, mixer, conveyor ... (see Icon_Library).")),
        ("Asset_Type", C(lambda r: f'=IF({eq("Icon_ID", r)}="","",{lk(G("Icon_Library", "Asset_Type"), G("Icon_Library", "Icon_ID"), eq("Icon_ID", r))})', 22)),
        ("Step_ID", I(9, dv=lambda: "=" + G(PS, "Step_ID"))),
        ("Area", C(lambda r: f'=IF({eq("Step_ID", r)}="","",{lk(G(PS, "Area_Code"), G(PS, "Step_ID"), eq("Step_ID", r))})', 7)),
        ("Owner", I(16)), ("Manufacturer_Model", I(20)), ("Condition", I(12, dv=lst("Condition"))),
        ("Verification", I(18, dv=lst("StepStatus"))), ("Notes", I(24)),
        ("Waste_Points", C(lambda r: f'=IF({eq("Asset_No", r)}="","",COUNTIFS({G(W, "Asset_No")},{eq("Asset_No", r)},{conf}))', 9)),
        ("Annual_Loss", C(lambda r: f'=IF({eq("Asset_No", r)}="","",IF(COUNTIFS({G(W, "Asset_No")},{eq("Asset_No", r)},{usd})=0,"",SUMIFS({G(W, "Annualized_Loss")},{G(W, "Asset_No")},{eq("Asset_No", r)},{usd})))', 12, fmt=FMT_USD)),
        ("Photos", C(lambda r: f'=IF({eq("Asset_No", r)}="","",COUNTIFS({G(PH, "Asset_No")},{eq("Asset_No", r)}))', 7)),
        ("Flags", C(lambda r: f'=IF({eq("Asset_No", r)}="","",TRIM(IF(AND({eq("Icon_ID", r)}<>"",{eq("Asset_Type", r)}=""),"Unknown icon; ","")&IF({eq("Step_ID", r)}="","No step; ",IF({eq("Area", r)}="","Unknown step; ",""))&IF(COUNTIF({G(EQ, "Asset_No")},{eq("Asset_No", r)})>1,"Duplicate asset no; ","")&IF(N({eq("Photos", r)})=0,"No photo yet; ","")))', 24)),
        ], 200, "Asset_No")

    mk(wb, "Icon_Library", "Asset Icon Library", "Icon_ID drives the Equipment and Process_Steps dropdowns.",
       [("Icon_ID", I(22)), ("Icon", I(8)), ("Asset_Type", I(32)), ("Process_Area", I(26)), ("Keywords", I(46))],
       60, "Icon_ID")

    def w(h, r):
        return x(W, h, r)
    mk(wb, W, "Waste Points (potential loss on the process flow)",
       "Preloaded rows are POTENTIAL waste points to check on the line walk — set Verification to Confirmed or Not found. "
       "Add qty, frequency and a cost rate to put $/yr on a point. Same event twice? Fill Duplicate_Of.",
       [("Waste_ID", ID("WST-")), ("Dataset", I(8, dv=lst("Dataset"))),
        ("Verification", I(20, dv=lst("WasteVerify"), tip="Potential = checklist item, not counted. Confirmed = seen on the walk (blank also counts as Confirmed). Not found = ruled out.")),
        ("Date", I(11, fmt=FMT_DATE)), ("Observed_By", I(14)),
        ("Step_ID", I(9, dv=lambda: "=" + G(PS, "Step_ID"), tip="Where on the process flow the waste happens.")),
        ("Area", C(lambda r: f'=IF({w("Step_ID", r)}="","",{lk(G(PS, "Area_Code"), G(PS, "Step_ID"), w("Step_ID", r))})', 6)),
        ("Step_Name", C(lambda r: f'=IF({w("Step_ID", r)}="","",{lk(G(PS, "Step_Name"), G(PS, "Step_ID"), w("Step_ID", r))})', 22)),
        ("Asset_No", I(11, dv=lambda: "=" + G(EQ, "Asset_No"))), ("SKU", I(10)),
        ("Waste_Category", I(20, dv=lst("WasteCat"), tip="8 lean wastes + manufacturing losses.")), ("Description", I(34)),
        ("Qty_per_Event", I(9, tip="How much is lost each time, e.g. 15 (lb), 0.5 (hour).")),
        ("Unit", I(7, dv=lst("Units"), tip="Must match the cost rate unit.")),
        ("Frequency", I(8, tip="How many times per basis, e.g. 12 per shift.")),
        ("Frequency_Basis", I(10, dv=lst("FreqBasis"))),
        ("Events_per_Year", C(lambda r: f'=IF(OR({w("Description", r)}="",{w("Frequency", r)}="",{w("Frequency_Basis", r)}=""),"",{w("Frequency", r)}*INDEX(L_FreqFactor,MATCH({w("Frequency_Basis", r)},L_FreqBasis,0)))', 10, fmt="#,##0")),
        ("Rate_ID", I(10, dv=lambda: "=" + G("Cost_Rates", "Rate_ID"), tip="Cost rate from the Cost_Rates tab (Finance).")),
        ("Rate_Value", C(lambda r: f'=IF({w("Rate_ID", r)}="","",{lk(G("Cost_Rates", "Value_$"), G("Cost_Rates", "Rate_ID"), w("Rate_ID", r))})', 10, fmt='"$"#,##0.000')),
        ("Annualized_Loss", C(lambda r: f'=IF(OR({w("Qty_per_Event", r)}="",{w("Events_per_Year", r)}="",{w("Rate_Value", r)}=""),"",IF({w("Qty_per_Event", r)}<0,"",{w("Qty_per_Event", r)}*{w("Events_per_Year", r)}*{w("Rate_Value", r)}))', 12, fmt=FMT_USD)),
        ("Recoverable_Pct", I(9, fmt="0%", tip="Share of the loss that can realistically be recovered, 0-100%.")),
        ("Potential_Savings", C(lambda r: f'=IF(OR({w("Annualized_Loss", r)}="",{w("Recoverable_Pct", r)}=""),"",{w("Annualized_Loss", r)}*{w("Recoverable_Pct", r)})', 12, fmt=FMT_USD)),
        ("Data_Source", I(14, dv=lst("DataSource"))),
        ("Duplicate_Of", I(10, tip="If this is the same event as another row, enter that Waste_ID so it is counted once.")),
        ("Root_Cause", I(22)), ("Countermeasure", I(22)), ("Owner", I(14)), ("Status", I(11, dv=lst("ActionStatus"))),
        ("Photo_ID", I(11)),
        ("Counted", C(lambda r: f'=IF({w("Description", r)}="","",IF({w("Duplicate_Of", r)}<>"","No - duplicate",IF({w("Verification", r)}="Not found","No - not found",IF({w("Verification", r)}="{POT}","Potential - verify",IF({w("Annualized_Loss", r)}="","Yes - no $ yet","Yes")))))', 15)),
        ("In_Scope", C(lambda r: inscope(R[W], r), 7, hide=True)),
        ("Loss_Rank", C(lambda r: f'=IF(AND({w("Counted", r)}="Yes",{w("In_Scope", r)}=1),{w("Annualized_Loss", r)}+ROW()/1E9,-1)', 9, hide=True)),
        ("Pot_Rank", C(lambda r: f'=IF(AND({w("Counted", r)}="Yes",{w("In_Scope", r)}=1,{w("Potential_Savings", r)}<>""),{w("Potential_Savings", r)}+ROW()/1E9,-1)', 9, hide=True)),
        ("Flags", C(lambda r: (
            f'=IF({w("Description", r)}="","",TRIM(IF({w("Step_ID", r)}="","No step; ",IF({w("Area", r)}="","Unknown step; ",""))&'
            f'IF({w("Waste_Category", r)}="","No category; ","")&'
            f'IF(AND({w("Qty_per_Event", r)}<>"",N({w("Qty_per_Event", r)})<0),"Negative qty; ","")&'
            f'IF(AND({w("Rate_ID", r)}<>"",{w("Unit", r)}<>"",IFERROR(INDEX({G("Cost_Rates", "Per_Unit")},MATCH({w("Rate_ID", r)},{G("Cost_Rates", "Rate_ID")},0)),{w("Unit", r)})<>{w("Unit", r)}),"Unit mismatch with rate; ","")&'
            f'IF(AND({w("Rate_ID", r)}<>"",COUNTIF({G("Cost_Rates", "Rate_ID")},{w("Rate_ID", r)})=0),"Rate_ID not found; ","")&'
            f'IF(IFERROR(INDEX({G("Cost_Rates", "Validity")},MATCH({w("Rate_ID", r)},{G("Cost_Rates", "Rate_ID")},0)),"")="Expired","Rate expired; ","")&'
            f'IF(AND({w("Recoverable_Pct", r)}<>"",OR(N({w("Recoverable_Pct", r)})<0,N({w("Recoverable_Pct", r)})>1)),"Recoverable % outside 0-100; ","")&'
            f'IF(AND({w("Duplicate_Of", r)}<>"",COUNTIF({G(W, "Waste_ID")},{w("Duplicate_Of", r)})=0),"Duplicate_Of ID not found; ","")&'
            f'IF(AND({w("Duplicate_Of", r)}="",COUNTIFS({G(W, "Description")},{w("Description", r)},{G(W, "Step_ID")},{w("Step_ID", r)},{G(W, "Duplicate_Of")},"")>1),"Possible duplicate - same step & description; ","")&'
            f'IF(AND(LEFT({w("Counted", r)},3)="Yes",{w("Photo_ID", r)}=""),"No photo; ","")&'
            f'IF(AND(LEFT({w("Counted", r)},3)="Yes",{w("Date", r)}=""),"No date; ","")))'), 32)),
        ], 500, "Description")

    def ph(h, r):
        return x(PH, h, r)
    mk(wb, PH, "Line-Walk Photo Log",
       "Place the thumbnail in the Thumbnail cell (Excel 365: Insert > Picture > Place in Cell) and paste the SharePoint link "
       "to the full photo. Link each photo to a step, asset or waste point.",
       [("Photo_ID", I(12)), ("Dataset", I(8, dv=lst("Dataset"))), ("Step_ID", I(9, dv=lambda: "=" + G(PS, "Step_ID"))),
        ("Asset_No", I(11, dv=lambda: "=" + G(EQ, "Asset_No"))), ("Waste_ID", I(10, dv=lambda: "=" + G(W, "Waste_ID"))),
        ("Category", I(22, dv=lst("PhotoCat"))), ("Caption", I(30)), ("Date_Taken", I(11, fmt=FMT_DATE)),
        ("Taken_By", I(14)), ("File_Link", I(30)), ("Thumbnail", I(18)),
        ("Verification_Status", I(18, dv=lst("StepStatus"))),
        ("Flags", C(lambda r: f'=IF({ph("Photo_ID", r)}="","",TRIM(IF({ph("Category", r)}="","No category; ","")&IF({ph("Caption", r)}="","No caption; ","")&IF({ph("Date_Taken", r)}="","No date; ","")&IF({ph("File_Link", r)}="","No file link; ","")&IF(AND({ph("Step_ID", r)}="",{ph("Asset_No", r)}="",{ph("Waste_ID", r)}=""),"Not linked; ","")&IF(AND({ph("Waste_ID", r)}<>"",COUNTIF({G(W, "Waste_ID")},{ph("Waste_ID", r)})=0),"Waste_ID not found; ","")))', 26)),
        ], 500, "Photo_ID")


SUM_ROWS = {}


def build_summary(wb, demo):
    ws = wb["Waste_Summary"]
    bw.banner(ws, "Waste Points & Potential Loss Summary",
              "Confirmed waste points and their annualized $ on the process flow; potential points still to verify are counted "
              "separately and never added to $. Duplicates and 'Not found' are excluded.", demo)
    W, PSr = R["Waste_Points"], R["Process_Steps"]
    conf = f'{W.rng("Counted")},"Yes*",{W.rng("In_Scope")},1'
    usd = f'{W.rng("Counted")},"Yes",{W.rng("In_Scope")},1'
    potc = f'{W.rng("Counted")},"Potential - verify",{W.rng("In_Scope")},1'
    kpis = [("Confirmed waste points", f"=COUNTIFS({conf})", "0"),
            ("Potential points still to verify", f"=COUNTIFS({potc})", "0"),
            ("Checked and not found", f'=COUNTIFS({W.rng("Counted")},"No - not found",{W.rng("In_Scope")},1)', "0"),
            ("Confirmed points with $", f"=COUNTIFS({usd})", "0"),
            ("Confirmed annualized loss ($/yr)", f'=IF(C8=0,"Pending Data",SUMIFS({W.rng("Annualized_Loss")},{usd}))', FMT_USD),
            ("Potential savings - recoverable ($/yr)", f'=IF(COUNTIFS({usd},{W.rng("Recoverable_Pct")},"<>")=0,"Pending Data",SUMIFS({W.rng("Potential_Savings")},{usd}))', FMT_USD),
            ("Estimated $ on unverified points (not counted)", f'=IF(SUMIFS({W.rng("Annualized_Loss")},{potc})=0,"None",SUMIFS({W.rng("Annualized_Loss")},{potc}))', FMT_USD),
            ("Line-walk verification progress", f'=IF(COUNTIFS({W.rng("Data_Source")},"Line-walk checklist",{W.rng("In_Scope")},1)=0,"n/a",1-COUNTIFS({W.rng("Data_Source")},"Line-walk checklist",{potc})/COUNTIFS({W.rng("Data_Source")},"Line-walk checklist",{W.rng("In_Scope")},1))', "0%")]
    for k, (lab, f, fmt) in enumerate(kpis):
        ws[f"A{5 + k}"] = lab
        calc(ws, f"C{5 + k}", f, fmt, True)
    SUM_ROWS.update(conf=5, potential=6, notfound=7, withusd=8, loss=9, savings=10, unverified=11, progress=12)
    for a in "ABCDEFGH":
        ws.column_dimensions[a].width = 15
    ws.column_dimensions["A"].width = 40
    ws.column_dimensions["B"].width = 30
    a0 = 15
    section(ws, f"A{a0 - 1}", "By process area")
    hdr_row(ws, a0, 1, ["Area", "Area name", "Confirmed points", "To verify", "Annualized $", "Potential savings", "% of $"])
    for k, (code, name) in enumerate(bw.AREAS):
        r = a0 + 1 + k
        ws[f"A{r}"], ws[f"B{r}"] = code, name
        calc(ws, f"C{r}", f'=COUNTIFS({W.rng("Area")},A{r},{conf})')
        calc(ws, f"D{r}", f'=COUNTIFS({W.rng("Area")},A{r},{potc})')
        calc(ws, f"E{r}", f'=IF(COUNTIFS({W.rng("Area")},A{r},{usd})=0,"",SUMIFS({W.rng("Annualized_Loss")},{W.rng("Area")},A{r},{usd}))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(E{r}="","",SUMIFS({W.rng("Potential_Savings")},{W.rng("Area")},A{r},{usd}))', FMT_USD)
        calc(ws, f"G{r}", f'=IF(OR(E{r}="",NOT(ISNUMBER($C$9))),"",E{r}/$C$9)', FMT_PCT)
    SUM_ROWS["area_first"] = a0 + 1
    c0 = a0 + 13
    section(ws, f"A{c0 - 1}", "By waste category (8 lean wastes + manufacturing losses)")
    hdr_row(ws, c0, 1, ["Category", "Type", "Confirmed points", "To verify", "Annualized $", "Potential savings", "% of $"])
    cats = bw.LISTS["WasteCat"]
    for k, cat in enumerate(cats):
        r = c0 + 1 + k
        ws[f"A{r}"], ws[f"B{r}"] = cat, ("Lean waste" if cat in bw.LEAN else "Manufacturing loss")
        calc(ws, f"C{r}", f'=COUNTIFS({W.rng("Waste_Category")},A{r},{conf})')
        calc(ws, f"D{r}", f'=COUNTIFS({W.rng("Waste_Category")},A{r},{potc})')
        calc(ws, f"E{r}", f'=IF(COUNTIFS({W.rng("Waste_Category")},A{r},{usd})=0,"",SUMIFS({W.rng("Annualized_Loss")},{W.rng("Waste_Category")},A{r},{usd}))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(E{r}="","",SUMIFS({W.rng("Potential_Savings")},{W.rng("Waste_Category")},A{r},{usd}))', FMT_USD)
        calc(ws, f"G{r}", f'=IF(OR(E{r}="",NOT(ISNUMBER($C$9))),"",E{r}/$C$9)', FMT_PCT)
    SUM_ROWS["cat_first"] = c0 + 1
    r0 = c0 + len(cats) + 2
    section(ws, f"A{r0}", "Top 10 steps by confirmed waste points")
    hdr_row(ws, r0 + 1, 1, ["#", "Step_ID", "Step", "Confirmed points", "Annualized $"])
    for k in range(10):
        r = r0 + 2 + k
        ws[f"A{r}"] = k + 1
        v = f'LARGE({PSr.rng("Points_Rank")},{k + 1})'
        calc(ws, f"B{r}", f'=IF({v}<=0,"",INDEX({PSr.rng("Step_ID")},MATCH({v},{PSr.rng("Points_Rank")},0)))')
        calc(ws, f"C{r}", f'=IF(B{r}="","",INDEX({PSr.rng("Step_Name")},MATCH(B{r},{PSr.rng("Step_ID")},0)))')
        calc(ws, f"D{r}", f'=IF(B{r}="","",INDEX({PSr.rng("Waste_Points")},MATCH(B{r},{PSr.rng("Step_ID")},0)))')
        calc(ws, f"E{r}", f'=IF(B{r}="","",INDEX({PSr.rng("Annual_Loss")},MATCH(B{r},{PSr.rng("Step_ID")},0)))', FMT_USD)
    r1 = r0 + 13
    section(ws, f"A{r1}", "Top 10 potential losses (confirmed points, by annualized $)")
    hdr_row(ws, r1 + 1, 1, ["#", "Waste_ID", "Step", "Description", "Annualized $", "Potential savings", "Chart label"])
    for k in range(10):
        r = r1 + 2 + k
        ws[f"A{r}"] = k + 1
        v = f'LARGE({W.rng("Loss_Rank")},{k + 1})'
        calc(ws, f"B{r}", f'=IF({v}<=0,"",INDEX({W.rng("Waste_ID")},MATCH({v},{W.rng("Loss_Rank")},0)))')
        for col, h, fmt in (("C", "Step_ID", None), ("D", "Description", None), ("E", "Annualized_Loss", FMT_USD),
                            ("F", "Potential_Savings", FMT_USD)):
            calc(ws, f"{col}{r}", f'=IF($B{r}="","",INDEX({W.rng(h)},MATCH($B{r},{W.rng("Waste_ID")},0)))', fmt)
        calc(ws, f"G{r}", f'=IF(B{r}="","",B{r}&" "&C{r}&" "&LEFT(D{r},24))')
    SUM_ROWS["top_first"] = r1 + 2
    af = SUM_ROWS["area_first"]
    for title, val_cols, r_from, r_to, cat_col, anchor, fmt, horiz in (
            ("Waste points by process area (confirmed vs to verify)", (3, 4), af, af + 9, 1, "I5", "0", False),
            ("Annualized loss and recoverable $ by area", (5, 6), af, af + 9, 1, "I22", '"$"#,##0', False),
            ("Top 10 potential losses ($/yr)", (5, 5), r1 + 2, r1 + 11, 7, "I39", '"$"#,##0', True)):
        c = BarChart()
        c.title = title
        if horiz:
            c.type = "bar"
            c.x_axis.scaling.orientation = "maxMin"
            c.legend = None
        c.add_data(Reference(ws, min_col=val_cols[0], max_col=val_cols[1], min_row=r_from - 1, max_row=r_to), titles_from_data=True)
        c.set_categories(Reference(ws, min_col=cat_col, min_row=r_from, max_row=r_to))
        c.y_axis.number_format = fmt
        c.x_axis.delete = c.y_axis.delete = False
        c.width, c.height = 18, 8
        ws.add_chart(c, anchor)
    ws.freeze_panes = "A5"
    print_setup(ws, f"A1:S{r1 + 12}")


def enhance_map(wb):
    """Area totals at the end of each map row + top potential losses panel under the map."""
    ws = wb["Process_Map"]
    PSr, W = R["Process_Steps"], R["Waste_Points"]
    col = "AF"
    ws.column_dimensions[col].width = 26
    c = ws[f"{col}8"]
    c.value = "Area total"
    c.font, c.fill = Font(bold=True, color=bw.WHITE), fill(bw.NAVY)
    conf = f'{W.rng("Counted")},"Yes*",{W.rng("In_Scope")},1'
    usd = f'{W.rng("Counted")},"Yes",{W.rng("In_Scope")},1'
    potc = f'{W.rng("Counted")},"Potential - verify",{W.rng("In_Scope")},1'
    for k, (code, _) in enumerate(bw.AREAS):
        r = 9 + k
        cp = f'COUNTIFS({W.rng("Area")},"{code}",{conf})'
        tv = f'COUNTIFS({W.rng("Area")},"{code}",{potc})'
        usd_sum = f'SUMIFS({W.rng("Annualized_Loss")},{W.rng("Area")},"{code}",{usd})'
        cell = ws[f"{col}{r}"]
        cell.value = (f'=IF({cp}>0,"⚠ "&{cp}&" confirmed","No confirmed points")&CHAR(10)&IF({tv}>0,"? "&{tv}&" to verify","Nothing to verify")&CHAR(10)&'
                      f'IF(COUNTIFS({W.rng("Area")},"{code}",{usd})=0,"$ pending",TEXT({usd_sum},"$#,##0")&"/yr")')
        cell.style = "calc_cell"
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        cell.font = Font(size=8, bold=True, color=bw.NAVY)
        rng = f"{col}{r}"
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f'{usd_sum}>=S_LossHigh'], fill=fill(bw.RED_F)))
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f'{cp}>0'], fill=fill(bw.AMBER_F)))
    # top potential losses panel (right of the documentation table)
    top = 21
    ws[f"L{top}"] = "Top 10 potential losses on the flow (confirmed points)"
    ws[f"L{top}"].font = Font(bold=True, size=12, color=bw.BLUE)
    hdr_row(ws, top + 1, 12, ["#", "", "Waste_ID", "", "Step", "", "Description", "", "", "", "$/yr", "", "Recoverable $/yr"])
    tf = SUM_ROWS["top_first"]
    for k in range(10):
        r = top + 2 + k
        ws[f"L{r}"] = k + 1
        for dst, src_col, fmt in (("N", "B", None), ("P", "C", None), ("R", "D", None), ("V", "E", FMT_USD), ("X", "F", FMT_USD)):
            calc(ws, f"{dst}{r}", f'=IF(Waste_Summary!{src_col}{tf + k}="","",Waste_Summary!{src_col}{tf + k})', fmt)
        ws.merge_cells(f"R{r}:U{r}")
    ws.print_area = f"A1:AF{top + 12}"


def build_readme(wb, demo):
    ws = wb["README"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 118
    lines = [
        ("h1", "CHG Duncanville · Nugget Line — Process Flow & Waste Points"),
        ("sub", "Line-walk tool: map every process step, confirm every waste point on it, see the potential loss on the flow."),
        ("demo" if demo else "live", (bw.DEMO_TXT + " — practice file. Use the LIVE file for the real line walk.") if demo else
         "LIVE FILE — no demonstration data. 101 steps are 'Pending Verification' and 95 potential waste points are 'verify on walk'."),
        ("h2", "Line-walk routine"),
        ("p", "1. Process_Map — pick overlay 'Waste points'. Yellow steps have potential waste points to check (? to verify); amber/red have confirmed points (⚠)."),
        ("p", "2. Process_Steps — at each step set Status (Active / Not applicable), owner, asset and Supplier-Input-Output-Customer. "
              "Add missing steps in the blank rows (new Step_ID, Area, Seq 1-14). Reorder by changing Seq."),
        ("p", "3. Waste_Points — filter Step_ID to the step you are standing at. For each preloaded potential point set Verification to "
              "Confirmed or Not found. Add any new waste you see in a blank row (Verification blank or Confirmed)."),
        ("p", "4. For confirmed points add Qty per event, Unit, Frequency and a Cost_Rates Rate_ID → the point gets $/yr, and the map's "
              "'Potential loss ($/yr)' overlay and Waste_Summary update. Recoverable % gives the potential savings."),
        ("p", "5. Equipment — add each asset (nameplate number) with its icon. Photo_Log — one row per photo linked to the step, asset or waste point."),
        ("p", "6. Waste_Summary — confirmed points, $ and recoverable $ by area, category and step; top 10 potential losses; verification progress."),
        ("h2", "Reading the map"),
        ("p", "• Symbols: ✓ inspection · ▽ storage · ➜ transport · ◆ decision / hold · ↺ rework loop (to the step shown) · ⚠ confirmed waste points · ? points to verify."),
        ("p", "• Colours: yellow = to verify · amber = confirmed waste / attention · red = high (3+ points or loss above the Settings threshold) · green = OK · gray = not verified."),
        ("p", "• The 'Area total' column at the right adds up each area; the panel under the map lists the top 10 potential losses."),
        ("h2", "Rules"),
        ("p", "• White cells = input (hover for a tip). Gray cells = formulas — do not overwrite. Helper columns are hidden on purpose."),
        ("p", "• Blank or 'Pending Data' means not yet measured — never zero. Potential points never count in $ until Confirmed."),
        ("p", "• Annualized $ = Qty per event × events per year (Settings calendar: one 10-hour shift, Monday–Friday) × cost rate."),
        ("p", "• Same event seen twice? Put the first Waste_ID in Duplicate_Of so it is counted once."),
        ("p", "• Frozen bakery line: no baking, frying, cooking or protein steps are preloaded."),
        ("p", "• Keep one shared copy on SharePoint / Teams (no macros, co-authoring works). Check the site camera policy before photographing the floor."),
        ("h2", "Capacity and limits"),
        ("p", "• 250 steps, 500 waste points, 500 photos, 200 assets. The map shows up to 14 steps per area."),
        ("p", "• Branches and rework loops are recorded as Step_IDs and validated (Connection_Check), not drawn as curved arrows."),
        ("p", "• Potential waste points are a generic frozen-dough checklist, not CHG data. Formula-tested with LibreOffice; open in Excel 365 and confirm charts and colours on first use."),
    ]
    r = 2
    for kind, text in lines:
        c = ws.cell(row=r, column=2, value=text)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        if kind == "h1":
            c.font = Font(size=20, bold=True, color=bw.NAVY)
        elif kind == "sub":
            c.font = Font(size=11, italic=True, color="5A6478")
        elif kind == "h2":
            r += 1
            c.value = None
            c = ws.cell(row=r, column=2, value=text)
            c.font = Font(size=13, bold=True, color=bw.BLUE)
        elif kind in ("demo", "live"):
            c.font = Font(bold=True, color=bw.WHITE)
            c.fill = fill(bw.RED if kind == "demo" else bw.GREEN)
            ws.row_dimensions[r].height = 30
        else:
            c.font = Font(size=10, color=bw.CHAR)
        r += 1
    print_setup(ws, f"A1:B{r}")


def register_cf(wb):
    """Colour cues on the registers."""
    W = R["Waste_Points"]
    ws = W.ws
    cnt = f"{W.c('Counted')}{W.first}:{W.c('Counted')}{W.last}"
    top = f"{W.c('Counted')}{W.first}"
    ws.conditional_formatting.add(cnt, FormulaRule(formula=[f'LEFT({top},3)="Yes"'], fill=fill(bw.AMBER_F)))
    ws.conditional_formatting.add(cnt, FormulaRule(formula=[f'LEFT({top},9)="Potential"'], fill=fill(YELLOW_F)))
    ws.conditional_formatting.add(cnt, FormulaRule(formula=[f'LEFT({top},2)="No"'], fill=fill(bw.GRAY_F)))
    for reg_name in ("Waste_Points", "Equipment", "Photo_Log"):
        g = R[reg_name]
        f = f"{g.c('Flags')}{g.first}"
        g.ws.conditional_formatting.add(f"{g.c('Flags')}{g.first}:{g.c('Flags')}{g.last}",
                                        FormulaRule(formula=[f'LEN({f})>0'], font=Font(color=bw.AMBER, bold=True)))
    P = R["Process_Steps"]
    st = f"{P.c('Status')}{P.first}"
    rng = f"{P.c('Status')}{P.first}:{P.c('Status')}{P.last}"
    P.ws.conditional_formatting.add(rng, FormulaRule(formula=[f'{st}="Active"'], fill=fill(bw.GREEN_F)))
    P.ws.conditional_formatting.add(rng, FormulaRule(formula=[f'{st}="Pending Verification"'], fill=fill(YELLOW_F)))
    P.ws.conditional_formatting.add(rng, FormulaRule(formula=[f'OR({st}="Not applicable",{st}="Inactive")'], fill=fill(bw.GRAY_F)))
    cc = f"{P.c('Connection_Check')}{P.first}"
    P.ws.conditional_formatting.add(f"{P.c('Connection_Check')}{P.first}:{P.c('Connection_Check')}{P.last}",
                                    FormulaRule(formula=[f'LEN({cc})>0'], font=Font(color=bw.RED, bold=True)))


def only(rows, reg):
    return [{k: v for k, v in row.items() if k in reg.map} for row in rows]


def build(demo):
    R.clear()
    SUM_ROWS.clear()
    wb = Workbook()
    wb.remove(wb.active)
    bw.add_styles(wb)
    for name, color in SHEETS:
        wb.create_sheet(name).sheet_properties.tabColor = color
    bw.build_lists(wb)
    saved = bw.SETTINGS
    sub = [s for s in saved if s[0] == "__h" or s[0] in KEEP_SETTINGS]
    bw.SETTINGS = [s for i, s in enumerate(sub) if not (s[0] == "__h" and (i + 1 == len(sub) or sub[i + 1][0] == "__h"))]
    try:
        bw.build_settings(wb, demo)
    finally:
        bw.SETTINGS = saved
    define(wb)
    D = demo_data.build() if demo else {}
    steps = process_preload.steps()
    if demo:
        steps = demo_data.enrich_steps(steps)
    write_reg(R["Process_Steps"], only(steps, R["Process_Steps"]), demo, None)
    write_reg(R["Cost_Rates"], only(process_preload.cost_rates() + D.get("Cost_Rates", []), R["Cost_Rates"]), demo, None)
    write_reg(R["Equipment"], only(D.get("Equipment", []), R["Equipment"]), demo, None)
    waste = []
    for row in D.get("Waste_Register", []):
        row = dict(row, Verification="Confirmed")
        if row.get("Duplicate_Of"):
            row["Duplicate_Of"] = row["Duplicate_Of"].replace("LOS-", "WST-")
        waste.append(row)
    if demo:
        waste[0]["Photo_ID"], waste[1]["Photo_ID"] = "PHO-DEMO-1", "PHO-DEMO-2"
    pot = potential_waste.rows()
    if demo:  # demo walk: some checklist items already checked
        done = {("D-09", "Material yield loss"): "Confirmed-dup", ("D-06", "Startup waste"): "Confirmed-dup",
                ("C-04", "Defects"): "Not found", ("A-05", "Compressed air loss"): "Not found"}
        for p in pot:
            k = done.get((p["Step_ID"], p["Waste_Category"]))
            if k == "Not found":
                p.update(Verification="Not found", Dataset="Demo")
            elif k == "Confirmed-dup":  # already recorded as a measured demo point above
                p.update(Verification="Confirmed", Dataset="Demo",
                         Duplicate_Of="WST-0002" if p["Step_ID"] == "D-09" else "WST-0001")
    write_reg(R["Waste_Points"], only(waste + pot, R["Waste_Points"]), demo, None)
    photos = [dict(p, Waste_ID="WST-0002") for p in D.get("Evidence_Log", [])]
    write_reg(R["Photo_Log"], only(photos, R["Photo_Log"]), demo, None)
    bw.build_icon_library(wb, demo)
    bw.build_process_map(
        wb, demo, overlay_list="OverlayPF",
        legend_formula='=IF(M_Overlay="Waste points","⚠ confirmed points (amber 1-2, red 3+) · ? potential points still to verify (yellow)",'
                       'IF(M_Overlay="Potential loss ($/yr)","Confirmed loss $/yr · rec. = recoverable · est. = estimate on unverified points; red at or above "&TEXT(S_LossHigh,"$#,##0"),'
                       'IF(M_Overlay="Photos & documentation","Docs % = description, owner, SIPOC, verifier, status; red = <50% or no photo",'
                       'IF(M_Overlay="Status","Status from the line walk","✓ inspection ▽ storage ➜ transport ◆ decision/hold ↺ rework · ⚠ confirmed · ? to verify"))))',
        legend=[("Yellow = to verify", YELLOW_F), ("Amber = confirmed waste / attention", bw.AMBER_F),
                ("Red = high", bw.RED_F), ("Green = OK / active", bw.GREEN_F), ("Gray = not verified", bw.GRAY_F)])
    wb["Process_Map"]["D6"] = "Waste points"
    build_summary(wb, demo)
    enhance_map(wb)
    register_cf(wb)
    build_readme(wb, demo)
    for ws in wb:  # print header / footer for this workbook
        ws.oddHeader.left.text = "CHG Duncanville · Nugget Line — Process Flow & Waste Points"
        ws.oddFooter.right.text = "DRAFT — waste points and steps pending line-walk verification"
    wb["README"].page_setup.fitToHeight = 1
    wb.active = 1
    wb.calculation.fullCalcOnLoad = True
    fn = os.path.join(OUT, f"CHG_Duncanville_Nugget_Line_Process_Flow_{'DEMO' if demo else 'LIVE'}.xlsx")
    wb.save(fn)
    print("wrote", fn)
    return fn


if __name__ == "__main__":
    build(False)
    build(True)
