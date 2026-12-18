'use strict';
const [mode,...vals]=process.argv.slice(2),a=vals.map(Number);
const sum=v=>v.reduce((a,b)=>a+b,0);
function stop(s){console.error(s);process.exit(1)}
if(a.some(n=>!Number.isFinite(n)||n<0)||vals.some(s=>!s.trim())) stop('请填非负秒数');
if(mode==='pair'&&a.length===8){
 const manual=sum(a.slice(0,4)),tool=sum(a.slice(4));
 if(!manual||!tool)stop('两种流程的总秒数都须为正');
 console.log(JSON.stringify({manual_seconds:manual,tool_seconds:tool,saved_percent:+((1-tool/manual)*100).toFixed(2)}))
}else if(mode==='p95'&&a.length===20&&a.every(n=>n>0)){
 let sorted=[...a].sort((x,y)=>x-y);
 console.log(JSON.stringify({unit:'seconds',raw:a,n:20,median:(sorted[9]+sorted[10])/2,p95:sorted[18],max:sorted[19],meets_time_only:sorted[18]<=3}))
}else stop('pair 需要 8 个秒数（手工四段，再工具四段）。p95 需要 20 个大于零的秒数。')
