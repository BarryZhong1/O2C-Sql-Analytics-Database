import contextlib,io,runpy,sqlite3
from pathlib import Path
p=Path(__file__).resolve().parent.parent/'practice'
with contextlib.redirect_stdout(io.StringIO()):
    db=runpy.run_path(str(p/'sandbox.py'))['db']
out=[db.execute(x).fetchall() for x in (p/'d4.sql').read_text().split(';') if x.strip()]
assert len(out)==5 and out[0]==[(8,1420000)]
assert len(out[1])==8 and [x for x in out[1] if x[0]=='F002']==[('F002',360000,2,360000)]
assert out[2]==[('R06',2)] and out[3]==[('R08','F009')]
assert len(out[4])==8 and out[4][0]==('O001','直销')
assert db.execute('pragma query_only').fetchone()==(1,)
try:db.execute('DELETE FROM invoices')
except sqlite3.OperationalError: pass
else:raise AssertionError('write permitted')
print('PASS SQLite only. Read-only flag active, writes rejected. MySQL is untested.')
for x in out:print(x)
