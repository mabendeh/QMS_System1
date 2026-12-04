"""GPS Scorecard — Excel edition (option 1: Excel files on SharePoint / Teams, no app to approve).

    python3 -I build_excel_gps.py <GPS_Bronze_Level_Tracker.xlsx> <out_dir>

Writes
  Plant Scorecards/Plant_Scorecard_<plant#>_<city>.xlsx   one file per plant (CI Manager edits, Regional Manager approves)
  TEMPLATE_Plant_Scorecard.xlsx                            blank copy for a new plant (fill Plant Info, rename, drop in folder)
  GPS_Region_Global_Scorecard.xlsx                         roll-up: Global / Region / Plant views, Plants + Regions setup
  GPS_PowerQuery.txt                                       the query that combines the plant files (also on the Setup tab)

Scoring (same as the app): an item counts as complete only when Status = Complete AND Regional Manager approved = Yes.
Score = (approved complete + 0.5 × (in progress + complete awaiting approval)) ÷ items.
Logins are the company's own Microsoft accounts: who can open / edit each file is set with SharePoint permissions.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "..", "scorecard"), os.path.join(HERE, "..", "gps-app")]

from openpyxl import Workbook, load_workbook                         # noqa: E402
from openpyxl.formatting.rule import CellIsRule, DataBarRule, FormulaRule  # noqa: E402
from openpyxl.styles import Alignment, Border, Font, Side            # noqa: E402
from openpyxl.utils import get_column_letter as L                    # noqa: E402
from openpyxl.workbook.defined_name import DefinedName               # noqa: E402
from openpyxl.worksheet.datavalidation import DataValidation         # noqa: E402

import build_plant_scorecard as bps                                  # noqa: E402
from build_regional_scorecard import (BOX, BROWN, INK, INPUT, MUTED, PILLARS, TOTAL, F, fill, fix_charts,  # noqa: E402
                                      gauge, gauge_labels, header, put, status_cf, status_formula)
from seed_config import NA_SITES                                     # noqa: E402  (git-ignored: plant names and managers)

COMPANY = "C.H. Guenther & Son"
CONTINENTS = ["North America", "Canada", "Europe"]
DIVISIONS = ["Dry Mix / Frozen", "Tortilla", "North America Bakery & PDC", "Europe"]
REGIONS = [("North America", "Region 1", "", "", "")]    # continent, region, division, regional manager, email
PLANT_ROWS, REGION_ROWS, LIST_ROWS = 60, 20, 10
P0, P1 = 5, 5 + PLANT_ROWS - 1                            # Plants data rows
R0, R1 = 5, 5 + REGION_ROWS - 1                           # Regions data rows
DROWS = 50000                                             # Data rows read by the formulas
D = {c: f"Data!${c}$2:${c}${DROWS}" for c in "ABCDEFGHI"}  # A plant# B pillar C item# D action E status F owner G target H approved I file
APPROVED_HDR = "Regional Manager approved"
SLOTS, PG0, PG_STEP = 15, 11, 13
med = Side("medium", color=BROWN)
SEL_BORDER = Border(left=med, right=med, top=med, bottom=med)


def status_of(items, appr, score, empty='""', none="No data"):
    """Bronze achieved needs every item approved."""
    return (f'IF({items}=0,"{none}",IF({appr}={items},"Bronze achieved",IF({score}>=0.67,"On track",'
            f'IF({score}>=0.34,"Progressing","At risk"))))')


def slug(text):
    return re.sub(r"[^A-Za-z0-9]+", "_", text.split(",")[0]).strip("_")


# =================================================================== plant file
def plant_file(src, dst, info):
    wb = load_workbook(src)
    bps.build_tracker(wb["Tracker"])
    bps.build_dashboard(wb["Dashboard"])
    g = wb["Gauge Data"]
    for row in g.iter_rows():
        for cell in row:
            if isinstance(cell.value, str) and "Dashboard!" in cell.value:
                cell.value = cell.value.replace("Dashboard!", f"'{bps.NEW_DASH}'!")
    g.sheet_state = "hidden"
    t, d = wb["Tracker"], wb[bps.NEW_DASH]
    # ---- tracker: Regional Manager approval
    t["H4"] = APPROVED_HDR
    t["A2"] = ("How to use: edit only the shaded columns – Status (dropdown), Owner, Target date (e.g. 01/15/2027) and Notes / Evidence. "
               "When an item is done set Status = Complete; your Regional Manager reviews the evidence and sets "
               f"'{APPROVED_HDR}' = Yes. An item counts as complete only after that approval (until then it counts as half). "
               "Each pillar has empty rows at the end of its block for new tasks – type the action item in column C. "
               "Do not rename the sheets or move columns: the regional roll-up reads this file.")
    for r in range(bps.FIRST, bps.LAST + 1):
        t[f"I{r}"] = f'=IF(C{r}="","",IF(AND(D{r}="Complete",H{r}="Yes"),1,IF(OR(D{r}="Complete",D{r}="In progress"),0.5,0)))'
    # ---- dashboard: approval-aware score
    d["B1"] = "=\"Plant Scorecard – \"&IF('Plant Info'!$C$4=\"\",\"(fill in Plant Info)\",'Plant Info'!$C$4&\" · \"&'Plant Info'!$C$5)&\" · GPS Bronze Level Readiness\""
    d["B3"] = ("Score = (approved complete + 0.5 × (in progress + complete awaiting approval)) ÷ items. "
               "Status: At risk <34% · Progressing 34–66% · On track ≥67% · Bronze achieved = all items complete AND approved by the Regional Manager.")
    d["L5"] = "RM approved"
    for r in range(6, 16):
        d[f"J{r}"] = f"=IF(E{r}=0,0,(L{r}+0.5*(G{r}+F{r}-L{r}))/E{r})"
        if r < 15:
            d[f"K{r}"] = (f'=IF(E{r}=0,"No items",IF(L{r}=E{r},"Bronze achieved",IF(J{r}>=0.67,"On track",'
                          f'IF(J{r}>=0.34,"Progressing","At risk"))))')
    d["M16"] = '=L15&" of "&E15&" approved · "&(F15-L15)&" awaiting approval · "&G15&" in progress"'
    # ---- plant info
    pi = wb.create_sheet("Plant Info", 2)
    pi.sheet_properties.tabColor = "A8662F"
    pi.sheet_view.showGridLines = False
    pi.column_dimensions["A"].width, pi.column_dimensions["B"].width, pi.column_dimensions["C"].width = 2, 26, 42
    pi["B1"] = "Plant Info"
    pi["B1"].font = F(18, True, INK)
    pi["B2"] = "Plant # must match the Plants list in the regional roll-up file. Keep the file name: Plant_Scorecard_<plant#>_<city>.xlsx"
    pi["B2"].font = F(9, False, MUTED)
    fields = [("Plant #", "number"), ("Location", "location"), ("Region", "region"), ("Plant manager", "manager"),
              ("CI Manager", "ci"), ("CI Manager email", "ci_email"), ("Regional Manager", "rm"), ("Regional Manager email", "rm_email"),
              ("Bronze target date", "target")]
    for k, (label, key) in enumerate(fields):
        r = 4 + k
        put(pi, f"B{r}", label, bold=True, align="left")
        c = put(pi, f"C{r}", info.get(key) or None, align="left")
        c.fill = fill(INPUT)
    pi["C12"].number_format = "mm/dd/yyyy"
    wb.defined_names["PlantNumber"] = DefinedName("PlantNumber", attr_text="'Plant Info'!$C$4")
    wb.defined_names["TrackerData"] = DefinedName("TrackerData", attr_text=f"Tracker!$A$4:$H${bps.LAST}")
    wb.properties.title = "Plant Scorecard"
    wb.calculation.fullCalcOnLoad = True
    wb.active = 0
    wb.save(dst)
    bps.transplant_charts(src, dst)


# =================================================================== roll-up workbook
def build_regions(wb):
    ws = wb["Regions"]
    ws.sheet_view.showGridLines = False
    ws["A1"] = "Regions — setup"
    ws["A1"].font = F(16, True, INK)
    ws["A2"] = ("Add a region: fill an empty row (continent, region name, division). Every plant in the region takes its division. "
                "Continents and divisions are the lists on the right – add more there. Grey columns calculate automatically.")
    ws["A2"].font = F(10, False, MUTED)
    header(ws, 4, 1, [("Continent", 1), ("Region", 1), ("Division", 1), ("Regional Manager", 1), ("Email", 1), ("Plants", 1), ("Items", 1),
                      ("Approved", 1), ("Awaiting approval", 1), ("In progress", 1), ("Overdue", 1), ("Score", 1), ("Status", 1)])
    P = lambda col: f"Plants!${col}${P0}:${col}${P1}"
    for k in range(REGION_ROWS):
        r = R0 + k
        rec = REGIONS[k] if k < len(REGIONS) else ("", "", "", "", "")
        for c, v in enumerate(rec, start=1):
            cell = put(ws, f"{L(c)}{r}", v or None, align="left")
            cell.fill = fill(INPUT)
        on = f'$B{r}=""'
        put(ws, f"F{r}", f'=IF({on},"",COUNTIFS({P("C")},$B{r},{P("A")},"<>",{P("G")},"<>No"))')
        for col, src in zip("GHIJK", "JLMNP"):
            put(ws, f"{col}{r}", f'=IF({on},"",SUMIFS({P(src)},{P("C")},$B{r},{P("G")},"<>No"))')
        put(ws, f"L{r}", f'=IF({on},"",IF(G{r}=0,0,(H{r}+0.5*(I{r}+J{r}))/G{r}))', fmt="0%")
        put(ws, f"M{r}", f'=IF({on},"",IF(F{r}=0,"No plants",{status_of(f"G{r}", f"H{r}", f"L{r}")}))')
        for col in "FGHIJKLM":
            ws[f"{col}{r}"].fill = fill("FFF3F1EE")
    status_cf(ws, f"M{R0}:M{R1}")
    for col, w in zip("ABCDEFGHIJKLM", (16, 18, 24, 22, 28, 8, 8, 10, 11, 10, 9, 8, 15)):
        ws.column_dimensions[col].width = w
    for col, title, values in (("O", "Continents", CONTINENTS), ("Q", "Divisions", DIVISIONS)):
        header(ws, 4, ord(col) - 64, [(title, 1)])
        ws.column_dimensions[col].width = 26
        for k in range(LIST_ROWS):
            c = put(ws, f"{col}{5 + k}", values[k] if k < len(values) else None, align="left")
            c.fill = fill(INPUT)
    for rng, src in ((f"A{R0}:A{R1}", f"=$O$5:$O${4 + LIST_ROWS}"), (f"C{R0}:C{R1}", f"=$Q$5:$Q${4 + LIST_ROWS}")):
        dv = DataValidation(type="list", formula1=src, allow_blank=True)
        dv.add(rng)
        ws.add_data_validation(dv)
    ws.freeze_panes = "C5"


def build_plants(wb, plants):
    ws = wb["Plants"]
    ws.sheet_view.showGridLines = False
    ws["A1"] = "Plants — setup"
    ws["A1"].font = F(16, True, INK)
    ws["A2"] = ("Add a plant: fill an empty row (Plant #, location, region, people) and put its Plant Scorecard file in the plant files folder "
                "(copy TEMPLATE_Plant_Scorecard.xlsx, fill its Plant Info tab, name it Plant_Scorecard_<plant#>_<city>.xlsx). "
                "Active = No takes a plant out of every total. Grey columns calculate from the plant files (Data > Refresh All).")
    ws["A2"].font = F(10, False, MUTED)
    ws.merge_cells("A2:G2")
    ws.row_dimensions[2].height = 42
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="top")
    header(ws, 4, 1, [("Plant #", 1), ("Location", 1), ("Region", 1), ("Plant manager", 1), ("CI Manager", 1), ("CI Manager email", 1),
                      ("Active", 1), ("Continent", 1), ("Division", 1), ("Items", 1), ("Complete", 1), ("Approved", 1),
                      ("Awaiting approval", 1), ("In progress", 1), ("Not started", 1), ("Overdue", 1), ("Score", 1), ("Status", 1),
                      ("Region slot", 1)])
    Rg = lambda col: f"Regions!${col}${R0}:${col}${R1}"
    for k in range(PLANT_ROWS):
        r = P0 + k
        rec = plants[k] if k < len(plants) else (None,) * 7
        for c, v in enumerate(rec, start=1):
            cell = put(ws, f"{L(c)}{r}", v, align="center" if c in (1, 7) else "left")
            cell.fill = fill(INPUT)
        on = f'$A{r}=""'
        put(ws, f"H{r}", f'=IF({on},"",IFERROR(INDEX({Rg("A")},MATCH($C{r},{Rg("B")},0)),""))', align="left")
        put(ws, f"I{r}", f'=IF({on},"",IFERROR(INDEX({Rg("C")},MATCH($C{r},{Rg("B")},0))&"",""))', align="left")
        put(ws, f"J{r}", f'=IF({on},"",COUNTIFS({D["A"]},$A{r}))')
        put(ws, f"K{r}", f'=IF({on},"",COUNTIFS({D["A"]},$A{r},{D["E"]},"Complete"))')
        put(ws, f"L{r}", f'=IF({on},"",COUNTIFS({D["A"]},$A{r},{D["E"]},"Complete",{D["H"]},"Yes"))')
        put(ws, f"M{r}", f'=IF({on},"",K{r}-L{r})')
        put(ws, f"N{r}", f'=IF({on},"",COUNTIFS({D["A"]},$A{r},{D["E"]},"In progress"))')
        put(ws, f"O{r}", f'=IF({on},"",J{r}-K{r}-N{r})')
        put(ws, f"P{r}", f'=IF({on},"",COUNTIFS({D["A"]},$A{r},{D["E"]},"<>Complete",{D["G"]},"<"&TODAY()))')
        put(ws, f"Q{r}", f'=IF({on},"",IF(J{r}=0,0,(L{r}+0.5*(M{r}+N{r}))/J{r}))', fmt="0%")
        put(ws, f"R{r}", f'=IF({on},"",{status_of(f"J{r}", f"L{r}", f"Q{r}")})')
        put(ws, f"S{r}", f"=IF(AND($A{r}<>\"\",$G{r}<>\"No\",$C{r}='Region Scorecard'!$D$3),"
                         f"COUNTIFS($C${P0}:$C{r},'Region Scorecard'!$D$3,$A${P0}:$A{r},\"<>\",$G${P0}:$G{r},\"<>No\"),\"\")")
        for col in "HIJKLMNOPQRS":
            ws[f"{col}{r}"].fill = fill("FFF3F1EE")
    status_cf(ws, f"R{P0}:R{P1}")
    ws.conditional_formatting.add(f"R{P0}:R{P1}", CellIsRule(operator="equal", formula=['"No data"'], font=Font(color="FF9A928A", italic=True)))
    for rng, f1 in ((f"C{P0}:C{P1}", f"=Regions!$B${R0}:$B${R1}"), (f"G{P0}:G{P1}", '"Yes,No"')):
        dv = DataValidation(type="list", formula1=f1, allow_blank=True)
        dv.add(rng)
        ws.add_data_validation(dv)
    for col, w in zip("ABCDEFGHIJKLMNOPQRS", (9, 20, 16, 18, 18, 26, 8, 15, 22, 7, 9, 9, 10, 9, 9, 8, 7, 15, 7)):
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "C5"


PL = lambda col: f"Plants!${col}${P0}:${col}${P1}"


def group_table(ws, row, title, key_col, keys_src, n, label):
    """Roll-up table by continent / division: SUMIFS over the Plants helper columns."""
    ws[f"B{row}"] = title
    ws[f"B{row}"].font = F(14, True, INK)
    header(ws, row + 1, 2, [(label, 3), ("Plants", 1), ("Items", 1), ("Approved", 1), ("Awaiting approval", 1), ("In progress", 1),
                            ("Overdue", 1), ("Score", 1), ("Status", 2)])
    first = row + 2
    for k in range(n):
        r = first + k
        put(ws, f"B{r}", f'=IF({keys_src}{k + 5}="","",{keys_src}{k + 5})', bold=True, align="left")
        for col in "CD":
            ws[f"{col}{r}"].border = BOX
        ws.merge_cells(f"B{r}:D{r}")
        on = f'$B{r}=""'
        crit = f'{PL(key_col)},$B{r},{PL("A")},"<>",{PL("G")},"<>No"'
        put(ws, f"E{r}", f'=IF({on},"",COUNTIFS({crit}))')
        for col, src in zip("FGHIJ", "JLMNP"):
            put(ws, f"{col}{r}", f'=IF({on},"",SUMIFS({PL(src)},{crit}))')
        put(ws, f"K{r}", f'=IF({on},"",IF(F{r}=0,0,(G{r}+0.5*(H{r}+I{r}))/F{r}))', fmt="0%")
        put(ws, f"L{r}", f'=IF({on},"",IF(E{r}=0,"No plants",{status_of(f"F{r}", f"G{r}", f"K{r}")}))')
        ws[f"M{r}"].border = BOX
        ws.merge_cells(f"L{r}:M{r}")
    last = first + n - 1
    status_cf(ws, f"L{first}:L{last}")
    ws.conditional_formatting.add(f"K{first}:K{last}", DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color="A8662F"))
    return first, last


def build_global(wb, gd):
    ws = wb["Global Scorecard"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 2
    for col in "BCDEFGHIJKLMNOPQRSTUV":
        ws.column_dimensions[col].width = 10.5
    ws["B1"] = '="GPS Global Scorecard – "&Setup!$C$6'
    ws["B1"].font = F(20, True, INK)
    ws.row_dimensions[1].height = 25.5
    ws["B2"] = ('="Every plant, region, continent and division · from the plant files (Data > Refresh All) · as of "&TEXT(TODAY(),"mmm d, yyyy")')
    ws["B2"].font = F(10, False, MUTED)
    ws["B3"] = ("Complete counts only after Regional Manager approval · Score = (approved + 0.5 × (in progress + awaiting approval)) ÷ items · "
                "At risk <34% · Progressing 34–66% · On track ≥67%")
    ws["B3"].font = F(9, False, MUTED)
    act = f'{PL("A")},"<>",{PL("G")},"<>No"'
    kpis = [("Company score", f'=IF(E6=0,0,(F6+0.5*(G6+H6))/E6)', "0%"),
            ("Plants", f"=COUNTIFS({act})", None),
            ("Plants reporting", f'=COUNTIFS({act},{PL("J")},">0")', None),
            ("Items", f"=SUMIFS({PL('J')},{act})", None),
            ("Approved complete", f"=SUMIFS({PL('L')},{act})", None),
            ("Awaiting RM approval", f"=SUMIFS({PL('M')},{act})", None),
            ("In progress", f"=SUMIFS({PL('N')},{act})", None),
            ("Overdue", f"=SUMIFS({PL('P')},{act})", None),
            ("Plants at Bronze", f'=COUNTIFS({act},{PL("R")},"Bronze achieved")', None),
            ("Regions", f'=COUNTA(Regions!$B${R0}:$B${R1})', None)]
    header(ws, 5, 2, [(k, 1) for k, _, _ in kpis])
    for k, (_, f_, fmt) in enumerate(kpis):
        c = put(ws, f"{L(2 + k)}6", f_, fmt=fmt, total=True)
        c.font = F(14, True, BROWN if k == 0 else INK)
    ws.row_dimensions[6].height = 28
    ws["B8"] = ('=J6&" of "&C6&" plants at Bronze · "&F6&" of "&E6&" items approved complete · "&G6&" awaiting approval · "'
                '&I6&" overdue · "&(C6-D6)&" plant(s) not reporting yet"')
    ws["B8"].font = F(11, True, INK)
    ws["N1"] = "COMPANY READINESS"
    ws["N1"].font = F(11, True, MUTED)
    gd["A3"], gd["B3"], gd["C3"], gd["D3"] = "Company", "='Global Scorecard'!B6", "=1-B3", 1
    gauge(ws, gd, 3, "N2", big=True)
    ws.merge_cells("N9:Q9")
    ws["N9"] = "=B6"
    ws["N9"].font = F(24, True, BROWN)
    ws["N9"].number_format = "0%"
    ws["N9"].alignment = Alignment(horizontal="center")
    ws.row_dimensions[9].height = 30
    # continents table + gauges
    cf, cl = group_table(ws, 11, "By continent", "H", "Regions!$O$", LIST_ROWS, "Continent")
    top = cl + 2
    ws[f"B{top}"] = "Continent gauges"
    ws[f"B{top}"].font = F(14, True, INK)
    for k in range(5):
        r = cf + k
        col = 2 + k * 4
        a = L(col)
        ws[f"{a}{top + 1}"] = f'=IF($B${r}="","",$B${r})'
        ws[f"{a}{top + 1}"].font = F(12, True, INK)
        ws[f"{a}{top + 2}"] = f'=IF($B${r}="","",$L${r})'
        ws[f"{a}{top + 2}"].font = F(9, True, MUTED)
        status_cf(ws, f"{a}{top + 2}")
        g = 4 + k
        gd[f"A{g}"] = f"='Global Scorecard'!B{r}"
        gd[f"B{g}"] = f"=IF(OR('Global Scorecard'!B{r}=\"\",'Global Scorecard'!E{r}=0),\"\",'Global Scorecard'!K{r})"
        gd[f"C{g}"] = f'=IF(B{g}="","",1-B{g})'
        gd[f"D{g}"] = f'=IF(B{g}="","",1)'
        gauge(ws, gd, g, f"{a}{top + 3}")
        for n, (val, font, fmt) in enumerate(((f'=IF(OR($B${r}="",$E${r}=0),"",$K${r})', F(18, True, BROWN), "0%"),
                                               (f'=IF(OR($B${r}="",$E${r}=0),"",$G${r}&" of "&$F${r}&" approved")', F(9, False, INK), None),
                                               (f'=IF(OR($B${r}="",$E${r}=0),"",$E${r}&" plants")', F(9, False, MUTED, True), None))):
            rr = top + 10 + n
            ws.merge_cells(f"{a}{rr}:{L(col + 2)}{rr}")
            cc = ws[f"{a}{rr}"]
            cc.value, cc.font = val, font
            cc.alignment = Alignment(horizontal="center")
            if fmt:
                cc.number_format = fmt
        ws.row_dimensions[top + 10].height = 26.1
    df, dl = group_table(ws, top + 15, "By division", "I", "Regions!$Q$", LIST_ROWS, "Division")
    # regions table (from the Regions sheet)
    rt = dl + 2
    ws[f"B{rt}"] = "By region"
    ws[f"B{rt}"].font = F(14, True, INK)
    header(ws, rt + 1, 2, [("Continent", 2), ("Region", 2), ("Division", 2), ("Regional Manager", 2), ("Plants", 1), ("Items", 1),
                           ("Approved", 1), ("Awaiting", 1), ("Overdue", 1), ("Score", 1), ("Status", 2)])
    for k in range(REGION_ROWS):
        r, s = rt + 2 + k, R0 + k
        for col, src in (("B", "A"), ("D", "B"), ("F", "C"), ("H", "D")):
            put(ws, f"{col}{r}", f'=IF(Regions!$B${s}="","",Regions!{src}{s}&"")', align="left", bold=col == "D")
            ws[f"{L(ord(col) - 63)}{r}"].border = BOX
            ws.merge_cells(f"{col}{r}:{L(ord(col) - 63)}{r}")
        for col, src in zip("JKLMN", "FGHIK"):
            put(ws, f"{col}{r}", f"=Regions!{src}{s}")
        put(ws, f"O{r}", f"=Regions!L{s}", fmt="0%")
        put(ws, f"P{r}", f"=Regions!M{s}")
        ws[f"Q{r}"].border = BOX
        ws.merge_cells(f"P{r}:Q{r}")
    status_cf(ws, f"P{rt + 2}:P{rt + 1 + REGION_ROWS}")
    ws.conditional_formatting.add(f"I{cf}:I{cl}", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC2412D", bold=True)))
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = f"A1:V{rt + 1 + REGION_ROWS}"


def build_region(wb, gd):
    ws = wb["Region Scorecard"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 2
    for col in "BCDEFGHIJKLMNOPQRSTUV":
        ws.column_dimensions[col].width = 10.5
    ws.column_dimensions["N"].width = 16
    ws["B1"] = '="Region Scorecard – "&$D$3&" · GPS Bronze Level Readiness"'
    ws["B1"].font = F(20, True, INK)
    ws.row_dimensions[1].height = 25.5
    look = lambda col: f'IFERROR(INDEX(Regions!${col}${R0}:${col}${R1},MATCH($D$3,Regions!$B${R0}:$B${R1},0))&"","")'
    ws["B2"] = f'={look("A")}&"   ·   Division: "&{look("C")}&"   ·   Regional Manager: "&{look("D")}&"   ·   as of "&TEXT(TODAY(),"mmm d, yyyy")'
    ws["B2"].font = F(10, False, MUTED)
    ws["B3"] = "Select region ▸"
    ws["B3"].font = F(11, True, BROWN)
    sel = ws["D3"]
    sel.value = REGIONS[0][1]
    sel.font, sel.fill, sel.border = F(13, True, INK), fill(INPUT), SEL_BORDER
    sel.alignment = Alignment(horizontal="center", vertical="center")
    ws.merge_cells("D3:F3")
    ws.row_dimensions[3].height = 22
    dv = DataValidation(type="list", formula1=f"=Regions!$B${R0}:$B${R1}", allow_blank=False)
    dv.promptTitle, dv.prompt, dv.showInputMessage = "Region", "Pick a region – score, gauges and table switch to its plants.", True
    dv.add("D3")
    ws.add_data_validation(dv)
    p_hdr = PG0 + 3 * PG_STEP + 2
    ws[f"B{p_hdr - 1}"] = "By plant"
    ws[f"B{p_hdr - 1}"].font = F(14, True, INK)
    header(ws, p_hdr, 2, [("Plant #", 1), ("Location", 2), ("CI Manager", 2), ("Items", 1), ("Approved", 1), ("Awaiting approval", 1),
                          ("In progress", 1), ("Not started", 1), ("Overdue", 1), ("Score", 1), ("Status", 1)])
    pf = p_hdr + 1
    for k in range(SLOTS):
        r = pf + k
        idx = f"MATCH({k + 1},{PL('S')},0)"
        put(ws, f"B{r}", f'=IFERROR(INDEX({PL("A")},{idx}),"")', bold=True)
        on = f'$B{r}=""'
        for col, src in (("C", "B"), ("E", "E")):
            put(ws, f"{col}{r}", f'=IF({on},"",INDEX({PL(src)},{idx})&"")', align="left")
            ws[f"{L(ord(col) - 63)}{r}"].border = BOX
            ws.merge_cells(f"{col}{r}:{L(ord(col) - 63)}{r}")
        for col, src in zip("GHIJKL", "JLMNOP"):
            put(ws, f"{col}{r}", f'=IF({on},"",INDEX({PL(src)},{idx}))')
        put(ws, f"M{r}", f'=IF({on},"",INDEX({PL("Q")},{idx}))', fmt="0%")
        put(ws, f"N{r}", f'=IF({on},"",INDEX({PL("R")},{idx}))')
    pl = pf + SLOTS - 1
    tr = pl + 1
    put(ws, f"B{tr}", "REGION", total=True)
    for col in "CDEF":
        put(ws, f"{col}{tr}", None, total=True)
    ws[f"C{tr}"] = f'=SUMPRODUCT((B{pf}:B{pl}<>"")*1)&" plants"'
    ws.merge_cells(f"C{tr}:F{tr}")
    for col in "GHIJKL":
        put(ws, f"{col}{tr}", f"=SUM({col}{pf}:{col}{pl})", total=True)
    put(ws, f"M{tr}", f"=IF(G{tr}=0,0,(H{tr}+0.5*(I{tr}+J{tr}))/G{tr})", fmt="0%", total=True)
    put(ws, f"N{tr}", f'=COUNTIF(N{pf}:N{pl},"Bronze achieved")&" at Bronze"', total=True)
    status_cf(ws, f"N{pf}:N{pl}")
    ws.conditional_formatting.add(f"L{pf}:L{tr}", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add(f"I{pf}:I{tr}", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC98A12", bold=True)))
    ws.conditional_formatting.add(f"M{pf}:M{pl}", DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color="A8662F"))
    # summary line + big gauge
    header(ws, 5, 2, [("Region", 3), ("Plants", 1), ("Items", 1), ("Approved", 1), ("Awaiting approval", 1), ("In progress", 1),
                      ("Overdue", 1), ("Score", 1), ("Status", 2)])
    put(ws, "B6", "=$D$3", bold=True, align="left", total=True)
    for col in "CD":
        put(ws, f"{col}6", None, total=True)
    ws.merge_cells("B6:D6")
    put(ws, "E6", f'=SUMPRODUCT((B{pf}:B{pl}<>"")*1)', total=True)
    for col, src in zip("FGHIJ", "GHIJL"):
        put(ws, f"{col}6", f"={src}{tr}", total=True)
    put(ws, "K6", f"=M{tr}", fmt="0%", total=True)
    put(ws, "L6", f'=IF(E6=0,"No plants",{status_of("F6", "G6", "K6")})', total=True)
    put(ws, "M6", None, total=True)
    ws.merge_cells("L6:M6")
    status_cf(ws, "L6")
    ws.row_dimensions[6].height = 22
    ws["B8"] = (f'=COUNTIF(N{pf}:N{pl},"Bronze achieved")&" of "&E6&" plants at Bronze · "&G6&" of "&F6&" items approved · "'
                f'&H6&" awaiting your approval · "&J6&" overdue"')
    ws["B8"].font = F(11, True, INK)
    ws["P2"] = "REGION OVERALL"
    ws["P2"].font = F(11, True, MUTED)
    gd["A10"], gd["B10"], gd["C10"], gd["D10"] = "Region", "='Region Scorecard'!K6", "=1-B10", 1
    gauge(ws, gd, 10, "P3", big=True)
    ws.merge_cells("P9:S9")
    ws["P9"] = "=K6"
    ws["P9"].font = F(24, True, BROWN)
    ws["P9"].number_format = "0%"
    ws["P9"].alignment = Alignment(horizontal="center")
    ws.row_dimensions[9].height = 30
    ws[f"B{PG0 - 1}"] = "Plant overall"
    ws[f"B{PG0 - 1}"].font = F(14, True, INK)
    for k in range(SLOTS):
        r = pf + k
        col = 2 + (k % 5) * 4
        top = PG0 + (k // 5) * PG_STEP
        a, b = L(col), L(col + 2)
        ws[f"{a}{top}"] = f'=IF($B${r}="","",$B${r}&" · "&$C${r})'
        ws[f"{a}{top}"].font = F(11, True, INK)
        ws[f"{a}{top + 1}"] = f'=IF($B${r}="","",$N${r})'
        ws[f"{a}{top + 1}"].font = F(9, True, MUTED)
        status_cf(ws, f"{a}{top + 1}")
        g = 20 + k
        gd[f"A{g}"] = f"='Region Scorecard'!B{r}"
        gd[f"B{g}"] = f"=IF('Region Scorecard'!B{r}=\"\",\"\",'Region Scorecard'!M{r})"
        gd[f"C{g}"] = f'=IF(B{g}="","",1-B{g})'
        gd[f"D{g}"] = f'=IF(B{g}="","",1)'
        gauge(ws, gd, g, f"{a}{top + 2}")
        for n, (val, font, fmt) in enumerate(((f'=IF($B${r}="","",$M${r})', F(18, True, BROWN), "0%"),
                                               (f'=IF($B${r}="","",$H${r}&" of "&$G${r}&" approved")', F(9, False, INK), None),
                                               (f'=IF($B${r}="","",IF($I${r}>0,$I${r}&" awaiting approval",""))', F(9, False, MUTED, True), None))):
            rr = top + 9 + n
            ws.merge_cells(f"{a}{rr}:{b}{rr}")
            cc = ws[f"{a}{rr}"]
            cc.value, cc.font = val, font
            cc.alignment = Alignment(horizontal="center")
            if fmt:
                cc.number_format = fmt
        ws.row_dimensions[top + 9].height = 26.1
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = f"A1:V{tr}"


def build_plant_view(wb, gd, first_plant):
    ws = wb["Plant View"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 2
    for col in "BCDEFGHIJKLMNOPQRSTUV":
        ws.column_dimensions[col].width = 10.5
    ws.column_dimensions["D"].width = 16
    ws.column_dimensions["L"].width = 15
    ws["B1"] = "Plant View – GPS Bronze Level Readiness"
    ws["B1"].font = F(20, True, INK)
    ws.row_dimensions[1].height = 25.5
    ws["B2"] = "Select plant ▸"
    ws["B2"].font = F(11, True, BROWN)
    sel = ws["D2"]
    sel.value = first_plant
    sel.font, sel.fill, sel.border = F(14, True, INK), fill(INPUT), SEL_BORDER
    sel.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 24
    dv = DataValidation(type="list", formula1=f"=Plants!$A${P0}:$A${P1}", allow_blank=False)
    dv.add("D2")
    ws.add_data_validation(dv)
    look = lambda col: f'IFERROR(INDEX({PL(col)},MATCH($D$2,{PL("A")},0))&"","")'
    ws["E2"] = f'={look("B")}&"   ·   "&{look("C")}&"   ·   CI Manager: "&{look("E")}&"   ·   as of "&TEXT(TODAY(),"mmm d, yyyy")'
    ws["E2"].font = F(11, True, INK)
    ws["B3"] = "Read-only view from the plant file. To update, open the plant's own Plant Scorecard file."
    ws["B3"].font = F(9, False, MUTED)
    header(ws, 5, 2, [("Pillar", 1), ("Pillar name", 2), ("Items", 1), ("Complete", 1), ("Approved", 1), ("In progress", 1),
                      ("Not started", 1), ("Overdue", 1), ("Score", 1), ("Status", 1)])
    for k, (code, nm) in enumerate(PILLARS):
        r = 6 + k
        base = f'{D["A"]},$D$2,{D["B"]},$B{r}'
        put(ws, f"B{r}", code, bold=True)
        put(ws, f"C{r}", nm or None, align="left")
        ws[f"D{r}"].border = BOX
        ws.merge_cells(f"C{r}:D{r}")
        put(ws, f"E{r}", f"=COUNTIFS({base})")
        put(ws, f"F{r}", f'=COUNTIFS({base},{D["E"]},"Complete")')
        put(ws, f"G{r}", f'=COUNTIFS({base},{D["E"]},"Complete",{D["H"]},"Yes")')
        put(ws, f"H{r}", f'=COUNTIFS({base},{D["E"]},"In progress")')
        put(ws, f"I{r}", f"=E{r}-F{r}-H{r}")
        put(ws, f"J{r}", f'=COUNTIFS({base},{D["E"]},"<>Complete",{D["G"]},"<"&TODAY())')
        put(ws, f"K{r}", f"=IF(E{r}=0,0,(G{r}+0.5*(H{r}+F{r}-G{r}))/E{r})", fmt="0%")
        put(ws, f"L{r}", "=" + status_of(f"E{r}", f"G{r}", f"K{r}", none="No items"))
    put(ws, "B15", "TOTAL", total=True)
    put(ws, "C15", "All pillars", align="left", total=True)
    put(ws, "D15", None, total=True)
    ws.merge_cells("C15:D15")
    for col in "EFGHIJ":
        put(ws, f"{col}15", f"=SUM({col}6:{col}14)", total=True)
    put(ws, "K15", "=IF(E15=0,0,(G15+0.5*(H15+F15-G15))/E15)", fmt="0%", total=True)
    put(ws, "L15", '=COUNTIF(L6:L14,"Bronze achieved")&" of 9 at Bronze"', total=True)
    status_cf(ws, "L6:L14")
    ws.conditional_formatting.add("J6:J15", CellIsRule(operator="greaterThan", formula=["0"], font=Font(color="FFC2412D", bold=True)))
    ws.conditional_formatting.add("K6:K14", DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color="A8662F"))
    ws["N4"] = "PLANT READINESS"
    ws["N4"].font = F(11, True, MUTED)
    gd["A40"], gd["B40"], gd["C40"], gd["D40"] = "Plant", "='Plant View'!K15", "=1-B40", 1
    gauge(ws, gd, 40, "N5", big=True)
    ws["P15"] = "=K15"
    ws["P15"].font = F(20, True, BROWN)
    ws["P15"].number_format = "0%"
    ws["P15"].alignment = Alignment(horizontal="center")
    ws["N16"] = '=G15&" of "&E15&" approved · "&(F15-G15)&" awaiting approval · "&H15&" in progress"'
    ws["N16"].font = F(10, False, INK)
    ws["B20"] = "Pillar gauges"
    ws["B20"].font = F(14, True, INK)
    for k, (code, _nm) in enumerate(PILLARS):
        r = 6 + k
        row0 = 22 if k < 5 else 33
        col = 2 + (k % 5) * 4
        ws[f"{L(col)}{row0}"] = code
        ws[f"{L(col)}{row0}"].font = F(14, True, INK)
        ws[f"{L(col + 1)}{row0}"] = f"=L{r}"
        ws[f"{L(col + 1)}{row0}"].font = F(9, True, MUTED)
        status_cf(ws, f"{L(col + 1)}{row0}")
        g = 41 + k
        gd[f"A{g}"], gd[f"B{g}"], gd[f"C{g}"], gd[f"D{g}"] = code, f"='Plant View'!K{r}", f"=1-B{g}", 1
        gauge(ws, gd, g, f"{L(col)}{row0 + 1}")
        gauge_labels(ws, col, row0 + 7, f"K{r}", f"E{r}", f"G{r}", f"H{r}")
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_area = "A1:V44"


# ------------------------------------------------------------------- Power Query (M)
def m_query(folder_expr, site_expr):
    """Lines of the query. folder_expr / site_expr are M text literals (or Excel formulas building them)."""
    return [
        "let",
        "    // GPS Scorecard: combine every Plant_Scorecard_*.xlsx file in the plant files folder",
        f"    FolderSetting = {folder_expr},",
        f"    SiteSetting = {site_expr},",
        "    AllFiles = if SiteSetting <> \"\"",
        "        then Table.SelectRows(SharePoint.Files(SiteSetting, [ApiVersion = 15]),",
        "                 each Text.Contains([Folder Path], \"/\" & FolderSetting & \"/\"))",
        "        else Folder.Files(FolderSetting),",
        "    PlantFiles = Table.SelectRows(AllFiles, each Text.StartsWith([Name], \"Plant_Scorecard_\")",
        "                 and Text.Lower([Extension]) = \".xlsx\"),",
        "    ReadFile = (content as binary) as table =>",
        "        let",
        "            Book = Excel.Workbook(content, null, true),",
        "            PlantNo = Book{[Item = \"PlantNumber\", Kind = \"DefinedName\"]}[Data]{0}[Column1],",
        "            Body = Table.Skip(Book{[Item = \"TrackerData\", Kind = \"DefinedName\"]}[Data], 1),",
        "            Picked = Table.SelectColumns(Body, {\"Column1\", \"Column2\", \"Column3\", \"Column4\", \"Column5\", \"Column6\", \"Column8\"}),",
        "            Named = Table.RenameColumns(Picked, {{\"Column1\", \"Pillar\"}, {\"Column2\", \"Item #\"}, {\"Column3\", \"Action item\"},",
        "                {\"Column4\", \"Status\"}, {\"Column5\", \"Owner\"}, {\"Column6\", \"Target date\"}, {\"Column8\", \"RM approved\"}})",
        "        in",
        "            Table.AddColumn(Named, \"Plant #\", each PlantNo),",
        "    Read = Table.AddColumn(PlantFiles, \"Items\", each try ReadFile([Content]) otherwise null),",
        "    Ok = Table.SelectRows(Table.SelectColumns(Read, {\"Name\", \"Items\"}), each [Items] <> null),",
        "    Expanded = Table.ExpandTableColumn(Ok, \"Items\",",
        "        {\"Plant #\", \"Pillar\", \"Item #\", \"Action item\", \"Status\", \"Owner\", \"Target date\", \"RM approved\"}),",
        "    Filled = Table.SelectRows(Expanded, each [#\"Plant #\"] <> null and [Action item] <> null",
        "                 and Text.Trim(Text.From([Action item])) <> \"\"),",
        "    Renamed = Table.RenameColumns(Filled, {{\"Name\", \"Source file\"}}),",
        "    Result = Table.ReorderColumns(Renamed, {\"Plant #\", \"Pillar\", \"Item #\", \"Action item\", \"Status\", \"Owner\",",
        "        \"Target date\", \"RM approved\", \"Source file\"})",
        "in",
        "    Result",
    ]


def build_setup(wb):
    ws = wb["Setup"]
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 2
    ws.column_dimensions["B"].width = 30
    ws.column_dimensions["C"].width = 110
    ws["B1"] = "Setup – connect the plant files (one time, about 10 minutes)"
    ws["B1"].font = F(18, True, INK)
    rows = [("Plant files folder", None, "Synced folder path (e.g. C:\\Users\\you\\Company\\GPS Scorecard - Plant Scorecards) – or, with a SharePoint site below, just the folder name (e.g. Plant Scorecards)"),
            ("SharePoint site (optional)", None, "e.g. https://yourcompany.sharepoint.com/sites/GPSScorecard – leave blank when you use a synced folder path"),
            ("Company name", COMPANY, "Shown in the titles")]
    for k, (label, val, hint) in enumerate(rows):
        r = 4 + k
        put(ws, f"B{r}", label, bold=True, align="left")
        c = put(ws, f"C{r}", val, align="left")
        c.fill = fill(INPUT)
        ws[f"C{r}"].border = SEL_BORDER
        ws[f"D{r}"] = hint
        ws[f"D{r}"].font = F(9, False, MUTED)
    steps = [
        "STEP 1 – Folder on SharePoint / Teams: create a folder 'GPS Scorecard' with a sub-folder 'Plant Scorecards'. Put every "
        "Plant_Scorecard_<plant#>_<city>.xlsx file in 'Plant Scorecards'. Put this roll-up file in 'GPS Scorecard'. Keep TEMPLATE_Plant_Scorecard.xlsx outside 'Plant Scorecards'.",
        "STEP 2 – Who can do what (site owner or IT, with SharePoint 'Share' / 'Manage access'): each plant file → Edit for its CI Manager and its "
        "Regional Manager. Global CI Director → Edit on everything. Regional Managers → View on this roll-up file. Everyone signs in with their normal company account – no extra passwords.",
        "STEP 3 – Tell Excel where the plant files are (cells C4:C5 above). Easiest: open 'Plant Scorecards' in SharePoint, click Sync, then in File Explorer "
        "right-click the folder › Copy as path, and paste it into C4 (without quotes). Or: paste the SharePoint site address into C5 and the folder name into C4.",
        "STEP 4 – In this file: Data › Get Data › From Other Sources › Blank Query. In the Power Query window: Home › Advanced Editor, delete everything, "
        "then copy the yellow query cells below (select C20 down to the last line, Ctrl+C) and paste (Ctrl+V). Click Done. Name the query GPSData (right panel).",
        "STEP 5 – Home › Close & Load To… › Table › Existing worksheet: =Data!$A$1 › OK. If Excel asks you to sign in to SharePoint choose 'Organizational account'. "
        "If it asks about privacy levels choose 'Organizational' for both. The dashboards fill in.",
        "STEP 6 – Keep it current: Data › Refresh All any time. To refresh automatically: Data › Queries & Connections › right-click GPSData › Properties › "
        "tick 'Refresh data when opening the file' (and 'Refresh every 60 minutes').",
        "Changed the folder later? Update C4 / C5, then Data › Queries & Connections › GPSData › Edit › Advanced Editor and paste the query again.",
    ]
    for k, s in enumerate(steps):
        c = ws[f"B{9 + k}"]
        c.value = s
        c.font = F(10, k < 6, INK)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        ws.merge_cells(f"B{9 + k}:D{9 + k}")
        ws.row_dimensions[9 + k].height = 32
    ws["B19"] = "Power Query (copy C20 to the end, paste in the Advanced Editor)"
    ws["B19"].font = F(11, True, BROWN)
    folder = '"    FolderSetting = """&SUBSTITUTE($C$4,"""","")&""","'
    site = '"    SiteSetting = """&SUBSTITUTE($C$5,"""","")&""","'
    lines = m_query("@@F", "@@S")
    for k, line in enumerate(lines):
        c = ws[f"C{20 + k}"]
        if "@@F" in line:
            c.value = "=" + folder
        elif "@@S" in line:
            c.value = "=" + site
        else:
            c.value = line
        c.font = Font(name="Consolas", size=10)
        c.fill = fill(INPUT)
    return 20 + len(lines) - 1


def build_data(wb):
    ws = wb["Data"]
    ws["L1"] = "Power Query loads the combined plant data here (cell A1, columns A–I). Do not type in columns A–I. See the Setup tab."
    ws["L1"].font = F(10, True, MUTED)
    ws["L2"] = "Columns: Plant # · Pillar · Item # · Action item · Status · Owner · Target date · RM approved · Source file"
    ws["L2"].font = F(9, False, MUTED)


def build_rollup(dst, plants):
    wb = Workbook()
    wb.remove(wb.active)
    for name, tab in (("Global Scorecard", "A8662F"), ("Region Scorecard", "A8662F"), ("Plant View", "A8662F"), ("Plants", "6B635B"),
                      ("Regions", "6B635B"), ("Data", "BBBBBB"), ("Setup", "2F8A4F"), ("Gauge Data", "BBBBBB")):
        wb.create_sheet(name).sheet_properties.tabColor = tab
    gd = wb["Gauge Data"]
    gd["A1"] = "Helper data for the gauges – do not edit."
    gd["A2"], gd["B2"], gd["C2"], gd["D2"] = "Gauge", "Score", "Remaining", "Hidden half"
    build_regions(wb)
    build_plants(wb, plants)
    build_global(wb, gd)
    build_region(wb, gd)
    build_plant_view(wb, gd, plants[0][0] if plants else None)
    last = build_setup(wb)
    build_data(wb)
    for r in range(3, 50):
        gd[f"B{r}"].number_format = gd[f"C{r}"].number_format = "0%"
    gd.sheet_state = "hidden"
    wb.properties.title = "GPS Region & Global Scorecard"
    wb.active = 0
    wb.calculation.fullCalcOnLoad = True
    wb.save(dst)
    fix_charts(dst)
    return last


def main(src, out):
    os.makedirs(os.path.join(out, "Plant Scorecards"), exist_ok=True)
    region = REGIONS[0][1]
    plants = []
    for _sid, num, name, _country, mgr, *_ in NA_SITES:
        n = int(num) if str(num).isdigit() else num
        plants.append((n, name, region, mgr, None, None, "Yes"))
        plant_file(src, os.path.join(out, "Plant Scorecards", f"Plant_Scorecard_{num}_{slug(name)}.xlsx"),
                   {"number": n, "location": name, "region": region, "manager": mgr})
    plant_file(src, os.path.join(out, "TEMPLATE_Plant_Scorecard.xlsx"), {})
    build_rollup(os.path.join(out, "GPS_Region_Global_Scorecard.xlsx"), plants)
    with open(os.path.join(out, "GPS_PowerQuery.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(m_query('"PASTE THE SYNCED FOLDER PATH (or the folder name when using a SharePoint site)"',
                                  '"" /* or "https://yourcompany.sharepoint.com/sites/YourSite" */')) + "\n")
    print(f"wrote {out}: {len(plants)} plant files + template + roll-up + query")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
