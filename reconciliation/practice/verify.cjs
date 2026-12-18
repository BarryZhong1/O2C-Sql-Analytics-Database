"use strict";
// 只对自己信任的本地 O2C-Check.html 运行。不会修改文件。金额按分。
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),vm=require("node:vm");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
const command=process.argv[2]||'baseline',cut='2026-11-30';
function load(){
 const match=read("../agent/app/static/O2C-Check.html").match(/<script id="engine">([\s\S]+?)<\/script>/);
 assert.ok(match,"找不到 engine 脚本");
 const env={module:{exports:{}}};
 vm.runInNewContext(match[1],env,{timeout:3000});return env.module.exports;
}
const e=load(),invoices=read("samples/invoices.csv"),payments=read("samples/payments.csv");
const run=(i=invoices,p=payments)=>e.run(i,p,cut),a=run(),plain=x=>JSON.parse(JSON.stringify(x));
function baseline(){
 const out=require("node:child_process").execFileSync(process.execPath,[path.join(__dirname,'../benchmark/evaluate.cjs')],{encoding:'utf8'});
 const r=JSON.parse(out); let ok=r.passed.length===23&&r.invoice_all_fields_correct===1000&&r.receipt_class_correct===1140&&r.amount_compared===910&&r.total_abs_error_cents===0&&r.clear.fp===0&&r.control.cleared===720&&r.control.quarantine===150&&r.control.future===10;
 console.log(JSON.stringify({...r,pass:ok},null,2));assert.ok(ok,"基准结果不符");
}
let n=0,pass=0;
function test(name,fn){n++;try{fn();pass++;console.log('OK  '+name)}catch(err){console.error('FAIL  '+name+'  '+err.message);process.exitCode=1}}
const col=(csv,idx)=>csv.trim().split(/\r?\n/).map(s=>idx.map(k=>s.split(',')[k]).join(',')).join('\n');
function rules(){
 test("分次付款仅计一次应收",()=>{let f=a.inv.find(x=>x.id==='F002');assert.equal(f.amount,360000);assert.equal(f.paid,360000);assert.equal(f.status,'已对平')});
 test("重复流水的两条都要保留",()=>assert.equal(a.pay.filter(x=>x.pid==='R06'&&x.status==='待复核').length,2));
 test("客户不符不能核平",()=>assert.equal(a.inv.find(x=>x.id==='F007').status,'待复核'));
 test("截止日移动只改变相应当期款",()=>{let b=e.run(invoices,payments,'2026-12-02');assert.equal(b.st.paid-a.st.paid,60000);assert.equal(b.st.future,0);assert.equal(b.st.due,400000)});
 test("缺失付款客户时整票转人工",()=>{let b=run(invoices,payments.replace("R02,F002,C02","R02,F002,"));assert.equal(b.inv.find(x=>x.id==='F002').paid,null);assert.equal(b.pay.filter(x=>x.id==='F002'&&x.status==='待复核').length,2)});
}
function aliases(){
 const check=(i,p)=>{let r=run(i,p);assert.deepEqual(plain(r.st),plain(a.st));for(let k of ['inv','pay'])assert.equal(e.report(r,k),e.report(a,k))};
 test('原表金额和数量',()=>assert.deepEqual([a.st.total,a.st.receipts,a.st.paid,a.st.due,a.st.over],[8,10,720000,460000,10000]));
 test("三种别名",()=>check(read("practice/alias_invoices.csv"),read("practice/alias_payments.csv")));
 test("发票列换序",()=>check(col(invoices.replace(/^\uFEFF/,''),[1,0,2,4,3,6,5]),payments));
 test("制表符",()=>check(invoices.replaceAll(',','\t'),payments.replaceAll(',','\t')));
 test("缺金额列应阻断",()=>assert.throws(()=>run(invoices.replace("应收金额","备注"))));
 test("原名和别名冲突应报重复",()=>assert.throws(()=>run(invoices.trim().split(/\r?\n/).map((l,j)=>l+(j?',1':',含税总额')).join('\n')),/重复|冲突/));
}
const mapRows=read('practice/channels.csv').trim().split(/\r?\n/).slice(1).map(r=>r.split(','));
function channels(){
 const f=(m,inv=plain(a.inv))=>plain(e.byChannel(inv,m)).sort((x,y)=>x.channel<y.channel?-1:x.channel>y.channel?1:0),get=(m,v)=>f(m).find(r=>r.channel===v);
 test('三渠道未收与超收',()=>{const v=f(mapRows);assert.equal(v.length,3);for(let [k,d,o,c] of [['直销',100000,0,1],['经销',300000,0,1],['线上',60000,10000,0]]){let r=v.find(z=>z.channel===k);assert.deepEqual([r.due,r.over,r.review],[d,o,c])}});
 test('缺映射仍保留欠款',()=>assert.equal(get(mapRows.filter(r=>r[0]!=='O003'),'未映射').due,100000));
 test('同单同渠道去重',()=>assert.deepEqual(f([...mapRows,['O003','直销']]),f(mapRows)));
 test('同单不同渠道阻断',()=>{assert.equal(typeof e.byChannel,'function');assert.throws(()=>f([...mapRows,['O003','线上']]),/冲突/)});
 test('无映射时不漏票',()=>{let v=f([]);assert.equal(v.length,1);let r=v[0];assert.deepEqual([r.channel,r.due,r.over,r.review],['未映射',460000,10000,2])});
 test('不改输入且结果与顺序无关',()=>{const u=plain(a.inv),m=plain(mapRows);assert.deepEqual(f(m,u),f([...m].reverse(),[...u].reverse()));assert.deepEqual(m,mapRows);assert.deepEqual(u,plain(a.inv))});
}
function summary(){
 const f=(x,rows)=>plain(e.summary(plain(x),plain(rows))),c=[{channel:'直销',due:100000,over:0,review:1},{channel:'经销',due:300000,over:0,review:1},{channel:'线上',due:60000,over:10000,review:0}];
 test("八个已知事实",()=>{let v=f(a.st,c);assert.deepEqual([v.paid,v.due,v.late,v.over,v.review,v.quarantine,v.future,v.dealerDue],[720000,460000,160000,10000,2,4,1,300000])});
 test("缺渠道不是 0",()=>assert.equal(f(a.st,[]).dealerDue,null));
 test("真实零值与动态输入",()=>{let r=f({...a.st,late:0},[{channel:'经销',due:0,over:0,review:0}]);assert.equal(r.dealerDue,0);assert.equal(r.late,0)});
 test("不透传标识且保留未知",()=>{let r=f({...a.st,customer:'C_PRIVATE'},c);assert.deepEqual(Object.keys(r).sort(),['paid','due','late','over','review','quarantine','future','dealerDue','cause','nextDayCash'].sort());assert.equal(r.cause,null);assert.equal(r.nextDayCash,null);assert.ok(!JSON.stringify(r).includes('C_PRIVATE'))});
}
const checks={rules,aliases,channels,summary};
if(command==='baseline')baseline();
else if(command==='all'||Object.hasOwn(checks,command)){
 for(let [k,fn] of Object.entries(checks))if(k===command||command==='all')fn();
 console.log('Passed '+pass+'/'+n+'；baseline、UI、A/B/C 与主项目联调另测。');
}else throw Error('选择 baseline / rules / aliases / channels / summary / all')
