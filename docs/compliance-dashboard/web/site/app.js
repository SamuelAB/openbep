{
const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),fmt=n=>Number(n).toLocaleString('en-CA'),many=(n,w)=>fmt(n)+' '+w+(n===1?'':'s');
const pct=(a,b)=>{const p=b?100*a/b:0;return(p<100&&p>99.9?99.9:p).toFixed(p===100||p===0?0:1)};   // a gap never rounds up to closed
let D,E,mode=location.hash==='#code'?'code':'bep',ms=0,by='time',status='missing-info',pick=null,open=null,el=null,limit=60;
const STATUS={fail:['bad','Failed'],'missing-info':['warn','Needs information'],pass:['good','Passed'],'not-automated':['none','Check by hand']};
const RANK=['fail','missing-info','not-automated','pass'];
const S=i=>D.strings[i],P=x=>D.reqs[x[0]].param||D.reqs[x[0]].label;
const say=x=>x[1]===1?S(x[2])||'Filled':x[1]===2?'Not valid'+(S(x[2])?': '+S(x[2]):''):'Missing';
const css=v=>getComputedStyle(document.documentElement).getPropertyValue('--'+v).trim();

/* ---------- data */
const M=()=>D.milestones[ms],rowsOf=id=>D.sets[M().set][id]||[];
const share=(met,req)=>{const t=M().target,p=100*met/req;return p>=t?'good':p>=t/2?'warn':'bad'};
function tally(id){const r=rowsOf(id);return[r.filter(x=>x[1]===1).length,r.length]}
function inPick(id){                                                  // is this element in what the person picked?
  if(!pick) return true;
  if(pick.ids) return pick.ids.has(id);
  if(pick.kind==='param') return rowsOf(id).some(x=>P(x)===pick.key);
  const e=E.get(id);return e&&S(e[{category:1,level:4}[pick.kind]])===pick.key}
function stateOf(id){                                                 // colour of one element in the BEP view
  if(pick&&pick.kind==='param'){const x=rowsOf(id).filter(x=>P(x)===pick.key);return x.length?x.every(r=>r[1]===1)?'good':'bad':'none'}
  const[a,b]=tally(id);return b?share(a,b):'none'}
const idsOf=(key,r)=>{const p=D.code.parts[key];return p.kind==='storey'?[...E.keys()].filter(i=>S(E.get(i)[4])===p.label):(D.code.results.find(x=>x.e===key&&x.r===r&&x.ids)||p).ids};
const worst=list=>RANK.find(s=>list.some(x=>x.s===s));
let byId;                                                             // element id -> its building code results
function indexCode(){byId=new Map();for(const x of D.code.results){const p=D.code.parts[x.e];if(p.kind==='storey'||p.kind==='home') continue;for(const i of x.ids||p.ids){if(!byId.has(i)) byId.set(i,[]);byId.get(i).push(x)}}}

/* ---------- words */
const val=(v,u)=>v===true?'yes':v===false?'no':v==null?'not known':typeof v==='object'?Object.values(v).join(' to '):(typeof v==='number'?fmt(v):v)+(u&&!/alarms|storeys/.test(u)?' '+u:'');
const need={min:'needs at least',max:'needs at most',equals:'needs'};
const line=c=>`${D.code.facts[c[0]]}: ${val(c[3],c[4])}, ${need[c[1]]||'needs'} ${val(c[2],c[4])}`;
function why(x){
  if(x.s==='missing-info') return'Missing: '+x.m.map(f=>D.code.facts[f].toLowerCase()).join('; ');
  if(x.s==='not-automated') return'A person has to look at this one.';
  const c=x.s==='fail'?x.c.filter(c=>!c[5]):x.c;return c.map(line).join('. ')||''}

/* ---------- panel */
function tabs(){const m=M(),n={};D.code.results.forEach(x=>n[x.s]=(n[x.s]||0)+1);
  $('#tabs').innerHTML=`<button type="button" role="tab" data-mode="bep" aria-selected="${mode==='bep'}">BIM Execution Plan<strong>${pct(m.met,m.required)}&nbsp;%</strong><small>of required values filled</small></button>
  <button type="button" role="tab" data-mode="code" aria-selected="${mode==='code'}">Building code<strong>${n.fail||0} failed</strong><small>${n.pass||0} passed, ${n['missing-info']||0} need information</small></button>`}
