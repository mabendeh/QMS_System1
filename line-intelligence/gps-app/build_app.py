"""Build the GPS Scorecard app (single offline HTML file).

    python3 -I build_app.py <GPS_Bronze_Level_Tracker.xlsx> <world_paths.json> [out.html]          # demo build
    python3 -I build_app.py --live <GPS_Bronze_Level_Tracker.xlsx> <world_paths.json> [out.html]   # live build
    add --server for the website pages: ../gps-web/public/index.html (with --live) or demo.html

Live build: no demo progress, no demo logins, no example plants. The real plants start in "Region 1"
(North America, rename/split in the app) and the first person to open it creates the Director login.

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


def full_demo_seed(src):
    """Same demo company as the Excel demo set: 4 continents x 3 regions x 4 plants, all divisions, a login per person."""
    sys.path.insert(0, os.path.join(HERE, "..", "excel-gps"))
    import build_excel_demo as D
    s = seed(src)
    cid = {"North America": "con_na", "Canada": "con_ca", "Europe": "con_eu", "Latin America": "con_la"}
    s["continents"] = [{"id": v, "name": k, "notes": ""} for k, v in cid.items()]
    rid = lambda name: "reg_" + "".join(ch for ch in name.lower() if ch.isalnum())
    s["regions"] = [{"id": rid(reg), "continentId": cid[cont], "name": reg, "division": div, "area": area, "notes": ""}
                    for cont, reg, div, rm, area in D.REGIONS]
    by_reg = D.plants_by_region()
    sites, users, k = [], [], 0
    users.append({"id": "u_glob", "name": D.DIRECTOR[0], "username": "director", "role": "global", "regionId": "", "siteId": "", "pillars": [],
                  "label": "", "email": D.DIRECTOR[1], "phone": "", "title": "Global CI Director", "password": "demo123"})
    for ri, (cont, reg, div, rm, area) in enumerate(D.REGIONS):
        users.append({"id": "u_" + rid(reg), "name": rm, "username": "rm." + rid(reg)[4:], "role": "regional", "regionId": rid(reg), "siteId": "",
                      "pillars": [], "label": f"{reg} · {cont}", "email": D.slug_email(rm), "phone": "", "title": "Regional Manager", "password": "demo123"})
        for pi, p in enumerate(by_reg[reg]):
            ci = f"{D.FIRST[(ri * 4 + pi) % 20]} {D.LAST[(ri * 7 + pi * 3) % 20]}"
            sid = f"s{p['number']}"
            country = p["location"].split(", ")[-1] if not p["manager"] else "USA"
            sites.append({"id": sid, "number": str(p["number"]), "name": p["location"], "country": country,
                          "manager": p["manager"] or f"{D.FIRST[k % 20]} {D.LAST[(k + 5) % 20]}", "regionId": rid(reg), "lat": p["lat"], "lon": p["lon"],
                          "demoLevel": D.LEVELS[k % len(D.LEVELS)], "targetDate": f"2027-{3 + (ri * 4 + pi) % 9:02d}-28"})
            users.append({"id": "u_ci" + str(p["number"]), "name": ci, "username": f"ci.{p['number']}", "role": "ci", "regionId": rid(reg), "siteId": sid,
                          "pillars": [], "label": "", "email": D.slug_email(ci), "phone": "", "title": "CI Manager", "password": "demo123"})
            k += 1
    users.append({"id": "u_lead1200", "name": "Pillar Lead – AM & PM", "username": "lead.1200", "role": "lead", "regionId": "reg_central", "siteId": "s1200",
                  "pillars": ["AM", "PM"], "label": "AM & PM · 1200", "email": "lead.1200@example.com", "phone": "", "title": "Pillar Lead", "password": "demo123"})
    s["sites"], s["users"] = sites, users
    return s


def live_seed(src):
    s = seed(src)
    s["live"] = True
    s["regions"] = [{"id": "reg_r1", "continentId": "con_na", "name": "Region 1", "division": "", "area": "", "notes": ""}]
    s["sites"] = [{k: v for k, v in x.items() if k != "demoLevel"} | {"regionId": "reg_r1"} for x in s["sites"] if x["regionId"] != "reg_eu"]
    s["users"] = []
    return s


def main(src, world, out, live=False, server=False):
    html = open(os.path.join(HERE, "src", "app.html"), encoding="utf-8").read()
    s = live_seed(src) if live else full_demo_seed(src)
    if server:
        s["server"] = True          # website build: data and logins live on the company server (../gps-web/server.js)
    assert len(s["template"]) == 32, len(s["template"])
    paths = json.load(open(world))
    html = html.replace("/*__SEED__*/null", json.dumps(s, ensure_ascii=False).replace("</", "<\\/"))
    html = html.replace("/*__WORLD__*/[]", json.dumps(paths))
    assert "__SEED__" not in html and "__WORLD__" not in html
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(html)
    print(f"wrote {out} ({os.path.getsize(out) // 1024} KB): {'LIVE' if live else 'DEMO'}, {len(s['sites'])} sites, {len(s['template'])} Bronze items, {len(s['users'])} logins")


if __name__ == "__main__":
    args = sys.argv[1:]
    live, server = "--live" in args, "--server" in args
    args = [a for a in args if a not in ("--live", "--server")]
    if server:
        default = os.path.join(HERE, "..", "gps-web", "public", "index.html" if live else "demo.html")
    else:
        default = os.path.join(HERE, "dist", "GPS_Scorecard.html" if live else "GPS_Scorecard_App.html")
    main(args[0], args[1], args[2] if len(args) > 2 else default, live, server)
