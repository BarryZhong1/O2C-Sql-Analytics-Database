'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path'),p=path.resolve(__dirname,'..');
const s=fs.readFileSync(path.resolve(process.argv[2]||path.join(p,'../agent/app/static/O2C-Check.html')),'utf8');
const env={module:{exports:{}}};vm.runInNewContext(s.match(/<script id="engine">([\s\S]+?)<\/script>/)[1],env);
const e=env.module.exports,inv=fs.readFileSync(path.join(p,'samples/invoices.csv'),'utf8').trim(),pay=fs.readFileSync(path.join(p,'samples/payments.csv'),'utf8').trim(),run=(i,j)=>e.run(i,j,'2026-11-30');
for(const [name,q] of [
 ['unterminated final line',()=>run(inv,pay+'\n"unfinished')],
 ['unclosed last payment field',()=>run(inv,pay.replace(/CNY$/,'"CNY'))],
 ['duplicate normalized currency',()=>run(inv.replace('币种','币种,currency'),pay)],
 ['missing amount',()=>run(inv.replace('应收金额','价格'),pay)],
 ['invalid UTF-8 replacement',()=>run(inv,pay+'\uFFFD')],
 ['quoted newline',()=>run(inv,pay+'\n"A\nB"')],
 ['41 columns',()=>run(inv.split(/\r?\n/).map(x=>x+',a'.repeat(34)).join('\n').replace(',a'.repeat(34),Array.from({length:34},(_,i)=>',x'+i).join('')),pay)]
]){assert.throws(q,undefined,name);console.log('PASS',name)}
const r=run(inv.replace('F001','0001'),pay.replace('F001','0001'));
assert.equal(r.inv[0].id,'0001');assert.equal(r.inv[0].status,'已对平');
assert.equal(run(inv.replace('F001','0001'),pay.replace('F001','1')).inv[0].status,'未回款');
console.log('PASS exact ID and leading zeros, distinct IDs never collapse')