function groups(kind){const g=new Map(),add=(k,ok,id)=>{let o=g.get(k);if(!o) g.set(k,o={k,met:0,req:0,ids:new Set()});o.req++;o.met+=ok;o.ids.add(id)};
  for(const[id,e]of E) for(const x of rowsOf(id)) add(kind==='param'?P(x):S(e[kind==='category'?1:4]),x[1]===1?1:0,id);
  return[...g.values()].sort((a,b)=>(b.req-b.met)-(a.req-a.met))}
const num=(met,req)=>{const c=share(met,req);return`<span class="num" style="--c:var(--${c})">${pct(met,req)} %</span>`};
function elementRows(ids){const list=[...ids].map(i=>{const[a,b]=tally(i);return[i,a,b]}).filter(x=>x[2]).sort((a,b)=>a[1]/a[2]-b[1]/b[2]);
  return list.slice(0,limit).map(([i,a,b])=>{const e=E.get(i);return`<button type="button" class="row" data-el="${i}"><span>${esc(S(e[3])||S(e[2]))}<small>${esc(S(e[2]))}, ID ${i}</small></span>${num(a,b)}</button>`}).join('')+(list.length>limit?`<button type="button" class="more" data-more>Show ${fmt(Math.min(200,list.length-limit))} more of ${fmt(list.length)}</button>`:'')}
const day=d=>new Date(d+'T12:00').toLocaleDateString('en-CA',{day:'numeric',month:'short',year:'numeric'});
const lodOf=(m,c)=>{const l=(c?m.lod[c]||[]:[...new Set(Object.values(m.lod).flat())]).slice().sort();return l.length?l[0]===l[l.length-1]?l[0]:l[0]+' to '+l[l.length-1]:''};
function timePanel(){const cats=[...new Set(D.elements.map(e=>S(e[1])))].map(c=>({c,cells:D.milestones.map(m=>{let a=0,b=0;for(const[id,e]of E) if(S(e[1])===c) for(const x of D.sets[m.set][id]||[]){b++;a+=x[1]===1?1:0}return[a,b]})})).sort((a,b)=>b.cells[1][1]-a.cells[1][1]);
  return`<p class="lead" style="margin-bottom:10px">LOD asked for at each milestone, and how much of its data is filled today.</p><div class="lods"><span class="h"></span>${D.milestones.map((m,i)=>`<button type="button" class="h" data-ms="${i}" aria-pressed="${i===ms}">${esc(m.name.replace(/ design| information/,'').replace('Preliminary','Prelim.'))}</button>`).join('')}
  ${cats.map(({c,cells})=>`<span>${esc(c)}</span>`+cells.map(([a,b],i)=>{const m=D.milestones[i],k=b?100*a/b>=m.target?'good':100*a/b>=m.target/2?'warn':'bad':'none';return b?`<button type="button" class="c" style="--c:var(--${k})" data-ms="${i}" data-pick="${esc(c)}" data-kind="category" aria-label="${esc(c)}, ${esc(m.name)}, LOD ${lodOf(m,c)}, ${pct(a,b)} % filled">${lodOf(m,c)}<small>${Math.floor(100*a/b)} %</small></button>`:'<span class="c" style="--c:transparent"></span>'}).join('')).join('')}</div>`}
