"""DEMONSTRATION DATA — NOT ACTUAL CHG PERFORMANCE.

Illustrative records for three processes (Pre-Weigh, Mixing, Spiral Freezing) used only in the DEMO workbook.
Every record carries Dataset = "Demo". Rates, volumes and results are invented for training and testing.
"""
import datetime as dt

D = "Demo"
d = dt.date
FIN = "Demo Finance Analyst"
SUP, MNT, QA, CI = "Demo Supervisor", "Demo Maintenance Lead", "Demo QA Technician", "Demo CI Manager"


def weekdays(start, n):
    out, cur = [], start
    while len(out) < n:
        if cur.weekday() < 5:
            out.append(cur)
        cur += dt.timedelta(days=1)
    return out


def build():
    data = {}
    data["People"] = [
        {"Name": SUP, "Role": "Production Supervisor", "Department": "Production", "Is_Supervisor": "Yes", "Active": "Yes", "Dataset": D},
        {"Name": MNT, "Role": "Maintenance Lead", "Department": "Maintenance", "Is_Supervisor": "Yes", "Active": "Yes", "Dataset": D},
        {"Name": QA, "Role": "QA Technician", "Department": "Quality", "Is_Supervisor": "No", "Active": "Yes", "Dataset": D},
        {"Name": CI, "Role": "CI Manager", "Department": "Continuous Improvement", "Is_Supervisor": "No", "Active": "Yes", "Dataset": D},
        {"Name": FIN, "Role": "Finance Analyst", "Department": "Finance", "Is_Supervisor": "No", "Active": "Yes", "Dataset": D},
    ]
    data["Cells"] = [{"Cell_Name": "Nugget Line Improvement Cell", "Function": "Production", "Member": SUP,
                      "Role": "DEMO cell lead", "Scope_Type": "Area", "Scope_Value": "C, D, F"}]
    data["Cost_Rates"] = [
        {"Rate_ID": "D-R01", "Dataset": D, "Description": "DEMO flour", "Rate_Type": "Ingredient", "Per_Unit": "lb", "Value_$": 0.30,
         "Effective_From": d(2026, 1, 1), "Effective_To": d(2026, 12, 31), "Source": "DEMO", "Finance_Approver": FIN, "Status": "Approved by Finance"},
        {"Rate_ID": "D-R02", "Dataset": D, "Description": "DEMO blended dough cost", "Rate_Type": "Blended dough", "Per_Unit": "lb", "Value_$": 0.55,
         "Effective_From": d(2026, 1, 1), "Effective_To": d(2026, 12, 31), "Source": "DEMO", "Finance_Approver": FIN, "Status": "Approved by Finance"},
        {"Rate_ID": "D-R03", "Dataset": D, "Description": "DEMO labor fully burdened", "Rate_Type": "Labor (burdened)", "Per_Unit": "hour", "Value_$": 32,
         "Effective_From": d(2026, 1, 1), "Effective_To": d(2026, 12, 31), "Source": "DEMO", "Finance_Approver": FIN, "Status": "Approved by Finance"},
        {"Rate_ID": "D-R04", "Dataset": D, "Description": "DEMO electricity", "Rate_Type": "Electricity", "Per_Unit": "kWh", "Value_$": 0.09,
         "Effective_From": d(2026, 1, 1), "Effective_To": d(2026, 12, 31), "Source": "DEMO", "Finance_Approver": FIN, "Status": "Approved by Finance"},
        {"Rate_ID": "D-R05", "Dataset": D, "Description": "DEMO contribution per line hour", "Rate_Type": "Contribution margin", "Per_Unit": "hour", "Value_$": 1200,
         "Effective_From": d(2026, 1, 1), "Effective_To": d(2026, 12, 31), "Source": "DEMO", "Finance_Approver": "", "Status": "Proposed"},
        {"Rate_ID": "D-R06", "Dataset": D, "Description": "DEMO finished product std cost", "Rate_Type": "Finished product (std cost)", "Per_Unit": "lb", "Value_$": 1.10,
         "Effective_From": d(2026, 1, 1), "Effective_To": d(2026, 12, 31), "Source": "DEMO", "Finance_Approver": FIN, "Status": "Approved by Finance"},
    ]
    data["Equipment"] = [
        {"Asset_No": "DEMO-SCL-02", "Dataset": D, "Equipment_Name": "DEMO bench scale (minors)", "Icon_ID": "bench-scale", "Step_ID": "C-02", "Owner": SUP, "Criticality": "B - Important", "Condition": "Good", "Base_Condition": "Base condition restored", "Operator_Training": "Qualified", "Verification": "Active"},
        {"Asset_No": "DEMO-SCL-01", "Dataset": D, "Equipment_Name": "DEMO platform scale (majors)", "Icon_ID": "platform-scale", "Step_ID": "C-03", "Owner": SUP, "Criticality": "B - Important", "Condition": "Fair", "Base_Condition": "Initial clean done", "Operator_Training": "Qualified", "Verification": "Active"},
        {"Asset_No": "DEMO-MX-01", "Dataset": D, "Equipment_Name": "DEMO dough mixer", "Icon_ID": "mixer", "Step_ID": "D-06", "Owner": MNT, "Manufacturer_Model": "DEMO", "Criticality": "A - Critical", "Condition": "Fair", "Base_Condition": "Restoration in progress", "Operator_Training": "In training", "Op_Hours_Period": 2000, "Verification": "Active"},
        {"Asset_No": "DEMO-CV-01", "Dataset": D, "Equipment_Name": "DEMO freezer infeed conveyor", "Icon_ID": "conveyor", "Step_ID": "F-01", "Owner": MNT, "Criticality": "B - Important", "Condition": "Poor", "Base_Condition": "Not started", "Op_Hours_Period": 2000, "Verification": "Active"},
        {"Asset_No": "DEMO-SF-01", "Dataset": D, "Equipment_Name": "DEMO spiral freezer", "Icon_ID": "spiral-freezer", "Step_ID": "F-02", "Owner": MNT, "Criticality": "A - Critical", "Condition": "Good", "Base_Condition": "Initial clean done", "Op_Hours_Period": 2000, "Verification": "Active"},
    ]
    data["Parameters"] = [
        {"Dataset": D, "Step_ID": "C-03", "Asset_No": "DEMO-SCL-01", "Parameter": "Scale verification error", "Class": "Quality specification", "Target": 0, "LSL": -0.1, "USL": 0.1, "Unit": "lb", "Actual": 0.04, "Method": "Test weight", "Frequency": "Start of shift", "Responsible": SUP, "Reaction_Plan": "Tag out scale, notify QA", "Validation": "Validated"},
        {"Dataset": D, "Step_ID": "C-05", "Parameter": "Maximum liner weight", "Class": "Engineering operating range", "Target": 45, "USL": 50, "Unit": "lb", "Actual": 47, "Method": "Platform scale", "Frequency": "Each liner", "Responsible": SUP, "Reaction_Plan": "Split liner", "Validation": "Unverified"},
        {"Dataset": D, "Step_ID": "D-07", "Asset_No": "DEMO-MX-01", "Parameter": "Dough temperature at discharge", "Class": "Quality specification", "Target": 72, "LSL": 68, "USL": 76, "Unit": "°F", "Actual": 77, "Method": "Probe thermometer", "Frequency": "Each batch", "Responsible": SUP, "Reaction_Plan": "Hold batch, adjust water temp", "Validation": "Validated"},
        {"Dataset": D, "Step_ID": "D-06", "Asset_No": "DEMO-MX-01", "Parameter": "Mix time (high speed)", "Class": "Centerline", "Target": 10, "LSL": 9, "USL": 11, "Unit": "min", "Actual": 10, "Method": "HMI timer", "Frequency": "Each batch", "Responsible": SUP, "Reaction_Plan": "Re-set recipe", "Validation": "Validated"},
        {"Dataset": D, "Step_ID": "F-04", "Asset_No": "DEMO-SF-01", "Parameter": "Freezer air temperature", "Class": "Engineering operating range", "Target": -30, "LSL": -35, "USL": -25, "Unit": "°F", "Actual": -31, "Method": "Panel reading", "Frequency": "Hourly", "Responsible": MNT, "Reaction_Plan": "Call refrigeration tech", "Validation": "Validated"},
        {"Dataset": D, "Step_ID": "F-06", "Parameter": "Product core temperature at discharge", "Class": "Food safety critical limit", "USL": 0, "Unit": "°F", "Actual": -2, "Method": "Probe", "Frequency": "Every 2 hours", "Responsible": QA, "Reaction_Plan": "Hold product since last good check", "Validation": "Unverified"},
    ]
    # ---- OEE: mixer (batches) and spiral freezer (units), October & November 2026
    oee = []
    for k, day in enumerate(weekdays(d(2026, 10, 5), 10) + weekdays(d(2026, 11, 2), 10)):
        j = k % 5
        oee.append({"Dataset": D, "Date": day, "Step_ID": "D-06", "Asset_No": "DEMO-MX-01", "SKU": "DEMO-NUG-01",
                    "Supervisor": SUP, "Planned_Min": 540, "Downtime_Min": 60 + 5 * j, "Changeover_Min": 20,
                    "Ideal_CT_Sec": 1800, "Total_Count": 12, "Good_Count": 11 if j != 2 else 12, "Count_Unit": "batch",
                    "Lb_per_Unit": 600, "Labor_Hrs": 18, "Data_Source": "Redzone"})
        oee.append({"Dataset": D, "Date": day, "Step_ID": "F-02", "Asset_No": "DEMO-SF-01", "SKU": "DEMO-NUG-01",
                    "Supervisor": SUP, "Planned_Min": 540, "Downtime_Min": 45 + 3 * j, "Changeover_Min": 15,
                    "Ideal_CT_Sec": 0.2, "Total_Count": 120000 - 1000 * j, "Good_Count": 117600 - 1000 * j,
                    "Count_Unit": "unit", "Lb_per_Unit": 0.05, "Labor_Hrs": 9, "Data_Source": "Redzone"})
    data["OEE_Log"] = oee
    data["Material_Balance"] = [
        {"Dataset": D, "Period_Start": d(2026, 10, 1), "Period_End": d(2026, 10, 31), "Product_Family": "DEMO nuggets",
         "Raw_Input_Lb": 140000, "Dough_Produced_Lb": 138500, "Good_Product_Lb": 128000, "Scrap_Lb": 6200, "Giveaway_Lb": 2100,
         "Rework_Generated_Lb": 3000, "Rework_Reused_Lb": 2600, "WIP_Change_Lb": 400, "Data_Source": "SAP / SAC report"},
        {"Dataset": D, "Period_Start": d(2026, 11, 1), "Period_End": d(2026, 11, 30), "Product_Family": "DEMO nuggets",
         "Raw_Input_Lb": 132000, "Dough_Produced_Lb": 130900, "Good_Product_Lb": 121900, "Scrap_Lb": 5400, "Giveaway_Lb": 1900,
         "Rework_Generated_Lb": 2700, "Rework_Reused_Lb": 2500, "WIP_Change_Lb": -300, "Data_Source": "SAP / SAC report"},
    ]
    W = [
        ("D-06", "DEMO-MX-01", "Startup waste", "DEMO startup dough scrapped at first batch", 120, "lb", 1, "per day", "D-R02", 0.6, "Hard savings", "Validated"),
        ("D-09", "DEMO-MX-01", "Material yield loss", "DEMO dough residue left in bowl at discharge", 15, "lb", 12, "per shift", "D-R02", 0.5, "Hard savings", "Validated"),
        ("C-07", "", "Labor inefficiency", "DEMO re-kitting when minor ingredients missing from kit", 0.5, "hour", 1, "per shift", "D-R03", 0.8, "Labor productivity", "Under review"),
        ("F-01", "DEMO-CV-01", "Minor stops", "DEMO product jams at spiral infeed transfer", 0.5, "hour", 1, "per shift", "D-R05", 0.4, "Capacity recovery", "Not reviewed"),
        ("F-04", "DEMO-SF-01", "Refrigeration inefficiency", "DEMO extended defrost / frost load on evaporator", 150, "kWh", 1, "per day", "D-R04", 0.7, "Hard savings", "Not reviewed"),
        ("D-07", "DEMO-MX-01", "Defects", "DEMO batch scrapped - dough temperature above 76 F", 800, "lb", 1, "per week", "D-R02", 0.75, "Hard savings", "Validated"),
        ("F-07", "DEMO-SF-01", "Defects", "DEMO broken nuggets at freezer discharge", 40, "lb", 1, "per shift", "D-R06", 0.5, "Hard savings", "Not reviewed"),
        ("D-09", "DEMO-MX-01", "Waiting", "DEMO operators waiting while bowl residue is scraped (same event as LOS-0002)", 15, "lb", 12, "per shift", "D-R02", 0.5, "Hard savings", "Not reviewed"),
        ("C-02", "DEMO-SCL-02", "Ingredient spillage", "DEMO flour spillage at minor-ingredient bench", 3, "lb", 1, "per shift", "D-R01", 0.9, "Hard savings", "Not reviewed"),
    ]
    dates = [d(2026, 11, 3), d(2026, 11, 4), d(2026, 11, 10), d(2026, 11, 12), d(2026, 11, 17), d(2026, 11, 19),
             d(2026, 11, 24), d(2026, 11, 25), d(2026, 11, 30)]
    pillar = {"Hard savings": "VO - Value Optimization", "Labor productivity": "VO - Value Optimization",
              "Capacity recovery": "AM - Autonomous Maintenance"}
    data["Waste_Register"] = []
    for k, (step, asset, cat, desc, q, u, f, fb, rate, rec, fc, fv) in enumerate(W):
        row = {"Dataset": D, "Date": dates[k], "Observed_By": SUP if k % 2 == 0 else CI, "Step_ID": step, "Asset_No": asset,
               "SKU": "DEMO-NUG-01", "Waste_Category": cat, "Description": desc, "Qty_per_Event": q, "Unit": u,
               "Frequency": f, "Frequency_Basis": fb, "Rate_ID": rate, "Recoverable_Pct": rec, "Financial_Category": fc,
               "Data_Source": "Direct observation" if k != 3 else "Redzone", "Data_Quality": "Measured" if k in (0, 1, 3, 5) else "Estimated",
               "Confidence": "High" if k in (0, 1, 5) else "Medium", "Owner": SUP, "Status": "In progress",
               "GPS_Pillar": pillar.get(fc, "VO - Value Optimization"), "Finance_Validation": fv}
        if k == 1:
            row.update({"Root_Cause": "Bowl scraper worn; no discharge standard", "Why_1": "Dough sticks to bowl wall",
                        "Why_2": "Scraper blade worn", "Why_3": "Not on PM plan", "Countermeasure": "Replace scraper, add CIL check"})
        if k == 7:
            row["Duplicate_Of"] = "LOS-0002"
        data["Waste_Register"].append(row)
    data["Food_Safety"] = [
        {"Dataset": D, "Step_ID": "C-02", "Hazard_Type": "Allergen", "Hazard_Description": "DEMO cross-contact from shared minor-ingredient scoops", "Significant": "Yes", "Control_Type": "PC - Allergen", "Control_Ref": "DEMO-PC-1", "Monitoring_Method": "Dedicated colour-coded scoops check", "Monitoring_Freq": "Each changeover", "Approval_Status": "Unverified"},
        {"Dataset": D, "Step_ID": "D-06", "Hazard_Type": "Physical", "Hazard_Description": "DEMO metal fragments from worn mixer scraper", "Significant": "Yes", "Control_Type": "PRP", "Monitoring_Method": "Scraper inspection (CIL)", "Approval_Status": "Unverified"},
        {"Dataset": D, "Step_ID": "F-02", "Hazard_Type": "Biological", "Hazard_Description": "DEMO environmental pathogen harbourage in spiral freezer", "Significant": "Yes", "Control_Type": "PC - Sanitation", "Control_Ref": "DEMO-PC-2", "Monitoring_Method": "Environmental swabbing", "Monitoring_Freq": "Weekly", "Approval_Status": "Under FS team review"},
        {"Dataset": D, "Step_ID": "F-06", "Hazard_Type": "Biological", "Hazard_Description": "DEMO inadequate freezing (core temp) - quality/safety", "Significant": "Yes", "Control_Type": "CCP", "Control_Ref": "DEMO-CCP?", "Monitoring_Method": "Core probe", "Approval_Status": "Unverified"},
    ]
    data["Safety_Risk"] = [
        {"Dataset": D, "Step_ID": "D-06", "Asset_No": "DEMO-MX-01", "Hazard_Location": "Mixer bowl", "Hazard_Description": "DEMO pinch point at bowl tilt", "Potential_Consequence": "Hand injury", "Severity": 4, "Likelihood": 3, "Existing_Controls": "Interlocked guard", "LOTO_Required": "Yes", "Corrective_Action": "Verify interlock weekly", "Owner": MNT, "Due_Date": d(2026, 11, 20), "Status": "Open"},
        {"Dataset": D, "Step_ID": "C-03", "Hazard_Location": "Pre-weigh room", "Hazard_Description": "DEMO lifting 50 lb liners", "Potential_Consequence": "Back strain", "Severity": 3, "Likelihood": 4, "Ergonomic": "Yes", "Corrective_Action": "Evaluate 40 lb liner limit / lift assist", "Owner": SUP, "Due_Date": d(2026, 12, 15), "Status": "In progress"},
        {"Dataset": D, "Step_ID": "F-02", "Asset_No": "DEMO-SF-01", "Hazard_Location": "Freezer door", "Hazard_Description": "DEMO ice build-up on floor at freezer exit", "Potential_Consequence": "Slip and fall", "Severity": 4, "Likelihood": 4, "Slip_Trip_Fall": "Yes", "Corrective_Action": "Door heater repair", "Owner": MNT, "Due_Date": d(2026, 12, 5), "Status": "Open"},
    ]
    data["CILT"] = [
        {"Asset_No": "DEMO-MX-01", "Step_ID": "D-06", "Type": "Inspect", "Point_Description": "DEMO bowl scraper blade wear", "Standard_Method": "No nicks, gap <2 mm", "Frequency_Days": 1, "Time_Min": 2, "Responsible": "Operator (white tag)", "Last_Done": d(2026, 11, 27)},
        {"Asset_No": "DEMO-MX-01", "Step_ID": "D-06", "Type": "Lubricate", "Point_Description": "DEMO tilt pivot grease points (2)", "Standard_Method": "Food-grade grease, 2 pumps", "Frequency_Days": 7, "Time_Min": 5, "Responsible": "Operator (white tag)", "Last_Done": d(2026, 11, 16)},
        {"Asset_No": "DEMO-SF-01", "Step_ID": "F-02", "Type": "Clean", "Point_Description": "DEMO belt and infeed guides", "Standard_Method": "Per SSOP", "Frequency_Days": 1, "Time_Min": 20, "Responsible": "Operator (white tag)", "Last_Done": d(2026, 11, 30)},
        {"Asset_No": "DEMO-SF-01", "Step_ID": "F-03", "Type": "Centerline", "Point_Description": "DEMO belt speed set-point", "Standard_Method": "HMI = recipe value", "Frequency_Days": 1, "Time_Min": 1, "Responsible": "Operator (white tag)", "Last_Done": d(2026, 11, 30)},
        {"Asset_No": "DEMO-CV-01", "Step_ID": "F-01", "Type": "Tighten", "Point_Description": "DEMO transfer plate bolts", "Standard_Method": "Match marks aligned", "Frequency_Days": 7, "Time_Min": 3, "Responsible": "Maintenance (red tag)", "Hard_to_Access": "Yes"},
    ]
    data["Defect_Tags"] = [
        {"Dataset": D, "Date_Found": d(2026, 11, 3), "Asset_No": "DEMO-MX-01", "Step_ID": "D-06", "Tag_Type": "Maintenance (red tag)", "Abnormality": "Contamination source", "Description": "DEMO worn scraper blade", "Found_By": SUP, "Owner": MNT, "Due_Date": d(2026, 11, 10), "Closed_Date": d(2026, 11, 9)},
        {"Dataset": D, "Date_Found": d(2026, 11, 12), "Asset_No": "DEMO-CV-01", "Step_ID": "F-01", "Tag_Type": "Maintenance (red tag)", "Abnormality": "Basic condition not met", "Description": "DEMO transfer plate misaligned", "Found_By": SUP, "Owner": MNT, "Due_Date": d(2026, 11, 20)},
        {"Dataset": D, "Date_Found": d(2026, 11, 18), "Asset_No": "DEMO-SF-01", "Step_ID": "F-02", "Tag_Type": "Operator (white tag)", "Abnormality": "Hard-to-access area", "Description": "DEMO cannot reach belt tensioner for inspection", "Found_By": CI, "Owner": SUP, "Due_Date": d(2026, 12, 18)},
        {"Dataset": D, "Date_Found": d(2026, 11, 24), "Asset_No": "DEMO-SF-01", "Step_ID": "F-02", "Tag_Type": "Maintenance (red tag)", "Abnormality": "Minor flaw", "Description": "DEMO door gasket torn", "Found_By": QA, "Owner": MNT, "Due_Date": d(2026, 12, 4)},
    ]
    t = dt.datetime
    data["Breakdowns"] = [
        {"Dataset": D, "Asset_No": "DEMO-SF-01", "Step_ID": "F-02", "Start": t(2026, 9, 14, 8, 0), "End": t(2026, 9, 14, 10, 30), "Failure_Mode": "DEMO belt drive trip", "Work_Order": "DEMO-WO-1", "Data_Source": "Redzone"},
        {"Dataset": D, "Asset_No": "DEMO-SF-01", "Step_ID": "F-02", "Start": t(2026, 10, 7, 13, 0), "End": t(2026, 10, 7, 14, 0), "Failure_Mode": "DEMO belt drive trip", "Work_Order": "DEMO-WO-2", "Data_Source": "Redzone"},
        {"Dataset": D, "Asset_No": "DEMO-SF-01", "Step_ID": "F-02", "Start": t(2026, 11, 11, 6, 30), "End": t(2026, 11, 11, 8, 0), "Failure_Mode": "DEMO evaporator icing", "Work_Order": "DEMO-WO-3", "Data_Source": "Paper work order"},
        {"Dataset": D, "Asset_No": "DEMO-MX-01", "Step_ID": "D-06", "Start": t(2026, 8, 20, 9, 0), "End": t(2026, 8, 20, 12, 0), "Failure_Mode": "DEMO bowl tilt hydraulic leak", "Work_Order": "DEMO-WO-4", "Data_Source": "Maintenance record"},
        {"Dataset": D, "Asset_No": "DEMO-MX-01", "Step_ID": "D-06", "Start": t(2026, 11, 2, 7, 0), "End": t(2026, 11, 2, 8, 0), "Failure_Mode": "DEMO motor overload", "Work_Order": "DEMO-WO-5", "Data_Source": "Redzone"},
    ]
    data["Projects"] = [
        {"Dataset": D, "Title": "DEMO mixer discharge residue reduction", "Problem_Statement": "15 lb dough left per batch", "Step_ID": "D-09", "Asset_No": "DEMO-MX-01", "GPS_Pillar": "VO - Value Optimization", "Owner": SUP, "Stage": "Finance Verified", "Financial_Category": "Hard savings",
         "Baseline_Start": d(2026, 6, 1), "Baseline_End": d(2026, 6, 30), "Perf_Measure": "lb residue per batch", "Baseline_Perf": 15, "Target_Perf": 7, "Post_Start": d(2026, 8, 1), "Post_End": d(2026, 8, 31), "Actual_Perf": 8,
         "Annual_Volume_Normalized": 3024, "Rate_ID": "D-R02", "Estimated_Annual_$": 12474, "Implemented_Annualized_$": 11642, "Verified_Annualized_$": 11642, "One_Off_Cost_$": 4500, "Recurring_Cost_$": 0,
         "Finance_Reviewer": FIN, "Validation_Date": d(2026, 10, 15), "Evidence": "DEMO Redzone + scale study", "Sustain_Review_Date": d(2027, 1, 15)},
        {"Dataset": D, "Title": "DEMO startup scrap standard work", "Problem_Statement": "120 lb dough scrapped at startup", "Step_ID": "D-06", "GPS_Pillar": "VO - Value Optimization", "Owner": SUP, "Stage": "Implementation", "Financial_Category": "Hard savings",
         "Baseline_Start": d(2026, 9, 1), "Baseline_End": d(2026, 9, 30), "Perf_Measure": "lb scrap per startup", "Baseline_Perf": 120, "Target_Perf": 48, "Estimated_Annual_$": 5987, "Implemented_Annualized_$": 5000, "One_Off_Cost_$": 800},
        {"Dataset": D, "Title": "DEMO spiral infeed jam elimination", "Problem_Statement": "30 min/shift minor stops at infeed", "Step_ID": "F-01", "Asset_No": "DEMO-CV-01", "GPS_Pillar": "AM - Autonomous Maintenance", "Owner": MNT, "Stage": "Analyzed", "Financial_Category": "Capacity recovery",
         "Baseline_Start": d(2026, 10, 1), "Baseline_End": d(2026, 10, 20), "Perf_Measure": "min stops per shift", "Baseline_Perf": 30, "Target_Perf": 18, "Estimated_Annual_$": 60480, "One_Off_Cost_$": 15000},
        {"Dataset": D, "Title": "DEMO dough temperature control", "Problem_Statement": "Weekly batch scrapped for temperature", "Step_ID": "D-07", "GPS_Pillar": "Quality", "Owner": QA, "Stage": "Results Measured", "Financial_Category": "Hard savings",
         "Baseline_Start": d(2026, 7, 1), "Baseline_End": d(2026, 7, 31), "Perf_Measure": "batches scrapped per week", "Baseline_Perf": 1, "Target_Perf": 0.25, "Post_Start": d(2026, 10, 1), "Post_End": d(2026, 10, 31), "Actual_Perf": 0.3,
         "Estimated_Annual_$": 12870, "Implemented_Annualized_$": 11000, "One_Off_Cost_$": 2200, "Recurring_Cost_$": 300},
        {"Dataset": D, "Title": "DEMO chilled water upgrade", "Problem_Statement": "Water too warm in summer", "Step_ID": "D-03", "GPS_Pillar": "PM - Planned Maintenance", "Owner": MNT, "Stage": "Identified", "Financial_Category": "Cost avoidance", "Estimated_Annual_$": 6000, "One_Off_Cost_$": 25000},
    ]
    data["Loss_Allocation"] = [
        {"Project_ID": "PRJ-0001", "Loss_ID": "LOS-0002", "Allocation_Pct": 1.0},
        {"Project_ID": "PRJ-0002", "Loss_ID": "LOS-0001", "Allocation_Pct": 0.6},
        {"Project_ID": "PRJ-0003", "Loss_ID": "LOS-0004", "Allocation_Pct": 1.0},
        {"Project_ID": "PRJ-0004", "Loss_ID": "LOS-0006", "Allocation_Pct": 0.75},
        {"Project_ID": "PRJ-0005", "Loss_ID": "LOS-0006", "Allocation_Pct": 0.4, "Notes": "DEMO: deliberately over-allocated to show the check"},
    ]
    data["Savings_Monthly"] = [
        {"Project_ID": "PRJ-0001", "Month": d(2026, m, 1), "Realized_$": 970, "Evidence": "DEMO month-end yield report", "Verified_By": FIN}
        for m in (8, 9, 10, 11)
    ] + [{"Project_ID": "PRJ-0004", "Month": d(2026, 11, 1), "Realized_$": 900, "Evidence": "DEMO pending", "Notes": "Awaiting Finance"}]
    data["Actions"] = [
        {"Dataset": D, "Source_Type": "Waste observation", "Source_ID": "LOS-0002", "Problem_Statement": "DEMO bowl residue", "Required_Action": "Replace scraper blade and add to CIL", "Owner": MNT, "Supporting_Dept": "Production", "Step_ID": "D-09", "Priority": "2 - High", "Assigned_Date": d(2026, 7, 6), "Due_Date": d(2026, 7, 20), "Status": "Verified effective", "Completion_Date": d(2026, 7, 18), "Evidence": "DEMO photo PHO-demo", "Effectiveness_Verified_By": CI, "Financial_Impact_$": 11642, "GPS_Pillar": "VO - Value Optimization"},
        {"Dataset": D, "Source_Type": "Waste observation", "Source_ID": "LOS-0001", "Problem_Statement": "DEMO startup scrap", "Required_Action": "Write startup standard work and train crew", "Owner": SUP, "Step_ID": "D-06", "Priority": "2 - High", "Assigned_Date": d(2026, 10, 5), "Due_Date": d(2026, 11, 13), "Status": "In progress", "GPS_Pillar": "VO - Value Optimization"},
        {"Dataset": D, "Source_Type": "Defect tag", "Source_ID": "TAG-0002", "Problem_Statement": "DEMO infeed plate misaligned", "Required_Action": "Realign transfer plate, add match marks", "Owner": MNT, "Step_ID": "F-01", "Priority": "1 - Critical", "Assigned_Date": d(2026, 11, 12), "Due_Date": d(2026, 11, 20), "Status": "Open", "GPS_Pillar": "AM - Autonomous Maintenance"},
        {"Dataset": D, "Source_Type": "Safety risk", "Source_ID": "RSK-0003", "Problem_Statement": "DEMO ice at freezer exit", "Required_Action": "Repair door heater", "Owner": MNT, "Step_ID": "F-02", "Priority": "1 - Critical", "Assigned_Date": d(2026, 11, 24), "Due_Date": d(2026, 12, 5), "Status": "Open", "GPS_Pillar": "Safety"},
        {"Dataset": D, "Source_Type": "Food safety", "Source_ID": "HAZ-0004", "Problem_Statement": "DEMO CCP status unverified", "Required_Action": "FS team to confirm whether core temp is a CCP", "Owner": QA, "Step_ID": "F-06", "Priority": "2 - High", "Assigned_Date": d(2026, 11, 2), "Due_Date": d(2026, 11, 27), "Status": "Open", "GPS_Pillar": "Quality"},
        {"Dataset": D, "Source_Type": "Waste observation", "Source_ID": "LOS-0007", "Problem_Statement": "DEMO broken product", "Required_Action": "Study discharge drop height", "Owner": CI, "Step_ID": "F-07", "Priority": "3 - Medium", "Assigned_Date": d(2026, 11, 25), "Due_Date": d(2026, 12, 18), "Status": "Open", "GPS_Pillar": "VO - Value Optimization"},
        {"Dataset": D, "Source_Type": "Pillar gate", "Source_ID": "GAT-0002", "Problem_Statement": "DEMO AM step 1", "Required_Action": "Complete initial clean on DEMO-MX-01", "Owner": SUP, "Step_ID": "D-06", "Priority": "3 - Medium", "Assigned_Date": d(2026, 9, 1), "Due_Date": d(2026, 10, 30), "Status": "Complete", "Completion_Date": d(2026, 10, 28), "Evidence": "DEMO checklist", "GPS_Pillar": "AM - Autonomous Maintenance"},
        {"Dataset": D, "Source_Type": "Line walk", "Problem_Statement": "DEMO pre-weigh kit errors", "Required_Action": "Kit checklist at pre-weigh", "Owner": SUP, "Step_ID": "C-07", "Priority": "3 - Medium", "Assigned_Date": d(2026, 11, 10), "Due_Date": d(2026, 11, 24), "Status": "Open", "GPS_Pillar": "VO - Value Optimization"},
    ]
    data["Evidence_Log"] = [
        {"Photo_ID": "PHO-DEMO-1", "Dataset": D, "Linked_Record_Type": "Waste observation", "Linked_Record_ID": "LOS-0002", "Asset_No": "DEMO-MX-01", "Icon_ID": "mixer", "Step_ID": "D-09", "Category": "Before improvement", "Caption": "DEMO residue in bowl (no image - demo record)", "Date_Taken": d(2026, 6, 15), "Taken_By": CI, "Responsible": SUP, "Verification_Status": "Active", "File_Link": "(demo - no file)"},
        {"Photo_ID": "PHO-DEMO-2", "Dataset": D, "Linked_Record_Type": "Waste observation", "Linked_Record_ID": "LOS-0002", "Asset_No": "DEMO-MX-01", "Icon_ID": "mixer", "Step_ID": "D-09", "Category": "After improvement", "Caption": "DEMO bowl after new scraper", "Date_Taken": d(2026, 8, 20), "Taken_By": CI, "Verification_Status": "Active"},
    ]
    data["Revision_Log"] = [
        {"Date": d(2026, 10, 15), "Sheet": "Projects", "Record_ID": "PRJ-0001", "Change_Summary": "DEMO verified savings approved by Finance", "Changed_By": CI, "Status": "Approved", "Approver": FIN, "Approval_Date": d(2026, 10, 15)},
    ]
    return data


