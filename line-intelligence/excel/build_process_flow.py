"""Build the CHG Duncanville Nugget Line PROCESS FLOW & WASTE POINTS workbook (LIVE + DEMO).

    python3 build_process_flow.py  ->  ../CHG_Duncanville_Nugget_Line_Process_Flow_LIVE.xlsx
                                       ../CHG_Duncanville_Nugget_Line_Process_Flow_DEMO.xlsx

Scope (as requested): process flow + waste points only.
  Process_Map · Process_Steps (step profile + SIPOC fields) · Waste_Points · Waste_Summary ·
  Equipment + Icon_Library (asset icons) · Photo_Log (line-walk photos) · Cost_Rates · Settings · Lists
Reuses the register engine, styles and map builder from build_workbook.py. No macros.
"""
import os

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.styles import Alignment, Font

import build_workbook as bw
import demo_data
import process_preload
from build_workbook import (C, FMT_DATE, FMT_PCT, FMT_USD, ID, I, R, Reg, calc, cols, fill, hdr_row, inscope, lst,
                            print_setup, section, write_reg, G)

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SHEETS = [("README", "1F2A44"), ("Process_Map", "2F6FB3"), ("Process_Steps", "2F6FB3"), ("Waste_Points", "2E7D32"),
          ("Waste_Summary", "2E7D32"), ("Equipment", "2F6FB3"), ("Icon_Library", "2F6FB3"), ("Photo_Log", "6A4C93"),
          ("Cost_Rates", "5A6478"), ("Settings", "5A6478"), ("Lists", "5A6478")]
KEEP_SETTINGS = {"Company", "Facility", "Line", "DocNo", "Revision", "PreparedBy", "ReviewedBy", "ApprovedBy", "AsOf",
                 "ShiftsPerDay", "ShiftHours", "DaysPerWeek", "OpWeeks", "Holidays", "WeekendDays", "OpDaysYear",
                 "IncludeDemo", "LossHigh", "LinerMaxLb"}


def mk(wb, name, title, subtitle, specs, n, key):
    R[name] = Reg(wb[name], title, subtitle, cols(*specs), n, key)


