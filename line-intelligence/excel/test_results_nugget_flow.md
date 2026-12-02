# Nugget Line Process Flow workbook — acceptance tests 2026-12-02

**25 of 25 checks passed** (LibreOffice headless recalculation).

| Result | Check | Detail |
|---|---|---|
| PASS | Blank file: no formula errors |  |
| PASS | Seven visible tabs (START, LINE_DIAGRAM, PROCESS_MAP, STEPS, WASTE_POINTS, FINANCE_VALIDATION, SUMMARY) |  |
| PASS | Nugget Line only: 32 steps in 6 areas, all 'To confirm' |  |
| PASS | No receiving, shipping, baking, frying or cooking steps |  |
| PASS | Blank file shows 'Not estimated yet' / 'None yet', never $0 |  |
| PASS | Map shows all 6 areas with every step in order |  |
| PASS | Filled file: no formula errors |  |
| PASS | Estimated $/yr = how much × how often × days × cost (controller cost or estimate) | [25740, 17160, 11440, 4160, 93.6, None, 8320] |
| PASS | Cost basis shows 'Controller standard' vs 'Estimate' |  |
| PASS | Finance status flow: Validated / Validated (adjusted) / Awaiting / Ready to send / Needs $ / Rejected | ['Validated', 'Validated (adjusted)', 'Awaiting controller', 'Ready to send', 'Ready to send', 'Needs $ estima |
| PASS | Validated $/yr = estimate if Validated, controller's $ if Adjusted |  |
| PASS | Controller summary: validated $ and count | (2, 37740) |
| PASS | Controller summary: total estimated excludes rejected | (6, 58593.6) |
| PASS | Controller summary: share validated = validated $ / estimated $ |  |
| PASS | Controller review list = Ready to send + Awaiting, largest $ first | ['WP-003', 'WP-004', 'WP-005'] |
| PASS | Summary tiles: points (rejected excluded), estimated $, validated $, potential savings |  |
| PASS | Summary 'Steps with waste' counts steps, excludes 'Not used' | 6 of 31 |
| PASS | By-area $ reconciles |  |
| PASS | Map area total for Mixing shows points, estimated and validated $ | 2 waste point(s) / $42,900/yr estimated / $37,740/yr validated |
| PASS | Map step box shows waste count, $/yr and ✔ validated | → Dough discharge & transfer / MX-06 / ⚠ 1 waste · $25,740/yr · ✔ $25,740 |
| PASS | Map greys out a 'Not used' step |  |
| PASS | Checks: missing photo flagged; good rows clean |  |
| PASS | Checks: adjusted without $ / name / date-sent are flagged | Controller name and date needed; Enter controller $/yr; Enter date sent to controller; Add photo link; |
| PASS | Checks: unit not matching the cost item is flagged |  |
| PASS | Changing the calendar on FINANCE_VALIDATION re-annualizes every waste point |  |

Not tested here: Microsoft Excel rendering (colours, symbols, charts, input tips), SharePoint co-authoring.
