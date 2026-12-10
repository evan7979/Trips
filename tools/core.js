const GS='Google Sheets', GC='Google Calendar';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(v==null)return 0;let s=String(v).trim();if(!s||s==='-'||s==='—')return 0;const neg=/^\(.*\)$/.test(s)||s.startsWith('-');const pct=s.endsWith('%');s=s.replace(/[^0-9.]/g,'');let n=parseFloat(s)||0;if(pct)n/=100;return neg?-n:n};
const money=(n,d=0)=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d});
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const nice=s=>pd(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const short=s=>pd(s).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const ord=n=>n+(n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th');
const NOW=new Date(),TODAY=ymd(NOW);
const normDate=v=>{const s=String(v||'').trim();if(/^\d{4}-\d\d-\d\d$/.test(s))return s;const m=s.match(/^(\d+)\/(\d+)\/(\d{2,4})$/);return m?`${m[3].length===2?'20'+m[3]:m[3]}-${pad(m[1])}-${pad(m[2])}`:s};
const feedDate=s=>{const m=String(s||'').match(/^(\d+)\/(\d+)\/(\d{4})$/);return m?`${m[3]}-${pad(m[2])}-${pad(m[1])}`:''};
const PLAN_START='2027-01';
const median=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};
const quant=(a,q)=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y);return b[Math.min(b.length-1,Math.floor(q*b.length))]};

let mcp=null, sample=null;
const S={budget:[],update:[],acct:[],dist:[],goals:[],chk:[],set:[],routine:[],sheetTx:[],over:{},trips:[],seed:[],linked:[],ok:{},txs:[]};
const cell=(rows,r,c,start)=>(rows[r-start]||[])[c];

/* ---------- connector calls ---------- */
function errText(e,server){const c=e&&e.code;
  if(c==='server_not_connected')return `Add ${server} in claude.ai Settings → Connectors, then press Refresh.`;
  if(c==='needs_reauth')return `Reconnect ${server} in claude.ai Settings → Connectors, then press Refresh.`;
  if(c==='not_in_manifest'||c==='approval_required')return `${server} isn't allowed for this app yet. Press Refresh and allow it when asked.`;
  if(c==='selection_required')return `Choose which ${server} connection to use when Claude asks, then press Refresh.`;
  if(c==='server_unavailable')return `${server} didn't answer. Try Refresh in a moment.`;
  return `${server}: ${(e&&e.message)||'something went wrong'}`}
const payload=r=>{const p=r&&r.payload;return p&&p.content&&!p.values&&!p.events?p.content:p};
async function call(server,tool,input){const r=await mcp.callTool(server,tool,input,{cache:false});return payload(r)}
async function gv(range){const p=await call(GS,'get_values',{spreadsheetId:SID,range});return (p&&p.values)||[]}
async function sv(range,values){return call(GS,'update_values',{spreadsheetId:SID,range,values})}
async function av(range,values){return call(GS,'append_values',{spreadsheetId:SID,range,values})}

