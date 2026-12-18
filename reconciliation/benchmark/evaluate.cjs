"use strict";
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),os=require('node:os');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8'),markup=read('../../agent/app/static/O2C-Check.html'),script=markup.split('<script id="engine">')[1].split('</script>')[0],box={module:{exports:{}}};vm.runInNewContext(script,box);const x=box.module.exports;
const ia=read('invoices.csv'),pa=read('payments.csv'),cut='2026-11-30',go=(a=ia,b=pa)=>x.run(a,b,cut),a=go();
const records=k=>read('expected_'+k+'.csv').trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
const truth=records('invoices'),gt=new Map(truth.map(r=>[r[0],r])),pgt=records('payments');
assert.equal(a.inv.length,gt.size);assert.equal(a.pay.length,pgt.length);
const payTruth=new Map(pgt.map(r=>[Number(r[0]),r]));
const ns=n=>n===null?'':String(n);
let correct=0,badcent=0,bcent=0,pcorrect=0;
function score(rows){
 let tp=0,fp=0,fn=0,tn=0;for(const [y,p] of rows)if(y&&p)tp++;else if(!y&&p)fp++;else if(y)fn++;else tn++;
 return {tp,fp,fn,tn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null,F1:2*tp+fp+fn?2*tp/(2*tp+fp+fn):null};
}
const baseline=new Map();for(const p of a.pay)if(p.day<=cut)baseline.set(p.id,p.n);
let easy=[],real=[],risk=[],summed=[];
const sumByKey=new Map();for(const p of a.pay)if(p.day<=cut)sumByKey.set(p.id,(sumByKey.get(p.id)||0)+(p.n||0));
for(const f of a.inv){
 const z=gt.get(f.id);
 const compare=[f.id,f.status,ns(f.paid),f.balance===null?'':String(Math.max(f.balance,0)),f.balance===null?'':String(Math.max(0,-f.balance)),ns(f.days)];
 if(JSON.stringify(z)===JSON.stringify(compare))correct++;
 if(z[2]!==''&&f.balance!==null){bcent++;badcent+=Math.abs(+z[2]-f.paid)+Math.abs(+z[3]-Math.max(0,f.balance))+Math.abs(+z[4]-Math.max(0,-f.balance))}
 easy.push([z[1]==='已对平',baseline.get(f.id)===f.amount]);
 summed.push([z[1]==='已对平',sumByKey.get(f.id)===f.amount]);
 real.push([z[1]==='已对平',f.status==='已对平']);
}
for(const p of a.pay){let z=payTruth.get(p.row);assert.equal(z[1],p.pid);if(z[2]===p.status)pcorrect++;risk.push([z[2]==='待复核',p.status==='待复核'])}
const sInv=read('../samples/invoices.csv'),sPay=read('../samples/payments.csv'),demo=go(sInv,sPay);
const ih=x.I.join(','),ph=x.P.join(','),inv='F1,O1,C1,2026-11-01,2026-11-30,100,CNY',pay='P1,F1,C1,2026-11-30,100,CNY';
const check=(i=inv,p=pay)=>go(ih+'\n'+i,ph+'\n'+p),status=(p,i)=>check(i,p).inv[0].status,tests=[];
function test(name,f){f();tests.push(name)}
test('样例金额与行数',()=>assert.deepEqual([demo.st.due,demo.st.over,demo.st.late,demo.st.quarantine],[460000,10000,160000,4]));
test('顺序无关',()=>{let swap=s=>s.trim().split(/\r?\n/).slice(1).reverse().join('\n');assert.equal(JSON.stringify(go(ih+'\n'+swap(ia),ph+'\n'+swap(pa)).st),JSON.stringify(a.st))});
test('到期日当天未逾期',()=>assert.equal(check(inv,'').inv[0].days,0));
test('正负一分不可误平',()=>{assert.equal(status(pay.replace(',100,',',100.01,')),'超收');assert.equal(status(pay.replace(',100,',',99.99,')),'部分回款')});
test('重复发票号全隔离',()=>{let r=check(inv+'\n'+inv);assert.equal(r.st.review,2);assert.equal(r.st.used,0)});
test('重复流水跨票',()=>{let r=check(inv+'\n'+inv.replace('F1','F2'),pay+'\n'+pay.replace('F1','F2'));assert.equal(r.st.review,2)});
test('一张票混有错误流水',()=>{let r=check(inv,pay+'\n'+pay.replace('P1','Q1').replace('C1','C2'));assert.equal(r.st.used,0);assert.equal(r.st.quarantine,2)});
test('无关联流水',()=>assert.equal(check(inv,pay.replace('F1','')).st.quarantine,1));
test('先收款后开票',()=>assert.equal(status(pay.replace('11-30','10-31')),'待复核'));
test('非法日历日期',()=>assert.equal(status(pay.replace('11-30','02-29')),'待复核'));
test('未来回款剔除',()=>assert.equal(status(pay.replace('11-30','12-01')),'未回款'));
test('外币不折算',()=>assert.equal(status(pay.replace('CNY','USD')),'待复核'));
test('负数、零、精度与科学记数',()=>{for(let v of ['-50','0','10.234','3e8',''])assert.equal(status(pay.replace('100',v)),'待复核')});
test('发票号保留前导零',()=>assert.equal(status(pay.replace('F1','1'),inv.replace('F1','001')),'未回款'));
test('不接受缺列',()=>assert.throws(()=>go(ih.replace('订单号','错列')+'\n'+inv,ph)));
test('Excel 粘贴',()=>assert.equal(go((ih+'\n'+inv).replaceAll(',','\t'),(ph+'\n'+pay).replaceAll(',','\t')).st.cleared,1));
test('错误 CSV 阻断',()=>assert.throws(()=>check(inv,pay+'"')));
test('导出文本防公式',()=>assert.ok(x.csv([['=1+2']]).includes("'=1+2")));
test('超过截止日开票',()=>assert.equal(status(pay,inv.replace('11-01','12-01').replace('11-30','12-30')),'待复核'));
test('零回款与全部回款分母',()=>assert.equal(check(inv,'').st.due,10000));
test('同票分批相加精确到分',()=>assert.equal(status(pay.replace('100','0.10')+'\n'+pay.replace('100','99.90').replace('P1','Q1')),'已对平'));
test('发票和回款导出完整',()=>{assert.equal(x.report(a,'inv').split('\r\n').length,1001);assert.equal(x.report(a,'pay').split('\r\n').length,1141)});
test('数据控制等式',()=>{let r=a.st;assert.equal(r.base-r.paid,r.due-r.over);assert.equal(r.known,r.paid+r.isolated+r.outside);assert.equal(r.used+r.quarantine+r.future,r.receipts)});
function expand(s,m){let [h,...r]=s.trim().split(/\r?\n/);return [h,...Array.from({length:m},(_,i)=>r.map(line=>line.split(',').map((x,j)=>j<3?'B'+String(i)+'_'+x:x).join(',')).join('\n'))].join('\n')}
const bi=expand(ia,10),bp=expand(pa,10),repeat=20,ts=[];
for(let i=0;i<repeat+2;i++){let t=performance.now(),r=go(bi,bp),dt=performance.now()-t;assert.equal(r.st.cleared,7200);assert.equal(r.st.quarantine,1500);if(i>=2)ts.push(dt)}
ts.sort((a,b)=>a-b);
let result={as_of:cut,engine_sha256:crypto.createHash('sha256').update(script).digest('hex'),input_sha256:[ia,pa].map(z=>crypto.createHash('sha256').update(z).digest('hex')),invoices:a.inv.length,receipts:a.pay.length,invoice_all_fields_correct:correct,receipt_class_correct:pcorrect,amount_compared:bcent,total_abs_error_cents:badcent,naive_last_match:score(easy),sum_by_invoice:score(summed),clear:score(real),review_receipts:score(risk),timing:{runtime:process.version,os:process.platform,cpu:os.cpus()[0].model,includes:'CSV parse + reconcile, no disk or UI',rows:21400,warmups:2,n:repeat,median_ms:+((ts[9]+ts[10])/2).toFixed(2),p95_ms:+ts[18].toFixed(2),values_ms:ts.map(t=>+t.toFixed(2))},edge_cases:tests.length,passed:tests,control:a.st};
console.log(JSON.stringify(result,null,2));assert.equal(correct,1000);assert.equal(pcorrect,1140);assert.equal(badcent,0);assert.equal(bcent,910);
