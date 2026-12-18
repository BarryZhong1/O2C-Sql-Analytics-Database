from pathlib import Path
import csv,json,random
b=Path(__file__).resolve().parent
s=b.parent/'samples'
I='发票号 订单号 客户编码 开票日 到期日 应收金额 币种'.split()
P='流水号 发票号 客户编码 回款日 回款金额 币种'.split()
def write(f,r):
 with open(f,'w',encoding='utf-8-sig',newline='') as o:csv.writer(o).writerows(r)
def generate(scale=1,seed=1729):
 rng=random.Random(seed);inv=[I];pay=[P];gold=[['id','status','paid_cents','open_cents','excess_cents','overdue_days']];gp=[['rec_no','payment_id','status']];n=0
 def yuan(v):return f'{v//100}.{v%100:02d}'
 def add(amt,pid=None,customer=None):
  pay.append([pid or f'R{len(pay):08}',fid,customer or c,'2026-11-23',amt if isinstance(amt,str) else yuan(amt),'CNY'])
 for cls,qty in [('已对平',600),('分次',120),('部分回款',100),('未回款',50),('超收',40),('重复',40),('错客',30),('错额',20)]:
  for k in range(qty*scale):
   n+=1;fid=f'F{n:06}';c=f'C{(n%43):03}';amt=rng.randint(220,8000000)
   inv.append([fid,f'O{n:06}',c,'2026-11-01','2026-11-25' if n%2 else '2026-12-20',yuan(amt),'CNY'])
   paid=amt;status=cls;idx=len(pay)
   if cls=='已对平':add(amt)
   if cls=='分次':
    p=rng.randint(1,amt-1);add(p);add(amt-p);status='已对平'
   if cls=='部分回款':paid=rng.randint(1,amt-1);add(paid)
   if cls=='超收':paid=amt+rng.randint(1,5000);add(paid)
   if cls=='未回款':paid=0
   if cls=='重复':add(amt,'D'+fid);add(amt,'D'+fid);status='待复核'
   if cls=='错客':add(amt,customer='C999');status='待复核'
   if cls=='错额':add('BAD');status='待复核'
   if status=='待复核':gold.append([fid,status,'','','',''])
   else:gold.append([fid,status,paid,max(0,amt-paid),max(0,paid-amt),5 if n%2 and amt>paid else 0])
   for j in range(idx,len(pay)):gp.append([j+1,pay[j][0],'待复核' if status=='待复核' else '计入'])
 for i in range(20*scale):
  fid='NO'+str(i);c='C999';add(12000);gp.append([len(pay),pay[-1][0],'待复核'])
 for j in range(10*scale):
  fid=f'F{j+1:06}';c=f'C{((j+1)%43):03}';add(3300);pay[-1][3]='2026-12-02';gp.append([len(pay),pay[-1][0],'跨期'])
 # shuffle independently, preserving truth by record
 payrows=list(zip(pay[1:],gp[1:]));rng.shuffle(payrows)
 for j,(p,g) in enumerate(payrows,1):pay[j]=p;g[0]=j+1;gp[j]=g
 ix=inv[1:];rng.shuffle(ix);inv[1:]=ix
 return inv,pay,gold,gp
if __name__=='__main__':
 for n,data in zip(['invoices','payments','expected_invoices','expected_payments'],generate()):write(b/(n+'.csv'),data)
 i=[I]+[[f'F{n:03}',f'O{n:03}',f'C{n:02}','2026-11-01','2026-12-10' if n==4 else '2026-11-15',x,'CNY'] for n,x in enumerate(['1200','3600','2500','3000','800','1800','700','600'],1)]
 p=[P]+[[pid,f'F{n:03}',cust or f'C{n:02}',date or '2026-11-10',amt,'CNY'] for pid,n,amt,cust,date in [('R01',1,'1200','',''),('R02',2,'1600','',''),('R03',2,'2000','',''),('R04',3,'1500','',''),('R05',5,'900','',''),('R06',6,'1800','',''),('R06',6,'1800','',''),('R07',7,'700','C99',''),('R08',9,'540','',''),('R09',8,'600','','2026-12-02')]]
 for nm,rows in [('invoices',i),('payments',p)]:
  write(s/(nm+'.csv'),rows);write(s/(nm+'_template.csv'),rows[:1])