function bepPanel(){const m=M(),p=pct(m.met,m.required),gap=m.required-m.met;
  let h=`<h2>${esc(m.name)}</h2><p class="lead">${m.date?'Due '+day(m.date)+', LOD '+lodOf(m)+'. ':''}${fmt(m.met)} of ${fmt(m.required)} values filled on ${fmt(Object.keys(D.sets[m.set]).length)} elements. ${fmt(gap)} still missing.</p>
  <div class="meter" style="--c:var(--${share(m.met,m.required)})"><span style="width:${p}%"></span><em class="${m.target>70?'r':''}" style="${m.target>70?'right:'+(100-m.target)+'%':'left:'+m.target+'%'}">target ${m.target} %</em></div>`;
  if(pick&&by!=='rules'){const g=groups(by).find(g=>g.k===pick.key);
    h+=`<button type="button" class="back" data-back>Back to the list</button><h2>${esc(pick.key||'No level')}</h2>`;
    if(!g) return h+'<p class="empty">Nothing is required here at this milestone.</p>';
    h+=`<p class="lead">${fmt(g.met)} of ${fmt(g.req)} values filled on ${many(g.ids.size,'element')}.</p>`;
    if(by!=='param'){const q=new Map();for(const i of g.ids) for(const x of rowsOf(i)){const k=P(x);let o=q.get(k);if(!o) q.set(k,o=[0,0]);o[1]++;o[0]+=x[1]===1?1:0}
      const miss=[...q].filter(([,v])=>v[0]<v[1]).sort((a,b)=>(b[1][1]-b[1][0])-(a[1][1]-a[1][0]));
      h+=`<h3>Parameters to fill</h3>`+(miss.map(([k,v])=>`<div class="row"><span>${esc(k)}</span><span class="num" style="--c:var(--${v[0]?'warn':'bad'})">${fmt(v[1]-v[0])} missing</span></div>`).join('')||'<p class="empty">Everything is filled.</p>')}
    return h+`<h3>Elements</h3>`+(by==='param'?paramRows(g.ids):elementRows(g.ids))}
  h+=`<div class="seg">${[['time','Timeline'],['category','Category'],['param','Parameter'],['level','Level'],['rules','Rules']].map(([k,t])=>`<button type="button" data-by="${k}" aria-pressed="${by===k}">${t}</button>`).join('')}</div>`;
  if(by==='time') return h+timePanel();
  if(by==='rules') return h+m.rules.map((r,i)=>{const c=r.pass===null?'none':r.pass?'good':'bad',w=r.pass===null?'Not measured':r.pass?'Pass':'Fail',b=r.ids&&r.ids.length&&!r.pass;
    return`<${b?'button type="button" data-rule="'+i+'" aria-pressed="'+(pick&&pick.rule===i)+'"':'div'} class="row"><span>${esc(r.label)}<small>${r.pass===null?esc(r.why):fmt(r.value)+(r.unit?' '+r.unit:'')+', '+esc(r.limit)}</small></span><span class="word" style="--c:var(--${c})">${w}</span></${b?'button':'div'}>`}).join('');
  const up=k=>{const i=D.floors.indexOf(k);return i<0?-1:i};
  return h+(by==='level'?groups(by).slice().sort((a,b)=>up(b.k)-up(a.k)):groups(by)).map(g=>`<button type="button" class="row" data-pick="${esc(g.k)}"><span>${esc(g.k||'No level')}<small>${fmt(g.req-g.met)} missing on ${many(g.ids.size,'element')}</small></span>${num(g.met,g.req)}</button>`).join('')+(by==='param'?notCounted(m):'')}
function notCounted(m){const l=D.notChecked.filter(x=>x.n[m.id]);return l.length?`<h3>Asked for, not counted</h3><p class="empty">No single Revit parameter holds these, so the check leaves them out.</p>`+l.map(x=>`<div class="row"><span>${esc(x.label)}<small>${esc(x.revit?'In Revit: '+x.revit:'No Revit parameter holds it')}</small></span><span class="word" style="--c:var(--mid)">${many(x.n[m.id],'element')}</span></div>`).join(''):''}
function paramRows(ids){const list=[...ids].map(i=>[i,rowsOf(i).find(x=>P(x)===pick.key)]).sort((a,b)=>a[1][1]-b[1][1]);
  return list.slice(0,limit).map(([i,x])=>{const e=E.get(i),ok=x[1]===1;return`<button type="button" class="row" data-el="${i}"><span>${esc(S(e[3])||S(e[2]))}<small>${esc(S(e[1]))}, ID ${i}</small></span><span class="word" style="--c:var(--${ok?'good':'bad'})">${esc(say(x))}</span></button>`}).join('')+(list.length>limit?`<button type="button" class="more" data-more>Show ${fmt(Math.min(200,list.length-limit))} more of ${fmt(list.length)}</button>`:'')}