DEMO_STEPS = {
    "C-02": dict(Description="[DEMO] Weigh minor ingredients into labelled liners", Process_Owner=SUP, Supplier="Warehouse",
                 Input="Minor ingredients, liners", Output="Weighed minors kit", Customer="Mixing", SOP_No="DEMO-SOP-01",
                 Verified_By=CI, Asset_No="DEMO-SCL-02", Status="Active", Department="Production"),
    "C-03": dict(Description="[DEMO] Weigh major ingredients", Process_Owner=SUP, Supplier="Warehouse", Input="Flour bags, sugar",
                 Output="Weighed majors", Customer="Mixing", Asset_No="DEMO-SCL-01", Status="Active", Department="Production"),
    "C-07": dict(Description="[DEMO] Assemble batch kit", Process_Owner=SUP, Status="Active", Department="Production"),
    "D-06": dict(Description="[DEMO] Mix dough to recipe time/temperature", Process_Owner=SUP, Supplier="Pre-weigh",
                 Input="Batch kit, water, fat", Input_Req="Correct kit, water 45-50 F", Output="Dough batch",
                 Output_Req="Dough temp 68-76 F", Customer="Forming", SOP_No="DEMO-SOP-02", Verified_By=CI,
                 Asset_No="DEMO-MX-01", Status="Active", Department="Production"),
    "D-07": dict(Description="[DEMO] Check dough temperature", Process_Owner=QA, Status="Active", Asset_No="DEMO-MX-01"),
    "D-09": dict(Description="[DEMO] Tilt bowl and discharge dough", Process_Owner=SUP, Status="Active", Asset_No="DEMO-MX-01"),
    "F-01": dict(Description="[DEMO] Transfer product onto spiral belt", Process_Owner=SUP, Status="Active", Asset_No="DEMO-CV-01"),
    "F-02": dict(Description="[DEMO] Freeze product in spiral", Process_Owner=MNT, Supplier="Forming", Input="Formed product",
                 Output="Frozen product", Output_Req="Core temp at or below 0 F", Customer="Packaging",
                 SOP_No="DEMO-SOP-03", Verified_By=CI, Asset_No="DEMO-SF-01", Status="Active", Department="Production"),
    "F-04": dict(Process_Owner=MNT, Status="Active", Asset_No="DEMO-SF-01"),
    "F-06": dict(Process_Owner=QA, Status="Active"),
    "F-07": dict(Process_Owner=SUP, Status="Active", Asset_No="DEMO-SF-01"),
    "E-06": dict(Status="Not applicable", Description="[DEMO] example of a step ruled out on the line walk"),
}


