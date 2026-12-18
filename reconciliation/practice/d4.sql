-- Raw controls in cents. These do not authorize settlement.
SELECT COUNT(*) AS invoice_count, SUM(total_cents) AS raw_cents FROM invoices;
WITH txn AS (
  SELECT invoice_id, COUNT(*) AS raw_rows, SUM(amount_cents) AS raw_cents
  FROM payments WHERE payment_ts <= '2026-11-30' GROUP BY invoice_id
)
SELECT i.invoice_id,i.total_cents,COALESCE(t.raw_rows,0) AS receipt_count,COALESCE(t.raw_cents,0) AS raw_receipt_cents
FROM invoices i LEFT JOIN txn t USING(invoice_id) ORDER BY i.invoice_id;
SELECT payment_id,COUNT(*) AS source_rows FROM payments GROUP BY payment_id HAVING COUNT(*)>1;
SELECT p.payment_id,p.invoice_id FROM payments p LEFT JOIN invoices i USING(invoice_id) WHERE i.invoice_id IS NULL;
SELECT order_id,channel FROM orders ORDER BY order_id;
