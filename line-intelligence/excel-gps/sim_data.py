"""Test helper: do what the GPSData Power Query does (combine the plant files into the Data tab).

    python3 -I sim_data.py <GPS_Scorecard.xlsx> <plant files folder> <out.xlsx> [Sheet!A1=value ...]
"""
import glob
import os
import sys

from openpyxl import load_workbook

HEAD = ["Plant #", "Pillar", "Item #", "Action item", "Status", "Owner", "Target date", "RM approved", "Notes", "Source file"]


def name_ref(wb, name):
    sheet, ref = next(iter(wb.defined_names[name].destinations))
    return wb[sheet][ref.replace("$", "")]


def combine(folder):
    rows = []
    for f in sorted(glob.glob(os.path.join(folder, "Plant_Scorecard_*.xlsx"))):
        wb = load_workbook(f, data_only=True)
        plant = name_ref(wb, "PlantNumber").value
        for r in name_ref(wb, "TrackerData")[1:]:
            v = [c.value for c in r]
            if plant is None or v[2] in (None, "") or str(v[2]).strip() == "":
                continue
            rows.append([plant, v[0], v[1], v[2], v[3], v[4], v[5], v[7], v[6], os.path.basename(f)])
    return rows


def fill(app, folder, out, edits=None):
    wb = load_workbook(app)
    ws = wb["Data"]
    for c, h in enumerate(HEAD, 1):
        ws.cell(row=1, column=c, value=h)
    for i, row in enumerate(combine(folder), start=2):
        for c, v in enumerate(row, 1):
            ws.cell(row=i, column=c, value=v)
    for (sheet, ref), v in (edits or {}).items():
        wb[sheet][ref] = v
    wb.save(out)


if __name__ == "__main__":
    ed = {}
    for a in sys.argv[4:]:
        k, v = a.split("=", 1)
        s, ref = k.split("!")
        ed[(s, ref)] = int(v) if v.isdigit() else v
    fill(sys.argv[1], sys.argv[2], sys.argv[3], ed)
