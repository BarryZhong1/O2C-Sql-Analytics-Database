"""Evaluate the original B exports before deliberately injecting one false clearance."""
from pathlib import Path as P
import json,csv,subprocess as sp,sys
d=P(sys.argv[1]).resolve()
grade=P(__file__).resolve().parents[1]/'practice/grade.cjs'
def run(n,expected):
    r=sp.run(['node',grade,'B',d/n,d/'B-p.csv'],capture_output=True,text=True)
    data=json.loads(r.stdout)
    assert data['pass']==expected and (r.returncode==0)==expected and data['false_clear']==int(not expected)
    return data
a=run('B-i.csv',True)
i=(d/'B-i.csv').read_bytes()
(d/'B-bad.csv').write_bytes(i.replace('未回款'.encode(),'已对平'.encode(),1))
b=run('B-bad.csv',False)
(d/'negative.json').write_text(json.dumps({'unmodified':a,'injected_fault':b},indent=2))
print('PASS original B 28/28. Corrupted B rejected with one false clearance.')
