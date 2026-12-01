"""Preloaded structure shared by the LIVE and DEMO workbooks.

Nothing here is CHG performance data. Every step starts 'Pending Verification'; pillar steps are generic templates
marked UNVERIFIED; cost rates carry descriptions only (values blank = Pending Data).
"""

# (area, lane, [(name, step_type, icon_id), ...])
AREAS = [
    ("A", "Main", [
        ("Supplier delivery", "Transport", "bulk-tanker"), ("Truck arrival & dock scheduling", "Process", "receiving-dock"),
        ("Receiving inspection", "Inspection", "receiving-dock"), ("COA & documentation review", "Inspection", "qa-lab"),
        ("Bulk flour unloading", "Transport", "bulk-tanker"), ("Silo storage", "Storage", "silo"),
        ("Pneumatic conveying", "Transport", "pneumatic-conveying"), ("Raw material identification", "Process", "ingredient-liner"),
        ("Lot traceability", "Process", "coder-labeler"), ("Dry ingredient storage", "Storage", "dry-storage"),
        ("Refrigerated ingredient storage (where applicable)", "Storage", "cooler"),
        ("Frozen ingredient storage (where applicable)", "Storage", "freezer-storage"),
        ("Allergen segregation", "Process", "dry-storage"), ("FIFO / FEFO management", "Process", "pallet")]),
    ("B", "Main", [
        ("Production scheduling", "Process", "training"), ("Material requests", "Process", "pallet"),
        ("Ingredient picking", "Process", "pallet"), ("Kitting", "Process", "ingredient-liner"),
        ("Forklift transportation", "Transport", "forklift"), ("Pallet movement", "Transport", "pallet"),
        ("Material staging", "Storage", "pallet"), ("Line replenishment", "Transport", "forklift"),
        ("Unused material returns", "Transport", "forklift")]),
    ("C", "Main", [
        ("Recipe & work-order verification", "Inspection", "training"), ("Minor ingredient weighing", "Process", "bench-scale"),
        ("Major ingredient weighing", "Process", "platform-scale"), ("Scale verification & calibration", "Inspection", "platform-scale"),
        ("Liner & container identification", "Process", "ingredient-liner"), ("Ingredient lot recording", "Process", "coder-labeler"),
        ("Batch preparation", "Process", "ingredient-liner"), ("Batch verification", "Inspection", "platform-scale"),
        ("Transportation to mixing", "Transport", "pallet")]),
    ("D", "Main", [
        ("Ingredient loading", "Process", "hopper-doser"), ("Flour dosing", "Process", "hopper-doser"),
        ("Liquid dosing", "Process", "liquid-tank"), ("Fat & shortening addition", "Process", "liquid-tank"),
        ("Minor ingredient addition", "Process", "bench-scale"), ("Mixing cycle", "Process", "mixer"),
        ("Mixing time & temperature control", "Inspection", "mixer"), ("Recipe parameter verification", "Inspection", "mixer"),
        ("Dough discharge", "Process", "dough-trough"), ("Dough transfer", "Transport", "dough-trough"),
        ("Batch yield reconciliation", "Inspection", "platform-scale")]),
    ("E", "Main", [
        ("Dough feeding", "Process", "hopper-doser"), ("Forming or sheeting", "Process", "sheeter"),
        ("Cutting or dividing", "Process", "cutter"), ("Piece-weight control", "Inspection", "checkweigher"),
        ("Shape & dimensional control", "Inspection", "cutter"), ("Dough scrap generation", "Process", "waste-bin"),
        ("Approved rework handling", "Rework", "dough-trough"), ("Product transfer", "Transport", "conveyor")]),
    ("F", "Main", [
        ("Freezer infeed", "Transport", "conveyor"), ("Spiral (or applicable) freezing", "Process", "spiral-freezer"),
        ("Conveyor speed control", "Process", "spiral-freezer"), ("Freezer temperature control", "Inspection", "refrigeration"),
        ("Dwell time", "Process", "spiral-freezer"), ("Product core temperature check", "Inspection", "qa-lab"),
        ("Freezer discharge", "Transport", "conveyor"), ("Product accumulation", "Storage", "conveyor"),
        ("Refrigeration performance", "Support", "refrigeration")]),
    ("G", "Main", [
        ("Visual inspection", "Inspection", "qa-lab"), ("Product weight verification", "Inspection", "checkweigher"),
        ("Foreign material inspection", "Inspection", "sifter"), ("Metal detection or X-ray (if applicable)", "Inspection", "metal-detector"),
        ("Reject verification", "Inspection", "reject-bin"), ("Product sampling", "Inspection", "qa-lab"),
        ("Nonconforming product segregation", "Hold / Release", "reject-bin")]),
    ("H", "Main", [
        ("Primary packaging", "Process", "bagger"), ("Film or bag loading", "Process", "bagger"),
        ("Seal integrity", "Inspection", "bagger"), ("Date & lot coding", "Process", "coder-labeler"),
        ("Label verification", "Inspection", "coder-labeler"), ("Allergen declaration verification", "Inspection", "coder-labeler"),
        ("Checkweighing", "Inspection", "checkweigher"), ("Case packing", "Process", "case-packer"),
        ("Case labeling", "Process", "coder-labeler"), ("Palletizing", "Process", "palletizer"),
        ("Stretch wrapping", "Process", "stretch-wrapper"), ("Finished goods identification", "Process", "pallet")]),
    ("I", "Main", [
        ("Finished goods freezer storage", "Storage", "freezer-storage"), ("Inventory management", "Process", "freezer-storage"),
        ("Quality hold & release", "Hold / Release", "qa-lab"), ("Order picking", "Transport", "forklift"),
        ("Trailer inspection", "Inspection", "reefer-truck"), ("Temperature verification", "Inspection", "reefer-truck"),
        ("Truck loading", "Transport", "forklift"), ("Shipping documentation", "Process", "training"),
        ("Customer traceability", "Process", "coder-labeler")]),
    ("J", "Support", [
        ("Sanitation", "Support", "sanitation"), ("Changeovers", "Support", "maintenance"),
        ("Autonomous Maintenance", "Support", "maintenance"), ("Preventive Maintenance", "Support", "maintenance"),
        ("Corrective Maintenance", "Support", "maintenance"), ("Refrigeration", "Support", "refrigeration"),
        ("Compressed air", "Support", "air-compressor"), ("Water & utilities", "Support", "water-utility"),
        ("Waste collection & disposal", "Support", "waste-bin"), ("Pest control", "Support", "pest-control"),
        ("Quality laboratory", "Support", "qa-lab"), ("Employee training", "Support", "training"),
        ("Safety management", "Support", "safety")]),
]


