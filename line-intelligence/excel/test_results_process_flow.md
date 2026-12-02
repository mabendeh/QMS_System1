# Process Flow & Waste Points workbook — acceptance tests 2026-12-02

**30 of 30 checks passed** (LibreOffice headless recalculation).

| Result | Check | Detail |
|---|---|---|
| PASS | LIVE: no formula errors |  |
| PASS | DEMO: no formula errors |  |
| PASS | Only process-flow and waste-point sheets (11) |  |
| PASS | LIVE: 101 preloaded steps, all Pending Verification |  |
| PASS | LIVE: no baking / frying / cooking / protein steps |  |
| PASS | LIVE: no demo records |  |
| PASS | LIVE: every checklist waste point references a real step |  |
| PASS | LIVE: 95 potential waste points to verify, 0 confirmed, $ = Pending Data (never $0) |  |
| PASS | LIVE: To_Verify count per step = checklist points at that step |  |
| PASS | LIVE: map opens on the 'Waste points' overlay and shows '? n to verify' |  |
| PASS | LIVE: area total column filled for all 10 areas |  |
| PASS | DEMO: annualized $ = qty x frequency x 252 days x rate; duplicates marked |  |
| PASS | DEMO: confirmed / to-verify / not-found counts | 8/91/2 |
| PASS | DEMO: confirmed loss and recoverable $ (duplicates, potential and not-found excluded) | 234408.8 / 111448.32 |
| PASS | DEMO: verification progress = checked checklist points / all checklist points |  |
| PASS | DEMO: area table reconciles to totals |  |
| PASS | DEMO: confirmed waste points per step match the register | {'D-06': 1, 'D-09': 1, 'C-07': 1, 'F-01': 1, 'F-04': 1, 'D-07': 1, 'F-07': 1, 'C-02': 1} |
| PASS | DEMO map 'Waste points': D-09 shows '⚠ 1 confirmed', D-01 shows '? 2 to verify' |  |
| PASS | DEMO map: area D total shows confirmed points and $/yr | ⚠ 3 confirmed
? 11 to verify
$64,460/yr |
| PASS | DEMO map: top-10 potential losses panel matches Waste_Summary (largest = WST-0004) |  |
| PASS | Overlay 'Potential loss ($/yr)': D-09 shows loss and recoverable $ | D · Mixing & Dough Preparation  ▼ Ingredient loading
D-01 · No $ yet → Flour dosing
D-02 · No $ yet → Liquid d |
| PASS | Confirming a checklist point moves it from 'to verify' to confirmed and adds its $ everywhere |  |
| PASS | Estimating $ on an unverified point shows 'est. … unverified' on the map but is NOT added to confirmed $ |  |
| PASS | Marking a checklist point 'Not found' removes it from the map and counts |  |
| PASS | Map: current-only step C-07 hidden in future state |  |
| PASS | Reorder: swapping Seq swaps map positions; connections stay valid |  |
| PASS | Validation: Seq outside 1-14 is flagged |  |
| PASS | Adding a new waste point (Verification blank) counts as confirmed, $ stays Pending, flags 'No photo' |  |
| PASS | Include demo = No removes demo points; generic checklist points remain |  |
| PASS | Helper columns hidden on Process_Steps | [] |

Not tested here: Microsoft Excel rendering (charts, colours, input tips, picture-in-cell), SharePoint co-authoring.
