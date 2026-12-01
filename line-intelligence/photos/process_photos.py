"""Line-walk photo intake for the CHG Line Intelligence workbook.

1. Drop photos in  photos/inbox/
2. (Optional) fill photos/photo_intake.csv  -> one row per file with asset, step, category, caption, taken by
   or name files  <icon-id>__<asset-no>__<category>__<caption>.jpg   e.g.  mixer__MX-101__current__bowl-guard.jpg
3. Run:  python3 process_photos.py

Output
  photos/assets/<icon-id>/PHO-0001.jpg   max 1600 px, JPEG q82, orientation fixed, ALL metadata (incl. GPS) stripped
  photos/thumbs/PHO-0001.jpg             400 px thumbnail for placing in Excel cells
  photos/photo_register.csv              register that the workbook Evidence_Log / Equipment sheets read
  photos/photo_review.html               icon-next-to-photo review page
Processed originals are moved to photos/inbox/_done/. Re-running only adds new photos.
"""
import csv
import datetime as dt
import html
import os
import re
import shutil
import sys

from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
INBOX = os.path.join(HERE, "inbox")
DONE = os.path.join(INBOX, "_done")
ASSETS = os.path.join(HERE, "assets")
THUMBS = os.path.join(HERE, "thumbs")
REGISTER = os.path.join(HERE, "photo_register.csv")
INTAKE = os.path.join(HERE, "photo_intake.csv")
CATALOG = os.path.join(HERE, "..", "icons", "icon_catalog.csv")

MAX_PX, THUMB_PX, QUALITY = 1600, 400, 82
CATEGORIES = {
    "current": "Current-state condition", "id": "Equipment identification / nameplate",
    "waste": "Waste or defect", "safety": "Safety concern", "standard": "Standard condition",
    "before": "Before improvement", "after": "After improvement",
}
FIELDS = ["Photo_ID", "Dataset", "Asset_No", "Icon_ID", "Asset_Type", "Process_Area", "Step_ID",
          "Category", "Caption", "Date_Taken", "Taken_By", "Responsible", "Verification_Status",
          "File", "Thumbnail", "Original_Name", "Processed_On"]
EXTS = (".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp", ".tif", ".tiff")

try:  # iPhone HEIC support if pillow-heif is installed
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass


def load_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def date_taken(img, fallback_path):
    try:
        exif = img.getexif()
        raw = exif.get_ifd(0x8769).get(36867) or exif.get(306)  # DateTimeOriginal / DateTime
        if raw:
            return dt.datetime.strptime(str(raw)[:19], "%Y:%m:%d %H:%M:%S").date().isoformat()
    except Exception:
        pass
    return dt.date.fromtimestamp(os.path.getmtime(fallback_path)).isoformat()


def save_clean(img, path, px):
    im = img.copy()
    im.thumbnail((px, px), Image.LANCZOS)
    if im.mode not in ("RGB", "L"):
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.convert("RGBA").split()[-1])
        im = bg
    im.save(path, "JPEG", quality=QUALITY, optimize=True, progressive=True)  # no exif= -> metadata stripped


def parse_name(stem):
    parts = stem.split("__")
    if len(parts) >= 2:
        return {"Icon_ID": parts[0], "Asset_No": parts[1],
                "Category": CATEGORIES.get(parts[2].lower(), parts[2]) if len(parts) > 2 else "",
                "Caption": parts[3].replace("-", " ").replace("_", " ") if len(parts) > 3 else ""}
    return {}