def define(wb):
    PS, W, EQ, PH = "Process_Steps", "Waste_Points", "Equipment", "Photo_Log"
    x = lambda sheet, h, r: R[sheet].x(h, r)
    lk = lambda tgt, key, k: f'IFERROR(IF(INDEX({tgt},MATCH({k},{key},0))="","",INDEX({tgt},MATCH({k},{key},0))),"")'

    mk(wb, "Cost_Rates", "Cost Rates (optional — only needed to put $ on waste points)",
       "Finance-provided rates. Leave blank and waste points still count; $ shows Pending Data.",
       [("Rate_ID", I(11)), ("Dataset", I(9, dv=lst("Dataset"))), ("Description", I(34)),
        ("Rate_Type", I(22, dv=lst("RateType"))), ("Per_Unit", I(9, dv=lst("Units"))),
        ("Value_$", I(12, fmt='"$"#,##0.0000')), ("Effective_From", I(13, fmt=FMT_DATE)),
        ("Effective_To", I(13, fmt=FMT_DATE)), ("Source", I(22)), ("Finance_Approver", I(18)),
        ("Status", I(18, dv=lst("RateStatus"))),
        ("Validity", C(lambda r: f'=IF(A{r}="","",IF(F{r}="","Pending Data",IF(AND(H{r}<>"",H{r}<S_AsOf),"Expired",IF(K{r}<>"Approved by Finance","Not approved","Current"))))', 14))],
       60, "Rate_ID")

    def ps(h, r):
        return x(PS, h, r)

    wsum = lambda col, r, crit="": (f'SUMIFS({G(W, col)},{G(W, "Step_ID")},{ps("Step_ID", r)},{G(W, "Counted")},"Yes",'
                                     f'{G(W, "In_Scope")},1{crit})')
    mk(wb, PS, "Process Steps — one row per step (feeds the process map)",
       "Every preloaded step is Pending Verification until confirmed on the line walk. Reorder by editing Seq. "
       "Connections use Step_IDs, so they survive reordering.",
       [("Step_ID", I(9)), ("Dataset", I(8, dv=lst("Dataset"))), ("Area_Code", I(7, dv=lst("AreaCode"))),
        ("Area_Name", C(lambda r: f'=IF({ps("Area_Code", r)}="","",IFERROR(INDEX(L_AreaName,MATCH({ps("Area_Code", r)},L_AreaCode,0)),"Unknown area"))', 22)),
        ("Lane", I(8, dv=lst("Lane"))), ("Seq", I(6)), ("Step_Name", I(30)), ("Description", I(30)),
        ("Step_Type", I(12, dv=lst("StepType"))), ("Room", I(10)), ("Asset_No", I(12, dv=lambda: "=" + G(EQ, "Asset_No"))),
        ("Icon_ID", I(16, dv=lambda: "=" + G("Icon_Library", "Icon_ID"))), ("Department", I(14, dv=lst("Dept"))),
        ("Process_Owner", I(16)), ("SKUs", I(14)), ("Status", I(18, dv=lst("StepStatus"))),
        ("Map_State", I(9, dv=lst("MapState"))), ("Upstream_Step", I(10)), ("Downstream_Step", I(11)),
        ("Rework_To", I(10)), ("Supplier", I(18)), ("Input", I(18)), ("Output", I(18)), ("Customer", I(18)),
        ("SOP_No", I(10)), ("Last_Updated", I(12, fmt=FMT_DATE)), ("Verified_By", I(14)), ("Notes", I(24)),
        ("Doc_Completion", C(lambda r: '=IF({a}="","",(--({d}<>"")+--({o}<>"")+--({s}<>"")+--({i}<>"")+--({u}<>"")+--({c}<>"")+--({v}<>"")+--(AND({st}<>"",{st}<>"Pending Verification")))/8)'.format(
            a=ps("Step_ID", r), d=ps("Description", r), o=ps("Process_Owner", r), s=ps("Supplier", r), i=ps("Input", r),
            u=ps("Output", r), c=ps("Customer", r), v=ps("Verified_By", r), st=ps("Status", r)), 11, fmt="0%")),
        ("Waste_Points", C(lambda r: f'=IF({ps("Step_ID", r)}="","",COUNTIFS({G(W, "Step_ID")},{ps("Step_ID", r)},{G(W, "In_Scope")},1,{G(W, "Counted")},"<>No - duplicate"))', 9)),
        ("Annual_Loss", C(lambda r: f'=IF({ps("Step_ID", r)}="","",IF(COUNTIFS({G(W, "Step_ID")},{ps("Step_ID", r)},{G(W, "Counted")},"Yes",{G(W, "In_Scope")},1)=0,"",{wsum("Annualized_Loss", r)}))', 12, fmt=FMT_USD)),
        ("Potential_Savings", C(lambda r: f'=IF({ps("Annual_Loss", r)}="","",{wsum("Potential_Savings", r)})', 12, fmt=FMT_USD)),
        ("Photos", C(lambda r: f'=IF({ps("Step_ID", r)}="","",COUNTIFS({G(PH, "Step_ID")},{ps("Step_ID", r)}))', 7)),
        ("Connection_Check", C(lambda r: (lambda a, rng: f'=IF({a}="","",TRIM('
            f'IF(AND({ps("Upstream_Step", r)}<>"",COUNTIF({rng("Step_ID")},{ps("Upstream_Step", r)})=0),"Upstream ID not found; ","")&'
            f'IF(AND({ps("Downstream_Step", r)}<>"",COUNTIF({rng("Step_ID")},{ps("Downstream_Step", r)})=0),"Downstream ID not found; ","")&'
            f'IF(AND({ps("Rework_To", r)}<>"",COUNTIF({rng("Step_ID")},{ps("Rework_To", r)})=0),"Rework ID not found; ","")&'
            f'IF(COUNTIFS({rng("Area_Code")},{ps("Area_Code", r)},{rng("Seq")},{ps("Seq", r)},{rng("Map_State")},{ps("Map_State", r)},{rng("Step_ID")},"<>")>1,"Duplicate Seq in area; ","")&'
            f'IF(COUNTIF({rng("Step_ID")},{a})>1,"Duplicate Step_ID; ","")))')(ps("Step_ID", r), lambda h: R[PS].rng(h)), 26)),
        ("Key_Current", C(lambda r: f'=IF(OR({ps("Step_ID", r)}="",{ps("Status", r)}="Not applicable",{ps("Map_State", r)}="Future"),"",{ps("Area_Code", r)}&"|"&{ps("Seq", r)})', 9)),
        ("Key_Future", C(lambda r: f'=IF(OR({ps("Step_ID", r)}="",{ps("Status", r)}="Not applicable",{ps("Map_State", r)}="Current"),"",{ps("Area_Code", r)}&"|"&{ps("Seq", r)})', 9)),
        ("Overlay_Text", C(lambda r: (
            '=IF({a}="","",IF(M_Overlay="Status",{st},IF(M_Overlay="Waste points",IF(N({wp})=0,"No waste points yet","⚠ "&{wp}&" waste point(s)"),'
            'IF(M_Overlay="Waste $ per year",IF({al}="","No $ yet",TEXT({al},"$#,##0")&"/yr"),'
            'IF(M_Overlay="Photos & documentation","Docs "&TEXT({dc},"0%")&" · Photos "&{ph},'
            '{ty}&IF({an}<>""," · "&{an},"")&IF(N({wp})>0," · ⚠"&{wp},""))))))').format(
            a=ps("Step_ID", r), st=ps("Status", r), wp=ps("Waste_Points", r), al=ps("Annual_Loss", r),
            dc=ps("Doc_Completion", r), ph=ps("Photos", r), ty=ps("Step_Type", r), an=ps("Asset_No", r)), 24)),
        ("Overlay_Level", C(lambda r: (
            '=IF({a}="","",IF(M_Overlay="Status",IF({st}="Active",1,IF({st}="Pending Verification",2,4)),'
            'IF(M_Overlay="Waste points",IF(N({wp})>=3,3,IF(N({wp})>0,2,0)),'
            'IF(M_Overlay="Waste $ per year",IF({al}="",0,IF({al}>=S_LossHigh,3,2)),'
            'IF(M_Overlay="Photos & documentation",IF(OR({dc}<0.5,N({ph})=0),3,IF({dc}<1,2,1)),'
            'IF(N({wp})>0,2,IF({st}="Active",0,6)))))))').format(
            a=ps("Step_ID", r), st=ps("Status", r), wp=ps("Waste_Points", r), al=ps("Annual_Loss", r),
            dc=ps("Doc_Completion", r), ph=ps("Photos", r)), 9)),
        ("Loss_Rank", C(lambda r: f'=IF({ps("Annual_Loss", r)}="",-1,{ps("Annual_Loss", r)}+ROW()/1E9)', 9)),
        ("Points_Rank", C(lambda r: f'=IF(N({ps("Waste_Points", r)})=0,-1,{ps("Waste_Points", r)}+ROW()/1E6)', 9)),
        ], 250, "Step_ID")

    def eq(h, r):
        return x(EQ, h, r)
    mk(wb, EQ, "Equipment & Assets", "Assets found on the line walk, with icon and photo. Asset numbers from nameplates.",
       [("Asset_No", I(12)), ("Dataset", I(8, dv=lst("Dataset"))), ("Equipment_Name", I(26)),
        ("Icon_ID", I(18, dv=lambda: "=" + G("Icon_Library", "Icon_ID"))),
        ("Asset_Type", C(lambda r: f'=IF({eq("Icon_ID", r)}="","",{lk(G("Icon_Library", "Asset_Type"), G("Icon_Library", "Icon_ID"), eq("Icon_ID", r))})', 22)),
        ("Step_ID", I(9, dv=lambda: "=" + G(PS, "Step_ID"))),
        ("Area", C(lambda r: f'=IF({eq("Step_ID", r)}="","",{lk(G(PS, "Area_Code"), G(PS, "Step_ID"), eq("Step_ID", r))})', 7)),
        ("Owner", I(16)), ("Manufacturer_Model", I(20)), ("Condition", I(12, dv=lst("Condition"))),
        ("Verification", I(18, dv=lst("StepStatus"))), ("Notes", I(24)),
        ("Waste_Points", C(lambda r: f'=IF({eq("Asset_No", r)}="","",COUNTIFS({G(W, "Asset_No")},{eq("Asset_No", r)},{G(W, "In_Scope")},1,{G(W, "Counted")},"<>No - duplicate"))', 9)),
        ("Annual_Loss", C(lambda r: f'=IF({eq("Asset_No", r)}="","",IF(COUNTIFS({G(W, "Asset_No")},{eq("Asset_No", r)},{G(W, "Counted")},"Yes",{G(W, "In_Scope")},1)=0,"",SUMIFS({G(W, "Annualized_Loss")},{G(W, "Asset_No")},{eq("Asset_No", r)},{G(W, "Counted")},"Yes",{G(W, "In_Scope")},1)))', 12, fmt=FMT_USD)),
        ("Photos", C(lambda r: f'=IF({eq("Asset_No", r)}="","",COUNTIFS({G(PH, "Asset_No")},{eq("Asset_No", r)}))', 7)),
        ("Flags", C(lambda r: f'=IF({eq("Asset_No", r)}="","",TRIM(IF(AND({eq("Icon_ID", r)}<>"",{eq("Asset_Type", r)}=""),"Unknown icon; ","")&IF({eq("Step_ID", r)}="","No step; ",IF({eq("Area", r)}="","Unknown step; ",""))&IF(COUNTIF({G(EQ, "Asset_No")},{eq("Asset_No", r)})>1,"Duplicate asset no; ","")&IF(N({eq("Photos", r)})=0,"No photo yet; ","")))', 24)),
        ], 200, "Asset_No")

    mk(wb, "Icon_Library", "Asset Icon Library", "Icon_ID drives the Equipment and Process_Steps dropdowns.",
       [("Icon_ID", I(22)), ("Icon", I(8)), ("Asset_Type", I(32)), ("Process_Area", I(26)), ("Keywords", I(46))],
       60, "Icon_ID")

    def w(h, r):
        return x(W, h, r)
    mk(wb, W, "Waste Points", "One row per waste point seen on the line walk. Quantity, frequency and a cost rate are optional; "
       "when present the point is annualized. Same event seen twice? Fill Duplicate_Of so it is never counted twice.",
       [("Waste_ID", ID("WST-")), ("Dataset", I(8, dv=lst("Dataset"))), ("Date", I(11, fmt=FMT_DATE)),
        ("Observed_By", I(14)), ("Step_ID", I(9, dv=lambda: "=" + G(PS, "Step_ID"))),
        ("Area", C(lambda r: f'=IF({w("Step_ID", r)}="","",{lk(G(PS, "Area_Code"), G(PS, "Step_ID"), w("Step_ID", r))})', 6)),
        ("Step_Name", C(lambda r: f'=IF({w("Step_ID", r)}="","",{lk(G(PS, "Step_Name"), G(PS, "Step_ID"), w("Step_ID", r))})', 22)),
        ("Asset_No", I(11, dv=lambda: "=" + G(EQ, "Asset_No"))), ("SKU", I(10)),
        ("Waste_Category", I(20, dv=lst("WasteCat"))), ("Description", I(32)),
        ("Qty_per_Event", I(9)), ("Unit", I(7, dv=lst("Units"))), ("Frequency", I(8)),
        ("Frequency_Basis", I(10, dv=lst("FreqBasis"))),
        ("Events_per_Year", C(lambda r: f'=IF(OR({w("Description", r)}="",{w("Frequency", r)}="",{w("Frequency_Basis", r)}=""),"",{w("Frequency", r)}*INDEX(L_FreqFactor,MATCH({w("Frequency_Basis", r)},L_FreqBasis,0)))', 10, fmt="#,##0")),
        ("Rate_ID", I(10, dv=lambda: "=" + G("Cost_Rates", "Rate_ID"))),
        ("Rate_Value", C(lambda r: f'=IF({w("Rate_ID", r)}="","",{lk(G("Cost_Rates", "Value_$"), G("Cost_Rates", "Rate_ID"), w("Rate_ID", r))})', 10, fmt='"$"#,##0.000')),
        ("Annualized_Loss", C(lambda r: f'=IF(OR({w("Qty_per_Event", r)}="",{w("Events_per_Year", r)}="",{w("Rate_Value", r)}=""),"",IF({w("Qty_per_Event", r)}<0,"",{w("Qty_per_Event", r)}*{w("Events_per_Year", r)}*{w("Rate_Value", r)}))', 12, fmt=FMT_USD)),
        ("Recoverable_Pct", I(9, fmt="0%")),
        ("Potential_Savings", C(lambda r: f'=IF(OR({w("Annualized_Loss", r)}="",{w("Recoverable_Pct", r)}=""),"",{w("Annualized_Loss", r)}*{w("Recoverable_Pct", r)})', 12, fmt=FMT_USD)),
        ("Data_Source", I(14, dv=lst("DataSource"))), ("Duplicate_Of", I(10)), ("Root_Cause", I(22)),
        ("Countermeasure", I(22)), ("Owner", I(14)), ("Status", I(11, dv=lst("ActionStatus"))), ("Photo_ID", I(11)),
        ("Counted", C(lambda r: f'=IF({w("Description", r)}="","",IF({w("Duplicate_Of", r)}<>"","No - duplicate",IF({w("Annualized_Loss", r)}="","Yes - no $ yet","Yes")))', 13)),
        ("In_Scope", C(lambda r: inscope(R[W], r), 7)),
        ("Loss_Rank", C(lambda r: f'=IF(AND({w("Counted", r)}="Yes",{w("In_Scope", r)}=1),{w("Annualized_Loss", r)}+ROW()/1E9,-1)', 9)),
        ("Flags", C(lambda r: (
            f'=IF({w("Description", r)}="","",TRIM(IF({w("Step_ID", r)}="","No step; ",IF({w("Area", r)}="","Unknown step; ",""))&'
            f'IF({w("Waste_Category", r)}="","No category; ","")&'
            f'IF(AND({w("Qty_per_Event", r)}<>"",N({w("Qty_per_Event", r)})<0),"Negative qty; ","")&'
            f'IF(AND({w("Rate_ID", r)}<>"",{w("Unit", r)}<>"",IFERROR(INDEX({G("Cost_Rates", "Per_Unit")},MATCH({w("Rate_ID", r)},{G("Cost_Rates", "Rate_ID")},0)),{w("Unit", r)})<>{w("Unit", r)}),"Unit mismatch with rate; ","")&'
            f'IF(IFERROR(INDEX({G("Cost_Rates", "Validity")},MATCH({w("Rate_ID", r)},{G("Cost_Rates", "Rate_ID")},0)),"")="Expired","Rate expired; ","")&'
            f'IF(AND({w("Recoverable_Pct", r)}<>"",OR(N({w("Recoverable_Pct", r)})<0,N({w("Recoverable_Pct", r)})>1)),"Recoverable % outside 0-100; ","")&'
            f'IF(AND({w("Duplicate_Of", r)}<>"",COUNTIF({G(W, "Waste_ID")},{w("Duplicate_Of", r)})=0),"Duplicate_Of ID not found; ","")&'
            f'IF(AND({w("Duplicate_Of", r)}="",COUNTIFS({G(W, "Description")},{w("Description", r)},{G(W, "Step_ID")},{w("Step_ID", r)},{G(W, "Duplicate_Of")},"")>1),"Possible duplicate - same step & description; ","")&'
            f'IF({w("Photo_ID", r)}="","No photo; ","")))'), 32)),
        ], 500, "Description")

    def ph(h, r):
        return x(PH, h, r)
    mk(wb, PH, "Line-Walk Photo Log",
       "Place the thumbnail in the Thumbnail cell (Excel 365: Insert > Picture > Place in Cell) and paste the SharePoint link "
       "to the full photo. Link each photo to a step, asset or waste point.",
       [("Photo_ID", I(12)), ("Dataset", I(8, dv=lst("Dataset"))), ("Step_ID", I(9, dv=lambda: "=" + G(PS, "Step_ID"))),
        ("Asset_No", I(11, dv=lambda: "=" + G(EQ, "Asset_No"))), ("Waste_ID", I(10)),
        ("Category", I(22, dv=lst("PhotoCat"))), ("Caption", I(30)), ("Date_Taken", I(11, fmt=FMT_DATE)),
        ("Taken_By", I(14)), ("File_Link", I(30)), ("Thumbnail", I(18)),
        ("Verification_Status", I(18, dv=lst("StepStatus"))),
        ("Flags", C(lambda r: f'=IF({ph("Photo_ID", r)}="","",TRIM(IF({ph("Category", r)}="","No category; ","")&IF({ph("Caption", r)}="","No caption; ","")&IF({ph("Date_Taken", r)}="","No date; ","")&IF({ph("File_Link", r)}="","No file link; ","")&IF(AND({ph("Step_ID", r)}="",{ph("Asset_No", r)}="",{ph("Waste_ID", r)}=""),"Not linked; ","")))', 26)),
        ], 500, "Photo_ID")