const PARAM={guard_gap:'OB_Guard_InfillOpeningMax',headroom:'OB_Stair_Headroom',storey_has_bedrooms:'OB_Room_Sleeping or OB_Room_Use'};
function facts(){const M=new Map();D.code.results.forEach((x,i)=>{if(x.s==='missing-info') for(const k of x.m){if(!M.has(k)) M.set(k,{k,t:D.code.facts[k],p:PARAM[k]||'',n:new Set(),ids:new Set()});const f=M.get(k);f.n.add(i);if(D.code.parts[x.e].kind!=='storey'&&D.code.parts[x.e].kind!=='home') for(const id of x.ids||D.code.parts[x.e].ids) f.ids.add(id)}});return[...M.values()].sort((a,b)=>b.n.size-a.n.size)}
function codePanel(){const n={};D.code.results.forEach(x=>n[x.s]=(n[x.s]||0)+1);
  let h=`<h2>National Building Code of Canada 2020, Part 9</h2><p class="lead">Houses and small buildings. No local changes applied.</p>
  <div class="seg">${Object.entries(STATUS).filter(([s])=>n[s]).map(([s,[c,t]])=>`<button type="button" data-status="${s}" aria-pressed="${status===s}" style="--c:var(--${c})"><b>${n[s]}</b>${t}</button>`).join('')}</div>`;
  const g=new Map();for(const x of D.code.results) if(x.s===status){if(!g.has(x.r)) g.set(x.r,[]);g.get(x.r).push(x)}
  const c=STATUS[status][0];
  if(status==='missing-info'){const F=facts();h+=`<p class="lead" style="margin:10px 0">${many(F.length,'thing')} to fill in the model would decide ${n[status]} checks.</p>`+
    F.map(f=>`<button type="button" class="row" data-fact="${f.k}" aria-pressed="${!!pick&&pick.part==='fact:'+f.k}"><span>${esc(f.t)}<small>${[f.p,f.ids.size?many(f.ids.size,'element'):'Whole building'].filter(Boolean).map(esc).join(', ')}</small></span><span class="num" style="--c:var(--warn)">${many(f.n.size,'check')}</span></button>`).join('')+'<h3>By rule</h3>'}
  for(const[r,list]of[...g].sort((a,b)=>b[1].length-a[1].length)){const R=D.code.rules[r],on=open===r;
    h+=`<button type="button" class="row" data-open="${r}" aria-expanded="${on}"><span>${esc(R.title)}<small>${esc(R.article)}</small></span><span class="num" style="--c:var(--${c})">${list.length}</span></button>`;
    if(on) h+=`<div class="rule"><p>${esc(R.plain)}</p>${list.map(x=>{const p=D.code.parts[x.e];return`<button type="button" class="part" style="--c:var(--${c})" data-part="${esc(x.e)}" aria-pressed="${pick&&pick.part===x.e}">${esc(p.kind==='home'?'Whole building':p.kind==='storey'?'Level '+p.label:p.label+', ID '+x.e.slice(4))}<small>${esc(why(x))}</small></button>`}).join('')}</div>`}
  if(D.code.warnings.length) h+='<h3>To fix in the Revit model first</h3>'+D.code.warnings.map(w=>`<p class="empty">${esc(w)}</p>`).join('');
  return h}
function elementPanel(){const e=E.get(el),r=rowsOf(el),c=(byId.get(el)||[]).slice().sort((a,b)=>RANK.indexOf(a.s)-RANK.indexOf(b.s));
  const t=e?S(e[3]):el3d(el)||'Element',[a,b]=tally(el);
  let h=`<button type="button" class="back" data-back>Back to the list</button><h2>${esc(t)}</h2><p class="lead">${e?[S(e[1]),S(e[2]),S(e[4])].filter(Boolean).map(esc).join(', ')+', ':D.names[el]?esc(D.cats[el])+', ':''}ID ${el}</p>`;
  const B=`<h3>BIM Execution Plan${b?`: ${a} of ${b} values filled`:''}</h3>`+(b?r.slice().sort((x,y)=>x[1]%2-y[1]%2).map(x=>`<div class="row"><span>${esc(P(x))}</span><span class="word" style="--c:var(--${x[1]===1?'mid':'bad'})">${esc(say(x))}</span></div>`).join(''):'<p class="empty">The plan asks nothing of this element.</p>');
  const Z=`<h3>Over time</h3>`+D.milestones.map((m,i)=>{const q=D.sets[m.set][el]||[],f=q.filter(x=>x[1]===1).length;return q.length?`<button type="button" class="row" data-elms="${i}" aria-pressed="${i===ms}"><span>${esc(m.name)}<small>${m.date?day(m.date)+', ':''}LOD ${e?lodOf(m,S(e[1])):''}</small></span><span class="num" style="--c:var(--${100*f/q.length>=m.target?'good':100*f/q.length>=m.target/2?'warn':'bad'})">${f} of ${q.length}</span></button>`:''}).join('');
  const K=`<h3>Building code${c.length?': '+many(c.length,'check'):''}</h3>`+(c.map(x=>`<div class="part" style="--c:var(--${STATUS[x.s][0]})">${esc(D.code.rules[x.r].title)}: ${STATUS[x.s][1].toLowerCase()}<small>${esc(why(x))}</small></div>`).join('')||'<p class="empty">No automated code rule applies to this element.</p>');
  return h+(mode==='code'?K+(b?Z:'')+B:(b?Z:'')+B+K)}
