# Invoice collection metric contract (v1)

This is a new, explicit invoice-grain reporting interface, not a silent redefinition of the historical O2C benchmark. Install after database setup with `mysql [options] < sql/05-kpi/collection_metrics.sql`, then call `CALL sp_collection_kpis_as_of('2024-07-01','2024-09-30');`.

| Metric | Population and definition |
|---|---|
| As-of scope | Positive-value invoices issued through the end of as-of day; payments through end of that day. Future-issued invoices and zero-value invoices excluded. |
| First-payment time | Period invoice cohort with an observed first receipt, excluding invoices with a prepayment. Calendar-day difference from invoice issue. |
| Full settlement time | Period invoice cohort whose cumulative receipts meet/exceed invoice value by cutoff, excluding prepayments. First timestamp reaching the threshold, not last receipt. |
| Open AR | Sum of positive remaining invoice balances, including invoices from previous periods. |
| Overpayment | Positive excess receipts per invoice, tracked separately rather than offset against another invoice's balance. |
| Overdue AR | Open AR where due date is strictly before the as-of date. |
| DSO invoice-value proxy | Ending open AR divided by positive invoice value issued during the reporting period, multiplied by inclusive period days. NULL if denominator zero. |

The schema has no credit-sale flag or complete accounting adjustment ledger. The denominator is invoice value (may include tax/freight), not verified net credit sales. The DSO measure is therefore a **proxy**, not accounting-certified DSO. Positive receipts only; refunds, credits, reversals and disputed/void invoices require an expanded business contract. Timing averages are conditional on observed first receipts/settlements; report counts, and do not compare cohorts as if censoring were absent. Prepayments are included in monetary balances but excluded from timing averages and counted separately.

The payment running total uses invoice ID plus timestamp/payment ID ordering. An as-of filter on receipt rows prevents future payments from affecting prior-period metrics. Accounting identity for included invoices: invoice value minus receipts equals open AR minus overpayment.

## Verification

Run on disposable MySQL 8.x after setup and installation:
`MYSQL_PASSWORD=... python test/collection_metrics_regression.py`.

The integration fixture asserts 5 period invoices worth 560; first receipts on 4 and settlement on 3, including one prepayment; timing denominators 3 and 2; mean timing 1 and 2.5 days. Across issued invoices the fixture adds 310 open AR, 20 overpayment, 190 overdue AR and 320 paid. Future receipts and future/zero invoices are excluded. Existing older invoices remain in ending AR. Tests roll back fixture rows; auto-increment counters may advance.

## Scope boundary

This addition does not yet change legacy agent queries, report SQL, existing published benchmark or the order-grain O2C process model. Multi-shipment/multi-invoice order attribution and matched cohort simulation remain separate tasks. CI must pass before release. No production financial performance is claimed.
