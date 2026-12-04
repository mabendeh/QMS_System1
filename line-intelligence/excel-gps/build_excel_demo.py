"""GPS Scorecard — DEMO set of the three separate Excel files, fully filled for testing.

    python3 -I build_excel_demo.py <GPS_Bronze_Level_Tracker.xlsx> <out_dir>

4 continents x 3 regions x 4 plants = 48 plants, all 4 divisions. Every CI Manager file has demo progress
(statuses, owners, target dates, evidence notes, Regional Manager approvals). Each file is recalculated
(LibreOffice) and its 'Report' row is pasted into its Regional file, and the Regional rows into the Global
file – exactly what the users do by copy/paste. Plants other than the real North America sites, and all
people, are made up (example.com addresses).
"""
import datetime as dt
import os
import random
import shutil
import subprocess
import sys
import tempfile

from openpyxl import load_workbook

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_excel_app as A  # noqa: E402
import build_excel_three as T  # noqa: E402
from seed_config import NA_SITES  # noqa: E402  (git-ignored: the real North America plants)

CONTINENTS = ["North America", "Canada", "Europe", "Latin America"]
DIRECTOR = ("Jordan Avery", "jordan.avery@example.com")
# continent, region, division, Regional Manager, area
REGIONS = [
    ("North America", "Central", "Dry Mix / Frozen", "Morgan Blake", "Texas"),
    ("North America", "East", "North America Bakery & PDC", "Riley Carter", "South Carolina, New Jersey, Georgia"),
    ("North America", "West", "Tortilla", "Casey Quinn", "Utah, Arizona, California"),
    ("Canada", "Ontario", "North America Bakery & PDC", "Taylor Brooks", "Ontario"),
    ("Canada", "Quebec", "Dry Mix / Frozen", "Jamie Leclerc", "Quebec"),
    ("Canada", "Western Canada", "Tortilla", "Drew Hansen", "Alberta, British Columbia"),
    ("Europe", "UK & Ireland", "Europe", "Alex Turner", "United Kingdom, Ireland"),
    ("Europe", "Benelux", "Europe", "Sam de Vries", "Netherlands, Belgium"),
    ("Europe", "Central Europe", "Europe", "Robin Keller", "Germany, Poland"),
    ("Latin America", "Mexico North", "Tortilla", "Dani Herrera", "Nuevo León, Chihuahua"),
    ("Latin America", "Mexico Central", "Dry Mix / Frozen", "Ari Morales", "Jalisco, Querétaro, Mexico City"),
    ("Latin America", "South America", "Tortilla", "Lu Santos", "Brazil, Colombia, Chile"),
]
# demo plants (made-up numbers): region, number, location, lat, lon
DEMO_PLANTS = [
    ("East", 4100, "Atlanta, GA", 33.749, -84.388), ("East", 4200, "Charlotte, NC", 35.227, -80.843),
    ("West", 4300, "Phoenix, AZ", 33.448, -112.074), ("West", 4400, "Fresno, CA", 36.738, -119.787),
    ("West", 4500, "Ogden, UT", 41.223, -111.974),
    ("Ontario", 5100, "Toronto, ON", 43.651, -79.383), ("Ontario", 5200, "Mississauga, ON", 43.589, -79.644),
    ("Ontario", 5300, "London, ON", 42.984, -81.246), ("Ontario", 5400, "Ottawa, ON", 45.421, -75.697),
    ("Quebec", 5500, "Montréal, QC", 45.502, -73.567), ("Quebec", 5600, "Laval, QC", 45.607, -73.712),
    ("Quebec", 5700, "Québec City, QC", 46.813, -71.208), ("Quebec", 5800, "Sherbrooke, QC", 45.404, -71.893),
    ("Western Canada", 5900, "Calgary, AB", 51.045, -114.072), ("Western Canada", 6000, "Edmonton, AB", 53.546, -113.494),
    ("Western Canada", 6100, "Vancouver, BC", 49.283, -123.121), ("Western Canada", 6200, "Kelowna, BC", 49.888, -119.496),
    ("UK & Ireland", 7100, "Manchester, UK", 53.481, -2.243), ("UK & Ireland", 7200, "Leeds, UK", 53.801, -1.549),
    ("UK & Ireland", 7300, "Bristol, UK", 51.455, -2.588), ("UK & Ireland", 7400, "Dublin, IE", 53.350, -6.260),
    ("Benelux", 7500, "Rotterdam, NL", 51.924, 4.478), ("Benelux", 7600, "Eindhoven, NL", 51.441, 5.470),
    ("Benelux", 7700, "Antwerp, BE", 51.219, 4.402), ("Benelux", 7800, "Ghent, BE", 51.054, 3.717),
    ("Central Europe", 7900, "Hamburg, DE", 53.551, 9.994), ("Central Europe", 8000, "Cologne, DE", 50.938, 6.960),
    ("Central Europe", 8100, "Poznań, PL", 52.406, 16.925), ("Central Europe", 8200, "Wrocław, PL", 51.108, 17.039),
    ("Mexico North", 9100, "Monterrey, NL", 25.686, -100.316), ("Mexico North", 9200, "Saltillo, CO", 25.438, -100.973),
    ("Mexico North", 9300, "Chihuahua, CH", 28.632, -106.069), ("Mexico North", 9400, "Torreón, CO", 25.544, -103.406),
    ("Mexico Central", 9500, "Guadalajara, JA", 20.659, -103.349), ("Mexico Central", 9600, "Querétaro, QE", 20.588, -100.389),
    ("Mexico Central", 9700, "Mexico City, CDMX", 19.433, -99.133), ("Mexico Central", 9800, "León, GT", 21.122, -101.684),
    ("South America", 9910, "São Paulo, BR", -23.551, -46.633), ("South America", 9920, "Curitiba, BR", -25.429, -49.271),
    ("South America", 9930, "Bogotá, CO", 4.711, -74.072), ("South America", 9940, "Santiago, CL", -33.449, -70.669),
]
REAL_REGION = {"San Antonio": "Central", "Duncanville": "Central", "Denton": "Central", "Dallas": "Central",
               "Prosperity": "East", "Carlstadt": "East", "Salt Lake City": "West"}
