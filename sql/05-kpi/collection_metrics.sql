-- Install after either O2C schema setup, on MySQL 8.x.
-- Invoice-grain, explicit as-of date. Does not replace legacy operational views.
USE o2c;

CREATE OR REPLACE VIEW vw_invoice_payment_running AS
SELECT
    p.invoice_id, p.payment_id, p.payment_ts, p.amount,
    SUM(p.amount) OVER (
        PARTITION BY p.invoice_id
        ORDER BY p.payment_ts, p.payment_id
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS cumulative_paid
FROM payments p;

DROP PROCEDURE IF EXISTS sp_collection_kpis_as_of;
DELIMITER $$
CREATE PROCEDURE sp_collection_kpis_as_of(IN p_period_start DATE, IN p_as_of DATE)
    READS SQL DATA
    SQL SECURITY INVOKER
BEGIN
    IF p_period_start IS NULL OR p_as_of IS NULL OR p_period_start > p_as_of THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Require period_start <= as_of and non-null dates';
    END IF;

    WITH issued AS (
        SELECT invoice_id, invoice_ts, due_date, total
        FROM invoices
        WHERE total > 0 AND invoice_ts < DATE_ADD(p_as_of, INTERVAL 1 DAY)
    ),
    receipt_summary AS (
        SELECT i.invoice_id,
               SUM(p.amount) AS paid_as_of,
               MIN(p.payment_ts) AS first_payment_ts,
               MIN(CASE WHEN p.cumulative_paid >= i.total THEN p.payment_ts END) AS settlement_ts
        FROM issued i
        JOIN vw_invoice_payment_running p ON p.invoice_id = i.invoice_id
        WHERE p.payment_ts < DATE_ADD(p_as_of, INTERVAL 1 DAY)
        GROUP BY i.invoice_id
    ),
    metrics AS (
        SELECT i.invoice_id, i.invoice_ts, i.due_date, i.total,
               COALESCE(r.paid_as_of, 0) AS paid_as_of,
               GREATEST(i.total - COALESCE(r.paid_as_of, 0), 0) AS open_ar,
               GREATEST(COALESCE(r.paid_as_of, 0) - i.total, 0) AS overpayment,
               r.first_payment_ts, r.settlement_ts,
               CASE WHEN i.invoice_ts >= p_period_start THEN 1 ELSE 0 END AS in_period,
               CASE WHEN r.first_payment_ts < i.invoice_ts THEN 1 ELSE 0 END AS prepayment
        FROM issued i
        LEFT JOIN receipt_summary r ON r.invoice_id = i.invoice_id
    ),
    totals AS (
        SELECT
            COUNT(*) AS invoice_count_as_of,
            COALESCE(SUM(in_period), 0) AS invoice_count_period,
            COALESCE(SUM(CASE WHEN in_period = 1 THEN total ELSE 0 END), 0) AS period_invoice_value,
            COALESCE(SUM(total), 0) AS invoice_value_as_of,
            COALESCE(SUM(paid_as_of), 0) AS paid_as_of,
            COALESCE(SUM(open_ar), 0) AS ar_balance_as_of,
            COALESCE(SUM(overpayment), 0) AS overpayment_as_of,
            COALESCE(SUM(CASE WHEN due_date < p_as_of THEN open_ar ELSE 0 END), 0) AS overdue_ar_as_of,
            COUNT(CASE WHEN in_period = 1 AND first_payment_ts IS NOT NULL THEN 1 END) AS first_payment_observed_count,
            COUNT(CASE WHEN in_period = 1 AND settlement_ts IS NOT NULL THEN 1 END) AS fully_settled_count,
            COUNT(CASE WHEN in_period = 1 AND prepayment = 1 THEN 1 END) AS prepayment_invoice_count,
            COUNT(CASE WHEN in_period = 1 AND prepayment = 0 AND first_payment_ts IS NOT NULL THEN 1 END) AS first_payment_timing_count,
            COUNT(CASE WHEN in_period = 1 AND prepayment = 0 AND settlement_ts IS NOT NULL THEN 1 END) AS settlement_timing_count,
            AVG(CASE WHEN in_period = 1 AND prepayment = 0 AND first_payment_ts IS NOT NULL
                     THEN DATEDIFF(first_payment_ts, invoice_ts) END) AS avg_first_payment_days,
            AVG(CASE WHEN in_period = 1 AND prepayment = 0 AND settlement_ts IS NOT NULL
                     THEN DATEDIFF(settlement_ts, invoice_ts) END) AS avg_full_settlement_days
        FROM metrics
    )
    SELECT p_period_start AS period_start, p_as_of AS as_of_date,
           DATEDIFF(p_as_of, p_period_start) + 1 AS period_days,
           totals.*,
           ROUND(ar_balance_as_of * (DATEDIFF(p_as_of, p_period_start) + 1)
                 / NULLIF(period_invoice_value, 0), 4) AS dso_invoice_value_proxy_days
    FROM totals;
END$$
DELIMITER ;
