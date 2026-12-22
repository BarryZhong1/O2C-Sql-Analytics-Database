-- Regression test against an initialized O2C MySQL database.
-- Run on a disposable test database, not a production instance.
-- Every fixture row is rolled back; auto-increment counters may advance.
USE o2c;
DROP PROCEDURE IF EXISTS test_kpi_grain_regression;
DELIMITER $$
CREATE PROCEDURE test_kpi_grain_regression()
BEGIN
    DECLARE c1 BIGINT UNSIGNED;
    DECLARE c2 BIGINT UNSIGNED;
    DECLARE p1 BIGINT UNSIGNED;
    DECLARE p2 BIGINT UNSIGNED;
    DECLARE p3 BIGINT UNSIGNED;
    DECLARE o1 BIGINT UNSIGNED;
    DECLARE o2 BIGINT UNSIGNED;
    DECLARE i1 BIGINT UNSIGNED;
    DECLARE i2 BIGINT UNSIGNED;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    INSERT INTO customers(name, segment, region, payment_terms, credit_limit)
    VALUES ('QA grain active', 'SMB', 'QA', 'Net30', 1000);
    SET c1 = LAST_INSERT_ID();
    INSERT INTO customers(name, segment, region, payment_terms, credit_limit)
    VALUES ('QA grain inactive', 'SMB', 'QA', 'Net30', 1000);
    SET c2 = LAST_INSERT_ID();

    INSERT INTO products(sku, category, unit_cost, list_price, safety_stock)
    VALUES (CONCAT('qa-grain-', UUID()), 'QA', 10, 20, 10);
    SET p1 = LAST_INSERT_ID();
    INSERT INTO products(sku, category, unit_cost, list_price, safety_stock)
    VALUES (CONCAT('qa-grain-', UUID()), 'QA', 30, 40, 10);
    SET p2 = LAST_INSERT_ID();
    INSERT INTO products(sku, category, unit_cost, list_price, safety_stock)
    VALUES (CONCAT('qa-grain-', UUID()), 'QA', 10, 20, 10);
    SET p3 = LAST_INSERT_ID();

    -- Equal on-hand quantities in different locations must both be counted.
    INSERT INTO inventory(product_id, loc_code, on_hand_qty, reserved_qty)
    VALUES (p1, 'QA-A', 70, 5), (p1, 'QA-B', 70, 2);

    INSERT INTO orders(customer_id, order_ts, status, channel, requested_ship_date)
    VALUES (c1, '2024-01-01 00:00:00', 'DELIVERED', 'Web', '2024-01-02');
    SET o1 = LAST_INSERT_ID();
    INSERT INTO orders(customer_id, order_ts, status, channel, requested_ship_date)
    VALUES (c1, '2024-01-03 00:00:00', 'DELIVERED', 'Web', '2024-01-04');
    SET o2 = LAST_INSERT_ID();

    INSERT INTO order_items(order_id, product_id, qty, unit_price, discount, tax)
    VALUES (o1, p1, 3, 20, 5, 0),
           (o1, p2, 2, 40, 0, 0),
           (o2, p1, 2, 20, 0, 0);
    INSERT INTO invoices(order_id, invoice_ts, due_date, subtotal, tax, freight, total)
    VALUES (o1, '2024-01-01 00:00:00', '2024-01-31', 135, 0, 0, 135);
    SET i1 = LAST_INSERT_ID();
    INSERT INTO invoices(order_id, invoice_ts, due_date, subtotal, tax, freight, total)
    VALUES (o2, '2024-01-04 00:00:00', '2024-02-03', 40, 0, 0, 40);
    SET i2 = LAST_INSERT_ID();
    INSERT INTO payments(invoice_id, payment_ts, method, amount)
    VALUES (i1, '2024-01-31 00:00:00', 'ACH', 60),
           (i1, '2024-02-02 00:00:00', 'ACH', 75),
           (i2, '2024-02-05 00:00:00', 'ACH', 40);
    -- Two legitimate returns with the same refund amount rule out SUM(DISTINCT amount).
    INSERT INTO returns(order_id, product_id, qty, rma_ts, refund_amount)
    VALUES (o1, p1, 1, '2024-02-06 00:00:00', 15),
           (o2, p1, 1, '2024-02-06 00:00:00', 15),
           (o1, p2, 1, '2024-02-06 00:00:00', 40);

    IF (SELECT COUNT(*) FROM vw_customer_analytics WHERE customer_id = c1) <> 1
       OR NOT EXISTS (
           SELECT 1 FROM vw_customer_analytics
           WHERE customer_id = c1
             AND total_orders = 2
             AND total_revenue = 175
             AND avg_order_value = 87.50
             AND total_gross_profit = 70
             AND customer_lifetime_days = 2
             AND ABS(avg_payment_delay_days - 4.0 / 3.0) < 0.01
             AND total_returns = 3
             AND total_refunds = 70
       ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Customer grain regression failed';
    END IF;

    IF (SELECT COUNT(*) FROM vw_product_performance WHERE product_id = p1) <> 1
       OR NOT EXISTS (
           SELECT 1 FROM vw_product_performance
           WHERE product_id = p1
             AND total_on_hand = 140
             AND total_reserved = 7
             AND total_available = 133
             AND on_hand_qty = 140
             AND reserved_qty = 7
             AND available_qty = 133
             AND orders_count = 2
             AND total_qty_sold = 5
             AND gross_revenue = 100
             AND total_discounts = 5
             AND net_revenue = 95
             AND gross_profit = 50
             AND gross_margin_pct = 50
             AND turnover_ratio = 0.04
             AND total_returns = 2
             AND return_rate_pct = 40
       ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Product grain regression failed';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM vw_customer_analytics
        WHERE customer_id = c2 AND total_orders = 0 AND total_revenue = 0
          AND avg_order_value = 0 AND total_returns = 0 AND total_refunds = 0
          AND avg_payment_delay_days IS NULL
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Inactive customer handling failed';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM vw_product_performance
        WHERE product_id = p3 AND total_on_hand IS NULL AND on_hand_qty IS NULL
          AND total_qty_sold = 0 AND orders_count = 0 AND total_returns = 0
          AND return_rate_pct = 0 AND gross_margin_pct IS NULL AND turnover_ratio IS NULL
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Inactive product handling failed';
    END IF;

    IF (SELECT COUNT(*) FROM vw_customer_analytics) <> (SELECT COUNT(*) FROM customers)
       OR (SELECT COUNT(*) FROM vw_product_performance) <> (SELECT COUNT(*) FROM products)
       OR EXISTS (SELECT customer_id FROM vw_customer_analytics GROUP BY customer_id HAVING COUNT(*) <> 1)
       OR EXISTS (SELECT product_id FROM vw_product_performance GROUP BY product_id HAVING COUNT(*) <> 1)
    THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Master table coverage or uniqueness failed';
    END IF;

    ROLLBACK;
    SELECT 'PASS: customer/product grain, split payments, repeated refund values, two locations, inactive master records' AS regression_result;
END$$
DELIMITER ;
CALL test_kpi_grain_regression();
DROP PROCEDURE test_kpi_grain_regression;
