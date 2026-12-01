# Process Flow workbook — acceptance tests 2026-12-01

**18 of 18 checks passed** (LibreOffice headless recalculation).

| Result | Check | Detail |
|---|---|---|
| PASS | LIVE: no formula errors |  |
| PASS | DEMO: no formula errors |  |
| PASS | Only process-flow and waste-point sheets (11) | README, Process_Map, Process_Steps, Waste_Points, Waste_Summary, Equipment, Icon_Library, Photo_Log, Cost_Rate |
| PASS | LIVE: 101 preloaded steps, all Pending Verification |  |
| PASS | LIVE: no baking / frying / cooking / protein steps |  |
| PASS | LIVE: no demo records |  |
| PASS | LIVE: empty waste summary shows 0 points and 'Pending Data' $ (not $0) |  |
| PASS | LIVE: map draws all 10 areas |  |
| PASS | DEMO: annualized $ = qty x frequency x 252 days x rate for every point |  |
| PASS | DEMO: duplicate excluded from count and $ | 8 points, 234408.8 |
| PASS | DEMO: area totals reconcile |  |
| PASS | DEMO: waste-point count per step matches the register | {'D-06': 1, 'D-09': 1, 'C-07': 1, 'F-01': 1, 'F-04': 1, 'D-07': 1, 'F-07': 1, 'C-02': 1} |
| PASS | Map overlay 'Waste points' shows the count on D-09 (duplicate excluded -> 1) |  |
| PASS | Map overlay 'Waste $ per year' shows $ per step |  |
| PASS | Map: current-only step C-07 hidden in future state |  |
| PASS | Reorder: swapping Seq swaps map positions; connections stay valid |  |
| PASS | Adding a waste point without $ counts it on the step and map, $ stays Pending |  |
| PASS | Include demo = No removes demo points from the summary |  |

Not tested here: Microsoft Excel rendering (charts, colours, picture-in-cell), SharePoint co-authoring.
