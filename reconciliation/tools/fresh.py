"""Build input and expected outcomes from a scenario schedule before the JS engine runs.
All amounts and expected balances are integer cents. No reference files used.
"""
import random,json,subprocess as sp,hashlib
from pathlib import Path as P
from collections import Counter
import sys
page=P(__file__).resolve().parents[2]/'agent/app/static/O2C-Check.html'
def money(cents):
    return f'{cents//100}.{cents%100:02d}'
def build(seed):
    rnd=random.Random(seed)
    inv=[];receipts=[];expected={};pairs=[];truth={};stats=Counter()
    for j in range(600):
        # Outcome chosen first. Each template writes dedicated receipts and expected facts.
        k=j%12
        bill=f'票{seed}-{j:04d}';order=f'单{seed}-{j:04d}';client=f'C{rnd.randrange(75):03d}'
        n=rnd.randint(102,9999999);first=rnd.randint(1,n-1)
        group=rnd.choice(['直销','经销','线上',None])
        if group:pairs.append([order,group])
        g=truth.setdefault(group or '未映射',[0,0,0,0]);g[0]+=1
        inv.append(','.join([bill,order,client,'2026-11-01','2026-11-29',money(n),'CNY']))
        def add(cents,code='计入',who=client,ref=None,day='2026-11-12',ccy='CNY',target=bill):
            key=ref or 'R'+str(len(receipts)+1)
            receipts.append((','.join([key,target,who,day,money(cents),ccy]),[key,target,code,cents]))
        if k==0:
            add(n);result=['已对平',n,0,0]
        if k==1:
            add(first);add(n-first,day='2026-11-30');result=['已对平',n,0,0]
        if k==2:
            add(first);result=['部分回款',first,n-first,1]
        if k==3:
            excess=rnd.randint(1,50000);add(n+excess);result=['超收',n+excess,-excess,0]
        if k==4:
            result=['未回款',0,n,1]
        if k==5:
            add(n,'待复核',who='OTHER');result=['待复核',None,None,None]
        if k==6:
            add(first,'待复核');add(n-first,'待复核',who='');result=['待复核',None,None,None]
        if k==7:
            add(n,'跨期',day='2026-12-01');result=['未回款',0,n,1]
        if k==8:
            add(first);add(n-first,'跨期',day='2026-12-15');result=['部分回款',first,n-first,1]
        if k==9:
            add(n,'待复核',ref='D'+str(j));add(n,'待复核',ref='D'+str(j));result=['待复核',None,None,None]
        if k==10:
            add(n,'待复核',ccy='USD');result=['待复核',None,None,None]
        if k==11:
            add(n,'待复核',target='missing'+str(j));result=['未回款',0,n,1]
        expected[bill]=result
        stats[result[0]]+=1
        if result[2] is None:g[3]+=1
        else:g[1]+=max(0,result[2]);g[2]+=max(0,-result[2])
    rnd.shuffle(inv);rnd.shuffle(receipts);rnd.shuffle(pairs)
    a='发票号,订单号,客户编码,开票日,到期日,应收金额,币种\n'+'\n'.join(inv)
    b='流水号,发票号,客户编码,回款日,回款金额,币种\n'+'\n'.join(x[0] for x in receipts)
    return dict(seed=seed,a=a,b=b,pairs=pairs,expected=expected,truth=truth,receipts=[x[1] for x in receipts],stats=dict(stats))
js="""
const fs=require('fs'),vm=require('vm');
const markup=fs.readFileSync(process.argv[1],'utf8'),scope={module:{exports:{}},TextEncoder};
vm.runInNewContext(markup.split('<script id="engine">')[1].split('</script>')[0],scope);
const x=JSON.parse(fs.readFileSync(0,'utf8')),e=scope.module.exports,r=e.run(x.a,x.b,'2026-11-30');
const f=e.byChannel(r.inv,x.pairs);
process.stdout.write(JSON.stringify({
  bills:r.inv.map(v=>[v.id,v.status,v.paid,v.balance,v.days]),
  receipts:r.pay.map(v=>[v.pid,v.id,v.status,v.n]),
  channels:Object.fromEntries(f.map(g=>[g.channel,[g.total,g.due,g.over,g.review]]))
}));
"""
def test(seed):
    x=build(seed)
    raw=json.dumps({k:x[k] for k in ['a','b','pairs']},ensure_ascii=False).encode()
    y=json.loads(sp.check_output(['node','-e',js,str(page)],input=raw))
    assert len(y['bills'])==len(x['expected'])==len(set(r[0] for r in y['bills']))
    for bill,*row in y['bills']:assert row==x['expected'][bill],(seed,bill,row,x['expected'][bill])
    assert y['receipts']==x['receipts']
    assert y['channels']==x['truth']
    return dict(seed=seed,input_hash=hashlib.sha256(raw).hexdigest(),invoices=len(x['expected']),receipts=len(x['receipts']),groups=len(x['truth']),statuses=x['stats'],false_clears=0,difference_cents=0)
if __name__=='__main__':
    print(json.dumps({'sha256':hashlib.sha256(page.read_bytes()).hexdigest(),'batches':[test(seed) for seed in (34171,81649,297523,850329)]},ensure_ascii=False,indent=2))