def enrich_steps(rows):
    out = []
    for r in rows:
        r = dict(r)
        r.update(DEMO_STEPS.get(r["Step_ID"], {}))
        if r["Step_ID"] == "F-01":
            r["Map_State"] = "Both"
        out.append(r)
    # future-state example: combine C-07 kit check into C-08 (C-07 current only)
    for r in out:
        if r["Step_ID"] == "C-07":
            r["Map_State"] = "Current"
    return out


def enrich_pillars(rows):
    rows = [dict(r) for r in rows]
    rows[0].update({"Owner": MNT, "Deployment_Scope": "DEMO model equipment", "Model_Equipment": "DEMO-MX-01",
                    "Current_Step": 2, "Next_Milestone": "DEMO step 2 audit", "Target_Date": d(2027, 2, 15),
                    "Approval_Status": "In progress", "Official_Maturity": "Not assessed"})
    rows[2].update({"Owner": CI, "Deployment_Scope": "DEMO Nugget Line losses", "Current_Step": 1})
    return rows


def enrich_gates(rows):
    rows = [dict(r) for r in rows]
    rows[0].update({"Status": "Approved", "Approved_By": CI, "Approval_Date": d(2026, 9, 30), "Evidence_Link": "DEMO checklist", "Owner": MNT})
    rows[1].update({"Status": "Complete - awaiting approval", "Evidence_Link": "DEMO photos", "Owner": SUP, "Target_Date": d(2026, 11, 15)})
    rows[2].update({"Status": "In progress", "Owner": MNT})
    return rows