FIRST = ["Avery", "Blair", "Cameron", "Devon", "Emery", "Finley", "Harper", "Indy", "Jesse", "Kendall", "Logan", "Marley",
         "Noel", "Oakley", "Parker", "Reese", "Sawyer", "Tatum", "Rowan", "Skyler"]
LAST = ["Adams", "Bennett", "Chen", "Diaz", "Evans", "Fischer", "Garcia", "Hughes", "Ito", "Jansen", "Kowalski", "Lopez",
        "Martin", "Nguyen", "Okafor", "Patel", "Rossi", "Silva", "Tremblay", "Weber"]
# readiness mix: every status appears (a few plants at Bronze, some at risk)
LEVELS = [1.0, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0.95, 0.62, 0.33, 0.78, 0.18]
NOTES = ["SOP signed off – on SharePoint", "Photos + checklist attached", "Audit record in QMS", "Training matrix updated",
         "Standard work posted on line", "CIL board in place"]


def slug_email(name):
    return name.lower().replace(" ", ".").replace("'", "") + "@example.com"


def plants_by_region():
    out = {r[1]: [] for r in REGIONS}
    for _sid, num, name, _country, mgr, lat, lon, *_ in NA_SITES:
        city = name.split(",")[0]
        out[REAL_REGION.get(city, "Central")].append({"number": int(num), "location": name, "lat": lat, "lon": lon, "manager": mgr})
    for reg, num, loc, lat, lon in DEMO_PLANTS:
        out[reg].append({"number": num, "location": loc, "lat": lat, "lon": lon, "manager": None})
    for reg, ps in out.items():
        assert len(ps) == 4, (reg, len(ps))
    return out


def filler(level, seed, today):
    rnd = random.Random(seed)

    def fill(t):
        for r in range(A.bps.FIRST, A.bps.LAST + 1):
            if t[f"C{r}"].value in (None, "") or not str(t[f"C{r}"].value).strip():
                continue
            x = rnd.random()
            owner = f"{rnd.choice(FIRST)} {rnd.choice(LAST)}"
            if level >= 1 or x < level * 0.8:
                t[f"D{r}"], t[f"H{r}"] = "Complete", "Yes" if level >= 1 or rnd.random() < 0.85 else "No"
                t[f"F{r}"] = today - dt.timedelta(days=rnd.randint(5, 120))
                t[f"G{r}"] = rnd.choice(NOTES)
            elif x < level * 0.8 + 0.25:
                t[f"D{r}"] = "In progress"
                t[f"F{r}"] = today + dt.timedelta(days=rnd.randint(-25, 120))   # some past target = overdue
            else:
                t[f"D{r}"] = "Not started"
                t[f"F{r}"] = today + dt.timedelta(days=rnd.randint(20, 200))
            t[f"E{r}"] = owner
            t[f"F{r}"].number_format = "mm/dd/yyyy"
    return fill


