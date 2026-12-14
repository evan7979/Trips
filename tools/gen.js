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
  const notes=(tr.desc.split('\\n').filter(l=>l.trim()&&!/^\\s*(Trip|Days|Budget|Where):/i.test(l))).join('\\n');
  const its=items.filter(r=>r[0]===tr.name&&r[1]!=='hidden').map(r=>({type:r[1],title:r[2],start:r[3]||'',startTz:r[4]||'',end:r[5]||'',endTz:r[6]||'',from:r[7]||'',to:r[8]||'',ref:r[9]||'',details:r[10]||'',cost:num(r[11]),docs:String(r[13]||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const[id,name,mime]=x.split('|');return {id,name:name||'Document',mime:mime||'application/pdf'}})}));
  const ground=[];let cardBook=0;
  for(const t of txs){const v=resolve(t);if((v.line!=='travel'&&v.line!=='ptrip')||v.trip!==tr.name)continue;
    if(v.ground)ground.push({d:t.date,what:t.desc,amt:Math.round(t.amt*100)/100});else cardBook+=t.amt}
  // Calendar events on the trip's days (local time in each event's own zone); flights and hotels already in the travel sheet are skipped
  const evs=fs.existsSync('events.json')?read('events.json'):[];
  const local=(dt,tz)=>{const p={};for(const x of new Intl.DateTimeFormat('en-GB',{timeZone:tz||'America/Los_Angeles',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date(dt)))p[x.type]=x.value;return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute};
  for(const e of evs){if(/^\\s*Trip:/m.test(e.description||''))continue;
    // Holiday plans only: skip all-day reminders, admin tasks (lavender) and anything marked as free time
    if((e.start&&e.start.date)||e.colorId==='1'||e.transparency==='transparent')continue;
    const allDay=false;const tz=allDay?'':(e.start.timeZone||'America/Los_Angeles');
    const st=allDay?e.start.date:local(e.start.dateTime,tz),en=allDay?ymd(addDays(pd(e.end.date),-1)):local(e.end.dateTime,e.end.timeZone||tz);
    const d0=st.slice(0,10);if(d0<tr.start||d0>tr.end)continue;
    if(/^flight\\b/i.test(e.summary||'')&&its.some(i=>i.type==='flight'))continue;
    if(its.some(i=>i.title.toLowerCase()===String(e.summary||'').toLowerCase()))continue;
    its.push({type:allDay?'reminder':'event',title:e.summary||'',start:st,startTz:tz,end:en,endTz:allDay?'':(e.end.timeZone||tz),from:'',to:e.location||'',ref:'',details:'',cost:0,docs:[]});}
  // Where we are: "Where: YYYY-MM-DD to YYYY-MM-DD Place" lines in the trip event
  const where={};for(const x of tr.desc.matchAll(/^\\s*Where:\\s*(\\d{4}-\\d\\d-\\d\\d)\\s*to\\s*(\\d{4}-\\d\\d-\\d\\d)\\s+(.+)$/gim)){for(let q=pd(x[1]);ymd(q)<=x[2];q=addDays(q,1))where[ymd(q)]=x[3].trim()}
  const lg=cfg.legs[tr.name];
  out.trips.push({id:tr.id,name:tr.name,title:(ev.summary||tr.name).replace(/^✈\\s*/,''),start:tr.start,end:tr.end,days:tr.days,
    counted:tr.on,personal:tr.personal,notes,where,legs:lg?{...lg,known:true}:{l:0,m:0,s:0,known:false},items:its,ground,cardBook:Math.round(cardBook*100)/100});
}
// Edits made in the app, shared by both phones ("App edits" tab: key, trip, edit JSON)
if(fs.existsSync('edits.json')){out.edits={};for(const r of read('edits.json')){if(!r[0]||r[0]==='Key')continue;try{out.edits[r[0]]=JSON.parse(r[2])}catch(e){}}}
// Packing list ("Packing" tab: section, item, optional). Ticks stay on each phone.
if(fs.existsSync('packing.json')){out.packing=read('packing.json').filter(r=>r[1]&&r[0]!=='Section').map(r=>({s:String(r[0]||'Pack').trim(),i:String(r[1]).trim(),o:/^y/i.test(String(r[2]||''))}))}
fs.writeFileSync('data.json',JSON.stringify(out));
console.log(out.trips.map(t=>t.name+': '+t.items.length+' items, '+t.ground.length+' card lines').join('\\n'));
`);
