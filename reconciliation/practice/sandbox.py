"""Create ephemeral SQLite tables from three synthetic CSV inputs and run the learner's SELECTs."""
import csv, sqlite3, sys
from pathlib import Path
from decimal import Decimal
p=Path(__file__).resolve().parent
def rows(f):
 with f.open(encoding='utf-8-sig',newline='') as file:
  return list(csv.reader(file))[1:]
def amt(s):
 return int(Decimal(s)*100)
db=sqlite3.connect(':memory:')
db.executescript('''
CREATE TABLE invoices(invoice_id TEXT,order_id TEXT,customer_id TEXT,invoice_ts TEXT,due_date TEXT,total_cents INTEGER,currency TEXT);
CREATE TABLE payments(payment_id TEXT,invoice_id TEXT,payer_id TEXT,payment_ts TEXT,amount_cents INTEGER,currency TEXT);
CREATE TABLE orders(order_id TEXT,channel TEXT);
''')
a=rows(p.parent/'samples/invoices.csv')
b=rows(p.parent/'samples/payments.csv')
c=rows(p/'channels.csv')
db.executemany('INSERT INTO invoices VALUES(?,?,?,?,?,?,?)',[r[:5]+[amt(r[5]),r[6]] for r in a])
db.executemany('INSERT INTO payments VALUES(?,?,?,?,?,?)',[r[:4]+[amt(r[4]),r[5]] for r in b])
db.executemany('INSERT INTO orders VALUES(?,?)',c)
db.execute('PRAGMA query_only = ON')
for table in ['invoices','payments','orders']:
 print(table,', '.join(r[1] for r in db.execute('pragma table_info('+table+')')))
src=(p/'d4.sql').read_text(encoding='utf-8-sig')
for i,sql in enumerate(src.split(';')):
 if not sql.strip():continue
 cur=db.execute(sql)
 if not cur.description:continue
 print('Query',i+1,' | '.join(field[0] for field in cur.description))
 for row in cur.fetchall():print(' | '.join(str(x) for x in row))
