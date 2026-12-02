# Workbook acceptance test results — 2026-12-02

**41 of 41 checks passed.** Recalculated with LibreOffice 24.2.7.2 (headless).

| Result | Check | Detail |
|---|---|---|
| PASS | LIVE: no formula errors (except NA() chart gaps) |  |
| PASS | DEMO: no formula errors (except NA() chart gaps) |  |
| PASS | All 37 sheets present in both files |  |
| PASS | LIVE: no demo records in any register |  |
| PASS | LIVE: loss / savings / OEE / yield tiles read 'Pending Data' (not 0) | ['Pending Data', 'Pending Data', 'Pending Data', 'Pending Data', 'Pending Data', 'Pending Data', 'Pending Data', 'Pendin |
| PASS | LIVE: 101 preloaded steps, all Pending Verification | 101 steps |
| PASS | LIVE: no baking / frying / cooking / protein steps preloaded |  |
| PASS | LIVE: one 10-hour shift, Mon-Fri; annual days = 52x5 = 260 |  |
| PASS | DEMO: annual operating days = 52x5 - 8 holidays = 252 | 252 |
| PASS | DEMO: every annualized loss = qty x frequency x days x rate |  |
| PASS | DEMO: identified losses exclude the duplicate record (LOS-0008) | 234408.8 vs 234408.80 |
| PASS | DEMO: potential savings = sum(loss x recoverable %) | 111448.32 vs 111448.32 |
| PASS | DEMO: loss tree areas reconcile to total | 234408.8 |
| PASS | DEMO: loss tree categories reconcile to total |  |
| PASS | DEMO: Pareto top losses sorted descending, cumulative ends at 100% | 8 losses |
| PASS | DEMO: OEE = A x P x Q matches independent calculation for each step |  |
| PASS | DEMO: bottleneck = lowest demonstrated lb/hr (F-02), not lowest OEE (D-06) | OEE {'D-06': 0.622222222222222, 'F-02': 0.71358024691358} |
| PASS | DEMO: Line OEE tile = OEE at Settings step F-02 | 0.71358024691358 |
| PASS | DEMO: unexplained variance = raw - good - scrap - giveaway - dWIP (rework excluded) |  |
| PASS | DEMO: yield tile = total good / total raw | 0.91875 |
| PASS | DEMO: PRJ-0001 measured savings = (15-8) x 3024 x $0.55 |  |
| PASS | DEMO: PRJ-0001 payback = 4500 / 11642 x 12 months |  |
| PASS | DEMO: only PRJ-0001 counts to target (verified, hard, reviewer, evidence) |  |
| PASS | DEMO: LOS-0006 claimed 75% + 40% is flagged as over-allocated |  |
| PASS | DEMO: hard savings projected 31,331 / approved 31,331 / implemented 27,642 / verified 11,642 |  |
| PASS | DEMO: realized FYTD counts only Finance-verified months (4 x 970) |  |
| PASS | DEMO: capacity recovery reported separately, not in hard savings |  |
| PASS | DEMO: target achievement = 11,642 / 300,000 |  |
| PASS | DEMO: open / overdue action counts | 6 / Overdue: 4 |
| PASS | DEMO: spiral freezer MTBF = (2000 - 5 h) / 3 and MTTR = 5/3 h |  |
| PASS | DEMO: process map shows first receiving step and arrows |  |
| PASS | DEMO: scorecard row for Demo Supervisor populated |  |
| PASS | DEMO: Data_Checks counts flags (> 0 with demo issues) | 33 |
| PASS | Toggle: Include demo = No removes demo records from every total |  |
| PASS | Map: C-07 (current-only) disappears from the future-state map |  |
| PASS | Map: financial overlay shows $ per step (D-09 = $24,948/yr) | D · Mixing & Dough Preparation  ▼ Ingredient loading
D-01 · No loss data → Flour dosing
D-02 · No loss data → Liquid dos |
| PASS | Reorder: swapping Seq moves steps on the map; connections stay valid |  |
| PASS | Validation: duplicate Seq in an area is flagged |  |
| PASS | Edit once, update everywhere: doubling LOS-0001 qty updates register, step, tree, dashboard |  |
| PASS | Validation: negative quantity excluded and flagged; good > total flagged |  |
| PASS | LIVE: entering the target fills the target tile; achievement stays Pending until projects exist |  |

Not tested here: rendering in Microsoft Excel desktop / iPad / web (charts, conditional formatting, picture-in-cell), SharePoint co-authoring, printing to paper.
