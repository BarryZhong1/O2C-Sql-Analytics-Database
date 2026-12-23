"""MySQL integration regression; run only against a disposable initialized O2C database."""
import os
from decimal import Decimal
import pymysql

def snapshot(cur, start="2090-01-01", end="2090-01-10"):
    cur.execute("CALL sp_collection_kpis_as_of(%s, %s)", (start, end))
    result = cur.fetchone()
    while cur.nextset():
        pass
    assert result is not None
    return result

def eq(row, key, expected):
    actual = row[key]
    if isinstance(expected, Decimal):
        assert actual is not None and abs(Decimal(actual) - expected) <= Decimal("0.0001"), (key, actual, expected)
    else:
        assert actual == expected, (key, actual, expected)

def main():
    conn = pymysql.connect(host=os.getenv("MYSQL_HOST","127.0.0.1"),
        port=int(os.getenv("MYSQL_PORT","3306")), user=os.getenv("MYSQL_USER","app"),
        password=os.environ["MYSQL_PASSWORD"], database="o2c",
        cursorclass=pymysql.cursors.DictCursor, autocommit=False)
    try:
        with conn.cursor() as cur:
            before = snapshot(cur)
            eq(before, "invoice_count_period", 0)
            eq(before, "period_invoice_value", 0)
            eq(before, "dso_invoice_value_proxy_days", None)
            cur.execute("INSERT INTO customers(name,segment,region,payment_terms,credit_limit) VALUES ('QA collection','SMB','QA','Net30',1000)")
            customer = cur.lastrowid
            def invoice(issued, due, total):
                cur.execute("INSERT INTO orders(customer_id,order_ts,status,channel,requested_ship_date) VALUES (%s,%s,'DELIVERED','Web',%s)", (customer, issued, issued))
                order = cur.lastrowid
                cur.execute("INSERT INTO invoices(order_id,invoice_ts,due_date,subtotal,tax,freight,total) VALUES (%s,%s,%s,%s,0,0,%s)", (order, issued, due, total, total))
                return cur.lastrowid
            def pay(invoice_id, when, amount):
                cur.execute("INSERT INTO payments(invoice_id,payment_ts,method,amount) VALUES (%s,%s,'ACH',%s)", (invoice_id, when, amount))
            a=invoice("2090-01-01","2090-01-05",100)
            pay(a,"2090-01-02 09:00:00",40)
            pay(a,"2090-01-05 09:00:00",30)
            pay(a,"2090-01-05 09:00:00",30)
            pay(a,"2090-01-12",20) # future receipt excluded
            b=invoice("2090-01-02","2090-01-04",200)
            pay(b,"2090-01-03",50)
            pay(b,"2090-01-12",150) # incomplete as of Jan 10
            c=invoice("2090-01-03","2090-01-08",80)
            pay(c,"2090-01-04",100) # overpayment stays separate
            invoice("2090-01-04","2090-01-10",120) # due today, not overdue
            e=invoice("2090-01-05","2090-01-08",60)
            pay(e,"2090-01-04",60) # prepayment, exclude from timing
            f=invoice("2090-01-11","2090-01-15",90)
            pay(f,"2090-01-09",20) # invoice not issued as of Jan 10
            z=invoice("2090-01-06","2090-01-15",0)
            pay(z,"2090-01-07",1) # zero-value invoice outside positive-invoice cohort
            h=invoice("2089-12-31","2090-01-03",50)
            pay(h,"2090-01-02",10) # prior-period invoice remains in ending AR
            row=snapshot(cur)
            for key,expected in {
                "period_days":10, "invoice_count_period":5, "period_invoice_value":560,
                "first_payment_observed_count":4, "fully_settled_count":3,
                "prepayment_invoice_count":1, "first_payment_timing_count":3,
                "settlement_timing_count":2, "avg_first_payment_days":Decimal("1"),
                "avg_full_settlement_days":Decimal("2.5"),
            }.items():
                eq(row,key,expected)
            for key,delta in {
                "invoice_count_as_of":6, "invoice_value_as_of":610, "paid_as_of":320,
                "ar_balance_as_of":310, "overpayment_as_of":20, "overdue_ar_as_of":190
            }.items():
                assert row[key]-before[key]==delta, (key,row[key],before[key],delta)
            assert row["invoice_value_as_of"] - row["paid_as_of"] == row["ar_balance_as_of"] - row["overpayment_as_of"]
            eq(row,"dso_invoice_value_proxy_days",Decimal(row["ar_balance_as_of"])*Decimal(10)/Decimal(560))
            try:
                snapshot(cur,"2090-01-11","2090-01-10")
            except pymysql.MySQLError as exc:
                assert exc.args[0] == 1644, exc
            else:
                raise AssertionError("Invalid date interval accepted")
            print("PASS: invoice grain, split/partial/late payments, prepayment, overpayment, future cutoff, zero-value exclusion, DSO proxy and invalid dates")
    finally:
        conn.rollback()
        conn.close()

if __name__ == "__main__":
    main()
