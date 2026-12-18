'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),pilot=root,file=process.env.PAGE||path.join(root,'../agent/app/static/O2C-Check.html'),mode=process.argv[2]||'full',dir=path.resolve(process.argv[3]||'results');
fs.mkdirSync(dir,{recursive:true});
const log={mode,sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),requests:[],errors:[],tests:[],grades:[]};
const output=(n,data)=>fs.writeFileSync(path.join(dir,n),JSON.stringify(data,null,2));
const src=k=>path.join(pilot,k==='A'?'samples':'practice/'+k);
const run=async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true,args:['--disable-dev-shm-usage']});
 try{
 log.browser=browser.version();const ctx=await browser.newContext({offline:!process.env.URL_BASE,acceptDownloads:true,viewport:{width:1420,height:970}});
 const page=await ctx.newPage();page.setDefaultTimeout(7000);
 let watching=false;
 page.on('request',r=>{if(watching&&/^https?:/i.test(r.url()))log.requests.push([r.method(),r.url()])});page.on('pageerror',e=>log.errors.push(e.message));
 const nav=process.env.URL_BASE?process.env.URL_BASE+'/reconcile':pathToFileURL(file).href;
 await page.goto(nav);watching=true;
 const $=id=>page.locator('#'+id),clk=id=>$(id).click(),visible=async id=>$(id).isVisible();
 const imp=async(k,f)=>{await page.setInputFiles('#'+k+'file',f);await page.waitForFunction(([id,name])=>document.getElementById(id+'src').textContent.includes(name),[k,path.basename(f)])};
 const submit=async()=>{await $('cut').fill('2026-11-30');await $('ack').check();await clk('start')};
 const load=async(k,channel=false)=>{await clk('reset');await imp('i',path.join(src(k),'invoices.csv'));await imp('p',path.join(src(k),'payments.csv'));if(channel)await imp('c',path.join(pilot,'practice/channels.csv'));await submit();assert(await visible('results'),await $('msg').textContent())};
 const download=async(id,name)=>{let promise=page.waitForEvent('download');await clk(id);const d=await promise;await d.saveAs(path.join(dir,name));assert(fs.statSync(path.join(dir,name)).size>0)};
 const score=async k=>{await download('outi',k+'-i.csv');await download('outp',k+'-p.csv');const g=JSON.parse(execFileSync(process.execPath,[path.join(pilot,'practice/grade.cjs'),k,path.join(dir,k+'-i.csv'),path.join(dir,k+'-p.csv')],{encoding:'utf8'}));assert(g.pass);log.grades.push(g)};
 const screenshot=async n=>page.screenshot({path:path.join(dir,n+'.png'),fullPage:true});
 const stats=()=>page.evaluate(()=>result.st);
 const sample=async()=>{const a=await stats();assert.deepEqual([a.total,a.receipts,a.paid,a.due,a.late,a.over,a.review,a.quarantine],[8,10,720000,460000,160000,10000,2,4]);log.tests.push('A controls')};
 if(mode==='baseline'||mode==='clean'){await load('A');await sample();await score('A');await screenshot('A')}
 if(['ui','served','full'].includes(mode)){
  await load('A',true);await sample();await score('A');await download('outc','channels.csv');
  const groups=()=>page.evaluate(()=>result.groups.map(g=>[g.channel,g.due,g.over,g.review]));
  assert.deepEqual(await groups(),[['经销',300000,0,1],['直销',100000,0,1],['线上',60000,10000,0]]);
  await screenshot('mapped');
  await clk('flagP');await $('query').fill('R06');assert.equal(await page.locator('#body tr').count(),2);assert((await $('body').textContent()).includes('流水号重复'));
  await clk('flagI');await $('query').fill('F007');assert.equal(await page.locator('#body tr').count(),1);assert((await $('body').textContent()).includes('客户不符'));await screenshot('exception');
  log.tests.push('mapped A + R06 twice + F007 identity mismatch');
  await load('A');assert.deepEqual(await groups(),[['未映射',460000,10000,2]]);
  await $('cdet').locator('summary').click();
  const c=async s=>{await $('c').fill('订单号,渠道\n'+s);assert(!await visible('results'));await submit()};
  await c('O003,"北,区"\nO003,"北,区"');assert.deepEqual(await groups(),[['未映射',360000,10000,2],['北,区',100000,0,0]]);
  await c('O003,线上\nO003,直销');assert(!await visible('results'));assert((await $('msg').textContent()).includes('冲突'));assert.equal(await $('breakdown').textContent(),'');
  await c('O003,');assert(!await visible('results'));assert((await $('msg').textContent()).includes('无效'));
  await clk('demo');await sample();await clk('reset');assert(!await visible('results'));assert.equal(await $('breakdown').textContent(),'');
  for(let k of ['i','p','c'])assert.equal(await $(k).inputValue(),'');
  await imp('i',path.join(pilot,'practice/alias_invoices.csv'));await imp('p',path.join(pilot,'practice/alias_payments.csv'));await submit();await sample();
  log.tests.push('absent, partial + quoted duplicate, conflict, empty name, clear, aliases');
  await clk('demo');await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.body.scrollWidth<=390));await screenshot('mobile');
  await page.setViewportSize({width:1420,height:970});
 }
 if(mode==='b'||mode==='full'){
  for(const k of mode==='b'?['B']:['C','B']){await load(k);await score(k)}
 }
 if(['full','summary','served'].includes(mode)){
  await load('A',true);
  const t=await $('summaryText').textContent();
  for(const v of ['7,200.00','4,600.00','1,600.00','100.00','发票 2 张','隔离流水 4 笔','跨期流水 1 笔','经销未收 3,000.00','责任原因未知','明日回款未知'])assert(t.includes(v),v);
  assert(!/F00|R0[0-9]|O00|C0[0-9]/.test(t));await download('outSummary','summary.txt');
  assert.equal(fs.readFileSync(path.join(dir,'summary.txt'),'utf8').trim(),t.trim());
  log.tests.push('eight summary measures, no IDs, unknown cause and next-day cash');
  await $('sourceCheck').locator('summary').click();
  for(const [id,value] of Object.entries({ni:'8',np:'10',ti:'14200',tp:'12640'}))await $(id).fill(value);
  await submit();await sample();assert((await $('summaryText').textContent()).includes('4/4'));
  await $('ti').fill('14200.01');assert(!await visible('results'));await submit();assert(!await visible('results'));assert((await $('msg').textContent()).includes('不符'));assert.equal(await $('summaryText').textContent(),'');
  await $('ti').fill('14200');await $('pdet').locator('summary').click();let text=await $('p').inputValue();await $('p').fill(text.trim().split('\n').slice(0,-1).join('\n'));await submit();assert(!await visible('results'));assert((await $('msg').textContent()).includes('流水行数'));await screenshot('missing-row');
  log.tests.push('source counts + totals, penny discrepancy, truncated extract, stale summary cleared');
  await load('A');assert((await $('summaryText').textContent()).includes('经销未收 未知'));
  await $('cdet').locator('summary').click();await $('c').fill('订单号,渠道\nO001,经销');await submit();assert((await $('summaryText').textContent()).includes('经销未收 0.00 元'));
  await page.setInputFiles('#cfile',{name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from([0xff,0xfe])});
  await page.waitForFunction(()=>document.querySelector('#csrc').textContent.includes('失败'));
  await submit();assert(!await visible('results'));assert((await $('msg').textContent()).includes('失败'));
  await clk('reset');assert.equal(await $('summaryText').textContent(),'');await clk('demo');await sample();
  log.tests.push('missing vs genuine zero dealer amount, invalid channel encoding, clear and restore');
 }
 if(mode==='speed'){
  await clk('reset');for(const [k,n] of [['i','invoices'],['p','payments']])await imp(k,path.join(pilot,'practice','large_'+n+'.csv'));
  await $('cut').fill('2026-11-30');await $('ack').check();
  let times=[],warm=[],bad=[];
  for(let i=0;i<22;i++){
   const row=await page.evaluate(async()=>{
    const go=document.getElementById('start');go.scrollIntoView({block:'center'});
    await new Promise(r=>requestAnimationFrame(r));
    const start=performance.now();go.click();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const duration=performance.now()-start;
    if(!result)return {ms:duration,error:document.getElementById('msg').textContent};
    const {total,receipts,cleared,quarantine}=result.st;
    return {ms:+duration.toFixed(2),total,receipts,cleared,quarantine,rendered:!!document.querySelector('#tiles strong')?.offsetHeight&&!!document.querySelector('#body tr')?.offsetHeight}
   });
   if(!row.rendered||row.total!==10000||row.receipts!==11400||row.cleared!==7200||row.quarantine!==1500||row.ms<=0)bad.push(i+1);
   (i<2?warm:times).push(row)
  }
  const ordered=times.map(t=>t.ms).sort((a,b)=>a-b);
  log.perf={method:'start button activation through two animation frames, files preloaded, no export',cpu:os.cpus()[0].model,platform:os.platform()+' '+os.arch(),viewport:page.viewportSize(),warmups:warm,measured:times,failed_trials:bad,p95_ms:ordered[18],median_ms:+((ordered[9]+ordered[10])/2).toFixed(2),max_ms:ordered[19]};
  console.log('Browser P95',ordered[18],'ms');assert.equal(bad.length,0);assert(ordered[18]<=3000);
 }
 if(['summary','full','served'].includes(mode)){
  await load('A',true);
  const wrong=fs.readFileSync(path.join(src('A'),'payments.csv'),'utf8').trimEnd().split(/\r?\n/).map((v,i)=>v+','+(i?'已撤销':'支付状态')).join('\n');
  await $('pdet').locator('summary').click();await $('p').fill(wrong);await submit();
  assert(!await visible('results'));assert((await $('msg').textContent()).includes('支付状态'));assert.equal(await $('summaryText').textContent(),'');
  await $('p').fill('流水号,发票号,客户编码,回款日,回款金额,币种\nX,F001,C01,2026-11-01,600,CNY\nY,F001,C01,2026-11-01,600,CNY');await submit();
  await $('filter').selectOption({label:'同日同额'});assert.equal(await page.locator('#body tr').count(),1);assert((await $('body').textContent()).includes('复核银行凭证'));assert((await $('summaryText').textContent()).includes('复核银行凭证'));
  log.tests.push('void marker rejected before calculation, equal-amount advisory');
  await page.evaluate(()=>{
   const orig=File.prototype.arrayBuffer;window.o2cOldRead=orig;
   File.prototype.arrayBuffer=async function(){if(this.name==='paused.csv')await new Promise(resolve=>window.releaseRead=resolve);return await orig.call(this)};
  });
  await page.setInputFiles('#ifile',{name:'paused.csv',mimeType:'text/csv',buffer:Buffer.from('truncated')});
  await page.waitForFunction(()=>!!window.releaseRead);await submit();assert((await $('msg').textContent()).includes('读取'));assert(!await visible('results'));
  await imp('i',path.join(src('A'),'invoices.csv'));await page.evaluate(()=>{window.releaseRead();File.prototype.arrayBuffer=window.o2cOldRead});
  await page.waitForTimeout(100);assert((await $('isrc').textContent()).includes('invoices.csv'));await submit();assert(await visible('results'));
  await clk('reset');await imp('i',path.join(src('A'),'invoices.csv'));await imp('p',path.join(src('A'),'payments.csv'));
  await clk('start');assert(!await visible('results'));assert((await $('msg').textContent()).includes('确认'));
  await clk('demo');await sample();log.tests.push('pending upload blocked, late stale file ignored, unchecked inputs rejected');
 }
 // NEXT



 assert.deepEqual(log.errors,[]);assert.deepEqual(log.requests,[]);log.pass=true;
 }finally{output('browser.json',log);await browser.close()}
};
run().then(()=>console.log('PASS',mode,log.tests,log.grades.map(g=>[g.batch,g.invoices_ok,g.payments_ok]))).catch(e=>{console.error(e);process.exitCode=1})
