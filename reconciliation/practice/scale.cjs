const fs=require('fs'),path=require('path');
for (let n of ['invoices','payments']){
 const file=path.join(__dirname,'..','benchmark',n+'.csv');
 const [head,...lines]=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
 const records=Array.from({length:10},(_,i)=>lines.map(s=>s.split(',').map((x,j)=>j<3?'B'+i+'_'+x:x).join(','))).flat();
 fs.writeFileSync(path.join(__dirname,'large_'+n+'.csv'),'\ufeff'+[head,...records].join('\r\n')+'\r\n');
 console.log(n,records.length);
}
