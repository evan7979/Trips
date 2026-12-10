// Builds the trips app's data from the travel sheet, calendar trips and card transactions,
// using the money app's own rules (core.js) so both apps agree.
const fs=require('fs');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const today=process.argv[2]||new Date().toISOString().slice(0,10);
eval(fs.readFileSync('core.js','utf8')+`
S.seed=read('tx.json');S.sheetTx=read('sheet.json');S.over={};
const cal=read('calendar.json'),items=read('items.json'),cfg=read('legs.json');
S.trips=cal.map(parseTrip).filter(Boolean);
const txs=allTx();
const out={generated:new Date().toISOString(),rates:cfg.rates,bands:cfg.bands,allowance:cfg.allowance,trips:[]};
for(const tr of S.trips){
  const ev=cal.find(e=>e.id===tr.id);
  const notes=(tr.desc.split('\\n').filter(l=>l.trim()&&!/^\\s*(Trip|Days|Budget):/i.test(l))).join('\\n');
  const its=items.filter(r=>r[0]===tr.name).map(r=>({type:r[1],title:r[2],start:r[3]||'',startTz:r[4]||'',end:r[5]||'',endTz:r[6]||'',from:r[7]||'',to:r[8]||'',ref:r[9]||'',details:r[10]||'',cost:num(r[11])}));
  const ground=[];let cardBook=0;
  for(const t of txs){const v=resolve(t);if((v.line!=='travel'&&v.line!=='ptrip')||v.trip!==tr.name)continue;
    if(v.ground)ground.push({d:t.date,what:t.desc,amt:Math.round(t.amt*100)/100});else cardBook+=t.amt}
  const lg=cfg.legs[tr.name];
  out.trips.push({id:tr.id,name:tr.name,title:(ev.summary||tr.name).replace(/^✈\\s*/,''),start:tr.start,end:tr.end,days:tr.days,
    counted:tr.on,personal:tr.personal,notes,legs:lg?{...lg,known:true}:{l:0,m:0,s:0,known:false},items:its,ground,cardBook:Math.round(cardBook*100)/100});
}
fs.writeFileSync('data.json',JSON.stringify(out));
console.log(out.trips.map(t=>t.name+': '+t.items.length+' items, '+t.ground.length+' card lines').join('\\n'));
`);
