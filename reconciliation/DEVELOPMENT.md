# Development log · reconciliation v0.3.1

The reconciliation workflow links customer orders to invoice balances and bank receipts. A reviewer can trace each decision back to the source rows. All published fixtures are synthetic.

## Changes and release checks

| Step | Decision | What passed |
|---|---|---|
| 1. Reproduce the baseline | Freeze the existing rules and reference outputs. | 23 rule checks passed. Development coverage started at 9/21. |
| 2. Validate imports | Enforce the 40-column parser limit, map three additional headers, preserve text IDs and reject duplicate normalized fields. Aggregate payments before joining invoices in SQL. | [SQLite](evidence/sql.txt) found eight invoices totaling ¥14,200, duplicate R06 and orphan R08. |
| 3. Explain the balance | Keep unassigned orders, separate overpayments, reject conflicting channel maps and link exceptions back to their source rows. | Development checks reached 17/21. Measurable open receivables were ¥3,000 dealer, ¥1,000 direct and ¥600 online. |
| 4. Integrate FastAPI | Serve the same static HTML at /reconcile. Verify offline and served exports byte by byte. | [HTTP checks](evidence/http.json) passed. A [tampered result](evidence/negative.json) with one false clear failed the grader. |
| 5. Control source totals | Support independent raw counts and amounts. Invalidate stale results, prevent late uploads from replacing newer input and generate a summary of eight observed figures. | [21/21 development checks](evidence/rules.txt). No inferred causes or cash forecasts. |
| 5B. Fix unsafe imports | The first pass failed 4 of 50 cases. Reversal, void, direction and refund columns could be ignored. Block unmodeled fields and require upstream confirmation. | [55/55 final scenarios](SCENARIOS.md), including a warning on same-day equal receipts with distinct bank references. |
| 6. Freeze and reproduce | Check the ZIP against the served file, then run browser, service, fixed and generated cases. | [74/74 legacy rows](evidence/browser.json) matched and [5,400 generated rows](evidence/fresh.json) matched separately. The repository suite includes two additional route checks. |
| 7. Human acceptance | Observe an independent operator on the target Mac. Check accuracy, time and authorization separately. | **Pending.** No client data, field timing or ROI claim. |

## Why the payer check matters

R07 has the right invoice number and amount for F007, yet its payer C99 differs from C07. The invoice remains under review. Balances on held invoices are blank. Amounts are integer cents. At the sample cutoff of 2026-11-30 the controls reconcile as follows.

- ¥14,200 billed = ¥11,700 eligible + ¥2,500 held.
- ¥12,640 in raw receipts = ¥7,200 applied + ¥4,840 held + ¥600 after cutoff.
- ¥11,700 − ¥7,200 = ¥4,600 outstanding − ¥100 overpaid.

## Fixed benchmark

| Method | Correct clears | False clears | Missed clears | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| Last matching receipt | 600 | 70 | 120 | 89.6% | 83.3% |
| Sum by invoice ID | 720 | 30 | 0 | 96.0% | 100% |
| Guarded rules | 720 | 0 | 0 | 100% | 100% |

The [fixed benchmark](benchmark/measured.json) includes 1,000 invoices and 1,140 receipts. Precision divides correct clears by predicted clears. Recall divides them by 720 true clears. Total absolute error was zero cents on 910 comparable invoices. The 90 held invoices have no numeric balance. The original guarded rules already achieved this result. The comparison measures matching strategies on this dataset.

[Four seeded batches](tools/fresh.py) define the expected outcomes before invoking the JavaScript engine. Across 2,400 invoices and 3,000 receipts, checks cover status, amounts, days overdue, receipt classifications and channel totals. These are simulated scenarios. Unknown client practices can still introduce errors.

## Repeatability

The release benchmark scales the fixed set by ten with distinct IDs. The browser loads 10,000 invoices and 11,400 receipts before timing. Two warm-ups precede 20 runs. Each run must return 7,200 clears and 1,500 held receipts. The 19th sorted time must be at most 3 seconds.

- [Frozen release](evidence/speed.json) · P95 153.6 ms.
- [After extraction](evidence/speed-repeat.json) · P95 191.2 ms.
- [Repository layout](evidence/speed-repository.json) · P95 119.5 ms.

These Linux x64 headless Chrome measurements span button activation through two animation frames. File selection, reading, export and human review are excluded. The Node engine benchmark has different timing boundaries. Only synthetic demonstrations have been assessed. The MySQL bridge and target Mac remain unverified.

See the [run instructions](README.md) for the offline and full regression commands. The automated checks include an [endpoint test](../agent/tests/test_reconciliation.py) and a [download parity check](tools/check_download.py). Generated results stay out of source control.
