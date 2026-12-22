# Customer and product KPI grain regression

## Problem

A direct join between order lines, payment rows, return rows and inventory locations
multiplies independent one-to-many relationships. For a test customer with two
orders (three lines), split payments and three returns, the original customer query
can report 580 instead of 175 in order value. For the test SKU with two inventory
locations, two orders and two returns, a direct join can report 20 instead of 5
units ordered. SUM(DISTINCT amount) is not a valid repair: unrelated valid amounts
can be equal.

## Repair

Both installation paths now implement the same two view definitions:
- Customer: aggregate orders at customer grain, payment events at customer grain,
  and return events at customer grain before joining the three aggregates.
- Product: aggregate inventory locations, order lines and return quantities
  separately at product grain; then join each aggregate to the product master.

Existing named inventory columns from both setup scripts are retained as aliases.
Average order value is total order-line value net of recorded discounts divided
by the number of order headers, not the average line value. Headers without
lines contribute zero to that calculation. A customer with no orders has zero
order value; missing payment history and missing inventory remain NULL.
Payment delay is a payment-event average, not time to final invoice settlement.
Customer total_returns is a count of return events; product total_returns is
returned units. The legacy turnover_ratio is ordered units divided by current
on-hand units, not inventory turnover using historical average inventory.
The existing pre-discount gross-profit definition and inclusive order-status
scope are retained for backward compatibility; neither is a recognized-revenue
accounting measure. Those definitions require separate review.

## Verification

Run the following commands on a disposable MySQL 8.x test database:

    mysql [connection options] < sql/complete_setup.sql
    mysql [connection options] < test/kpi_grain_regression.sql
    mysql [connection options] < sql/03-views/business_views
    mysql [connection options] < test/kpi_grain_regression.sql

The test rolls back inserted fixture rows and fails with a SQL error if any
assertion fails; auto-increment counters may advance. Expected results: customer
175 total order value, 87.50 average order value, 70 total refunds, and 1.3333 days
average payment-event delay; product 5 ordered units, 140 on-hand, 7 reserved,
2 returned units and 40% returned-unit ratio. It also validates inactive records,
one row per customer and product, and the compatibility aliases.

The relational fixture for the new definitions passed locally on SQLite using
a DATEDIFF compatibility function. MySQL execution is a separate required gate.
This repair does not change the operational-performance view, time-to-first-
payment/settlement semantics, period cohorts, report queries outside these views,
or real-model behavior. Do not claim those issues are resolved.