def build_summary(wb, demo):
    ws = wb["Waste_Summary"]
    bw.banner(ws, "Waste Points Summary", "Where the waste is on the process flow: count and annualized $ by area, category, step. "
              "Duplicates excluded.", demo)
    W, PSr = R["Waste_Points"], R["Process_Steps"]
    pts = f'{W.rng("In_Scope")},1,{W.rng("Counted")},"<>No - duplicate",{W.rng("Description")},"<>"'
    usd = f'{W.rng("Counted")},"Yes",{W.rng("In_Scope")},1'
    ws["A5"], ws["A6"], ws["A7"] = "Total waste points:", "Waste points with $:", "Total annualized $:"
    calc(ws, "C5", f"=COUNTIFS({pts})", bold=True)
    calc(ws, "C6", f"=COUNTIFS({usd})", bold=True)
    calc(ws, "C7", f'=IF(C6=0,"Pending Data",SUMIFS({W.rng("Annualized_Loss")},{usd}))', FMT_USD, True)
    for a in "ABCDEFGHI":
        ws.column_dimensions[a].width = 16
    ws.column_dimensions["B"].width = 32
    section(ws, "A9", "By process area")
    hdr_row(ws, 10, 1, ["Area", "Area name", "Waste points", "Annualized $", "Potential savings", "% of $"])
    for k, (code, name) in enumerate(bw.AREAS):
        r = 11 + k
        ws[f"A{r}"], ws[f"B{r}"] = code, name
        calc(ws, f"C{r}", f'=COUNTIFS({W.rng("Area")},A{r},{pts})')
        calc(ws, f"D{r}", f'=IF(COUNTIFS({W.rng("Area")},A{r},{usd})=0,"",SUMIFS({W.rng("Annualized_Loss")},{W.rng("Area")},A{r},{usd}))', FMT_USD)
        calc(ws, f"E{r}", f'=IF(D{r}="","",SUMIFS({W.rng("Potential_Savings")},{W.rng("Area")},A{r},{usd}))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(OR(D{r}="",NOT(ISNUMBER($C$7))),"",D{r}/$C$7)', FMT_PCT)
    section(ws, "A23", "By waste category (8 lean wastes + manufacturing losses)")
    hdr_row(ws, 24, 1, ["Category", "Type", "Waste points", "Annualized $", "Potential savings", "% of $"])
    cats = bw.LISTS["WasteCat"]
    for k, cat in enumerate(cats):
        r = 25 + k
        ws[f"A{r}"], ws[f"B{r}"] = cat, ("Lean waste" if cat in bw.LEAN else "Manufacturing loss")
        calc(ws, f"C{r}", f'=COUNTIFS({W.rng("Waste_Category")},A{r},{pts})')
        calc(ws, f"D{r}", f'=IF(COUNTIFS({W.rng("Waste_Category")},A{r},{usd})=0,"",SUMIFS({W.rng("Annualized_Loss")},{W.rng("Waste_Category")},A{r},{usd}))', FMT_USD)
        calc(ws, f"E{r}", f'=IF(D{r}="","",SUMIFS({W.rng("Potential_Savings")},{W.rng("Waste_Category")},A{r},{usd}))', FMT_USD)
        calc(ws, f"F{r}", f'=IF(OR(D{r}="",NOT(ISNUMBER($C$7))),"",D{r}/$C$7)', FMT_PCT)
    r0 = 25 + len(cats) + 1
    section(ws, f"A{r0}", "Top 10 steps by number of waste points")
    hdr_row(ws, r0 + 1, 1, ["#", "Step_ID", "Step", "Waste points", "Annualized $"])
    for k in range(10):
        r = r0 + 2 + k
        ws[f"A{r}"] = k + 1
        v = f'LARGE({PSr.rng("Points_Rank")},{k + 1})'
        calc(ws, f"B{r}", f'=IF({v}<=0,"",INDEX({PSr.rng("Step_ID")},MATCH({v},{PSr.rng("Points_Rank")},0)))')
        calc(ws, f"C{r}", f'=IF(B{r}="","",INDEX({PSr.rng("Step_Name")},MATCH(B{r},{PSr.rng("Step_ID")},0)))')
        calc(ws, f"D{r}", f'=IF(B{r}="","",INDEX({PSr.rng("Waste_Points")},MATCH(B{r},{PSr.rng("Step_ID")},0)))')
        calc(ws, f"E{r}", f'=IF(B{r}="","",INDEX({PSr.rng("Annual_Loss")},MATCH(B{r},{PSr.rng("Step_ID")},0)))', FMT_USD)
    r1 = r0 + 13
    section(ws, f"A{r1}", "Top 10 waste points by annualized $")
    hdr_row(ws, r1 + 1, 1, ["#", "Waste_ID", "Step", "Description", "Annualized $", "Potential savings", "Chart label"])
    for k in range(10):
        r = r1 + 2 + k
        ws[f"A{r}"] = k + 1
        v = f'LARGE({W.rng("Loss_Rank")},{k + 1})'
        calc(ws, f"B{r}", f'=IF({v}<=0,"",INDEX({W.rng("Waste_ID")},MATCH({v},{W.rng("Loss_Rank")},0)))')
        for col, h, fmt in (("C", "Step_ID", None), ("D", "Description", None), ("E", "Annualized_Loss", FMT_USD),
                            ("F", "Potential_Savings", FMT_USD)):
            calc(ws, f"{col}{r}", f'=IF($B{r}="","",INDEX({W.rng(h)},MATCH($B{r},{W.rng("Waste_ID")},0)))', fmt)
        calc(ws, f"G{r}", f'=IF(B{r}="","",B{r}&" "&LEFT(D{r},26))')
    for title, val_col, r_from, r_to, cat_col, anchor, fmt in (
            ("Waste points by process area", 3, 11, 20, 1, "I5", "0"),
            ("Annualized $ by process area", 4, 11, 20, 1, "I22", '"$"#,##0'),
            ("Top 10 waste points ($/yr)", 5, r1 + 2, r1 + 11, 7, "I39", '"$"#,##0')):
        c = BarChart()
        c.title, c.legend = title, None
        if "Top 10" in title:
            c.type = "bar"
            c.x_axis.scaling.orientation = "maxMin"
        c.add_data(Reference(ws, min_col=val_col, min_row=r_from, max_row=r_to), titles_from_data=False)
        c.set_categories(Reference(ws, min_col=cat_col, min_row=r_from, max_row=r_to))
        c.y_axis.number_format = fmt
        c.x_axis.delete = c.y_axis.delete = False
        c.width, c.height = 18, 8
        ws.add_chart(c, anchor)
    print_setup(ws, f"A1:S{r1 + 12}")


