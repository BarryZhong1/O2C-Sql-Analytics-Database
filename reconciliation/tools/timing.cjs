'use strict';
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true,args:['--disable-dev-shm-usage']});
 try{
 const c=await browser.newContext({offline:true,acceptDownloads:true}),p=await c.newPage(),events=[];
 p.on('pageerror',e=>events.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))events.push(r.url())});
 await p.goto(pathToFileURL(path.resolve(__dirname,'../acceptance/Pilot-Timing.html')).href);
 const save=p.locator('#save'),field=p.locator('input[type=text]'),out=()=>p.locator('#out').innerText();
 assert.equal(await field.count(),16);assert(await save.isDisabled());
 for(let n=0;n<16;n++)await field.nth(n).fill(String([10,5,15,10][Math.floor(n/4)]));
 assert(await save.isDisabled());await p.check('#same');assert(await save.isDisabled());await p.check('#right');
 assert(await save.isEnabled());assert.match(await out(),/50.0%.*-50.0%/);
 for(const v of ['1e9','-10','1.5','']){await field.first().fill(v);assert(await save.isDisabled())}
 for(let i=0;i<4;i++)await field.nth(i).fill('0');assert(await save.isDisabled());
 for(let i=0;i<4;i++)await field.nth(i).fill('10');
 const [d]=await Promise.all([p.waitForEvent('download'),save.click()]);const csv=fs.readFileSync(await d.path(),'utf8');
 assert.equal(csv.split('\n').length,5);assert(csv.includes('A 工具,5,5,5,5,20,50.0%'));assert(csv.includes('B 工具,15,15,15,15,60,-50.0%'));
 await p.uncheck('#right');assert(await save.isDisabled());assert.doesNotMatch(await out(),/50.0%/);
 assert.deepEqual(events,[]);console.log('PASS synthetic timing form tests only. Blank, incomplete, invalid, zero, missing confirmation, positive/negative rates, CSV and stale result tested. No user times observed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
