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
from build_excel_app import (BG, BLUE, BLUE_S, BOX, BRAND, GREEN, INK, INPUT, LASTCOL, MUTED, NAVY, NAVY2, PILLARS, RED, SIDE_TXT,  # noqa: E402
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
    heads = A.SUMMARY_HEAD + ["Region", "CI Manager", "CI Manager email", "Bronze target", "Active", "Score", "Status"]
    for k, h in enumerate(heads):
        put(ws, f"{L(3 + k)}5", h.upper(), sz=8, b=True, color=MUTED, fill=WHITE, border=UNDER, wrap=True, v="bottom")
    ws.row_dimensions[5].height = 28
    Rg = lambda col: f"'Continents & regions'!${col}$6:${col}${5 + nr}"
    for k in range(NS):
        r = S0 + k
        p = plants[k] if k < len(plants) else None
        vals = [p[0], p[1]] + [None] * 15 + [p[2], None, None, None, "Yes"] if p else [None] * 22
        for c, v in enumerate(vals):
            put(ws, f"{L(3 + c)}{r}", v, fill=INPUT, border=UNDER, b=c == 0, h="left" if c in (1, 17, 18, 19) else "center",
                fmt="0%" if 7 <= c <= 15 else ("mm/dd/yyyy" if c in (16, 20) else None))
        on = f'$C{r}=""'
        act = f'AND($C{r}<>"",$X{r}<>"No")'
        put(ws, f"Y{r}", f'=IF({on},"",{score_f(r)})', h="center", fmt="0%", border=UNDER, fill=WHITE)
        put(ws, f"Z{r}", f'=IF({on},"",{status(f"N($E{r})", f"N($F{r})", f"Y{r}", "No data")})', h="center", b=True, border=UNDER, fill=WHITE)
        look = lambda col: f'IFERROR(INDEX({Rg(col)},MATCH($T{r},{Rg("D")},0))&"","")'
        ws[f"AA{r}"] = f"=IF({on},\"\",{look('C')})"
        ws[f"AB{r}"] = f"=IF({on},\"\",{look('E')})"
        ws[f"AC{r}"] = f"=IF({on},\"\",{look('F')})"
        ws[f"AD{r}"] = f"=N(AD{r - 1})+IF(AND({act},$T{r}=RegionSel),1,0)"
        ws[f"AE{r}"] = f"=N(AE{r - 1})+IF(AND({act},$AA{r}=ContSel),1,0)"
        ws[f"AH{r}"] = f'=IF(AND({act},OR(DivSel="All",$AB{r}=DivSel)),1,0)'
        ws[f"AF{r}"] = f"=IF(AH{r}=1,Y{r}+(1000-ROW())/10000000,-1)"
        ws[f"AG{r}"] = f"=IF(AH{r}=1,Y{r}-(1000-ROW())/10000000,99)"
        ws[f"AI{r}"] = f"=N(AI{r - 1})+IF(AND({act},N($G{r})>0),1,0)"
        ws[f"AJ{r}"] = f"=IF({on},\"\",{look('G')})"
        ws[f"AK{r}"] = f"=N(AK{r - 1})+IF({act},1,0)"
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
    put(ws, "D12", "At risk <34% · Progressing 34–66% · On track ≥67% · Bronze achieved = every item approved", sz=9, fill=WHITE)
    ws.column_dimensions["C"].width = 22
    card(ws, 5, 14, 16, 22)
    put(ws, "N5", "  Pillars", sz=12, b=True, fill=WHITE)
    for k, (code, nm) in enumerate(PILLARS):
        put(ws, f"N{6 + k}", "  " + code, b=True, fill=WHITE)
        put(ws, f"O{6 + k}", nm or None, fill=INPUT, border=BOX)
        merge(ws, 6 + k, 15, 21)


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
                            f'=COUNTIFS({crit},{SX("Z")},"Bronze achieved")')):
        ws[f"Z{k + 1}"] = f_
    ws.column_dimensions["Z"].hidden = True
    S = f"'{name}'!"
    gauge_card(G, ws, 8, 3, 6, 15, f"{S}$Z$7", f"{S}$Z$8", "Region readiness", '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    put(ws, "C20", "=Z8", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    for k, (lab, val, sub, col) in enumerate((("Sites", "=Z1", '=Z9&" at Bronze"', INK), ("Awaiting approval", "=Z4", "completed, not yet approved", "9A6700"),
                                              ("In progress", "=Z5", None, INK), ("Overdue", "=Z6", "past target date", RED))):
        kpi(ws, 8 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, sub, cols=5, color=col)
    section(ws, 24, "Plants", "one gauge per plant")
    for k in range(15):
        c = 3 + (k % 5) * 4
        r = 25 + (k // 5) * 14
        rr = 20 + k
        idx = f"MATCH({k + 1},{SX('AD')},0)"
        for j, col in enumerate("CDYZEF"):
            ws[f"{L(27 + j)}{rr}"] = f'=IFERROR(INDEX({SX(col)},{idx}),"")'
        gauge_card(G, ws, r, c, 4, 13, f"{S}$AC${rr}", f"{S}$AD${rr}", f'=IF(AA{rr}="","",AA{rr}&" · "&AB{rr})',
                   f'=IF(AA{rr}="","",N(AF{rr})&" of "&N(AE{rr})&" approved")', blank_f=f'{S}$AA${rr}=""', pill=f"=AD{rr}")
    for c in range(27, 33):
        ws.column_dimensions[L(c)].hidden = True
    top = 68
    section(ws, top, "By plant")
    card(ws, top + 1, 3, top + 17, LASTCOL)
    table_head(ws, top + 1, 3, [("Plant", 1), ("Location", 3), ("CI Manager", 3), ("Items", 1), ("Approved", 2), ("Awaiting approval", 2),
                                ("In progress", 2), ("Overdue", 2), ("Score", 2), ("Status", 4)])
    for k in range(15):
        r = top + 2 + k
        idx = f"MATCH({k + 1},{SX('AD')},0)"
        g = lambda c: f'=IFERROR(INDEX({SX(c)},{idx}),"")'
        table_row(ws, r, 3, [(g("C"), 1, "b"), (g("D"), 3, "txt"), (g("U"), 3, "txt"), (g("E"), 1, "num"), (g("F"), 2, "num"), (g("G"), 2, "num"),
                             (g("H"), 2, "num"), (g("I"), 2, "num"), (g("Y"), 2, "pct"), (g("Z"), 4, "pill")])
    pill_cf(ws, f"U{top + 2}:U{top + 16}")
    pct_cf(ws, f"S{top + 2}:S{top + 16}")
    r = top + 17
    table_row(ws, r, 3, [("REGION", 1, "b"), ('=Z1&" sites"', 6, "txt"), ("=Z2", 1, "num"), ("=Z3", 2, "num"), ("=Z4", 2, "num"), ("=Z5", 2, "num"),
                         ("=Z6", 2, "num"), ("=Z7", 2, "pct"), ("=Z8", 4, "pill")], fill=BG)
    pill_cf(ws, f"U{r}")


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
    for k, code in enumerate(CODES):
        r = 20 + k
        ws[f"Z{r}"] = code
        ws[f"AA{r}"] = f"={num(L(10 + k))}"
        ws[f"AB{r}"] = f'=IF(Z1=0,"No data",IF(AA{r}>=1,"Bronze achieved",IF(AA{r}>=0.67,"On track",IF(AA{r}>=0.34,"Progressing","At risk"))))'
    for c in range(26, 29):
        ws.column_dimensions[L(c)].hidden = True
    S = "'Plant scorecard'!"
    gauge_card(G, ws, 8, 3, 6, 15, f"{S}$Z$6", f"{S}$Z$7", "Plant readiness", '=Z2&" of "&Z1&" items approved"', size=7.2, pct=26)
    put(ws, "C20", "=Z7", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    tgt = f'IFERROR(INDEX({SX("W")},MATCH(PlantSel,{SX("C")},0)),"")'
    for k, (lab, val, sub, col, fmt) in enumerate((("Awaiting approval", "=Z3", "completed, not yet approved", "9A6700", None),
                                                   ("In progress", "=Z4", None, INK, None), ("Overdue", "=Z5", "past target date", RED, None),
                                                   ("Bronze target", f'=IF({tgt}="","Not set",{tgt})', '=IF(Z8="","set it on Sites",IF(Z8<0,-Z8&" days late",Z8&" days to go"))', INK, "mmm d, yyyy"))):
        kpi(ws, 8 + (k // 2) * 5, 10 + (k % 2) * 5, lab, val, sub, cols=5, color=col, fmt=fmt)
    card(ws, 8, 21, 17, LASTCOL)
    put(ws, "U8", "  PLANT TEAM", sz=8, b=True, color=MUTED, fill=WHITE, v="bottom")
    for k, (lab, nm, em) in enumerate((("CI Manager", look("U"), look("V")), ("Regional Manager", look("AC"), look("AJ")))):
        r = 9 + k * 4
        put(ws, f"U{r}", "  " + lab, sz=8, color=MUTED, fill=WHITE)
        put(ws, f"U{r + 1}", f'="  "&{nm}', sz=10, b=True, fill=WHITE)
        put(ws, f"U{r + 2}", f'="  "&{em}', sz=8, color=BLUE, fill=WHITE)
    section(ws, 24, "Pillars", "pillar scores from the plant's last report")
    for k, code in enumerate(CODES):
        c = 3 + (k % 5) * 4
        r = 25 + (k // 5) * 13
        rr = 20 + k
        gauge_card(G, ws, r, c, 4, 12, f"{S}$AA${rr}", f"{S}$AB${rr}",
                   f'=Z{rr}&IF(INDEX(Settings!$O$6:$O$14,{k + 1})="",""," · "&INDEX(Settings!$O$6:$O$14,{k + 1}))', None, pill=f"=AB{rr}")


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
    title(ws, "Global overview", '=Settings!$D$6&" · GPS Bronze level readiness · "&TEXT(TODAY(),"mmmm d, yyyy")', '="☀  "&Settings!$D$7')
    selector(ws, 5, 3, "DIVISION", f"=Lists!$J$2:$J${NL + 2}", '="Showing: "&IF(DivSel="All","All divisions",DivSel)', "Show every division or one.", cols=3)
    inc = f'{SX("AH")},1'
    for k, f_ in enumerate((f"=SUMPRODUCT(({SX('AH')}=1)*1)", f"=SUMIFS({SX('E')},{inc})", f"=SUMIFS({SX('F')},{inc})", f"=SUMIFS({SX('G')},{inc})",
                            f"=SUMIFS({SX('H')},{inc})", f"=SUMIFS({SX('I')},{inc})", "=IF(Z2=0,0,(Z3+0.5*(Z4+Z5))/Z2)",
                            f'=IF(Z1=0,"No plants",{status("Z2", "Z3", "Z7", "No data")})', f'=COUNTIFS({inc},{SX("Z")},"Bronze achieved")',
                            f'=SUMPRODUCT(({SX("AH")}=1)*({SX("E")}>0))')):
        ws[f"Z{k + 1}"] = f_
    ws.column_dimensions["Z"].hidden = True
    S = "'Global overview'!"
    gauge_card(G, ws, 8, 3, 6, 15, f"{S}$Z$7", f"{S}$Z$8", "Company readiness", '=Z3&" of "&Z2&" items approved"', size=7.2, pct=26)
    put(ws, "C20", "=Z8", sz=9, b=True, fill=WHITE, h="center")
    merge(ws, 20, 3, 8)
    pill_cf(ws, "C20")
    tiles = [("Continents", f"=SUMPRODUCT(('Continents & regions'!$U$6:$U${5 + NL}<>\"\")*1)", None, INK),
             ("Regions", f"=COUNTA('Continents & regions'!$D$6:$D${5 + nr})", None, INK), ("Sites", "=Z1", '=Z10&" reporting"', INK),
             ("At Bronze", "=Z9", '="of "&Z1&" sites"', INK), ("Awaiting approval", "=Z4", "completed, not yet approved", "9A6700"),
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
                                ("Overdue", 1), ("Score", 1), ("Readiness", 4), ("Status", 3)])
    for k in range(NS):
        r = top + 2 + k
        m = f"MATCH(LARGE({SX('AF')},{k + 1}),{SX('AF')},0)"
        ok = f"LARGE({SX('AF')},{k + 1})<0"
        g = lambda c: f'=IFERROR(IF({ok},"",INDEX({SX(c)},{m})),"")'
        table_row(ws, r, 3, [(f'=IFERROR(IF({ok},"",{k + 1}),"")', 1, "num"), (g("C"), 1, "b"), (g("D"), 3, "txt"), (g("T"), 2, "txt"), (g("AB"), 3, "txt"),
                             (g("E"), 1, "num"), (g("F"), 1, "num"), (g("G"), 1, "num"), (g("I"), 1, "num"), (g("Y"), 1, "pct"), (g("Y"), 4, "pct"),
                             (g("Z"), 3, "pill")])
        ws[f"P{r}"].font = F(1, False, WHITE)
    pill_cf(ws, f"V{top + 2}:V{top + 1 + NS}")
    pct_cf(ws, f"O{top + 2}:O{top + 1 + NS}")
    A.bar_cf(ws, f"P{top + 2}:P{top + 1 + NS}")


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
    head = '=Settings!$D$6&"  ·  GPS Bronze Level Readiness"' if kind == "global" else '=RegionSel&"  ·  GPS Bronze Level Readiness"'
    put(ws, "C2", head, sz=24, b=True, color="FFFFFF")
    ws.row_dimensions[2].height = 40
    put(ws, "C3", ('="CEO view · "' if kind == "global" else '="Region review · "') + '&TEXT(TODAY(),"mmmm d, yyyy")&" · Ctrl+P prints one page"', sz=11, color=SIDE_TXT)
    G.add(ws, 5, 4, f"{src}!$Z$7", f"{src}!$Z$8", size=9.5, pct_sz=40, label="Company readiness" if kind == "global" else "Region readiness",
          meta=f"={src}!$Z$3&\" of \"&{src}!$Z$2&\" items approved · \"&{src}!$Z$9&\" sites at Bronze\"", dark=True)
    for k, (lab, z) in enumerate((("SITES", "Z1"), ("AWAITING APPROVAL", "Z4"), ("OVERDUE", "Z6"))):
        put(ws, f"{L(11 + k * 4)}6", lab, sz=9, b=True, color=SIDE_TXT)
        put(ws, f"{L(11 + k * 4)}7", f"={src}!${z[0]}${z[1:]}", sz=30, b=True, color="FFFFFF")
    ws.row_dimensions[7].height = 44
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
            put(ws, f"{L(c0 + 7)}{r}", f'=IFERROR(IF({bad},"",INDEX({SX("Z")},{idx})),"")', sz=9, b=True, fill=NAVY2, h="center")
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
                fmt="0%" if 7 <= j <= 15 else ("mm/dd/yyyy" if j == 16 else None))
    for k, w in enumerate([9, 18] + [8] * 5 + [6] * 9 + [11, 14]):
        ws.column_dimensions[L(3 + k)].width = w
    ws.freeze_panes = "D6"


def finish(wb, dst, first):
    gws = wb["Gauge Data"]
    wb.move_sheet("Gauge Data", offset=len(wb.sheetnames) - 1 - wb.index(gws))
    gws.sheet_state = "hidden"
    wb.move_sheet("Lists", offset=len(wb.sheetnames) - 2 - wb.index(wb["Lists"]))
    for w in wb.worksheets:
        w.sheet_view.tabSelected = w.title == first
    wb.active = wb.index(wb[first])
    wb.calculation.fullCalcOnLoad = True
    wb.save(dst)
    A.hide_chart_titles(dst)


# ------------------------------------------------------------------ workbooks
def regional_workbook(dst, plants):
    nr = 5
    brand = "Regional Manager scorecard"
    badge = f'="✅  Approvals"&IF(MAX({SX("AI")})>0,"   ("&MAX({SX("AI")})&")","")'
    nav = [("My region", "🗺️  My region"), ("Plant scorecard", "🏭  Plant scorecard"), ("Approvals", "✅  Approvals"), ("Sites", "📍  Sites"),
           ("Continents & regions", "🧭  My regions"), ("Users & logins", "👥  Users & logins"), ("Settings", "⚙️  Settings"),
           ("Present", "🖥️  Present"), ("Report to Global", "📤  Report to Global")]
    wb = Workbook()
    wb.remove(wb.active)
    G = Gauges(wb.create_sheet("Gauge Data"))
    region_page(wb, G, nav, "My region", nr, badge, brand)
    plant_page(wb, G, nav, nr, badge, brand)
    approvals_page(wb, nav, badge, brand)
    sites_sheet(wb, nav, "regional", plants, nr, badge, brand)
    regions_sheet(wb, nav, "regional", [A.REGIONS[0]], nr, badge, brand)
    users_sheet(wb, nav, "regional", nr, [None, None, "Regional Manager", "Regional Manager", A.REGIONS[0][1], None, "Yes"], badge, brand)
    settings_sheet(wb, nav, badge=badge, brand=brand)
    present_page(wb, G, nav, "regional", brand, badge)
    report_global_page(wb, nav, badge, brand)
    lists_sheet(wb, nr, "regional")
    wb.properties.title = "Regional Manager Scorecard"
    finish(wb, dst, "My region")


def global_workbook(dst, plants):
    nr = 20
    brand = "Global CI Director scorecard"
    nav = [("Global overview", "🌐  Global overview"), ("Continents", "🌎  Continents"), ("Region", "🗺️  Region"), ("Plant scorecard", "🏭  Plant scorecard"),
           ("Sites", "📍  Sites"), ("Continents & regions", "🧭  Continents & regions"), ("Users & logins", "👥  Users & logins"),
           ("Settings", "⚙️  Settings"), ("Present", "🖥️  Present (CEO view)")]
    wb = Workbook()
    wb.remove(wb.active)
    G = Gauges(wb.create_sheet("Gauge Data"))
    global_overview(wb, G, nav, nr, brand)
    continents_page(wb, G, nav, nr, brand)
    region_page(wb, G, nav, "Region", nr, None, brand)
    plant_page(wb, G, nav, nr, None, brand)
    sites_sheet(wb, nav, "global", plants, nr, None, brand)
    regions_sheet(wb, nav, "global", A.REGIONS, nr, None, brand)
    users_sheet(wb, nav, "global", nr, [None, None, "Global CI Director", "Global CI Director", "All", None, "Yes"], None, brand)
    settings_sheet(wb, nav, brand=brand)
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
    for _sid, num, name, _country, mgr, *_ in NA_SITES:
        n = int(num) if str(num).isdigit() else num
        plants.append((n, name, region))
        A.plant_file(src, os.path.join(ci_dir, f"CI_Manager_Scorecard_{num}_{A.slug(name)}.xlsx"),
                     {"number": n, "location": name, "region": region, "manager": mgr})
    A.plant_file(src, os.path.join(ci_dir, "TEMPLATE_CI_Manager_Scorecard.xlsx"), {})
    regional_workbook(os.path.join(rm_dir, "Regional_Manager_Scorecard.xlsx"), plants)
    global_workbook(os.path.join(gl_dir, "Global_CI_Director_Scorecard.xlsx"), plants)
    print(f"wrote {root}: {len(plants)} CI Manager files + template, Regional, Global")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