def main():
    for d in (INBOX, DONE, ASSETS, THUMBS):
        os.makedirs(d, exist_ok=True)
    catalog = {r["Icon_ID"]: r for r in load_csv(CATALOG)}
    intake = {r.get("File_Name", "").strip(): r for r in load_csv(INTAKE)}
    register = load_csv(REGISTER)
    n = max([int(r["Photo_ID"].split("-")[1]) for r in register] or [0])

    added, problems = 0, []
    for name in sorted(os.listdir(INBOX)):
        src = os.path.join(INBOX, name)
        if not os.path.isfile(src) or not name.lower().endswith(EXTS) or name.startswith("."):
            continue
        try:
            img = ImageOps.exif_transpose(Image.open(src))
        except Exception as e:
            problems.append(f"{name}: cannot open ({e.__class__.__name__}). "
                            "For iPhone HEIC set Camera > Formats > Most Compatible, or upload as JPG.")
            continue
        meta = {**parse_name(os.path.splitext(name)[0]), **{k: v for k, v in intake.get(name, {}).items() if v}}
        icon = meta.get("Icon_ID", "").strip()
        if icon and icon not in catalog:
            problems.append(f"{name}: unknown Icon_ID '{icon}' - filed under 'unassigned'")
            icon = ""
        n += 1
        pid = f"PHO-{n:04d}"
        folder = icon or "unassigned"
        os.makedirs(os.path.join(ASSETS, folder), exist_ok=True)
        rel = f"assets/{folder}/{pid}.jpg"
        save_clean(img, os.path.join(HERE, rel), MAX_PX)
        save_clean(img, os.path.join(THUMBS, f"{pid}.jpg"), THUMB_PX)
        register.append({
            "Photo_ID": pid, "Dataset": "Live", "Asset_No": meta.get("Asset_No", ""),
            "Icon_ID": icon, "Asset_Type": catalog.get(icon, {}).get("Asset_Type", ""),
            "Process_Area": catalog.get(icon, {}).get("Process_Area", ""), "Step_ID": meta.get("Step_ID", ""),
            "Category": meta.get("Category", ""), "Caption": meta.get("Caption", ""),
            "Date_Taken": meta.get("Date_Taken") or date_taken(img, src),
            "Taken_By": meta.get("Taken_By", ""), "Responsible": meta.get("Responsible", ""),
            "Verification_Status": "Pending Verification", "File": rel, "Thumbnail": f"thumbs/{pid}.jpg",
            "Original_Name": name, "Processed_On": dt.date.today().isoformat()})
        shutil.move(src, os.path.join(DONE, name))
        added += 1

    with open(REGISTER, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        for r in register:
            w.writerow({k: ("'" + v if isinstance(v, str) and v and v[0] in "=+-@" else v)
                        for k, v in ((k, r.get(k, "")) for k in FIELDS)})
    write_review(register)
    print(f"{added} photo(s) added, {len(register)} in register.")
    for p in problems:
        print("  !", p)
    missing = [r["Photo_ID"] for r in register if not (r["Icon_ID"] and r["Asset_No"] and r["Category"])]
    if missing:
        print(f"  ! {len(missing)} photo(s) still need Asset_No / Icon_ID / Category: {', '.join(missing[:15])}")
    return 0


def write_review(register):
    e = html.escape
    cards = []
    for r in register:
        icon = f'../icons/svg/{r["Icon_ID"]}.svg' if r["Icon_ID"] else ""
        cards.append(
            f'<figure><div class="row">'
            + (f'<img class="ic" src="{e(icon)}" alt="">' if icon else '<div class="ic none">?</div>')
            + f'<img class="ph" src="{e(r["Thumbnail"])}" alt="{e(r["Caption"])}"></div>'
            f'<figcaption><b>{e(r["Photo_ID"])} · {e(r["Asset_No"] or "Asset no. pending")}</b>'
            f'<span>{e(r["Asset_Type"] or "Unassigned")} — {e(r["Category"] or "Category pending")}</span>'
            f'<span>{e(r["Caption"])}</span><span class="m">{e(r["Date_Taken"])} · {e(r["Taken_By"] or "—")} · '
            f'{e(r["Verification_Status"])}</span></figcaption></figure>')
    page = ("<!doctype html><meta charset='utf-8'><title>Line Walk Photos</title><style>"
            "body{font-family:Segoe UI,Arial,sans-serif;margin:24px;color:#1F2A44}"
            ".g{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}"
            "figure{margin:0;border:1px solid #D5DBE5;border-radius:6px;padding:10px}"
            ".row{display:flex;gap:10px;align-items:center}.ic{width:56px;height:56px}"
            ".none{display:grid;place-items:center;background:#F3E3E2;color:#B3261E;font-weight:700}"
            ".ph{width:220px;height:165px;object-fit:cover;border-radius:4px;background:#EEF1F5}"
            "figcaption{display:flex;flex-direction:column;font-size:12px;margin-top:6px;gap:2px}"
            ".m{color:#5A6478}</style>"
            f"<h1 style='font-size:20px'>Nugget Line — Line Walk Photo Register ({len(register)})</h1>"
            f"<div class='g'>{''.join(cards)}</div>")
    with open(os.path.join(HERE, "photo_review.html"), "w", encoding="utf-8") as f:
        f.write(page)


if __name__ == "__main__":
    sys.exit(main())