def steps():
    rows, main_ids = [], []
    for code, lane, items in AREAS:
        for k, (name, typ, icon) in enumerate(items, start=1):
            sid = f"{code}-{k:02d}"
            rows.append({"Step_ID": sid, "Area_Code": code, "Lane": lane, "Seq": k, "Step_Name": name,
                         "Step_Type": typ, "Icon_ID": icon, "Status": "Pending Verification", "Map_State": "Both"})
            if lane == "Main":
                main_ids.append(sid)
    # default main-line connections (previous / next step), rework loop E-07 -> E-01
    for i, sid in enumerate(main_ids):
        row = next(r for r in rows if r["Step_ID"] == sid)
        if i > 0:
            row["Upstream_Step"] = main_ids[i - 1]
        if i < len(main_ids) - 1:
            row["Downstream_Step"] = main_ids[i + 1]
    next(r for r in rows if r["Step_ID"] == "E-07")["Rework_To"] = "E-01"
    return rows


def pillars():
    src = "TEMPLATE — confirm name, steps & criteria from CHG GPS documentation"
    return [
        {"Pillar": "AM - Autonomous Maintenance", "Abbrev": "AM", "Total_Steps": 8, "Content_Source": src},
        {"Pillar": "PM - Planned Maintenance", "Abbrev": "PM", "Total_Steps": 6, "Content_Source": src},
        {"Pillar": "VO - Value Optimization", "Abbrev": "VO", "Content_Source": src},
        {"Pillar": "Quality", "Abbrev": "QM", "Content_Source": src},
        {"Pillar": "Safety", "Abbrev": "SHE", "Content_Source": src},
        {"Pillar": "Education & Training", "Abbrev": "E&T", "Content_Source": src},
    ]


AM_STEPS = ["Preparation: safety, 5S foundation & model equipment", "Initial cleaning & inspection",
            "Eliminate contamination sources & hard-to-access areas", "Cleaning, inspection & lubrication standards",
            "General inspection", "Autonomous inspection", "Standardization", "Autonomous management"]
PM_STEPS = ["Evaluate equipment & understand current status", "Reverse deterioration & correct weaknesses",
            "Build information management system", "Build periodic maintenance system",
            "Build predictive maintenance system", "Evaluate the planned maintenance system"]


def gates():
    src = "UNVERIFIED TEMPLATE (generic TPM step) — replace with CHG GPS documentation"
    rows = []
    for s, name in enumerate(AM_STEPS):
        rows.append({"Pillar": "AM - Autonomous Maintenance", "Step_No": s, "Step_Name": name,
                     "Deliverable": f"AM step {s} deliverables per CHG GPS standard (to be loaded)",
                     "Status": "Not started", "Content_Source": src})
    for s, name in enumerate(PM_STEPS, start=1):
        rows.append({"Pillar": "PM - Planned Maintenance", "Step_No": s, "Step_Name": name,
                     "Deliverable": f"PM step {s} deliverables per CHG GPS standard (to be loaded)",
                     "Status": "Not started", "Content_Source": src})
    return rows


def cells():
    return [{"Cell_Name": "Nugget Line Improvement Cell", "Function": f, "Role": "Cell member",
             "Scope_Type": "Line", "Scope_Value": "Nugget Line", "Meeting_Cadence": "Weekly (WOR)"}
            for f in ("Production", "Maintenance", "Quality", "Safety", "Continuous Improvement")]


def cost_rates():
    items = [("Flour", "Ingredient", "lb"), ("Blended dough ingredient cost", "Blended dough", "lb"),
             ("Shortening / fat", "Ingredient", "lb"), ("Finished product standard cost", "Finished product (std cost)", "lb"),
             ("Primary film / bag", "Packaging", "unit"), ("Corrugated case", "Packaging", "case"),
             ("Labor - fully burdened", "Labor (burdened)", "hour"), ("Overtime - fully burdened", "Overtime", "hour"),
             ("Electricity", "Electricity", "kWh"), ("Water", "Water", "gal"), ("Waste disposal", "Waste disposal", "lb"),
             ("Contribution margin per line hour (capacity)", "Contribution margin", "hour")]
    return [{"Rate_ID": f"R-{k:03d}", "Description": d, "Rate_Type": t, "Per_Unit": u, "Status": "Proposed",
             "Source": "Finance to provide"} for k, (d, t, u) in enumerate(items, start=1)]