/* ---------- budget lines and categorising ---------- */
const LINES=[
 ['rent',6,'Rent','b',0],['acct',7,'Accounting and payroll','b'],['union',8,'Union and dues','b'],['soft',9,'Software and cloud','b'],['phone',10,'Phone and internet','b'],['travel',11,'Travel','b'],['client',12,'Client meals','b'],['supplies',13,'Business supplies','b'],['fees',16,'Bank and card fees','b'],
 ['dining',20,'Dining and coffee','h'],['groc',21,'Groceries','h'],['shop',22,'Shopping (Amazon, home, clothes)','h'],['care',23,'Personal care and streaming','h'],['fun',24,'Going out and games','h'],['car',25,'Car','h'],['util',26,'Home utilities','h'],['ukloan',27,'UK student loan','h',0],['other',28,'Venmo and other','h'],
 ['gear',0,'Instruments and gear (from Profit)','x'],['ptrip',0,'Personal trips (from the Ally buckets)','x'],['excluded',0,'Touring and work (not budgeted)','x']
].map(([id,row,name,grp,cards])=>({id,row,name,grp,cards:cards!==0}));
const LN=Object.fromEntries(LINES.map(l=>[l.id,l]));
const HOME=new Set(['ptrip','acct','union','soft','phone','care','util','fees','gear','excluded','rent']);
const VARIABLE=new Set(['dining','groc','shop','fun','other','client','supplies']);
const OFFCARD=()=>TODAY<'2028-03-01'?{car:[245,'car loan from Evan’s Chase']}:{};
const R=[
 ['travel',/NOMAD/],['care',/CIJAPANESE|CI JAPANESE/],['soft',/MANDY/],
 ['other',/VENMO|ZELLE/],['shop',/WAYFAIR|RUGGABLE|IKEA|HOME DEPOT|POTTERY|CB2|WEST ELM|CRATE|THOMAS RUG/],['fun',/THE HOTEL CAFE/],
 ['acct',/WCG|INTUIT|QBOOKS|QUICKBOOKS|\bADP\b|GUSTO/],['union',/AFM|IMDB|LA CHAMBER|GAMESOUNDCON|BAFTA|SOCIETY OF COMPOS|ASMAC|RMALA/],
 ['soft',/AVID|STEINBERG|DROPBOX|BACKBLAZE|GOOGLE|SQSP|ANTHROPIC|ADOBE|NOTION|REELCRAFTER|SIBELIUS|DORICO|SPITFIRE|NATIVE INSTR|ZOOM|OPENAI|MICROSOFT|TOGGL(?!E)|CHATGPT|1PASSWORD|GITHUB|ISTOCK|CANVA|LEMSQZY|PADDLE/],
 ['phone',/SPECTRUM|TMOBILE|T-MOBILE|VERIZON|AT&T/],['fun',/STEAM|NINTENDO|PLAYSTATION|XBOX/],
 ['care',/HBO|NETFLIX|SPOTIFY|DISNEY|PATREON|HULU|YOUTUBE|PARAMOUNT|PEACOCK|AUDIBLE|KINDLE|APPLE\.COM|APPLE COM|^APPLE$|PRIME VIDEO|PBS/],
 ['travel',/AIR FRANCE|AIRLINE|AIRWAYS|AIR CAN|VIRGIN ATLAN|AMERICAN AI|DELTA AIR|SOUTHWESTAI|QATAR|KLM|KIWI\.COM|VUELING|EASYJET|IBERIA|RYANAIR|BRITISH A|FLIGHTS ON|AIRBNB|HOTEL|HTL|MEININGER|PREMIER INN|BOOKING|EXPEDIA|BIO IRUNA|AIRPORT|VIASATSW|SEATS\.AERO/],
 ['ground',/UBER|LYFT|TFL|TRAINLINE|TAXI|RENFE|EUROSTAR|METRO|SPOTHERO|PARKING/],
 ['shop',/AMAZON|AMZN|EBAY|ETSY|TARGET|BACKMARKET|ABEBOOKS|HUGO|HILFIGER|UNIQLO|ZARA|NIKE|GROOMSMITH|CITADEL|NORDSTROM|J CREW|LEVI|WATERSTONES/],
 ['gear',/PIANO|SUNBEAM|GUITAR|SWEETWATER|SAM ASH|BHPHOTO|B&H/],
 ['groc',/YUMMY|TRADER JOE|WHOLEFDS|WHOLE FOODS|RALPHS|VONS|SPROUTS|GELSON|EREWHON|SAINSBURY|TESCO|CO-OP|COSTCO|NIJIYA|BILLA|MERCADONA|EROSKI/],
 ['fees',/INTEREST|MEMBER FEE|LATE FEE|CASH ADV/],['car',/CHEVRON|SHELL|\b76\b|ARCO|MOBIL|VALERO|DMV|CAR WASH|FUEL|TOGGLE|DRIVEWAY/],['util',/LADWP|SOCALGAS|SO CAL GAS/]
];
const CAT={Groceries:'groc',Airfare:'travel',Lodging:'travel','Car Rental':'travel','Other Travel':'ground',Dining:'dining',Entertainment:'fun','Health Care':'care',Internet:'soft','Phone/Cable':'phone',Merchandise:'shop','Gas/Automotive':'car',Insurance:'car',Utilities:'util','Fee/Interest Charge':'fees',Manual:'travel'};
function baseLine(t){const D=t.desc.toUpperCase().trim();for(const[l,re]of R)if(re.test(D))return l;return CAT[t.cat]||'other'}
const key=t=>[t.date,t.card,t.amt.toFixed(2),t.desc.toUpperCase().replace(/\s+/g,' ').slice(0,40)].join('|');
const keyer=()=>{const seen={};return t=>{const b=key(t);seen[b]=(seen[b]||0)+1;return b+'#'+seen[b]}};
function allTx(){const m=new Map();const k=keyer();
  for(const r of S.seed){const t={date:r[0],card:r[1],desc:r[2],amt:r[3],cat:r[4],trip:r[5]||'',line:r[6]||''};t.key=k(t);m.set(t.key,t)}
  /* The bank feed dates card purchases by when they post, so its first days overlap the downloaded files: skip a feed row that matches a downloaded one (same amount, posted 0–6 days later). */
  const seedEnd=S.seed.reduce((x,r)=>r[0]>x?r[0]:x,'');const pool={};
  for(const r of S.seed){if(r[0]<ymd(addDays(pd(seedEnd||TODAY),-10)))continue;const c=Math.round(r[3]*100);(pool[c]||(pool[c]=[])).push({d:r[0],used:false})}
  for(const r of S.sheetTx){if(!r[1])continue;const t={date:normDate(r[1]),card:String(r[2]||''),desc:r[3]||'',amt:num(r[4]),cat:r[5]||'',trip:'',line:'',pending:/pending/i.test(r[7]||'')};t.key=r[0]||key(t)+'#1';
    if(seedEnd&&String(t.key).startsWith('plaid:')&&t.date<=ymd(addDays(pd(seedEnd),8))){const c=(pool[Math.round(t.amt*100)]||[]).find(x=>!x.used&&x.d<=t.date&&(pd(t.date)-pd(x.d))/864e5<=6);if(c){c.used=true;continue}}
    if(!m.has(t.key))m.set(t.key,t)}
  return [...m.values()]}