def recalc_reports(paths, tmp):
    prof = os.path.join(tmp, "lo")
    os.makedirs(os.path.join(prof, "user"), exist_ok=True)
    open(os.path.join(prof, "user", "registrymodifications.xcu"), "w").write(
        '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry">'
        '<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse">'
        '<value>0</value></prop></item></oor:items>')
    out = os.path.join(tmp, "calc")
    subprocess.run(["soffice", f"-env:UserInstallation=file://{prof}", "--headless", "--calc", "--convert-to", "xlsx", "--outdir", out] + paths,
                   check=True, capture_output=True)
    rows = {}
    for p in paths:
        ws = load_workbook(os.path.join(out, os.path.basename(p)), data_only=True)["Report"]
        rows[p] = [ws.cell(row=12, column=c).value for c in range(3, 20)]
    return rows


def main(src, out):
    today = dt.datetime.combine(dt.date.today(), dt.time())
    root = os.path.join(out, "GPS Scorecard DEMO")
    dirs = {k: os.path.join(root, d) for k, d in (("ci", "CI Manager"), ("rm", "Regional Manager"), ("gl", "Global CI Director"))}
    for d in dirs.values():
        os.makedirs(d, exist_ok=True)
    A.CONTINENTS = CONTINENTS
    by_reg = plants_by_region()
    reg_rec = {r[1]: (r[0], r[1], r[2], r[3], slug_email(r[3]), r[4]) for r in REGIONS}
    k = 0
    files = []
    for ri, (cont, reg, div, rm, area) in enumerate(REGIONS):
        for pi, p in enumerate(by_reg[reg]):
            ci = f"{FIRST[(ri * 4 + pi) % 20]} {LAST[(ri * 7 + pi * 3) % 20]}"
            p.update(ci=ci, email=slug_email(ci), target=dt.datetime(2027, 3 + (ri * 4 + pi) % 9, 28),
                     level=LEVELS[k % len(LEVELS)], region=reg)
            path = os.path.join(dirs["ci"], f"CI_Manager_Scorecard_{p['number']}_{A.slug(p['location'])}.xlsx")
            info = {"number": p["number"], "location": p["location"], "region": reg, "manager": p["manager"] or f"{FIRST[k % 20]} {LAST[(k + 5) % 20]}",
                    "ci": ci, "ci_email": p["email"], "rm": rm, "rm_email": slug_email(rm), "target": p["target"]}
            A.plant_file(src, path, info, fill=filler(p["level"], p["number"], today))
            p["file"] = path
            files.append(path)
            k += 1
    tmp = tempfile.mkdtemp(prefix="gpsdemo_")
    reports = recalc_reports(files, tmp)
    shutil.rmtree(tmp, ignore_errors=True)

    def plant_tuple(p):
        row = reports[p["file"]]
        assert row[0] == p["number"], (row[0], p["number"])
        return (p["number"], p["location"], p["region"], p["lat"], p["lon"],
                {"summary": row[2:17], "ci": p["ci"], "email": p["email"], "target": p["target"]})

    all_plants = []
    for cont, reg, div, rm, area in REGIONS:
        pts = [plant_tuple(p) for p in by_reg[reg]]
        all_plants += pts
        T.regional_workbook(os.path.join(dirs["rm"], f"Regional_Manager_Scorecard_{A.slug(reg)}.xlsx"), pts, reg_rec[reg])
    T.global_workbook(os.path.join(dirs["gl"], "Global_CI_Director_Scorecard.xlsx"), all_plants, [reg_rec[r[1]] for r in REGIONS], DIRECTOR)
    print(f"wrote {root}: {len(files)} CI Manager files, {len(REGIONS)} Regional files, 1 Global file")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