const el3d=i=>{const e=E.get(i);return e?S(e[3]):D.names[i]||''};
function strip(){$('#milestones').innerHTML=D.milestones.map((m,i)=>`<button type="button" data-ms="${i}" aria-pressed="${i===ms}" style="--c:var(--${m.met/m.required*100>=m.target?'good':'ink'})"><span>${esc(m.name)}</span>${m.date?`<span class="d">${day(m.date)} <i class="lod" style="font-style:normal">LOD ${lodOf(m)}</i></span>`:''}<b>${pct(m.met,m.required)}&nbsp;%</b><small>target&nbsp;${m.target}&nbsp;%</small></button>`).join('')}
function draw(){tabs();strip();$('#panel').innerHTML=el!=null?elementPanel():mode==='bep'?bepPanel():codePanel();
  $('#scope').hidden=!pick&&el==null;$('#scopeText').textContent=el!=null?(el3d(el)||'Element')+', ID '+el:pick?pick.name||pick.key||'No level':'';paint()}

document.addEventListener('click',ev=>{const t=ev.target.closest('button');if(!t||t.closest('#vim')) return;const d=t.dataset;let top=true;
  if(d.mode){if(d.mode!==mode){mode=d.mode;pick=null;history.replaceState(null,'','#'+mode)}}
  else if(d.ms!=null){ms=+d.ms;el=null;if(mode!=='bep'){mode='bep';pick=null}if(d.kind){by='category';pick={kind:by,key:d.pick};limit=60}else top=false}
  else if(d.fact){const f=facts().find(f=>f.k===d.fact),same=pick&&pick.part==='fact:'+f.k;el=null;pick=same||!f.ids.size?null:{part:'fact:'+f.k,name:f.t,ids:f.ids};top=false}
  else if(d.elms!=null){ms=+d.elms;top=false}
  else if(d.by){by=d.by;pick=null;limit=60;top=false}
  else if(d.pick!=null){pick={kind:by,key:d.pick};limit=60}
  else if(d.rule!=null){const r=M().rules[+d.rule];pick=pick&&pick.rule===+d.rule?null:{ids:new Set(r.ids),rule:+d.rule,name:r.label};top=false}
  else if(d.status){status=d.status;open=null;pick=null;top=false}
  else if(d.open!=null){open=open===+d.open?null:+d.open;pick=null;top=false}
  else if(d.part!=null){const p=D.code.parts[d.part];pick=pick&&pick.part===d.part||p.kind==='home'?null:{ids:new Set(idsOf(d.part,open)),part:d.part,name:p.label};top=false}
  else if(d.el!=null) el=+d.el;
  else if(d.back!=null){if(el!=null) el=null;else pick=null;top=false}
  else if(d.more!=null){limit+=200;top=false}
  else if(t.id==='clear'){el=null;pick=null}
  else return;
  draw();if(top) $('#panel').scrollTop=0});

/* ---------- 3D */
let V,vim,all,T,C,frameKey='',job=0,quiet=false;
const HEX={good:0x3fae68,warn:0xe3ad1c,bad:0xd9534f,none:0x9aa5b4};
function paint(){
  const count={good:0,warn:0,bad:0,none:0};let shown=[],col=id=>'none';
  if(mode==='bep') col=stateOf;
  else{const scope=status;col=id=>{if(pick&&pick.part) return STATUS[status][0];const l=(byId.get(id)||[]).filter(x=>x.s===scope&&(open==null||x.r===open));return l.length?STATUS[scope][0]:'none'}}
  const on=id=>el!=null?id===el:!inPick(id)?false:mode==='bep'?true:pick?true:col(id)!=='none';
  const base=mode==='bep'?[...E.keys()]:[...byId.keys()];
  for(const id of base) if(on(id)) count[col(id)]++;
  legend(count);if(!all) return;
  const wholeCode=mode==='code'&&!pick&&el==null&&![...byId.keys()].some(on);
  for(const[id,o]of all){const c=col(id),v=wholeCode||(on(id)&&(mode==='bep'?(!pick&&el==null)||E.has(id)||el===id:true));o.visible=v;o.color=c==='none'&&mode==='code'&&el==null?undefined:C(HEX[c]);if(v) shown.push(id)}
  const key=[mode,el,pick&&(pick.key||pick.part||pick.name),mode==='code'?status+open:''].join('|');if(key===frameKey) return;const first=!frameKey;frameKey=key;const j=++job;
  if(first||(!pick&&el==null)) shown=[...all.keys()];
  (async()=>{const box=new T.Box3();let n=0;for(const i of shown.length>800?shown.filter((_,k)=>k%Math.ceil(shown.length/800)===0):shown){const b=await all.get(i).getBoundingBox();if(j!==job) return;if(b){box.union(b);n++}}
    if(n){const s=box.getSize(new T.Vector3()).length();box.expandByScalar(s*(shown.length===all.size?0:shown.length<4?.35:.1));V.core.camera.lerp(first?.01:.7).frame(box,first?new T.Vector3(-1,-1,-.6):undefined)}})().catch(()=>{})}