function tripAt(date){return S.trips.find(tr=>tr.on&&date>=tr.start&&date<=tr.end)}
function resolve(t){const o=S.over[t.key]||{};
  if(o.line)return {line:o.line,trip:o.trip??t.trip};
  if(t.line==='excluded')return {line:'excluded',trip:''};
  const tripName=o.trip!==undefined?o.trip:t.trip;let base=baseLine(t);
  if(tripName){const tr=S.trips.find(x=>x.name===tripName);if(!tr||tr.on)return {line:tr&&tr.personal?'ptrip':'travel',trip:tripName}}
  const inT=tripAt(t.date);
  if(inT&&!HOME.has(base))return {line:inT.personal?'ptrip':'travel',trip:inT.name,ground:true};
  if(base==='ground')base='car';
  return {line:base,trip:''}}
function parseTrip(ev){const d=ev.description||'';const m=d.match(/^\s*Trip:\s*(.+)$/m);if(!m||!ev.start||!ev.start.date)return null;
  const start=ev.start.date,end=ymd(addDays(pd(ev.end.date),-1));const types={};
  for(const x of d.matchAll(/^\s*Days:\s*(\d{4}-\d\d-\d\d)\s*to\s*(\d{4}-\d\d-\d\d)\s*(normal|family)/gim)){for(let q=pd(x[1]);ymd(q)<=x[2];q=addDays(q,1))types[ymd(q)]=x[3].toLowerCase()}
  const days=[];for(let q=pd(start);ymd(q)<=end;q=addDays(q,1)){const k=ymd(q);days.push({d:k,t:types[k]||'normal'})}
  return {id:ev.id,name:m[1].trim(),title:ev.summary||m[1],start,end,days,on:!/^\s*Budget:\s*off/im.test(d),personal:/^\s*Budget:\s*personal/im.test(d),desc:d}}