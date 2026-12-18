-- O2C MySQL 8. Use a read-only account. Export each result separately as UTF-8 CSV with headers.
-- Only run if the dataset is verified as CNY, with a single entity and a shared customer identifier.
-- Original payments have no independent remitter ID. Customer is blank until independent evidence is available.
-- For a real trial join the independently verified bank-to-customer mapping. Missing payers require manual review.
-- For USD or an unknown currency do not label the data CNY. Use synthetic demo rows instead.
-- Change NULL to 'CNY' only for validated domestic RMB source data.
SET @currency_confirmed = NULL;
SET @as_of = '2026-11-30';
START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT CONCAT('F', i.invoice_id) AS invoice_id, CONCAT('O', i.order_id) AS order_id,
       CONCAT('C', o.customer_id) AS customer_id, DATE(i.invoice_ts) AS invoice_ts,
       i.due_date, i.total, @currency_confirmed AS currency
FROM invoices AS i LEFT JOIN orders AS o ON o.order_id=i.order_id
WHERE i.invoice_ts < DATE_ADD(@as_of,INTERVAL 1 DAY)
ORDER BY i.invoice_id;
-- payment_id is a database key. Before live use verify an independent bank transaction reference.
-- Do not use an inner join that silently drops unmatched payments.
SELECT CONCAT('P',p.payment_id) AS payment_id, CONCAT('F',p.invoice_id) AS invoice_id,
       CAST('' AS CHAR(80)) AS customer_id, DATE(p.payment_ts) AS payment_ts,
       p.amount, @currency_confirmed AS currency
FROM payments AS p
WHERE p.payment_ts < DATE_ADD(@as_of,INTERVAL 1 DAY)
ORDER BY p.payment_id;
-- Keep source labels. Web / Marketplace / InsideSales do not establish a dealer relationship.
SELECT CONCAT('O', o.order_id) AS order_id, o.channel AS channel
FROM orders AS o ORDER BY o.order_id;
COMMIT;