function legend(n){const t=M().target;let rows;
  if(el!=null){$('#legend').hidden=true;return}$('#legend').hidden=false;
  if(mode==='bep') rows=pick&&pick.kind==='param'?[['good','Filled'],['bad','Missing']]:[['good',`Meets the ${t} % target`],['warn',`${t/2} % to ${t} % filled`],['bad',`Under ${t/2} % filled`]];
  else rows=[[STATUS[status][0],{fail:'Elements in a failed check','missing-info':'Elements that need information',pass:'Elements in a passed check','not-automated':'Elements to check by hand'}[status]]];
  $('#legend').innerHTML=rows.map(([c,x])=>`<div><i class="k" style="--c:#${HEX[c].toString(16)}"></i>${x}<b>${fmt(n[c])}</b></div>`).join('')}
async function start3d(){
  const say=t=>$('#loadText').textContent=t;
  try{
    const r=await fetch('model.vim');if(!r.ok) throw new Error('model file '+r.status);
    const rd=r.body.getReader(),parts=[];let got=0;for(;;){const{done,value}=await rd.read();if(done) break;parts.push(value);got+=value.length;say(`Loading the model, ${(got/1048576).toFixed(1)} MB`);$('#loadBar').value=100*got/D.modelBytes}
    const buffer=await new Blob(parts).arrayBuffer();say('Drawing the model');
    const K=window.VIMReact;T=K.THREE;C=(h)=>new T.Color().setRGB((h>>16)/255,(h>>8&255)/255,(h&255)/255);
    V=await K.React.Webgl.createViewer($('#vim'),{isolation:{showGhost:true,ghostOpacity:.06,autoIsolate:false},ui:{panelBimTree:false,panelBimInfo:false,panelLogo:false,panelPerformance:false,miscProjectInspector:false,miscSettings:false,miscHelp:false,miscMaximise:false,visibilityClearSelection:false,visibilityShowAll:false,visibilityToggle:false,visibilityIsolate:false,visibilityAutoIsolate:false,visibilitySettings:false,cameraAuto:false,cameraFrameSelection:false}},{background:{color:C(parseInt(css('stage').slice(1),16))}});
    vim=await V.load({buffer}).getVim();all=new Map();for(const e of vim.getAllElements()) if(e.hasMesh&&!e.isRoom) all.set(Number(e.elementId),e);
    window.__viewer=V;
    V.core.materials.ghostColor=C(parseInt(css('ghost').slice(1),16));V.core.materials.ghostOpacity=.16;$('#load').hidden=true;
    V.core.selection.onSelectionChanged.sub(()=>{const s=V.core.selection.getAll().filter(x=>x.type==='Element3D');if(s.length!==1) return;const id=Number(s[0].elementId);if(id===el) return;el=id;draw();$('#panel').scrollTop=0});
    draw()}
  catch(x){say('The 3D view could not be loaded: '+(x&&x.message||x));$('#loadBar').remove();console.error(x)}}
fetch('data.json').then(r=>r.json()).then(d=>{D=d;E=new Map(D.elements.map(e=>[e[0],e]));indexCode();
  $('#name').textContent=D.building;$('#sub').textContent=`${D.revit?'Revit '+D.revit+' model':'Model'} of ${new Date(D.exported).toLocaleDateString('en-CA',{day:'numeric',month:'long',year:'numeric'})}, checked against the ${D.plan} and the National Building Code 2020`;
  const now=new Date().toLocaleDateString('en-CA'),nx=D.milestones.findIndex(m=>m.date&&m.date>=now);ms=nx<0?0:nx;draw();start3d()}).catch(x=>{$('#panel').textContent='The results could not be read: '+x.message});
}
