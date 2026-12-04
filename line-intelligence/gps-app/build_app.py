"""Build the GPS Scorecard app (single offline HTML file).

    python3 -I build_app.py <GPS_Bronze_Level_Tracker.xlsx> <world_paths.json> [out.html]

The template (src/app.html) holds no company data. This script injects:
  * the Bronze item template (read from the tracker workbook)
  * plants / regions / demo logins (below)
  * pre-projected world-map paths (Natural Earth 110m via world-atlas, public domain)
Output: dist/GPS_Scorecard_App.html (git-ignored: contains internal content).
"""
import json
import os
import sys

from openpyxl import load_workbook

HERE = os.path.dirname(os.path.abspath(__file__))
PILLARS = [("AM", "Autonomous Maintenance"), ("PM", "Planned Maintenance"), ("FSQ", "Food Safety & Quality"),
           ("EHS", "Environment, Health & Safety"), ("LEAD", "Leadership"), ("E&T", "Education & Training"),
           ("VO", "Value Optimization"), ("IM", ""), ("SC", "Supply Chain")]
from seed_config import NA_SITES, EXAMPLE_EU, USERS  # git-ignored config with plants, managers and demo logins


def template(src):
    t = load_workbook(src)["Tracker"]
    out = []
    for r in range(5, 201):
        p, num, text = (t.cell(row=r, column=c).value for c in (1, 2, 3))
        if text and p in dict(PILLARS):
            out.append({"pillar": p, "code": num, "text": text})
    return out


NA_REGION = {"1100": "reg_central", "1200": "reg_central", "1600": "reg_central", "2900": "reg_central",
             "1400": "reg_east", "2800": "reg_east", "3100": "reg_west"}  # demo layout: rename / move freely in the app


def seed(src):
    sites = []
    for sid, num, name, country, mgr, lat, lon, lvl in NA_SITES:
        sites.append({"id": sid, "number": num, "name": name, "country": country, "manager": mgr, "regionId": NA_REGION.get(num, "reg_central"),
                      "lat": lat, "lon": lon, "demoLevel": lvl})
    for sid, num, name, country, mgr, lat, lon, lvl in EXAMPLE_EU:
        sites.append({"id": sid, "number": num, "name": name, "country": country, "manager": mgr, "regionId": "reg_eu",
                      "lat": lat, "lon": lon, "demoLevel": lvl})
    titles = {"global": "Global CI Director", "regional": "Regional Manager", "ci": "CI Manager", "lead": "Pillar Lead"}
    users = [{"id": i, "name": n, "username": un, "role": ro, "regionId": rg, "siteId": si, "pillars": pl, "label": lb,
              "email": f"{un}@example.com", "phone": "", "title": titles[ro], "password": "demo123"} for i, n, un, ro, rg, si, pl, lb in USERS]
    return {"company": "C.H. Guenther & Son", "pillars": [{"code": c, "name": n} for c, n in PILLARS],
            "template": template(src),
            "continents": [{"id": "con_na", "name": "North America", "notes": ""}, {"id": "con_ca", "name": "Canada", "notes": ""},
                           {"id": "con_eu", "name": "Europe", "notes": ""}],
            "regions": [{"id": "reg_central", "continentId": "con_na", "name": "Central", "division": "", "area": "Texas (example region)", "notes": ""},
                        {"id": "reg_east", "continentId": "con_na", "name": "East", "division": "", "area": "South Carolina, New Jersey (example region)", "notes": ""},
                        {"id": "reg_west", "continentId": "con_na", "name": "West", "division": "", "area": "Utah (example region)", "notes": ""},
                        {"id": "reg_ca1", "continentId": "con_ca", "name": "Canada Region 1", "division": "", "area": "Example region", "notes": ""},
                        {"id": "reg_eu", "continentId": "con_eu", "name": "Europe Region 1", "division": "Europe", "area": "Example plants (demo)", "notes": ""}],
            "sites": sites, "users": users}


def main(src, world, out):
    html = open(os.path.join(HERE, "src", "app.html"), encoding="utf-8").read()
    s = seed(src)
    assert len(s["template"]) == 32, len(s["template"])
    paths = json.load(open(world))
    html = html.replace("/*__SEED__*/null", json.dumps(s, ensure_ascii=False).replace("</", "<\\/"))
    html = html.replace("/*__WORLD__*/[]", json.dumps(paths))
    assert "__SEED__" not in html and "__WORLD__" not in html
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(html)
    print(f"wrote {out} ({os.path.getsize(out) // 1024} KB): {len(s['sites'])} sites, {len(s['template'])} Bronze items, {len(s['users'])} demo logins")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, "dist", "GPS_Scorecard_App.html"))
