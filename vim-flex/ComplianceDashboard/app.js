// The Compliance page in VIM Flex: opens the plan, runs the check on the open model, and gives the results to view.js,
// the same panel, timeline and floor plan as the web page. This file is what only VIM Flex can do: its layout, its files, its 3D view.
import * as Widgets from "vimflex://shell/components/widgets.js";
import * as DS from "vimflex://shell/components/ds/ds.js";
import * as VQ from "./lib/vf-query.js";
import { check, readRequirementFile } from "./check.js";
import { plain } from "./tables.js";
const VP="vp0",q=sql=>VQ.q(sql,{viewportId:VP});
const layout=Widgets.createLayout(document.body,{reserveTitlebar:true,content:Widgets.SplitLeftRight({sizeSecond:true,min:400,max:640,initial:"440px",resizerId:"r-side",second:{id:"side-pane",adopt:"#sidePane"},
  first:Widgets.SplitTopBottom({sizeSecond:true,min:110,max:360,initial:"286px",resizerId:"r-strip",second:{id:"strip-pane",adopt:"#stripPane"},
    first:Widgets.SplitLeftRight({sizeSecond:true,min:260,initial:"48%",proportional:true,resizerId:"r-plan",first:{id:"stage",viewport:true,viewportId:VP},second:{id:"plan-pane",adopt:"#plan"}})})})});
const $=s=>document.querySelector(s);

/* ---------- 3D: the same colours in VIM Flex's own view */
const at={viewportId:VP},G={viewportId:VP,group:'compliance',priority:10};let D=null,job=0;
const RGBA=(state,el)=>{const n=parseInt(view.color(state).slice(1),16);return[n>>16,n>>8&255,n&255,state==='met'&&!el?70:255]};   // what meets the target is see-through, so what is short shows
async function look(L){const j=++job,by=new Map();for(const[id,c]of L.colors){if(!by.has(c)) by.set(c,[]);by.get(c).push(id)}
  try{
    await VimFlex.scene.colors.set([...by].map(([c,l])=>({color:RGBA(c,!L.whole),elements:l})),G);if(j!==job) return;
    if(L.el!=null) await VimFlex.scene.selection.setElements({viewportId:VP,elements:[L.el],gesture:'replace'});else await VimFlex.scene.selection.clear(at)
    if(j!==job) return;
    // the selection makes the host isolate on its own a moment later, so what is shown is written after it, and once more
    const show=()=>L.whole?VimFlex.scene.visibility.showAll(at):VimFlex.scene.visibility.set({isolated:L.shown},at);
    await show();setTimeout(()=>{if(j===job) show().catch(()=>{})},450);
    if(!L.frame) return;                                                      // a click in 3D or on the plan moves nothing
    if(L.whole) await VimFlex.scene.camera.frame(at);else if(L.shown.length) await VimFlex.scene.camera.frameElements(L.shown,at)
  }catch(x){note('The 3D view could not follow this selection.','warn');console.error(x)}}
const view=window.ComplianceView.mount({look:L=>void look(L),idOf:i=>D&&D.rev[i]?String(D.rev[i]):'',levelsNote:true});
VimFlex.scene.selection.onPick(e=>{if(!D||e.viewportId&&e.viewportId!==VP||e.element==null) return;view.select(e.element)});
VimFlex.scene.selection.onPickMiss(()=>{if(D) view.select(null)});

/* ---------- the plan file and the model */
let F=null,O=null,W=null,planName='',model='',run=0;
const note=(t,tone)=>{$('#note').textContent=t||'';$('#note').className=tone||'';$('#note').hidden=!t};
function idle(){const ready=!!D;$('#side').hidden=!ready;$('#start').hidden=ready||!!busyText;$('#busy').hidden=!busyText;$('#busy').textContent=busyText;
  $('#startText').textContent=!model?'Open a model first.':'Make the plan in the BEP Builder. On its last step, press Requirement file (JSON). Then open that file here.';
  openBtn.setDisabled(!model||!!busyText);openBtn.setLabel&&openBtn.setLabel(F?'Open another plan':'Open the plan');$('#planName').textContent=F?F.plan.name:'No plan open'}
let busyText='';const busy=t=>{busyText=t;idle()};
const openBtn=DS.createButton($('#openHost'),{label:'Open the plan',variant:'primary',onClick:()=>void openPlan()});
async function openPlan(){let path;try{path=await VimFlex.app.pickFile({extension:'json',formatName:'BEP Builder requirement file'})}catch(x){note('The file could not be opened.','bad');console.error(x);return}
  if(path) await usePlan(path)}
async function usePlan(path){let text='';
  try{const t=await q("SELECT content AS c FROM read_text('"+String(path).replace(/\\/g,'/').replace(/'/g,"''")+"')");text=t.rowCount?String(t.column('c').get(0)):''}catch(x){note('The file could not be read.','bad');console.error(x);return}
  let L=null;try{L=JSON.parse(text)}catch(x){}
  if(L&&L.format==='openbep-organized-levels'){const bad=window.OrganizedLevels.problem(L);if(bad||!F){note(bad||'Open the plan first, then the organized levels.','bad');return}O=L;await runCheck();return}
  if(L&&L.format==='openbep-firms'){const bad=window.OpenbepFirms.problem(L);if(bad||!F){note(bad||'Open the plan first, then the firms.','bad');return}W=L;await runCheck();return}
  const r=readRequirementFile(text);if(r.error){note(r.error,'bad');return}
  F=r.F;planName=String(path).split(/[\\/]/).pop();await runCheck()}
// Nothing of an earlier result may stay on screen: not the panel, the plan, or the colours in 3D.
function reset(){const had=!!D;D=null;job++;view.setData(null);window.__compliance=null;
  if(had&&model) void(async()=>{const j=job;try{await VimFlex.scene.colors.clear(G);if(j!==job) return;await VimFlex.scene.selection.clear(at);if(j===job) await VimFlex.scene.visibility.showAll(at)}catch(x){console.error(x)}})()}
async function runCheck(){if(!F||!model) return idle();const j=++run;reset();note('');busy('Reading the model');
  try{
    if(((await VimFlex.vimFiles.list())||[]).length>1) throw plain('This page checks one .vim at a time. Open a single model.');
    const file=model.split(/[\\/]/).pop(),t0=performance.now(),d=await check({F,O,W,q,path:model,fileName:file,say:t=>{if(j===run) busy(t)}});if(j!==run) return;
    D=d;busy('');view.setData(D);window.__compliance={D,ms:Math.round(performance.now()-t0)};
    // the floor plans are cut from the same file while the results are already on screen
    window.FloorPlan.build({read:d.links.read,key:'index',only:O?d.floors.map(f=>f.name):null}).then(p=>{if(j===run) view.setPlans(p)},x=>{console.error(x);if(j===run) view.setPlans({error:true,floors:[]})});
  }catch(x){if(j!==run) return;reset();busy('');note(x&&x.plain?x.message:'This model could not be checked against the plan.','bad');console.error(x)}}
Widgets.createWorkflowShell({viewport:layout.viewport,viewportId:VP,controlBar:true,
  onModelLoaded:(vp,path)=>{if(String(path||'')!==model) O=W=null;model=String(path||'');note('');idle();void runCheck()},
  onModelEmpty:()=>{run++;O=W=null;model='';reset();busyText='';note('');idle()}});
idle();window.__compliancePage={usePlan};