def fill_vsm(ws):
    # Process, Step, info, transport | CUR: CT, C/O, uptime, ops, inv, VA, NNVA | FUT: same
    rows = [
        ("DEMO Pre-weigh", "C-03", "Daily schedule (paper)", 120, (9.0, 0, 0.98, 2, 6000, 2.0, 3.0), (7.0, 0, 0.98, 2, 2000, 2.0, 2.0)),
        ("DEMO Mixing", "D-06", "Batch ticket", 40, (5.0, 20, 0.88, 1, 3000, 3.0, 1.0), (4.5, 10, 0.93, 1, 1500, 3.0, 0.5)),
        ("DEMO Forming", "E-02", "Speed set-point", 15, (0.2, 15, 0.92, 2, 2000, 0.1, 0.05), (0.2, 10, 0.95, 2, 1000, 0.1, 0.05)),
        ("DEMO Spiral freezing", "F-02", "Redzone", 10, (0.25, 0, 0.90, 1, 30000, 0.2, 0.0), (0.22, 0, 0.94, 1, 30000, 0.2, 0.0)),
        ("DEMO Packaging", "H-01", "Pack order", 25, (0.22, 25, 0.85, 4, 8000, 0.05, 0.05), (0.2, 15, 0.9, 3, 4000, 0.05, 0.05)),
    ]
    for k, (p, s, info, ft, cur, fut) in enumerate(rows):
        r = 10 + k
        ws[f"A{r}"], ws[f"B{r}"], ws[f"C{r}"], ws[f"D{r}"] = p, s, info, ft
        for j, v in enumerate(cur):
            ws.cell(row=r, column=5 + j, value=v)
        for j, v in enumerate(fut):
            ws.cell(row=r, column=14 + j, value=v)