def build_readme(wb, demo):
    ws = wb["README"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 118
    lines = [
        ("h1", "CHG Duncanville · Nugget Line — Process Flow & Waste Points"),
        ("sub", "Line walk tool: map every process step, place every waste point on it, attach photos."),
        ("demo" if demo else "live", (bw.DEMO_TXT + " — practice file. Use the LIVE file for the real line walk.") if demo else
         "LIVE FILE — no demonstration data. All 101 preloaded steps are 'Pending Verification' until confirmed on the line walk."),
        ("h2", "How to use it on the line walk"),
        ("p", "1. Process_Steps — walk the line in order. For each step: set Status (Active / Not applicable), owner, asset, "
              "Supplier-Input-Output-Customer. Add missing steps in the blank rows (new Step_ID, Area, Seq). Reorder by changing Seq."),
        ("p", "2. Equipment — add each asset (nameplate number), pick its icon (silo, mixer, conveyor …) and the step it serves."),
        ("p", "3. Waste_Points — record every waste you see: step, category (8 lean wastes + manufacturing losses), description, photo. "
              "Quantity, frequency and a cost rate are optional; add them later to put $ on the point."),
        ("p", "4. Photo_Log — one row per photo, linked to the step, asset or waste point (Insert > Picture > Place in Cell in Excel 365)."),
        ("p", "5. Process_Map — choose Current / Future and an overlay: Standard, Status, Waste points, Waste $ per year, Photos & documentation."),
        ("p", "6. Waste_Summary — waste points and $ by area, category and step, with charts."),
        ("h2", "Rules"),
        ("p", "• White cells = input. Gray cells = formulas, do not overwrite. Blank / 'Pending Data' means not yet measured — never zero."),
        ("p", "• Frozen bakery line: no baking, frying, cooking or protein steps are preloaded. One 10-hour shift, Monday–Friday (Settings)."),
        ("p", "• The same event seen twice? Put the first Waste_ID in Duplicate_Of so it is counted once."),
        ("p", "• Annualized $ = Qty per event × events per year (from the Settings calendar) × cost rate (Cost_Rates, Finance-provided)."),
        ("p", "• Keep one shared copy on SharePoint / Teams (no macros, co-authoring works). Check the site camera policy before photographing the floor."),
        ("h2", "Capacity and limits"),
        ("p", "• 250 steps, 500 waste points, 500 photos, 200 assets. The map shows up to 14 steps per area; flow is drawn left to right within an area, areas top to bottom."),
        ("p", "• Rework loops and branches are recorded as Rework_To / Upstream / Downstream Step_IDs and validated, not drawn as curved arrows."),
        ("p", "• Formula-tested with LibreOffice; open in Excel 365 and confirm the charts and colours on first use."),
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


def only(rows, reg):
    return [{k: v for k, v in row.items() if k in reg.map} for row in rows]


def build(demo):
    R.clear()
    wb = Workbook()
    wb.remove(wb.active)
    bw.add_styles(wb)
    for name, color in SHEETS:
        wb.create_sheet(name).sheet_properties.tabColor = color
    bw.build_lists(wb)
    saved = bw.SETTINGS
    bw.SETTINGS = [s for s in saved if s[0] == "__h" or s[0] in KEEP_SETTINGS]
    bw.SETTINGS = [s for i, s in enumerate(bw.SETTINGS)
                   if not (s[0] == "__h" and (i + 1 == len(bw.SETTINGS) or bw.SETTINGS[i + 1][0] == "__h"))]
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
        row = dict(row)
        if row.get("Duplicate_Of"):
            row["Duplicate_Of"] = row["Duplicate_Of"].replace("LOS-", "WST-")
        waste.append(row)
    if demo:
        waste[0]["Photo_ID"], waste[1]["Photo_ID"] = "PHO-DEMO-1", "PHO-DEMO-2"
    write_reg(R["Waste_Points"], only(waste, R["Waste_Points"]), demo, None)
    photos = []
    for p in D.get("Evidence_Log", []):
        p = dict(p)
        p["Waste_ID"] = "WST-0002"
        photos.append(p)
    write_reg(R["Photo_Log"], only(photos, R["Photo_Log"]), demo, None)
    bw.build_icon_library(wb, demo)
    bw.build_process_map(
        wb, demo, overlay_list="OverlayPF",
        legend_formula='=IF(M_Overlay="Waste points","Number of waste points per step: amber 1-2, red 3+",'
                       'IF(M_Overlay="Waste $ per year","Annualized $ per step; red at or above "&TEXT(S_LossHigh,"$#,##0"),'
                       'IF(M_Overlay="Photos & documentation","Docs % = description, owner, SIPOC, verifier, status; red = <50% or no photo",'
                       'IF(M_Overlay="Status","Status from the line walk","Step type · asset · ⚠ = waste points (amber)"))))',
        legend=[("Green = OK / active", bw.GREEN_F), ("Amber = waste points / attention", bw.AMBER_F),
                ("Red = high", bw.RED_F), ("Gray = inactive / not verified", bw.GRAY_F)])
    build_summary(wb, demo)
    build_readme(wb, demo)
    wb.active = 1
    wb.calculation.fullCalcOnLoad = True
    fn = os.path.join(OUT, f"CHG_Duncanville_Nugget_Line_Process_Flow_{'DEMO' if demo else 'LIVE'}.xlsx")
    wb.save(fn)
    print("wrote", fn)
    return fn


if __name__ == "__main__":
    build(False)
    build(True)
