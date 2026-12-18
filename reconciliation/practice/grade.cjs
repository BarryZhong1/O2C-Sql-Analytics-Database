'use strict';
const fs=require('node:fs'),path=require('node:path');
const [k,p1,p2]=process.argv.slice(2);
const g=require('./expected.json')[k];
function parse(p){
 const a=fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/).map(l=>{
  if(!/^"(?:[^"]|"")*"(?:,"(?:[^"]|"")*")*$/.test(l))throw Error('请使用工具直接导出的原始 CSV，不要经表格软件重存。');
  return l.slice(1,-1).split('","').map(c=>c.replace(/""/g,'"'));
 });
 const [h,...r]=a; if(h[0]!=='截止日'||new Set(h).size!==h.length)throw Error('表头无效');
 return r.map(z=>{if(z.length!==h.length)throw Error('列数错误');return Object.fromEntries(h.map((v,j)=>[v,z[j]]))})
}
const cents=s=>s===''?null:/^\d+\.\d\d$/.test(s)?Number(s.replace('.','')):NaN;
function check(rows,truth,flag){
 const key=flag?'发票源行':'回款源行',by=new Map(rows.map(r=>[r[key],r]));
 if(rows.length!==by.size||rows.length!==truth.length)throw Error(key+'重复、错列或行数不符，应有 '+truth.length+' 行。');
 let hits=0,fp=0,fn=0,ab=0,miss=0;
 truth.forEach((t,j)=>{
  const r=by.get(String(j+2));if(!r||r['截止日']!=='2026-11-30')throw Error('源行或截止日有误，请使用 2026-11-30。');
  const v=flag?[r.发票号,r.状态,...['纳入回款_元','未收_元','超收_元'].map(k=>cents(r[k])),r.逾期天数===''?null:/^\d+$/.test(r.逾期天数)?Number(r.逾期天数):NaN,r.应收原值,r.订单号,r.客户编码]:[r.流水号,r.发票号,r.处理结果,r.回款原值?.replace(/^'(-\d)/,'$1'),r.客户编码];
  if(flag){
   if(r.状态==='已对平'&&t[1]!=='已对平')fp++;
   if(r.状态!=='已对平'&&t[1]==='已对平')fn++;
   for(let i=2;i<=4;i++){if(Number.isFinite(t[i])&&Number.isFinite(v[i]))ab+=Math.abs(v[i]-t[i]);else if(t[i]!==v[i])miss++;}
  }
  if(v.every((x,i)=>Number.isFinite(x)||x===null?x===t[i]:typeof x==='string'&&x===String(t[i])))hits++;
  else console.error(key+(j+2)+' 有差异，检查 '+t[0]);
 });
 return {hits,fp,fn,ab,miss};
}
try{
 if(!['A','B','C'].includes(k)||!p1||!p2)throw Error('用法  node practice/grade.cjs B B-i.csv B-p.csv');
 let a=check(parse(p1),g.i,true),b=check(parse(p2),g.p,false);
 const pass=a.hits===g.i.length&&b.hits===g.p.length&&!a.fp&&!a.fn&&!a.ab&&!a.miss;
 console.log(JSON.stringify({batch:k,invoices_ok:a.hits,invoices:g.i.length,payments_ok:b.hits,payments:g.p.length,false_clear:a.fp,missed_clear:a.fn,total_abs_error_cents:a.ab,invalid_or_missing_fields:a.miss,pass},null,2));
 if(!pass)process.exitCode=1
}catch(e){console.error(e.message);process.exitCode=1}
