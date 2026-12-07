"""GPS Scorecard — three separate Excel files, one per login (built like the app, no links between files).

    python3 -I build_excel_three.py <GPS_Bronze_Level_Tracker.xlsx> <out_dir>

  CI Manager/CI_Manager_Scorecard_<plant#>_<city>.xlsx   My plant · Action items · Plant info · Report to Regional
  CI Manager/TEMPLATE_CI_Manager_Scorecard.xlsx          blank copy for a new plant
  Regional Manager/Regional_Manager_Scorecard.xlsx       My region · Plant scorecard · Approvals · Sites · My regions ·
                                                         Users & logins · Settings · Present · Report to Global
  Global CI Director/Global_CI_Director_Scorecard.xlsx   Global overview · Continents · Region · Plant scorecard · Sites ·
                                                         Continents & regions · Users & logins · Settings · Present (CEO view)

The files are independent. One summary row per plant (Plant #, location, items, approved, awaiting approval, in progress,
overdue, 9 pillar scores, updated) is the same everywhere: the CI Manager sends it (copy or e-mail), the Regional Manager
pastes it on Sites; the Regional file lists the same rows (+ region) for the Director to paste on the Global Sites page.
Rules = the app: complete counts only after Regional Manager approval; score = (approved + 0.5 × (awaiting + in progress)) ÷ items.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import build_excel_app as A  # noqa: E402  (style library + CI Manager file)
from build_excel_app import (BG, BLUE, BLUE_S, BOX, BRAND, GREEN, GraphicalProperties, LineProperties, Reference, Series, INK, INPUT, LASTCOL, MUTED, NAVY, NAVY2, PILLARS, RED, SIDE_TXT,  # noqa: E402
                             UNDER, WHITE, DataValidation, DefinedName, F, Gauges, L, card, gauge_card, kpi, merge, pct_cf, pill_cf,
                             put, section, selector, status, table_head, table_row, title, Workbook)
from seed_config import NA_SITES  # noqa: E402  (git-ignored)

NS, NL, NU = 60, 10, 10
S0, S1 = 6, 6 + NS - 1
CODES = [p for p, _ in PILLARS]
SUM_COLS = list("CDEFGHIJKLMNOPQRS")          # pasted summary: C plant# … S updated
SX = lambda col: f"Sites!${col}${S0}:${col}${S1}"


def score_f(r):
    return f'IF(OR($C{r}="",N($E{r})=0),0,(N($F{r})+0.5*(N($G{r})+N($H{r})))/$E{r})'


# ------------------------------------------------------------------ shared sheets
def sites_sheet(wb, nav, kind, plants, nr, badge=None, brand=None):
    ws = A.page(wb, "Sites", nav, rows=S1 + 4, who=False, badge=badge, brand=brand)
    src = "the CI Manager's 'Report to Regional' row" if kind == "regional" else "the 'Report to Global' rows of each Regional Scorecard"
    title(ws, "Sites", f"Paste {src} on the plant's row (click Plant # › Paste Special › Values) – or type the numbers. "
                       "Fill Region, CI Manager and email once; the CI Manager login appears in Users & logins.")
    heads = A.SUMMARY_HEAD + ["Region", "CI Manager", "CI Manager email", "Target date", "Active", "Score", "Status"]
    for k, h in enumerate(heads):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    Rg = lambda col: f"'Continents & regions'!${col}$6:${col}${5 + nr}"
    for k in range(NS):
        r = S0 + k
        p = plants[k] if k < len(plants) else None
        d = (p[5] if p and len(p) > 5 else None) or {}
        vals = ([p[0], p[1]] + list(d.get("summary") or [None] * 15) + [p[2], d.get("ci"), d.get("email"), d.get("target"), "Yes"]
                if p else [None] * 22)
        for c, v in enumerate(vals):
            put(ws, f"{L(3 + c)}{r}", v, fill=INPUT, border=UNDER, b=c == 0, h="left" if c in (1, 17, 18, 19) else "center",
                fmt="0.00" if 7 <= c <= 15 else ("mm/dd/yyyy" if c in (16, 20) else None))
        on = f'$C{r}=""'
        act = f'AND($C{r}<>"",$X{r}<>"No")'
        put(ws, f"Y{r}", f'=IF({on},"",{score_f(r)})', h="center", fmt="0%", border=UNDER, fill=WHITE)
        lvn = f"$AO{r}&\" achieved\""
        put(ws, f"Z{r}", f'=IF({on},"",IF($AP{r}=4,"Platinum achieved",IF(N($E{r})=0,IF($AP{r}>=1,{lvn},"No data"),IF(N($F{r})=N($E{r}),IF($AP{r}>=1,{lvn},"On track"),'
                         f'IF(Y{r}>=0.67,"On track",IF(Y{r}>=0.34,"Progressing","At risk"))))))', h="center", b=True, border=UNDER, fill=WHITE)
        ws[f"AP{r}"] = f'=IF({on},"",IF(COUNT($J{r}:$R{r})=0,0,INT(MIN($J{r}:$R{r})+0.000001)))'
        put(ws, f"AO{r}", f'=IF({on},"",{A.LEVEL_F(f"$AP{r}")})', h="center", b=True, border=UNDER, fill=WHITE)
        look = lambda col: f'IFERROR(INDEX({Rg(col)},MATCH($T{r},{Rg("D")},0))&"","")'
        ws[f"AA{r}"] = f"=IF({on},\"\",{look('C')})"
        ws[f"AB{r}"] = f"=IF({on},\"\",IF($AN{r}<>\"\",$AN{r},{look('E')}))"      # plant's own division, else its region's
        ws[f"AC{r}"] = f"=IF({on},\"\",{look('F')})"
        ws[f"AD{r}"] = f"=N(AD{r - 1})+IF(AND({act},$T{r}=RegionSel),1,0)"
        ws[f"AE{r}"] = f"=N(AE{r - 1})+IF(AND({act},$AA{r}=ContSel),1,0)"
        ws[f"AH{r}"] = f'=IF(AND({act},OR(DivSel="All",$AB{r}=DivSel)),1,0)'
        ws[f"AF{r}"] = f"=IF(AH{r}=1,AP{r}+MIN(Y{r},0.99)+(1000-ROW())/10000000,-1)"      # rank: level, then progress to the next
        ws[f"AG{r}"] = f"=IF(AH{r}=1,AP{r}+MIN(Y{r},0.99)-(1000-ROW())/10000000,99)"
        ws[f"AI{r}"] = f"=N(AI{r - 1})+IF(AND({act},N($G{r})>0),1,0)"
        ws[f"AJ{r}"] = f"=IF({on},\"\",{look('G')})"
        ws[f"AK{r}"] = f"=N(AK{r - 1})+IF({act},1,0)"
        for col, j in (("AL", 3), ("AM", 4)):
            put(ws, f"{col}{r}", p[j] if p and len(p) > j else None, fill=INPUT, border=UNDER, h="center", fmt="0.0000")
        put(ws, f"AN{r}", d.get("division"), fill=INPUT, border=UNDER)
    for col, h in (("AL", "Latitude"), ("AM", "Longitude"), ("AN", "Division"), ("AO", "Level reached")):
        put(ws, f"{col}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
        ws.column_dimensions[col].width = 11
    ws.column_dimensions["AO"].width = 15
    ws.column_dimensions["AN"].width = 24
    ws.column_dimensions["AP"].hidden = True
    dv = DataValidation(type="list", formula1=f"='Continents & regions'!$W$6:$W${5 + NL}", allow_blank=True)
    dv.add(f"AN{S0}:AN{S1}")
    ws.add_data_validation(dv)
    put(ws, "AN4", "DIVISION – pick from the list (blank = the region's division)", sz=8, color=MUTED)
    pill_cf(ws, f"AO{S0}:AO{S1}")
    put(ws, "J4", "PILLARS = level reached + progress to the next (1.45 = Bronze, 45% of Silver · 4.00 = Platinum)", sz=8, color=MUTED)
    put(ws, "AL4", "MAP LOCATION – Google Maps: right-click the plant, click the numbers to copy (latitude, longitude)", sz=8, color=MUTED)
    pill_cf(ws, f"Z{S0}:Z{S1}")
    pct_cf(ws, f"Y{S0}:Y{S1}")
    for rng, f1 in ((f"T{S0}:T{S1}", f"={Rg('D')}"), (f"X{S0}:X{S1}", '"Yes,No"')):
        dv = DataValidation(type="list", formula1=f1, allow_blank=True)
        dv.add(rng)
        ws.add_data_validation(dv)
    widths = [9, 18] + [8] * 5 + [6] * 9 + [11, 14, 18, 24, 11, 7, 8, 15]
    for k, w in enumerate(widths):
        ws.column_dimensions[L(3 + k)].width = w
    for c in range(27, 38):
        ws.column_dimensions[L(c)].hidden = True
    ws.freeze_panes = "E6"


def regions_sheet(wb, nav, kind, regions, nr, badge=None, brand=None):
    name = "Continents & regions"
    ws = A.page(wb, name, nav, rows=40, who=False, badge=badge, brand=brand)
    title(ws, "My regions" if kind == "regional" else "Continents & regions",
          "Your region(s): name, continent and division. Plants are linked to a region on the Sites page." if kind == "regional" else
          "Continent → Region → Plant. Add a region on an empty row with its continent, division and Regional Manager (the login appears in Users & logins).")
    heads = ["Continent", "Region", "Division", "Regional Manager", "RM email", "Area / countries", "Plants", "Items", "Approved",
             "Awaiting approval", "In progress", "Overdue", "Score", "Status"]
    for k, h in enumerate(heads):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    for k in range(nr):
        r = 6 + k
        rec = regions[k] if k < len(regions) else ("",) * 6
        for c, v in enumerate(rec):
            put(ws, f"{L(3 + c)}{r}", v or None, fill=INPUT, border=UNDER, b=c == 1)
        on = f'$D{r}=""'
        crit = f'{SX("T")},$D{r},{SX("C")},"<>",{SX("X")},"<>No"'
        w = dict(h="center", border=UNDER, fill=WHITE)
        put(ws, f"I{r}", f'=IF({on},"",COUNTIFS({crit}))', **w)
        for col, src in zip("JKLMN", "EFGHI"):
            put(ws, f"{col}{r}", f'=IF({on},"",SUMIFS({SX(src)},{crit}))', **w)
        put(ws, f"O{r}", f'=IF({on},"",IF(N(J{r})=0,0,(K{r}+0.5*(L{r}+M{r}))/J{r}))', fmt="0%", **w)
        put(ws, f"P{r}", f'=IF({on},"",IF(I{r}=0,"No plants",{status(f"J{r}", f"K{r}", f"O{r}", "No data")}))', b=True, **w)
        ws[f"R{r}"] = f"=N(R{r - 1})+IF({on},0,1)"
        ws[f"S{r}"] = f"=N(S{r - 1})+IF(AND(NOT({on}),$C{r}=ContSel),1,0)"
    pill_cf(ws, f"P6:P{5 + nr}")
    pct_cf(ws, f"O6:O{5 + nr}")
    for col, head, vals in (("U", "Continents", A.CONTINENTS), ("W", "Divisions", A.DIVISIONS)):
        c = ord(col) - 64
        put(ws, f"{col}5", head.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, v="bottom")
        merge(ws, 5, c, c + 1)
        for k in range(NL):
            put(ws, f"{col}{6 + k}", vals[k] if k < len(vals) else None, fill=INPUT, border=UNDER)
            merge(ws, 6 + k, c, c + 1)
    for rng, f1 in ((f"C6:C{5 + nr}", f"=$U$6:$U${5 + NL}"), (f"E6:E{5 + nr}", f"=$W$6:$W${5 + NL}")):
        dv = DataValidation(type="list", formula1=f1, allow_blank=True)
        dv.add(rng)
        ws.add_data_validation(dv)
    for col, w in zip("CDEFGHIJKLMNOP", (15, 15, 22, 20, 26, 20, 8, 8, 10, 10, 10, 9, 8, 15)):
        ws.column_dimensions[col].width = w
    for col in "QRS":
        ws.column_dimensions[col].hidden = True
    ws.column_dimensions["T"].width = 3


def users_sheet(wb, nav, kind, nr, first_user, badge=None, brand=None):
    ws = A.page(wb, "Users & logins", nav, rows=6 + NU + nr + NS, who=False, badge=badge, brand=brand)
    title(ws, "Users & logins", "Who uses which file. CI Managers come from Sites" + (" and Regional Managers from Continents & regions" if kind == "global" else "") +
          " automatically; add others on the yellow rows. Send the last column to IT (SharePoint / Teams access).")
    heads = ["Name", "Email", "Role", "Job title", "Region(s)", "Plant #", "Active", "Created from", "Their file / access (for IT)"]
    for k, h in enumerate(heads):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    q = "'Continents & regions'!"
    r = 6
    for k in range(NU):
        vals = first_user if k == 0 else [None] * 7
        for j, v in enumerate(vals):
            put(ws, f"{L(3 + j)}{r}", v, fill=INPUT, border=UNDER, b=j == 0)
        put(ws, f"J{r}", f'=IF(C{r}="","","Added here")', fill=WHITE, border=UNDER)
        r += 1
    for k in range(nr):
        s = 6 + k
        key = f"{q}$F${s}"
        vals = [f'=IF({key}="","",{key})', f'=IF({key}="","",{q}$G${s}&"")', f'=IF({key}="","","Regional Manager")', f'=IF({key}="","","Regional Manager")',
                f'=IF({key}="","",{q}$D${s})', '=""', f'=IF({key}="","","Yes")', f'=IF({key}="","","Region "&{q}$D${s})']
        for j, v in enumerate(vals):
            put(ws, f"{L(3 + j)}{r}", v, fill=WHITE, border=UNDER, b=j == 0)
        r += 1
    for k in range(NS):
        s = S0 + k
        key = f"Sites!$U${s}"
        vals = [f'=IF({key}="","",{key})', f'=IF({key}="","",Sites!$V${s}&"")', f'=IF({key}="","","CI Manager")', f'=IF({key}="","","CI Manager")',
                f'=IF({key}="","",Sites!$T${s}&"")', f'=IF({key}="","",Sites!$C${s})', f'=IF({key}="","",IF(Sites!$X${s}="No","No","Yes"))',
                f'=IF({key}="","","Site "&Sites!$C${s})']
        for j, v in enumerate(vals):
            put(ws, f"{L(3 + j)}{r}", v, fill=WHITE, border=UNDER, b=j == 0)
        r += 1
    for rr in range(6, r):
        put(ws, f"K{rr}", f'=IF(C{rr}="","",IF(E{rr}="Global CI Director","Edit: Global_CI_Director_Scorecard.xlsx",IF(E{rr}="Regional Manager",'
                          f'"Edit: Regional_Manager_Scorecard.xlsx ("&G{rr}&")","Edit: CI_Manager_Scorecard_"&H{rr}&"_….xlsx")))', fill=WHITE, border=UNDER, color=MUTED)
    dv = DataValidation(type="list", formula1='"' + ",".join(A.ROLES) + '"', allow_blank=True)
    dv.add(f"E6:E{5 + NU}")
    ws.add_data_validation(dv)
    for col, w in zip("CDEFGHIJK", (22, 28, 18, 18, 18, 8, 7, 16, 52)):
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "D6"


def settings_sheet(wb, nav, extra=(), badge=None, brand=None):
    ws = A.page(wb, "Settings", nav, rows=40, who=False, badge=badge, brand=brand)
    title(ws, "Settings", "Company, corporate location and pillar names.")
    card(ws, 5, 3, 14, 12)
    put(ws, "C5", "  General", sz=12, b=True, fill=WHITE)
    rows = [("Company name", A.COMPANY), ("Corporate location", A.HQ)] + list(extra)
    for k, (label, val) in enumerate(rows):
        put(ws, f"C{6 + k}", "  " + label, sz=9, b=True, color=MUTED, fill=WHITE)
        put(ws, f"D{6 + k}", val, fill=INPUT, border=BOX)
        merge(ws, 6 + k, 4, 9)
    put(ws, "C11", "  Scoring rule", sz=9, b=True, color=MUTED, fill=WHITE)
    put(ws, "D11", "Complete counts only after the Regional Manager approves it.", sz=9, fill=WHITE)
    put(ws, "C12", "  Status", sz=9, b=True, color=MUTED, fill=WHITE)
    put(ws, "D12", "At risk <34% · Progressing 34–66% · On track ≥67% – progress to the plant's next level", sz=9, fill=WHITE)
    put(ws, "C13", "  Levels", sz=9, b=True, color=MUTED, fill=WHITE)
    put(ws, "D13", "Bronze → Silver → Gold → Platinum. Pillar level = all its items for that level approved. Plant level = lowest pillar.", sz=9, fill=WHITE)
    ws.column_dimensions["C"].width = 22
    card(ws, 5, 14, 16, 22)
    put(ws, "N5", "  Pillars", sz=12, b=True, fill=WHITE)
    for k, (code, nm) in enumerate(PILLARS):
        put(ws, f"N{6 + k}", "  " + code, b=True, fill=WHITE)
        put(ws, f"O{6 + k}", nm or None, fill=INPUT, border=BOX)
        merge(ws, 6 + k, 15, 21)


def level_goals_sheet(wb, nav, goals=None, badge=None, brand=None):
    """Company standard: the goal of every pillar at every level (Bronze → Platinum). CI Managers copy them to their Pillar goals page."""
    goals = {**(goals or {}), **A.MAT_GOALS}                  # maturity-assessment goals win per pillar
    ws = A.page(wb, "Level goals", nav, rows=20, who=False, badge=badge, brand=brand)
    title(ws, "🎯  Level goals", "The standard goal (definition of done) for every pillar at every level. Share it with the CI Managers – "
                               "they use the same goals on their Pillar goals page and add the tasks with the matching Level on Action items.")
    card(ws, 5, 3, 14, LASTCOL)
    put(ws, "C5", "PILLAR", sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, v="bottom")
    merge(ws, 5, 3, 4)
    for j, lv in enumerate(A.LEVELS):
        c = 5 + j * 5
        put(ws, f"{L(c)}5", lv.upper(), sz=9, b=True, color=A.LEVEL_COL[lv][1], fill=A.LEVEL_COL[lv][0], border=UNDER, h="center")
        merge(ws, 5, c, c + 4)
    ws.row_dimensions[5].height = 22
    for k, (code, nm) in enumerate(PILLARS):
        r = 6 + k
        put(ws, f"C{r}", f'=" {code}"&IF(INDEX(Settings!$O$6:$O$14,{k + 1})="","",CHAR(10)&" "&INDEX(Settings!$O$6:$O$14,{k + 1}))', b=True, fill=WHITE,
            border=UNDER, wrap=True, sz=9)
        merge(ws, r, 3, 4)
        for j, lv in enumerate(A.LEVELS):
            c = 5 + j * 5
            put(ws, f"{L(c)}{r}", goals.get((code, lv)) or goals.get(lv) or A.DEFAULT_GOALS.get(lv), fill=INPUT, border=BOX, wrap=True, sz=9, v="top")
            merge(ws, r, c, c + 4)
        ws.row_dimensions[r].height = 48
    put(ws, "C16", "Rules: a pillar reaches a level when every task of that level is complete and approved, and the level before it is reached. "
                   "The plant level is the lowest of its 9 pillars.", sz=9, color=MUTED)


def lists_sheet(wb, nr, kind):
    ws = wb.create_sheet("Lists")
    for k in range(nr):
        ws[f"B{k + 2}"] = f"=IFERROR(INDEX('Continents & regions'!$D$6:$D${5 + nr},MATCH({k + 1},'Continents & regions'!$R$6:$R${5 + nr},0)),\"\")"
    for k in range(NS):
        ws[f"C{k + 2}"] = f'=IFERROR(INDEX({SX("C")},MATCH({k + 1},{SX("AK")},0)),"")'
    reg_page = "My region" if kind == "regional" else "Region"
    items = [("RegionSel", f"=IF(AND('{reg_page}'!$C$6<>\"\",COUNTIF(Lists!$B$2:$B${nr + 1},'{reg_page}'!$C$6)>0),'{reg_page}'!$C$6,Lists!$B$2&\"\")"),
             ("PlantSel", f"=IF(AND('Plant scorecard'!$C$6<>\"\",COUNTIF(Lists!$C$2:$C${NS + 1},'Plant scorecard'!$C$6)>0),'Plant scorecard'!$C$6,Lists!$C$2)"),
             ("ContSel", ("=IF(Continents!$C$6<>\"\",Continents!$C$6,'Continents & regions'!$U$6&\"\")" if kind == "global" else
                          "='Continents & regions'!$C$6&\"\"")),
             ("DivSel", ("=IF(OR('Global overview'!$C$6=\"\",'Global overview'!$C$6=\"All divisions\"),\"All\",'Global overview'!$C$6&\"\")"
                         if kind == "global" else '="All"'))]
    for k, (name, f_) in enumerate(items):
        ws[f"E{k + 2}"], ws[f"F{k + 2}"] = name, f_
        wb.defined_names[name] = DefinedName(name, attr_text=f"Lists!$F${k + 2}")
    ws["J2"] = "All divisions"
    for k in range(NL):
        ws[f"J{k + 3}"] = f"=IF('Continents & regions'!$W${6 + k}=\"\",\"\",'Continents & regions'!$W${6 + k})"
    ws.sheet_state = "hidden"


def levels_card(ws, r, c, r2):
    """Card: number of plants at each level (counts in Z11..Z15 of the page)."""
    card(ws, r, c, r2, LASTCOL)
    put(ws, f"{L(c)}{r}", "  LEVEL REACHED", sz=8, b=True, color=MUTED, fill=WHITE, v="bottom")
    for j, lv in enumerate([A.LEVEL0] + A.LEVELS):
        rr = r + 1 + j * 2 - (1 if j else 0) * 0
        put(ws, f"{L(c)}{rr}", "  " + lv, sz=9, b=True, fill=WHITE, color=MUTED if j == 0 else A.LEVEL_COL[lv][1])
        put(ws, f"{L(c + 3)}{rr}", f"=Z{11 + j}", sz=12, b=True, fill=WHITE, h="right")


# ------------------------------------------------------------------ dashboard pages
def region_page(wb, G, nav, name, nr, badge=None, brand=None):
    ws = A.page(wb, name, nav, rows=110, who=False, badge=badge, brand=brand)
    Rg = lambda col: f"IFERROR(INDEX('Continents & regions'!${col}$6:${col}${5 + nr},MATCH(RegionSel,'Continents & regions'!$D$6:$D${5 + nr},0))&\"\",\"\")"
    title(ws, '="🗺️  "&IF(RegionSel="","Add your region on My regions",RegionSel)',
          f'={Rg("C")}&"  ·  Division: "&{Rg("E")}&"  ·  Regional Manager: "&{Rg("F")}&"  ·  "&TEXT(TODAY(),"mmmm d, yyyy")')
    selector(ws, 5, 3, "REGION", f"=Lists!$B$2:$B${nr + 1}", '="Showing: "&RegionSel', "Pick a region.", cols=3)
    crit = f'{SX("T")},RegionSel,{SX("C")},"<>",{SX("X")},"<>No"'
    sm = lambda c: f"SUMIFS({SX(c)},{crit})"
    for k, f_ in enumerate((f"=COUNTIFS({crit})", f"={sm('E')}", f"={sm('F')}", f"={sm('G')}", f"={sm('H')}", f"={sm('I')}",
                            "=IF(Z2=0,0,(Z3+0.5*(Z4+Z5))/Z2)", f'=IF(Z1=0,"No plants",{status("Z2", "Z3", "Z7", "No data")})',
                            f'=COUNTIFS({crit},{SX("AP")},">=1")')):
        ws[f"Z{k + 1}"] = f_
    for j in range(5):
        ws[f"Z{11 + j}"] = f'=COUNTIFS({crit},{SX("AP")},{j})'
    ws.column_dimensions["Z"].hidden = True
    S = f"'{name}'!"
    levels_card(ws, 8, 21, 17)
    gauge_card(G, ws, 8, 3, 6, 15, f"{S}$Z$7", f"{S}$Z$8", "Region readiness", '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    put(ws, "C20", "=Z8", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    for k, (lab, val, sub, col) in enumerate((("Sites", "=Z1", '=Z9&" at Bronze or above"', INK), ("Awaiting approval", "=Z4", "completed, not yet approved", "9A6700"),
                                              ("In progress", "=Z5", None, INK), ("Overdue", "=Z6", "past target date", RED))):
        kpi(ws, 8 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, sub, cols=5, color=col)
    section(ws, 24, "Plants", "one gauge per plant")
    for k in range(15):
        c = 3 + (k % 5) * 4
        r = 25 + (k // 5) * 14
        rr = 20 + k
        idx = f"MATCH({k + 1},{SX('AD')},0)"
        for j, col in enumerate(["C", "D", "Y", "Z", "E", "F", "AO"]):
            ws[f"{L(27 + j)}{rr}"] = f'=IFERROR(INDEX({SX(col)},{idx}),"")'
        gauge_card(G, ws, r, c, 4, 13, f"{S}$AC${rr}", f"{S}$AD${rr}", f'=IF(AA{rr}="","",AA{rr}&" · "&AB{rr})',
                   f'=IF(AA{rr}="","",AD{rr}&" · "&N(AF{rr})&"/"&N(AE{rr}))', blank_f=f'{S}$AA${rr}=""', pill=f"=AG{rr}")
    for c in range(27, 34):
        ws.column_dimensions[L(c)].hidden = True
    top = 68
    section(ws, top, "By plant")
    card(ws, top + 1, 3, top + 17, LASTCOL)
    table_head(ws, top + 1, 3, [("Plant", 1), ("Location", 3), ("CI Manager", 3), ("Items", 1), ("Approved", 2), ("Awaiting approval", 2),
                                ("In progress", 2), ("Overdue", 2), ("Score", 2), ("Level", 2), ("Status", 2)])
    for k in range(15):
        r = top + 2 + k
        idx = f"MATCH({k + 1},{SX('AD')},0)"
        g = lambda c: f'=IFERROR(INDEX({SX(c)},{idx}),"")'
        table_row(ws, r, 3, [(g("C"), 1, "b"), (g("D"), 3, "txt"), (g("U"), 3, "txt"), (g("E"), 1, "num"), (g("F"), 2, "num"), (g("G"), 2, "num"),
                             (g("H"), 2, "num"), (g("I"), 2, "num"), (g("Y"), 2, "pct"), (g("AO"), 2, "pill"), (g("Z"), 2, "pill")])
    pill_cf(ws, f"U{top + 2}:W{top + 16}")
    pct_cf(ws, f"S{top + 2}:S{top + 16}")
    r = top + 17
    table_row(ws, r, 3, [("REGION", 1, "b"), ('=Z1&" sites"', 6, "txt"), ("=Z2", 1, "num"), ("=Z3", 2, "num"), ("=Z4", 2, "num"), ("=Z5", 2, "num"),
                         ("=Z6", 2, "num"), ("=Z7", 2, "pct"), ('=Z9&" Bronze+"', 2, "txt"), ("=Z8", 2, "pill")], fill=BG)
    pill_cf(ws, f"W{r}")


def plant_page(wb, G, nav, nr, badge=None, brand=None):
    ws = A.page(wb, "Plant scorecard", nav, rows=60, who=False, badge=badge, brand=brand)
    look = lambda col: f'IFERROR(INDEX({SX(col)},MATCH(PlantSel,{SX("C")},0))&"","")'
    num = lambda col: f'IFERROR(N(INDEX({SX(col)},MATCH(PlantSel,{SX("C")},0))),0)'
    title(ws, '="🏭  "&IF(PlantSel="","Add plants on Sites",PlantSel&" · "&' + look("D") + ")",
          f'={look("T")}&"  ·  Division: "&{look("AB")}&"  ·  data updated "&IFERROR(TEXT(INDEX({SX("S")},MATCH(PlantSel,{SX("C")},0)),"mmm d, yyyy"),"–")')
    selector(ws, 5, 3, "PLANT", f"=Lists!$C$2:$C${NS + 1}", '="Showing: "&PlantSel', "Pick a plant.", cols=3)
    for k, col in enumerate("EFGHI"):
        ws[f"Z{k + 1}"] = f"={num(col)}"
    ws["Z6"] = "=IF(Z1=0,0,(Z2+0.5*(Z3+Z4))/Z1)"
    ws["Z7"] = f'=IF(PlantSel="","No data",{status("Z1", "Z2", "Z6", "No data")})'
    ws["Z8"] = f'=IFERROR(IF(INDEX({SX("W")},MATCH(PlantSel,{SX("C")},0))="","",INDEX({SX("W")},MATCH(PlantSel,{SX("C")},0))-TODAY()),"")'
    ws["Z7"] = f'=IF(PlantSel="","No data",{look("Z")})'
    ws["Z9"] = f"=IFERROR(N(INDEX({SX('AP')},MATCH(PlantSel,{SX('C')},0))),0)"
    ws["Z10"] = '=CHOOSE(MIN(Z9+1,4),"Bronze","Silver","Gold","Platinum")'
    ws["Z11"] = "=" + A.LEVEL_F("Z9")
    for k, code in enumerate(CODES):
        r = 20 + k
        v = f"AD{r}"
        ws[f"Z{r}"] = code
        ws[f"AD{r}"] = f"={num(L(10 + k))}"                                  # pasted value: level + progress to the next
        ws[f"AC{r}"] = f"=INT(MIN({v},4)+0.000001)"
        ws[f"AA{r}"] = f"=IF(AC{r}>=4,1,{v}-AC{r})"
        ws[f"AB{r}"] = f'=IF(Z1+COUNT({v})=0,"No data",IF(AC{r}>=4,"Platinum achieved",IF(AA{r}>=0.67,"On track",IF(AA{r}>=0.34,"Progressing","At risk"))))'
        ws[f"AE{r}"] = "=" + A.LEVEL_F(f"AC{r}")
        ws[f"AF{r}"] = f'=CHOOSE(MIN(AC{r}+1,4),"Bronze","Silver","Gold","Platinum")'
    for c in range(26, 33):
        ws.column_dimensions[L(c)].hidden = True
    S = "'Plant scorecard'!"
    gauge_card(G, ws, 8, 3, 6, 15, f"{S}$Z$6", f"{S}$Z$7", '=IF(Z9>=4,"All levels reached","Progress to "&Z10)', '=Z2&" of "&Z1&" items approved"', size=7.2, pct=26)
    put(ws, "C20", "=Z7", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    put(ws, "C21", '="Level reached: "&Z11', sz=10, b=True, fill=WHITE, h="center", color=BRAND)
    merge(ws, 21, 3, 8)
    tgt = f'IFERROR(INDEX({SX("W")},MATCH(PlantSel,{SX("C")},0)),"")'
    for k, (lab, val, sub, col, fmt) in enumerate((("Awaiting approval", "=Z3", "completed, not yet approved", "9A6700", None),
                                                   ("In progress", "=Z4", None, INK, None), ("Overdue", "=Z5", "past target date", RED, None),
                                                   ("Target date", f'=IF({tgt}="","Not set",{tgt})', '=Z10&IF(Z8="",": set it on Sites",IF(Z8<0,": "&-Z8&" days late",": "&Z8&" days to go"))', INK, "mmm d, yyyy"))):
        kpi(ws, 8 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, sub, cols=5, color=col, fmt=fmt)
    card(ws, 8, 21, 17, LASTCOL)
    put(ws, "U8", "  PLANT TEAM", sz=8, b=True, color=MUTED, fill=WHITE, v="bottom")
    for k, (lab, nm, em) in enumerate((("CI Manager", look("U"), look("V")), ("Regional Manager", look("AC"), look("AJ")))):
        r = 9 + k * 4
        put(ws, f"U{r}", "  " + lab, sz=8, color=MUTED, fill=WHITE)
        put(ws, f"U{r + 1}", f'="  "&{nm}', sz=10, b=True, fill=WHITE)
        put(ws, f"U{r + 2}", f'="  "&{em}', sz=8, color=BLUE, fill=WHITE)
    put(ws, "U16", '="  Level reached: "&Z11', sz=10, b=True, color=BRAND, fill=WHITE)
    section(ws, 24, "Pillars", "level reached (badge) and progress to each pillar's next level · from the plant's last report")
    for k, code in enumerate(CODES):
        c = 3 + (k % 5) * 4
        r = 25 + (k // 5) * 13
        rr = 20 + k
        gauge_card(G, ws, r, c, 4, 12, f"{S}$AA${rr}", f"{S}$AB${rr}",
                   f'=Z{rr}&IF(INDEX(Settings!$O$6:$O$14,{k + 1})="",""," · "&INDEX(Settings!$O$6:$O$14,{k + 1}))',
                   f'=IF(AC{rr}>=4,"all levels done","→ "&AF{rr})', pill=f"=AE{rr}")


def approvals_page(wb, nav, badge, brand):
    ws = A.page(wb, "Approvals", nav, rows=80, who=False, badge=badge, brand=brand)
    title(ws, "Approvals", f'="Plants with completed items waiting for your sign-off · "&SUMIFS({SX("G")},{SX("X")},"<>No")&" items"')
    card(ws, 5, 3, 8, LASTCOL, fill=BLUE_S)
    put(ws, "C5", "  How to approve", sz=10, b=True, fill=BLUE_S)
    put(ws, "C6", "  Open the plant's CI Manager Scorecard (shared with you), go to Action items, check the evidence and set 'Regional Manager approved' = Yes.", sz=9, fill=BLUE_S)
    put(ws, "C7", "  The CI Manager then sends you the new report row – paste it on Sites and the plant moves off this list.", sz=9, fill=BLUE_S)
    card(ws, 10, 3, 10 + NS + 1, LASTCOL)
    table_head(ws, 10, 3, [("Plant", 1), ("Location", 3), ("Region", 2), ("CI Manager", 3), ("Awaiting approval", 2), ("Score", 2), ("Status", 3),
                           ("Report updated", 2), ("", 4)])
    for k in range(NS):
        r = 11 + k
        idx = f"MATCH({k + 1},{SX('AI')},0)"
        g = lambda c: f'=IFERROR(INDEX({SX(c)},{idx})&"","")'
        mail = (f'=IFERROR(IF(INDEX({SX("V")},{idx})="","",HYPERLINK("mailto:"&INDEX({SX("V")},{idx})&"?subject="&_xlfn.ENCODEURL("GPS approvals – plant "&INDEX({SX("C")},{idx})),'
                f'"✉ Email CI Manager")),"")')
        table_row(ws, r, 3, [(g("C"), 1, "b"), (g("D"), 3, "txt"), (g("T"), 2, "txt"), (g("U"), 3, "txt"), (f'=IFERROR(INDEX({SX("G")},{idx}),"")', 2, "num"),
                             (f'=IFERROR(INDEX({SX("Y")},{idx}),"")', 2, "pct"), (g("Z"), 3, "pill"),
                             (f'=IFERROR(IF(INDEX({SX("S")},{idx})="","",INDEX({SX("S")},{idx})),"")', 2, "num"), (mail, 4, "txt")])
        ws[f"S{r}"].number_format = "mm/dd/yyyy"
        ws[f"U{r}"].font = F(10, True, BLUE)
        ws[f"L{r}"].font = F(11, True, "9A6700")
    pill_cf(ws, f"P11:P{10 + NS}")
    pct_cf(ws, f"N11:N{10 + NS}")
    put(ws, f"C{11 + NS}", f'=IF(MAX({SX("AI")})=0,"🎉  Nothing waiting for approval.","")', sz=11, b=True, color=GREEN, fill=WHITE)


def global_overview(wb, G, nav, nr, brand):
    ws = A.page(wb, "Global overview", nav, rows=150, who=False, brand=brand)
    title(ws, "Global overview", '=Settings!$D$6&" · GPS level readiness (Bronze → Silver → Gold → Platinum) · "&TEXT(TODAY(),"mmmm d, yyyy")', '="☀  "&Settings!$D$7')
    selector(ws, 5, 3, "DIVISION", f"=Lists!$J$2:$J${NL + 2}", '="Showing: "&IF(DivSel="All","All divisions",DivSel)', "Show every division or one.", cols=3)
    inc = f'{SX("AH")},1'
    for k, f_ in enumerate((f"=SUMPRODUCT(({SX('AH')}=1)*1)", f"=SUMIFS({SX('E')},{inc})", f"=SUMIFS({SX('F')},{inc})", f"=SUMIFS({SX('G')},{inc})",
                            f"=SUMIFS({SX('H')},{inc})", f"=SUMIFS({SX('I')},{inc})", "=IF(Z2=0,0,(Z3+0.5*(Z4+Z5))/Z2)",
                            f'=IF(Z1=0,"No plants",{status("Z2", "Z3", "Z7", "No data")})', f'=COUNTIFS({inc},{SX("AP")},">=1")',
                            f'=SUMPRODUCT(({SX("AH")}=1)*({SX("E")}>0))')):
        ws[f"Z{k + 1}"] = f_
    for j in range(5):
        ws[f"Z{11 + j}"] = f'=COUNTIFS({inc},{SX("AP")},{j})'
    ws.column_dimensions["Z"].hidden = True
    S = "'Global overview'!"
    gauge_card(G, ws, 8, 3, 6, 15, f"{S}$Z$7", f"{S}$Z$8", "Company readiness", '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    put(ws, "C20", "=Z8", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    tiles = [("Continents", f"=SUMPRODUCT(('Continents & regions'!$U$6:$U${5 + NL}<>\"\")*1)", None, INK),
             ("Regions", f"=COUNTA('Continents & regions'!$D$6:$D${5 + nr})", None, INK), ("Sites", "=Z1", '=Z10&" reporting"', INK),
             ("Bronze or above", "=Z9", '="Silver "&Z13&" · Gold "&Z14&" · Plat. "&Z15', INK), ("Awaiting approval", "=Z4", "completed, not yet approved", "9A6700"),
             ("In progress", "=Z5", None, INK), ("Overdue", "=Z6", "past target date", RED), ("Items approved", "=Z3", '="of "&Z2&" items"', INK)]
    for k, (lab, val, sub, col) in enumerate(tiles):
        kpi(ws, 8 + (k // 4) * 5, 10 + (k % 4) * 4, lab, val, sub, cols=4 if k % 4 < 3 else 3, color=col)
    section(ws, 24, "Continents", "open Continents in the menu for its regions")
    for k in range(5):
        name = f"'Continents & regions'!$U${6 + k}"
        crit = f'{SX("AA")},{name},{SX("AH")},1'
        b = 40 + k * 3
        sm = lambda c: f"SUMIFS({SX(c)},{crit})"
        ws[f"Z{b}"] = f'=IF({name}="","",COUNTIFS({crit}))'
        ws[f"Z{b + 1}"] = f'=IF({name}="","",IFERROR(({sm("F")}+0.5*({sm("G")}+{sm("H")}))/{sm("E")},0))'
        ws[f"Z{b + 2}"] = f'=IF({name}="","",IF(Z{b}=0,"No plants",{status(sm("E"), sm("F"), f"Z{b + 1}", "No data")}))'
        gauge_card(G, ws, 25, 3 + k * 4, 4, 13, f"{S}$Z${b + 1}", f"{S}$Z${b + 2}", f'=IF({name}="","",{name})',
                   f'=IF({name}="","",Z{b}&" sites · "&COUNTIFS(\'Continents & regions\'!$C$6:$C${5 + nr},{name})&" regions")',
                   blank_f=f'{name}=""', pill=f'=IF({name}="","",Z{b + 2})')
    section(ws, 39, "By division")
    card(ws, 40, 3, 41 + NL, LASTCOL)
    table_head(ws, 40, 3, [("Division", 5), ("Sites", 2), ("Items", 2), ("Approved", 2), ("Awaiting", 2), ("In progress", 2), ("Overdue", 2), ("Score", 2), ("Status", 3)])
    for k in range(NL):
        r = 41 + k
        dv_ = f"'Continents & regions'!$W${6 + k}"
        crit = f'{SX("AB")},{dv_},{SX("C")},"<>",{SX("X")},"<>No"'
        on = f'{dv_}=""'
        sm = lambda c: f"SUMIFS({SX(c)},{crit})"
        sc = f'IFERROR(({sm("F")}+0.5*({sm("G")}+{sm("H")}))/{sm("E")},0)'
        table_row(ws, r, 3, [(f'=IF({on},"",{dv_})', 5, "b"), (f'=IF({on},"",COUNTIFS({crit}))', 2, "num"), (f'=IF({on},"",{sm("E")})', 2, "num"),
                             (f'=IF({on},"",{sm("F")})', 2, "num"), (f'=IF({on},"",{sm("G")})', 2, "num"), (f'=IF({on},"",{sm("H")})', 2, "num"),
                             (f'=IF({on},"",{sm("I")})', 2, "num"), (f'=IF({on},"",{sc})', 2, "pct"),
                             (f'=IF({on},"",IF(COUNTIFS({crit})=0,"No plants",{status(sm("E"), sm("F"), sc, "No data")}))', 3, "pill")])
    pill_cf(ws, f"T41:T{40 + NL}")
    pct_cf(ws, f"R41:R{40 + NL}")
    top = 43 + NL
    section(ws, top, "Site ranking", "highest readiness first · follows the division filter")
    card(ws, top + 1, 3, top + 2 + NS, LASTCOL)
    table_head(ws, top + 1, 3, [("#", 1), ("Plant", 1), ("Location", 3), ("Region", 2), ("Division", 3), ("Items", 1), ("Approved", 1), ("Awaiting", 1),
                                ("Overdue", 1), ("Score", 1), ("Progress", 2), ("Level", 2), ("Status", 3)])
    for k in range(NS):
        r = top + 2 + k
        m = f"MATCH(LARGE({SX('AF')},{k + 1}),{SX('AF')},0)"
        ok = f"LARGE({SX('AF')},{k + 1})<0"
        g = lambda c: f'=IFERROR(IF({ok},"",INDEX({SX(c)},{m})),"")'
        table_row(ws, r, 3, [(f'=IFERROR(IF({ok},"",{k + 1}),"")', 1, "num"), (g("C"), 1, "b"), (g("D"), 3, "txt"), (g("T"), 2, "txt"), (g("AB"), 3, "txt"),
                             (g("E"), 1, "num"), (g("F"), 1, "num"), (g("G"), 1, "num"), (g("I"), 1, "num"), (g("Y"), 1, "pct"), (g("Y"), 2, "pct"),
                             (g("AO"), 2, "pill"), (g("Z"), 3, "pill")])
        ws[f"R{r}"].font = F(1, False, WHITE)
    pill_cf(ws, f"T{top + 2}:X{top + 1 + NS}")
    pct_cf(ws, f"Q{top + 2}:Q{top + 1 + NS}")
    A.bar_cf(ws, f"R{top + 2}:R{top + 1 + NS}")


def continents_page(wb, G, nav, nr, brand):
    ws = A.page(wb, "Continents", nav, rows=110, who=False, brand=brand)
    title(ws, '="🌎  "&ContSel', "Regions in this continent and their plants")
    selector(ws, 5, 3, "CONTINENT", f"='Continents & regions'!$U$6:$U${5 + NL}", '="Showing: "&ContSel', "Pick a continent.", cols=3)
    crit = f'{SX("AA")},ContSel,{SX("C")},"<>",{SX("X")},"<>No"'
    sm = lambda c: f"SUMIFS({SX(c)},{crit})"
    for k, f_ in enumerate((f"=COUNTIFS({crit})", f"={sm('E')}", f"={sm('F')}", f"={sm('G')}", f"={sm('H')}", f"={sm('I')}",
                            "=IF(Z2=0,0,(Z3+0.5*(Z4+Z5))/Z2)", f'=IF(Z1=0,"No plants",{status("Z2", "Z3", "Z7", "No data")})')):
        ws[f"Z{k + 1}"] = f_
    ws.column_dimensions["Z"].hidden = True
    gauge_card(G, ws, 8, 3, 6, 15, "Continents!$Z$7", "Continents!$Z$8", '=ContSel&" readiness"', '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    for k, (lab, val, col) in enumerate((("Regions", f"=COUNTIFS('Continents & regions'!$C$6:$C${5 + nr},ContSel)", INK), ("Sites", "=Z1", INK),
                                         ("Awaiting approval", "=Z4", "9A6700"), ("Overdue", "=Z6", RED))):
        kpi(ws, 8 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, None, cols=5, color=col)
    section(ws, 24, "Regions in this continent")
    Rg = lambda col: f"'Continents & regions'!${col}$6:${col}${5 + nr}"
    for k in range(10):
        rr = 20 + k
        idx = f"MATCH({k + 1},{Rg('S')},0)"
        ws[f"Z{rr}"] = f'=IFERROR(INDEX({Rg("D")},{idx}),"")'
        ws[f"AA{rr}"] = f'=IFERROR(INDEX({Rg("O")},{idx}),"")'
        ws[f"AB{rr}"] = f'=IFERROR(INDEX({Rg("P")},{idx}),"")'
        gauge_card(G, ws, 25 + (k // 5) * 14, 3 + (k % 5) * 4, 4, 13, f"Continents!$AA${rr}", f"Continents!$AB${rr}", f"=Z{rr}",
                   f'=IF(Z{rr}="","",IFERROR(INDEX({Rg("I")},{idx}),0)&" sites · "&IFERROR(INDEX({Rg("E")},{idx}),""))',
                   blank_f=f'Continents!$Z${rr}=""', pill=f"=AB{rr}")
    for col in ("AA", "AB"):
        ws.column_dimensions[col].hidden = True
    top = 54
    section(ws, top, "Plants in this continent")
    card(ws, top + 1, 3, top + 42, LASTCOL)
    table_head(ws, top + 1, 3, [("Plant", 1), ("Location", 3), ("Region", 3), ("Division", 3), ("Items", 1), ("Approved", 2), ("Awaiting", 2), ("Overdue", 2),
                                ("Score", 2), ("Status", 3)])
    for k in range(40):
        r = top + 2 + k
        idx = f"MATCH({k + 1},{SX('AE')},0)"
        g = lambda c: f'=IFERROR(INDEX({SX(c)},{idx}),"")'
        table_row(ws, r, 3, [(g("C"), 1, "b"), (g("D"), 3, "txt"), (g("T"), 3, "txt"), (g("AB"), 3, "txt"), (g("E"), 1, "num"), (g("F"), 2, "num"),
                             (g("G"), 2, "num"), (g("I"), 2, "num"), (g("Y"), 2, "pct"), (g("Z"), 3, "pill")])
    pill_cf(ws, f"V{top + 2}:V{top + 41}")
    pct_cf(ws, f"T{top + 2}:T{top + 41}")


def present_page(wb, G, nav, kind, brand, badge=None):
    ws = A.page(wb, "Present", nav, rows=40, who=False, dark=True, badge=badge, brand=brand)
    src = "'Global overview'" if kind == "global" else "'My region'"
    head = '=Settings!$D$6&"  ·  GPS Level Readiness"' if kind == "global" else '=RegionSel&"  ·  GPS Level Readiness"'
    put(ws, "C2", head, sz=24, b=True, color="FFFFFF")
    ws.row_dimensions[2].height = 40
    put(ws, "C3", ('="CEO view · "' if kind == "global" else '="Region review · "') + '&TEXT(TODAY(),"mmmm d, yyyy")&" · Ctrl+P prints one page"', sz=11, color=SIDE_TXT)
    G.add(ws, 5, 4, f"{src}!$Z$7", f"{src}!$Z$8", size=9.5, pct_sz=40, label="Company readiness" if kind == "global" else "Region readiness",
          meta=f"={src}!$Z$3&\" of \"&{src}!$Z$2&\" items approved · \"&{src}!$Z$9&\" sites at Bronze or above\"", dark=True)
    for k, (lab, z) in enumerate((("SITES", "Z1"), ("AWAITING APPROVAL", "Z4"), ("OVERDUE", "Z6"))):
        put(ws, f"{L(11 + k * 4)}6", lab, sz=9, b=True, color=SIDE_TXT)
        put(ws, f"{L(11 + k * 4)}7", f"={src}!${z[0]}${z[1:]}", sz=30, b=True, color="FFFFFF")
    ws.row_dimensions[7].height = 44
    put(ws, "D22", "LEVELS", sz=9, b=True, color=SIDE_TXT)
    for j, lv in enumerate([A.LEVEL0] + A.LEVELS):
        c = 6 + j * 4
        put(ws, f"{L(c)}22", lv.upper(), sz=8, b=True, color=SIDE_TXT)
        put(ws, f"{L(c + 2)}22", f"={src}!$Z${11 + j}", sz=16, b=True, color="FFFFFF" if j == 0 else A.LEVEL_COL[lv][0])
    ws.row_dimensions[22].height = 26
    if kind == "global":
        for k in range(5):
            b = 40 + k * 3
            name = f"'Continents & regions'!$U${6 + k}"
            G.add(ws, 10, 10 + k * 3, f"'Global overview'!$Z${b + 1}", f"'Global overview'!$Z${b + 2}", blank_f=f'{name}=""', size=5.4, pct_sz=14,
                  label=f'=IF({name}="","",{name})', dark=True)
    key_hi, key_lo = ("AF", "AG") if kind == "global" else ("AF", "AG")
    for t, (lab, fn, key) in enumerate((("Leading sites", "LARGE", key_hi), ("Needs attention", "SMALL", key_lo))):
        c0 = 4 + t * 10
        put(ws, f"{L(c0)}24", lab, sz=14, b=True, color="FFFFFF")
        for k in range(5):
            r = 25 + k
            extra = f',{SX("T")},RegionSel' if kind == "regional" else ""
            bad = f"{fn}({SX(key)},{k + 1})" + ("<0" if fn == "LARGE" else ">=99")
            idx = f"MATCH({fn}({SX(key)},{k + 1}),{SX(key)},0)"
            put(ws, f"{L(c0)}{r}", f'=IFERROR(IF({bad},"",INDEX({SX("C")},{idx})&"  "&INDEX({SX("D")},{idx})),"")', sz=11, color="FFFFFF", fill=NAVY2)
            merge(ws, r, c0, c0 + 5)
            put(ws, f"{L(c0 + 6)}{r}", f'=IFERROR(IF({bad},"",INDEX({SX("Y")},{idx})),"")', sz=12, b=True, color="FFFFFF", fill=NAVY2, fmt="0%", h="right")
            put(ws, f"{L(c0 + 7)}{r}", f'=IFERROR(IF({bad},"",INDEX({SX("AO")},{idx})),"")', sz=9, b=True, fill=NAVY2, h="center")
            merge(ws, r, c0 + 7, c0 + 8)
            ws.row_dimensions[r].height = 24
        pill_cf(ws, f"{L(c0 + 7)}25:{L(c0 + 7)}29")
        pct_cf(ws, f"{L(c0 + 6)}25:{L(c0 + 6)}29")
    ws.print_area = "C1:X31"


def report_global_page(wb, nav, badge, brand):
    ws = A.page(wb, "Report to Global", nav, rows=S1 + 6, who=False, badge=badge, brand=brand)
    title(ws, "📤  Report to Global", "Send these rows to the Global CI Director. They paste them on the Global Sites page (Paste Special › Values). No links needed.")
    for k, h in enumerate(A.SUMMARY_HEAD + ["Region"]):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    for k in range(NS):
        r = S0 + k
        for j, col in enumerate(SUM_COLS + ["T"]):
            put(ws, f"{L(3 + j)}{r}", f'=IF(Sites!$C{r}="","",IF(Sites!{col}{r}="","",Sites!{col}{r}))', fill=INPUT, border=UNDER, h="center",
                fmt="0.00" if 7 <= j <= 15 else ("mm/dd/yyyy" if j == 16 else None))
        for col, src_ in (("W", "AL"), ("X", "AM"), ("Y", "AB")):
            put(ws, f"{col}{r}", f'=IF(OR(Sites!$C{r}="",Sites!{src_}{r}=""),"",Sites!{src_}{r})', fill=INPUT, border=UNDER, h="center",
                fmt="0.0000" if col != "Y" else None)
    for col, h in (("W", "Latitude"), ("X", "Longitude"), ("Y", "Division")):
        put(ws, f"{col}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    put(ws, "W4", "LOCATION + DIVISION – paste on Global Sites › Latitude (same row)", sz=8, color=MUTED)
    for k, w in enumerate([9, 18] + [8] * 5 + [6] * 9 + [11, 14, 3, 11, 11, 24]):
        ws.column_dimensions[L(3 + k)].width = w
    ws.freeze_panes = "D6"


# ------------------------------------------------------------------ map (like the app's world map)
STATUSES = (("At risk", RED), ("Progressing", A.AMBER), ("On track", GREEN), ("Level achieved", A.GOLD), ("No data", "98A2B3"))
ASPECT = 360 / 142                     # chart width : height = longitude span : latitude span (same projection as the app)
MAP_W = 30.0


def map_data(wb, kind):
    """Hidden 'Map Data': land dots + plants, re-scaled to the current view (World or Fit to plants)."""
    from map_land import LAND
    ws = wb.create_sheet("Map Data")
    ws["A1"], ws["B1"], ws["C1"], ws["D1"] = "lon", "lat", "x", "y"
    n = len(LAND)
    for k, (lo, la) in enumerate(LAND):
        r = k + 2
        ws[f"A{r}"], ws[f"B{r}"] = lo, la
        ws[f"C{r}"] = f"=IF(AND(A{r}>=$G$20,A{r}<=$G$20+$G$21,B{r}>=$G$22,B{r}<=$G$22+$G$23),(A{r}-$G$20)/$G$21,NA())"
        ws[f"D{r}"] = f"=IF(ISNUMBER(C{r}),(B{r}-$G$22)/$G$23,NA())"
    for k in range(NS):
        r, s_ = k + 2, S0 + k
        sx = lambda c: f"Sites!${c}${s_}"
        flt = f'{sx("T")}=RegionSel' if kind == "regional" else f"{sx('AH')}=1"
        ws[f"I{r}"] = f'=IF({sx("C")}="","",{sx("C")}&"")'
        ws[f"J{r}"] = f'=IF({sx("C")}="","",{sx("C")}&"  "&{sx("D")})'
        ws[f"K{r}"] = f"={sx('AM')}"
        ws[f"L{r}"] = f"={sx('AL')}"
        ws[f"M{r}"] = f'=IF(RIGHT({sx("Z")},8)="achieved","Level achieved",{sx("Z")})'
        act = f'AND({sx("C")}<>"",{sx("X")}<>"No",{flt})'
        ws[f"N{r}"] = f"=IF(AND({act},ISNUMBER(K{r}),ISNUMBER(L{r})),1,0)"
        ws[f"H{r}"] = f"=IF(AND({act},ISNUMBER(K{r})*ISNUMBER(L{r})=0),1,0)"   # shown plant without a location yet
        ws[f"O{r}"] = f"=IF(AND(N{r}=1,K{r}>=$G$20,K{r}<=$G$20+$G$21,L{r}>=$G$22,L{r}<=$G$22+$G$23),(K{r}-$G$20)/$G$21,NA())"
        ws[f"P{r}"] = f'=IF(N{r}=1,K{r},"")'
        ws[f"Q{r}"] = f'=IF(N{r}=1,L{r},"")'
        for j, (st, _) in enumerate(STATUSES):
            ws[f"{L(18 + j)}{r}"] = f'=IF(AND(ISNUMBER(O{r}),M{r}="{st}"),(L{r}-$G$22)/$G$23,NA())'
        ws[f"W{r}"] = f"=IF(ISNUMBER(O{r}),(L{r}-$G$22)/$G$23,NA())"
    e = NS + 1
    ctl = [("view", '=IF(MapView="World","World","Fit")'), ("plants", f"=SUM(N2:N{e})"),
           ("lon min", f"=IF(G3=0,0,MIN(P2:P{e}))"), ("lon max", f"=IF(G3=0,0,MAX(P2:P{e}))"),
           ("lat min", f"=IF(G3=0,0,MIN(Q2:Q{e}))"), ("lat max", f"=IF(G3=0,0,MAX(Q2:Q{e}))"),
           ("w0", "=MAX(G5-G4,18)*1.8+16"), ("h0", "=MAX(G7-G6,8)*1.8+10"),
           ("w", f"=MIN(360,IF(G8/G9<{ASPECT},G9*{ASPECT},G8))"), ("h", f"=G10/{ASPECT}"),
           ("cx", "=(G4+G5)/2"), ("cy", "=(G6+G7)/2")]
    for k, (lab, f_) in enumerate(ctl):
        ws[f"F{k + 2}"], ws[f"G{k + 2}"] = lab, f_
    world = 'OR(G2="World",G3=0)'
    for r, lab, f_ in ((20, "x0", f"=IF({world},-180,MAX(-180,MIN(180-G10,G12-G10/2)))"), (21, "width", f"=IF({world},360,G10)"),
                       (22, "y0", f"=IF({world},-58,MAX(-58,MIN(84-G11,G13-G11/2)))"), (23, "height", f"=IF({world},142,G11)")):
        ws[f"F{r}"], ws[f"G{r}"] = lab, f_
    ws.sheet_state = "hidden"
    return ws, n


def map_chart(md, n_land, width=MAP_W, layer="plants"):
    from openpyxl.chart import ScatterChart
    from openpyxl.chart.label import DataLabelList
    from openpyxl.chart.layout import Layout, ManualLayout
    from openpyxl.chart.marker import Marker
    from openpyxl.chart.series import SeriesLabel, StrRef
    from openpyxl.chart.text import RichText
    from openpyxl.drawing.text import CharacterProperties, Paragraph, ParagraphProperties

    ch = ScatterChart(scatterStyle="marker")

    def add(xref, yref, color, size, symbol="circle", title=None, label=False, line=None):
        se = Series(yref, xref)
        se.marker = Marker(symbol=symbol, size=size)
        if symbol != "none":
            se.marker.graphicalProperties = GraphicalProperties(solidFill=color)
            se.marker.graphicalProperties.line = LineProperties(solidFill=line, w=12700) if line else LineProperties(noFill=True)
        se.graphicalProperties = GraphicalProperties()
        se.graphicalProperties.line = LineProperties(noFill=True)
        se.smooth = False
        if title:
            se.tx = SeriesLabel(strRef=StrRef(title))
        if label:
            se.dLbls = DataLabelList(showSerName=True, showVal=False, showLegendKey=False, showCatName=False, showPercent=False, dLblPos="r")
            se.dLbls.txPr = RichText(p=[Paragraph(pPr=ParagraphProperties(defRPr=CharacterProperties(sz=800, b=True, solidFill=INK)),
                                                  endParaRPr=CharacterProperties())])
        ch.series.append(se)

    if layer == "land":
        add(Reference(md, min_col=3, min_row=2, max_row=n_land + 1), Reference(md, min_col=4, min_row=2, max_row=n_land + 1), "C9D3E1", 4)
    px = Reference(md, min_col=15, min_row=2, max_row=NS + 1)
    for j, (st, color) in enumerate(STATUSES if layer == "plants" else ()):
        add(px, Reference(md, min_col=18 + j, min_row=2, max_row=NS + 1), color, 11, title=f"'Map Data'!$F${30 + j}", line="FFFFFF")
        md[f"F{30 + j}"] = st
    for k in range(NS if layer == "plants" else 0):      # one invisible series per plant = its label (plant #)
        r = k + 2
        add(Reference(md, min_col=15, min_row=r), Reference(md, min_col=23, min_row=r), INK, 2, symbol="none", title=f"'Map Data'!$I${r}", label=True)
    for ax in (ch.x_axis, ch.y_axis):
        ax.scaling.min, ax.scaling.max = 0, 1
        ax.delete = True
        ax.majorGridlines = None
    ch.legend = None
    ch.plot_area.layout = Layout(manualLayout=ManualLayout(layoutTarget="inner", xMode="edge", yMode="edge", x=0.005, y=0.01, w=0.99, h=0.98))
    bg = dict(solidFill="EEF3F9") if layer == "land" else dict(noFill=True)
    ch.plot_area.graphicalProperties = GraphicalProperties(**bg)
    ch.plot_area.graphicalProperties.line = LineProperties(noFill=True)
    ch.graphical_properties = GraphicalProperties(**bg)
    ch.graphical_properties.line = LineProperties(solidFill="E4E7EC") if layer == "land" else LineProperties(noFill=True)
    ch.width, ch.height = width, width / ASPECT
    return ch


def map_page(wb, md, n_land, nav, kind, badge=None, brand=None):
    ws = A.page(wb, "Map", nav, rows=60, who=False, badge=badge, brand=brand)
    if kind == "regional":
        title(ws, "🌍  Map", '="Plants in "&IF(RegionSel="","your region",RegionSel)&", coloured by readiness · change the region on My region · hover a dot for its status"')
    else:
        title(ws, "🌍  Map", '="Every plant, coloured by readiness · "&IF(DivSel="All","all divisions",DivSel)&" (division filter on Global overview) · hover a dot for its status"')
    selector(ws, 5, 3, "VIEW", '"Fit to plants,World"', '="Showing: "&IF(MapView="World","World","Fit to plants")', "Zoom to the plants or show the whole world.", cols=3)
    ws["C6"] = "Fit to plants"
    wb.defined_names["MapView"] = DefinedName("MapView", attr_text="Map!$C$6")
    ws.add_chart(map_chart(md, n_land, layer="land"), "C8")      # land behind,
    ws.add_chart(map_chart(md, n_land, layer="plants"), "C8")    # plants + labels on top (same size and position)
    c0 = 19
    card(ws, 8, c0, 30, LASTCOL)
    put(ws, f"{L(c0)}8", "  LEGEND", sz=8, b=True, color=MUTED, fill=WHITE, v="bottom")
    for j, (st, color) in enumerate(STATUSES):
        r = 9 + j * 2
        put(ws, f"{L(c0)}{r}", "  ●", sz=16, color=color, fill=WHITE)
        put(ws, f"{L(c0 + 1)}{r}", st, sz=10, b=True, fill=WHITE)
        put(ws, f"{L(c0 + 4)}{r}", f"=COUNTIFS('Map Data'!$N$2:$N${NS + 1},1,'Map Data'!$M$2:$M${NS + 1},\"{st}\")", sz=12, b=True, fill=WHITE, h="right")
    put(ws, f"{L(c0)}20", "  On the map", sz=9, color=MUTED, fill=WHITE)
    put(ws, f"{L(c0 + 4)}20", f"=SUM('Map Data'!$N$2:$N${NS + 1})", sz=12, b=True, fill=WHITE, h="right")
    put(ws, f"{L(c0)}22", "  No location yet", sz=9, color=MUTED, fill=WHITE)
    put(ws, f"{L(c0 + 4)}22", f"=SUM('Map Data'!$H$2:$H${NS + 1})", sz=12, b=True, color=RED, fill=WHITE, h="right")
    put(ws, f"{L(c0)}24", "  Add a plant's latitude and longitude on Sites (columns AL–AM).", sz=8, color=MUTED, fill=WHITE, wrap=True, v="top")
    merge(ws, 24, c0, LASTCOL, 26)
    put(ws, f"{L(c0)}27", "  Google Maps: right-click the plant › click the two numbers to copy them.", sz=8, color=MUTED, fill=WHITE, wrap=True, v="top")
    merge(ws, 27, c0, LASTCOL, 29)


def finish(wb, dst, first):
    gws = wb["Gauge Data"]
    wb.move_sheet("Gauge Data", offset=len(wb.sheetnames) - 1 - wb.index(gws))
    gws.sheet_state = "hidden"
    wb.move_sheet("Lists", offset=len(wb.sheetnames) - 2 - wb.index(wb["Lists"]))
    if "Map Data" in wb.sheetnames:
        wb.move_sheet("Map Data", offset=len(wb.sheetnames) - 3 - wb.index(wb["Map Data"]))
    for w in wb.worksheets:
        w.sheet_view.tabSelected = w.title == first
    wb.active = wb.index(wb[first])
    wb.calculation.fullCalcOnLoad = True
    wb.save(dst)
    A.hide_chart_titles(dst)


# ------------------------------------------------------------------ workbooks
def regional_workbook(dst, plants, region=None, goals=None):
    region = region or A.REGIONS[0]
    nr = 5
    brand = "Regional Manager scorecard"
    badge = f'="✅  Approvals"&IF(MAX({SX("AI")})>0,"   ("&MAX({SX("AI")})&")","")'
    nav = [("My region", "🗺️  My region"), ("Map", "🌍  Map"), ("Plant scorecard", "🏭  Plant scorecard"), ("Approvals", "✅  Approvals"), ("Sites", "📍  Sites"),
           ("Continents & regions", "🧭  My regions"), ("Users & logins", "👥  Users & logins"), ("Settings", "⚙️  Settings"),
           ("Level goals", "🎯  Level goals"), ("Present", "🖥️  Present"), ("Report to Global", "📤  Report to Global")]
    wb = Workbook()
    wb.remove(wb.active)
    G = Gauges(wb.create_sheet("Gauge Data"))
    region_page(wb, G, nav, "My region", nr, badge, brand)
    md, n_land = map_data(wb, "regional")
    map_page(wb, md, n_land, nav, "regional", badge, brand)
    plant_page(wb, G, nav, nr, badge, brand)
    approvals_page(wb, nav, badge, brand)
    sites_sheet(wb, nav, "regional", plants, nr, badge, brand)
    regions_sheet(wb, nav, "regional", [region], nr, badge, brand)
    users_sheet(wb, nav, "regional", nr, [None, None, "Regional Manager", "Regional Manager", region[1], None, "Yes"], badge, brand)
    settings_sheet(wb, nav, badge=badge, brand=brand)
    level_goals_sheet(wb, nav, goals, badge, brand)
    present_page(wb, G, nav, "regional", brand, badge)
    report_global_page(wb, nav, badge, brand)
    lists_sheet(wb, nr, "regional")
    wb.properties.title = "Regional Manager Scorecard"
    finish(wb, dst, "My region")


def global_workbook(dst, plants, regions=None, director=(None, None), goals=None):
    regions = regions or A.REGIONS
    nr = 20
    brand = "Global CI Director scorecard"
    nav = [("Global overview", "🌐  Global overview"), ("Map", "🌍  Map"), ("Continents", "🌎  Continents"), ("Region", "🗺️  Region"), ("Plant scorecard", "🏭  Plant scorecard"),
           ("Sites", "📍  Sites"), ("Continents & regions", "🧭  Continents & regions"), ("Users & logins", "👥  Users & logins"),
           ("Settings", "⚙️  Settings"), ("Level goals", "🎯  Level goals"), ("Present", "🖥️  Present (CEO view)")]
    wb = Workbook()
    wb.remove(wb.active)
    G = Gauges(wb.create_sheet("Gauge Data"))
    global_overview(wb, G, nav, nr, brand)
    md, n_land = map_data(wb, "global")
    map_page(wb, md, n_land, nav, "global", None, brand)
    continents_page(wb, G, nav, nr, brand)
    region_page(wb, G, nav, "Region", nr, None, brand)
    plant_page(wb, G, nav, nr, None, brand)
    sites_sheet(wb, nav, "global", plants, nr, None, brand)
    regions_sheet(wb, nav, "global", regions, nr, None, brand)
    users_sheet(wb, nav, "global", nr, [director[0], director[1], "Global CI Director", "Global CI Director", "All", None, "Yes"], None, brand)
    settings_sheet(wb, nav, brand=brand)
    level_goals_sheet(wb, nav, goals, None, brand)
    present_page(wb, G, nav, "global", brand)
    lists_sheet(wb, nr, "global")
    wb.properties.title = "Global CI Director Scorecard"
    finish(wb, dst, "Global overview")


def main(src, out):
    root = os.path.join(out, "GPS Scorecard")
    ci_dir, rm_dir, gl_dir = (os.path.join(root, d) for d in ("CI Manager", "Regional Manager", "Global CI Director"))
    for d in (ci_dir, rm_dir, gl_dir):
        os.makedirs(d, exist_ok=True)
    region = A.REGIONS[0][1]
    plants = []
    for _sid, num, name, _country, mgr, lat, lon, *_ in NA_SITES:
        n = int(num) if str(num).isdigit() else num
        plants.append((n, name, region, lat, lon))
        A.plant_file(src, os.path.join(ci_dir, f"CI_Manager_Scorecard_{num}_{A.slug(name)}.xlsx"),
                     {"number": n, "location": name, "region": region, "manager": mgr})
    A.plant_file(src, os.path.join(ci_dir, "TEMPLATE_CI_Manager_Scorecard.xlsx"), {})
    regional_workbook(os.path.join(rm_dir, "Regional_Manager_Scorecard.xlsx"), plants)
    global_workbook(os.path.join(gl_dir, "Global_CI_Director_Scorecard.xlsx"), plants)
    print(f"wrote {root}: {len(plants)} CI Manager files + template, Regional, Global")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
