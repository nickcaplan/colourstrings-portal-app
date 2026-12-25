import { teacherContactsAvailable, teacherContactsHref } from '@cms/core';
import { closeRoleProfilePanel, openRoleProfilePanel } from './roleProfileNavigation';
import '@cms/core/styles.css';
import logo from '@cms/core/logo.jpg';
import {applyTheme, esc, fmtDate, realToday, focusQuiet, headerHtml, installDropdowns, installMenuFocus, installHeaderNavigation, toggleHeaderTheme, applyAdmissionAction, availableAdmissionActions, type AdmissionState, type AdmissionAction, type AdmissionMessage, type AdmissionStage} from '@cms/core';
import './admissions.css';
import './roleProfiles.css';
import guideText from './admissions-guide.md?raw';
import assumptionText from './admissions-assumptions.md?raw';

const profileKeys=['dob','parentFirst','parentLast','email','secondEmail','phone','postcode','experience','weekdays'] as const;
type ProfileKey=typeof profileKeys[number];
type ProfileDetails=Partial<Record<ProfileKey,string>>;
type Applicant = AdmissionState & ProfileDetails & {id:string;household:string;family:string;child:string;ageBand:string;slot:string;received:string;placement:string};
const seed: Applicant[] = [
  {id:'ADM-101',dob:'2024-02-12',parentFirst:'Rowena',parentLast:'Marshlark',email:'rowena.marshlark@example.test',phone:'07700 900101',experience:'no',weekdays:'yes',household:'HH-1',family:'Marshlark',child:'Merrin',ageBand:'2–3 years',slot:'9:00 to 9:40am',received:'2026-12-02',placement:'Kindergarten group 2',stage:'new',events:[]},
  {id:'ADM-102',email:'copperfern.family@example.test',household:'HH-2',family:'Copperfern',child:'Hollin',ageBand:'3–4 years',slot:'10:10 to 10:50am',received:'2026-11-29',placement:'Kindergarten group 3',stage:'waiting',events:['wait']},
  {id:'ADM-103',email:'glassbrook.family@example.test',household:'HH-3',family:'Glassbrook',child:'Tavi',ageBand:'4–5 years',slot:'11:20am to midday',received:'2026-11-26',placement:'Kindergarten group 4',stage:'trial-invited',events:['trial']},
  {id:'ADM-104',email:'brackenmere.family@example.test',household:'HH-4',family:'Brackenmere',child:'Iona',ageBand:'2–3 years',slot:'9:00 to 9:40am',received:'2026-11-21',placement:'Kindergarten group 2',stage:'offered',events:['offer']},
  {id:'ADM-105',email:'mossflight.family@example.test',household:'HH-5',family:'Mossflight',child:'Finlo',ageBand:'1–2 years',slot:'8:15 to 8:55am',received:'2026-11-18',placement:'Kindergarten group 1',stage:'terms-received',events:['offer','receive-terms']},
  {id:'ADM-106',email:'marshlark.family@example.test',household:'HH-1',family:'Marshlark',child:'Lumi',ageBand:'4–5 years',slot:'11:20am to midday',received:'2026-12-02',placement:'Kindergarten group 4',stage:'waiting',events:['wait']},
];
type DetailEdit = Pick<Applicant,'child'|'family'|'ageBand'|'placement'> & ProfileDetails;
const maxLength: Record<ProfileKey,number>={dob:10,parentFirst:60,parentLast:60,email:120,secondEmail:120,phone:30,postcode:12,experience:3,weekdays:3};
function validDate(s:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const day=new Date(s+'T00:00:00Z');
  return !isNaN(day.getTime())&&day.toISOString().slice(0,10)===s&&s<new Date().toISOString().slice(0,10);
}
const proposedStart='2027-01-23';
const proposedStartLabel='Saturday 23 January 2027';
function addMonths(date:string,months:number){
  const [year,month,day]=date.split('-').map(Number);
  const target=new Date(Date.UTC(year,month-1+months,1));
  const lastDay=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
  target.setUTCDate(Math.min(day,lastDay));return target.toISOString().slice(0,10);
}
function refreshPlacementCheck(form:HTMLFormElement){
  const raw=new FormData(form).get('dob');
  const match=typeof raw==='string'?/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw.trim()):null;
  const dob=match?`${match[3]}-${match[2]}-${match[1]}`:'';
  const result=form.querySelector<HTMLElement>('#ad-placement-result');if(!result)return;
  if(!validDate(dob)){result.textContent='Enter a valid date of birth to try the check.';return;}
  const second=addMonths(dob,24),year=Number(proposedStart.slice(0,4))-(proposedStart.slice(5)<'09-01'?1:0);
  const matches=addMonths(dob,13)<=proposedStart&&second>=`${year}-09-01`&&second<=`${year+1}-08-31`;
  result.textContent=matches?'Fits the assumed youngest-group criteria. Choose the group and class manually.':'Does not fit these assumed youngest-group criteria. This does not affect eligibility or placement.';
}
const profileError=(d:ProfileDetails)=>{
  if(profileKeys.some(k=>d[k]!==undefined&&(typeof d[k]!=='string'||d[k]!.length>maxLength[k])))return 'Check the details and try again.';
  if(d.dob&&!validDate(d.dob))return 'Enter a valid date of birth in the past.';
  if([d.email,d.secondEmail].some(v=>v&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)))return 'Enter a valid email address.';
  if(d.phone&&(!/^\+?[()0-9 .-]{7,30}$/.test(d.phone)||d.phone.replace(/\D/g,'').length<7))return 'Enter a phone number using digits, spaces or a country code.';
  if([d.experience,d.weekdays].some(v=>v&&v!=='yes'&&v!=='no'))return 'Choose Yes, No or Not recorded.';
  return '';
};
function cleanEdit(d:DetailEdit):DetailEdit {
  return {child:d.child,family:d.family,ageBand:d.ageBand,placement:d.placement,...Object.fromEntries(profileKeys.filter(k=>d[k]!==undefined).map(k=>[k,d[k]]))};
}
const storeKey='colourstrings-admissions-example-details-v1';
const ageBands=[...new Set(seed.map(a=>a.ageBand))].sort();
const placements=[...new Set(seed.map(a=>a.placement))].sort();
const slotFor=(placement:string)=>seed.find(a=>a.placement===placement)?.slot??'';
function validDetails(value:unknown): value is DetailEdit {
  if(!value||typeof value!=='object')return false;
  const d=value as Partial<DetailEdit>;
  return typeof d.child==='string'&&d.child.trim().length>0&&d.child.length<=40&&
    typeof d.family==='string'&&d.family.trim().length>0&&d.family.length<=40&&
    typeof d.ageBand==='string'&&ageBands.includes(d.ageBand)&&
    typeof d.placement==='string'&&placements.includes(d.placement)&&!profileError(d);
}
const siblingPair=(a:string,b:string)=>[a,b].sort().join(':');
const knownPairs=new Set(seed.flatMap((a,i)=>seed.slice(i+1).map(b=>siblingPair(a.id,b.id))));
const seededPairs=seed.flatMap((a,i)=>seed.slice(i+1).filter(b=>a.household===b.household).map(b=>siblingPair(a.id,b.id)));
function loadTab(): {edits:Record<string,DetailEdit>;links:Set<string>} {
  try {
    const raw:unknown=JSON.parse(sessionStorage.getItem(storeKey)??'{}');
    const data=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
    // Read earlier tabs that held a flat record of edits. An empty links list is intentional.
    const storedEdits=data.edits&&typeof data.edits==='object'?data.edits:data;
    const edits=Object.fromEntries(Object.entries(storedEdits).filter(([id,value])=>seed.some(app=>app.id===id)&&validDetails(value)).map(([id,value])=>[id,cleanEdit(value as DetailEdit)]));
    const links=new Set(Array.isArray(data.siblingLinks)?data.siblingLinks.filter((p):p is string=>typeof p==='string'&&knownPairs.has(p)):seededPairs);
    return {edits,links};
  } catch { return {edits:{},links:new Set(seededPairs)}; }
}
const savedTab=loadTab();
const savedEdits=savedTab.edits;
let siblingLinks=savedTab.links;
const stageName: Record<AdmissionStage,string> = {new:'New enquiry',waiting:'Waiting list','trial-invited':'Trial invited','trial-attended':'Trial attended',offered:'Offer made','terms-received':'Terms received','finance-handoff':'Finance handoff',ready:'Ready to enrol',enrolled:'Enrolled',closed:'Closed',withdrawn:'Withdrawn'};
const actionName: Record<AdmissionAction,string> = {trial:'Trial invitation',offer:'Offer of a place',terms:'Terms and conditions',wait:'Move to waiting list',attended:'Record trial attended','did-not-attend':'Record trial missed','receive-terms':'Record signed terms',handoff:'Record Finance handoff',ready:'Record Finance clearance',enrol:'Record enrolment',close:'Close application',withdraw:'Withdraw application'};
const historyName: Record<AdmissionAction,string> = {trial:'Trial invitation',offer:'Offer of a place',terms:'Terms and conditions',wait:'Moved to waiting list',attended:'Trial attended','did-not-attend':'Trial missed, returned to waiting list','receive-terms':'Signed terms received',handoff:'Handed to Finance',ready:'Finance clearance recorded',enrol:'Enrolled',close:'Application closed',withdraw:'Application withdrawn'};
const labels = [['all','All stages'],['new','New enquiries'],['waiting','Waiting list'],['trial','Trials'],['offer','Offers & terms'],['handoff','Handoff'],['closed','Closed']] as const;
type Lane=typeof labels[number][0];
const lane: Record<AdmissionStage,Lane>={new:'new',waiting:'waiting','trial-invited':'trial','trial-attended':'trial',offered:'offer','terms-received':'offer','finance-handoff':'handoff',ready:'handoff',enrolled:'closed',closed:'closed',withdrawn:'closed'};
const messages = new Set<AdmissionAction>(['trial','offer','terms']);
const actionLabel=(action:AdmissionAction)=>action==='offer'?'Send offer email':action==='terms'?'Send terms email':action==='trial'?'Send trial invitation email':actionName[action];
const confirmLabel=(action:AdmissionAction)=>messages.has(action)?'Send email':action==='wait'||action==='did-not-attend'?'Move to waiting list':action==='close'?'Close application':action==='withdraw'?'Withdraw application':action==='handoff'?'Confirm Finance handoff':action==='enrol'?'Confirm enrolment':'Confirm';
const laneName=(key:Lane)=>labels.find(([value])=>value===key)?.[1]??'';
const destination=(a:Applicant,action:AdmissionAction)=>lane[applyAdmissionAction(a,action).stage];
const staffExamples={rowan:'Rowan Valefern',indra:'Indra Amberwick'} as const;
type ExampleActor=keyof typeof staffExamples;
const knownActor=(value:unknown):value is ExampleActor=>typeof value==='string'&&Object.hasOwn(staffExamples,value);
let activeActor:ExampleActor='rowan';
type AuditEntry={at:string;actor?:ExampleActor;action:AdmissionAction;recipient?:string;subject?:string;body?:string[];reason?:string};
const needsReason=(action:AdmissionAction)=>action==='withdraw'||action==='close';
const auditKey='colourstrings-admissions-tab-activity-v1';
const auditDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'});
function loadActivity(){
  const result=new Map<string,{state:AdmissionState;entries:AuditEntry[]}>();
  try {
    const saved=JSON.parse(sessionStorage.getItem(auditKey)??'{}');
    if(knownActor(saved?._actor))activeActor=saved._actor;
    for(const app of seed){
      let state:AdmissionState={stage:app.stage,events:app.events};const entries:AuditEntry[]=[];
      if(!Array.isArray(saved?.[app.id]))continue;
      for(const item of saved[app.id]){
        if(!item||typeof item.at!=='string'||!Number.isFinite(Date.parse(item.at))||!availableAdmissionActions(state).includes(item.action))break;
        const entry:AuditEntry={at:item.at,actor:knownActor(item.actor)?item.actor:undefined,action:item.action};
        if(messages.has(item.action)){
          if(typeof item.recipient!=='string'||typeof item.subject!=='string'||!Array.isArray(item.body)||!item.body.every((line:unknown)=>typeof line==='string'))break;
          entry.recipient=item.recipient;entry.subject=item.subject;entry.body=item.body;
        }
        if(needsReason(item.action)){if(typeof item.reason!=='string'||!item.reason.trim()||item.reason.length>300)break;entry.reason=item.reason;}
        state=applyAdmissionAction(state,entry.action);entries.push(entry);
      }
      result.set(app.id,{state,entries});
    }
  }catch{/* The board can still open without stored tab activity. */}
  return result;
}
const activity=loadActivity();
const dateText=(stamp:string)=>auditDate.format(new Date(stamp));
const receivedBoardDesktop=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const receivedDesktop=(iso:string)=>receivedBoardDesktop.format(new Date(`${iso}T12:00:00Z`));
const receivedFull=(iso:string)=>fmtDate(iso,{year:true});
const receivedShort=(iso:string,currentYear:string)=>fmtDate(iso,{month:'short',year:iso.slice(0,4)!==currentYear});
const personName=(app:Applicant,kind:'student'|'parent')=>kind==='student'?[app.child,app.family].filter(Boolean).join(' '):[app.parentFirst,app.parentLast].filter(Boolean).join(' ');
const personLink=(app:Applicant,kind:'student'|'parent',text=personName(app,kind))=>`<a class="ad-person-profile-link" href="#ad-person-profile" data-ad-person-profile="${kind}" data-app-id="${esc(app.id)}" draggable="false">${esc(text)}</a>`;
function linkedAdmissionText(text:string,app:Applicant){
  const candidates=[{name:personName(app,'student'),kind:'student' as const},{name:app.child,kind:'student' as const},{name:personName(app,'parent'),kind:'parent' as const}].filter(item=>item.name).sort((a,b)=>b.name.length-a.name.length);
  let rest=text,output='';
  while(rest){
    let best:{index:number;name:string;kind:'student'|'parent'}|undefined;
    for(const item of candidates){const index=rest.indexOf(item.name);if(index>=0&&(!best||index<best.index||index===best.index&&item.name.length>best.name.length))best={index,name:item.name,kind:item.kind};}
    if(!best){output+=esc(rest);break;}
    output+=esc(rest.slice(0,best.index))+personLink(app,best.kind,best.name);rest=rest.slice(best.index+best.name.length);
  }
  return output;
}
function admissionsProfileMarkup(app:Applicant,kind:'student'|'parent'){
  const student=personName(app,'student'), parent=personName(app,'parent');
  const dob=app.dob?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(app.dob+'T12:00:00Z')):'';
  const facts:[string,string][]=[];
  if(kind==='student'){
    facts.push(['Application',esc(app.id)],['Stage',esc(stageName[app.stage])],['Age group',esc(app.ageBand)],['Class group',esc(app.placement)],['Received',esc(receivedFull(app.received))]);
    if(dob)facts.push(['Date of birth',esc(dob)]);
    if(parent)facts.push(['Parent or carer',personLink(app,'parent',parent)]);
    if(app.email)facts.push(['Application email',esc(app.email)]);
  }else{
    facts.push(['Child',personLink(app,'student',student)],['Application',esc(app.id)],['Stage',esc(stageName[app.stage])]);
    if(app.email)facts.push(['Email',esc(app.email)]);
    if(app.secondEmail)facts.push(['Second email',esc(app.secondEmail)]);
    if(app.phone)facts.push(['Phone',esc(app.phone)]);
    if(app.postcode)facts.push(['Postcode',esc(app.postcode)]);
  }
  const title=kind==='student'?student:parent, noun=kind==='student'?'Student':'Parent or carer';
  return `<div class="role-profile-content"><header class="role-profile-heading"><div><p class="role-profile-kicker">Admissions ${esc(noun.toLowerCase())} profile</p><h2 id="ad-profile-title" tabindex="-1">${esc(title)}</h2></div><button type="button" class="notebtn sec" data-role-profile-back>Back</button></header><p>Application context visible to Admissions.</p><dl class="role-profile-facts">${facts.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join('')}</dl></div>`;
}
function openAdmissionsProfile(trigger:HTMLAnchorElement,app:Applicant,kind:'student'|'parent'){
  const panel=root.querySelector<HTMLDialogElement>('#ad-person-profile');
  if(!panel)return;
  panel.innerHTML=admissionsProfileMarkup(app,kind);
  if(panel.open){focusQuiet(panel.querySelector<HTMLElement>('#ad-profile-title'));return;}
  openRoleProfilePanel(panel,trigger,panel.querySelector<HTMLElement>('[data-role-profile-back]'));
}
const stagingNotice='<p class="ad-staging-note"><strong>Staging:</strong> No emails are sent. Staff accounts and school records are not connected.</p>';

const root=document.querySelector<HTMLElement>('#app')!;
const countAnnouncement=document.createElement('div');
countAnnouncement.className='sr-only';countAnnouncement.setAttribute('role','status');
root.after(countAnnouncement);
const base='/explore/admissions/';
const guidePage=location.pathname===`${base}guide/`;
let menuOpen=false, menuView:'main'|'switch'|'profile'='main';
function topHtml(){
  return headerHtml({logo,homeHref:"/explore/",destinations:[{label:"Admissions",href:base},...(teacherContactsAvailable() ? [{label:"Teachers",href:teacherContactsHref("admissions")}] : [])],session:{name:'Admissions',role:'admissions',userId:'',email:''},open:menuOpen,view:menuView,
    demo:false,guest:true,admissionsExample:true,guide:{href:`${base}guide/`,label:'User guide',sameTab:true}});
}
const top=()=>`<div id="ad-top">${topHtml()}</div>`;
function updateTop(){
  const header=root.querySelector<HTMLElement>('#ad-top');
  if(header)header.innerHTML=topHtml();
}
function closeMenu(){ menuOpen=false;menuView='main';updateTop();focusQuiet(root.querySelector<HTMLElement>('.hd-avatar')); }

let roster=structuredClone(seed).map(app=>{const edit=savedEdits[app.id];return {...app,...(edit?{...edit,slot:slotFor(edit.placement)}:{}),...activity.get(app.id)?.state};}), filter:Lane='all', status='', confirm:AdmissionAction|undefined, editing=false;
let moveId:string|undefined, dropLane:Lane|undefined, draggingId:string|undefined, dragHover:HTMLElement|undefined;
const clearReview=()=>{confirm=undefined;moveId=undefined;dropLane=undefined;};
const selected=()=>roster.find(a=>a.id===new URL(location.href).searchParams.get('application'));
// Unsaved input stays in memory, not in storage. Same-document Back cannot fire beforeunload.
const drafts=new Map<string,{data:FormData;linkChanges:Map<string,boolean>}>();
let activeEdit:{id:string;baseline:string;links:Set<FormDataEntryValue>}|undefined;
let guarding=false;
const draftGuard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
function updateDraftGuard(){
  const needed=drafts.size>0;if(needed===guarding)return;
  guarding=needed;
  if(needed)window.addEventListener('beforeunload',draftGuard);
  else window.removeEventListener('beforeunload',draftGuard);
}
const snapshot=(data:FormData)=>{const values:[string,FormDataEntryValue][]=[];data.forEach((value,key)=>values.push([key,value]));return JSON.stringify(values);};
function captureDraft(){
  const form=root.querySelector<HTMLFormElement>('#ad-edit');if(!activeEdit||!form)return;
  const data=new FormData(form);
  if(snapshot(data)===activeEdit.baseline)drafts.delete(activeEdit.id);
  else {
    const chosen=new Set(data.getAll('sibling')),linkChanges=new Map<string,boolean>();
    for(const other of roster)if(chosen.has(other.id)!==activeEdit.links.has(other.id))linkChanges.set(other.id,chosen.has(other.id));
    drafts.set(activeEdit.id,{data,linkChanges});
  }
  updateDraftGuard();
}
function startEdit(id:string){
  const form=root.querySelector<HTMLFormElement>('#ad-edit');if(!form)return;
  const initial=new FormData(form);activeEdit={id,baseline:snapshot(initial),links:new Set(initial.getAll('sibling'))};
  const draft=drafts.get(id);if(!draft){refreshPlacementCheck(form);return;}
  for(const control of Array.from(form.elements)){
    if(!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)||!control.name)continue;
    if(control instanceof HTMLInputElement&&control.type==='checkbox'){
      if(draft.linkChanges.has(control.value))control.checked=draft.linkChanges.get(control.value)!;
    }else if(draft.data.has(control.name))control.value=String(draft.data.get(control.name));
  }
  refreshPlacementCheck(form);
}
function clearDraft(id:string){drafts.delete(id);activeEdit=undefined;updateDraftGuard();}

const go=(app?:Applicant)=>{ captureDraft(); activeEdit=undefined; const url=app?`${base}?application=${app.id}`:base; if (location.pathname+location.search!==url) history.pushState(null,'',url); status='';clearReview();editing=false; render(); focusQuiet(root.querySelector<HTMLElement>('#ad-heading')); window.scrollTo(0,0); };
const content=(kind:AdmissionMessage, app:Applicant)=> {
  const greet=`Hello ${app.family} family,`;
  switch(kind){
    case 'trial': return [greet,`We would like to invite ${app.child} to a free kindergarten trial at our Kingston centre.`,`${app.placement}, Saturday 16 January 2027, ${app.slot}.`,'Please reply to confirm if you can attend.'];
    case 'offer': return [greet,`We would like to offer ${app.child} a place in ${app.placement.toLowerCase()} at Kingston. The place starts on Saturday 23 January 2027, ${app.slot}. Please read and sign the terms to accept.`, 'An approved terms link would appear here.', 'Once we have the signed terms, Finance can follow up about the acceptance deposit and tuition invoice.'];
    case 'terms': return [greet,`Please review and sign the school terms for ${app.child} ${app.family}’s place at Kingston.`,'An approved terms link would appear here.'];
  }
};
const seededTimes:Record<string,string[]>={
  'ADM-102':['2026-11-30T10:20:00.000Z'],
  'ADM-103':['2026-11-30T10:40:00.000Z'],
  'ADM-104':['2026-11-24T11:45:00.000Z'],
  'ADM-105':['2026-11-20T15:45:00.000Z','2026-11-25T10:30:00.000Z'],
  'ADM-106':['2026-12-02T14:15:00.000Z'],
};
function baselineAudit(id:string):AuditEntry[]{
  const original=seed.find(entry=>entry.id===id);
  return original?.events.map((action,index)=>({at:seededTimes[id][index],actor:index%2===0?'indra':'rowan',action,...(messages.has(action)?{recipient:original.email,subject:actionName[action],body:content(action as AdmissionMessage,original)}:{})}))??[];
}
function render(){
  countAnnouncement.textContent='';
  const guideBlocks=(text:string)=>text.trim().split(/\n\n+/).map(block=>block.startsWith('## ')?`<h2>${esc(block.slice(3))}</h2>`:block.startsWith('# ')?`<h1>${esc(block.slice(2))}</h1>`:`<p>${esc(block)}</p>`).join('');
  if(guidePage){
    const guide=guideBlocks(guideText+'\n\n'+assumptionText);
    root.innerHTML=top()+`<main class="wrap"><div class="content"><article class="ad-shell ad-guide">${guide}<a href="${base}" class="notebtn sec">Back to Admissions</a></article></div></main>`;
    return;
  }
  const app=selected(), visible=roster.filter(a=>filter==='all'||lane[a.stage]===filter);
  const siblings=app?roster.filter(a=>a.id!==app.id&&siblingLinks.has(siblingPair(app.id,a.id))):[];
  const currentYear=realToday().slice(0,4);
  const identity=(a:Applicant)=>JSON.stringify([lane[a.stage],`${a.child} ${a.family}`.normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('en-GB'),a.ageBand]);
  const identityCounts=new Map<string,number>();
  for(const a of visible){const key=identity(a);identityCounts.set(key,(identityCounts.get(key)??0)+1);}
  const card=(a:Applicant)=>{
    const showReference=(identityCounts.get(identity(a))??0)>1;
    const name=personName(a,'student');
    return `<li class="card ad-card" data-card="${a.id}"${filter==='all'&&availableAdmissionActions(a).length?' draggable="true"':''}><div class="ad-card-summary"><span class="ad-stage"${a.stage==='new'||a.stage==='waiting'||a.stage==='closed'?' data-repeats-lane':''}>${stageName[a.stage]}</span><h3>${personLink(a,'student',name)} <a class="ad-card-link ad-card-application-link" href="${base}?application=${a.id}" data-open="${a.id}" draggable="false" aria-label="Open application for ${esc(name)}${showReference?`, ${esc(a.id)}`:''}">Open application</a></h3><div class="ad-card-meta"><p>${esc(a.ageBand)}<span class="ad-card-ref"${showReference?' data-ad-disambiguate':''}> · ${esc(a.id)}</span></p><p class="ad-card-received"><time datetime="${esc(a.received)}"><span class="ad-received-desktop" aria-hidden="true">Received ${esc(receivedDesktop(a.received))}</span><span class="ad-received-phone" aria-hidden="true">${esc(receivedShort(a.received,currentYear))}</span><span class="sr-only">Received ${esc(receivedFull(a.received))}</span></time></p></div></div>${availableAdmissionActions(a).length?`<button class="notebtn sec ad-move" type="button" data-move="${a.id}" aria-haspopup="dialog" aria-label="Move ${esc(a.child)}${showReference?`, ${esc(a.id)}`:''}">Move</button>`:''}</li>`;
  };
  const count=`${visible.length} ${visible.length===1?'application':'applications'}`;
  const filterButtons=labels.map(([key,text])=>`<button type="button" class="notebtn sec" data-filter="${key}" aria-pressed="${key===filter}">${text}</button>`).join('');
  const selectedStage=labels.find(([key])=>key===filter)?.[1];
  const queue=`<div class="ad-filterbar"><section class="ad-filter" aria-labelledby="ad-filter-heading"><h2 id="ad-filter-heading">Filter by stage</h2><div role="group" aria-labelledby="ad-filter-heading" class="ad-tabs">${filterButtons}</div></section><details class="ad-stage-picker"><summary class="notebtn sec"><span>Stage: ${selectedStage}</span><span class="ad-chevron" aria-hidden="true"></span></summary><div role="group" aria-label="Filter by stage" class="ad-stage-options">${filterButtons}</div></details><p class="ad-count">${count}</p></div><div class="ad-board" aria-label="Admissions board">${labels.filter(([key])=>key!=='all'&&(filter==='all'||filter===key)).map(([key,text])=>{const cards=visible.filter(a=>lane[a.stage]===key);return `<section class="ad-lane" data-lane="${key}"${dropLane===key?' data-drop-pending':''} aria-labelledby="ad-${key}"><h2 id="ad-${key}" tabindex="-1">${text} <span>${cards.length}</span></h2>${cards.length?`<ul class="ad-grid">${cards.map(card).join('')}</ul>`:''}</section>`}).join('')}</div>`;
  const opts=(values:readonly string[],current:string)=>values.map(value=>`<option${value===current?' selected':''}>${esc(value)}</option>`).join('');
  const field=(label:string,name:ProfileKey,type='text',inputmode='')=>`<label>${label}<input class="field" name="${name}" type="${type}"${inputmode?` inputmode="${inputmode}"`:''} value="${esc(app?.[name]??'')}" maxlength="${maxLength[name]}" autocomplete="off"></label>`;
  const yesNo=(label:string,name:'experience'|'weekdays')=>`<label>${label}<select class="field" data-wrapping-select name="${name}">${[['','Not recorded'],['yes','Yes'],['no','No']].map(([v,t])=>`<option value="${v}"${(app?.[name]??'')===v?' selected':''}>${t}</option>`).join('')}</select></label>`;
  const group=(name:string,body:string)=>`<fieldset class="ad-edit-section"><legend>${name}</legend><div class="ad-edit-fields">${body}</div></fieldset>`;
  const editor=app&&editing?`<form id="ad-edit" autocomplete="off" aria-labelledby="ad-editor-heading"><div class="ad-editor-head"><h2 id="ad-editor-heading">Edit applicant details</h2><button type="button" class="ad-minor" data-toggle-panel="ad-link-panel" aria-controls="ad-link-panel" aria-expanded="false">Edit sibling links</button></div><div class="ad-editor-content">
    <div class="ad-sibling-editor" id="ad-link-panel" hidden><fieldset class="ad-edit-section"><legend>Sibling applications</legend><p>Select existing applications to link. Their stages stay separate.</p><div class="ad-sibling-choices">${roster.filter(a=>a.id!==app.id).map(a=>`<div class="ad-sibling-choice"><label><input type="checkbox" name="sibling" value="${esc(a.id)}"${siblingLinks.has(siblingPair(app.id,a.id))?' checked':''}><span>${esc(a.child)} ${esc(a.family)} <small>${esc(a.id)}</small></span></label>${personLink(a,'student',`View ${personName(a,'student')} profile`)}</div>`).join('')}</div></fieldset></div>
    ${group('Child',`<label>First name<input class="field" name="child" value="${esc(app.child)}" maxlength="40" required></label><label>Family name<input class="field" name="family" value="${esc(app.family)}" maxlength="40" required></label><label>Date of birth (DD/MM/YYYY)<input class="field" name="dob" value="${esc((app.dob??'').split('-').reverse().join('/'))}" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY"></label>`)}
    ${group('Parent or carer',`${field('Contact first name','parentFirst')}${field('Contact family name','parentLast')}${field('Phone','phone','tel')}${field('Email','email','email')}${field('Second email (optional)','secondEmail','email')}${field('Postcode','postcode')}`)}
    <div class="ad-editor-placement"><button type="button" class="ad-minor ad-placement-toggle" data-toggle-panel="ad-check-panel" aria-controls="ad-check-panel" aria-expanded="false">Youngest-group check</button>
    ${group('Placement',`<label>Age group<select class="field" data-wrapping-select name="ageBand">${opts(ageBands,app.ageBand)}</select></label><label>Class group<select class="field" data-wrapping-select name="placement">${opts(placements,app.placement)}</select></label>${yesNo('Previous music experience','experience')}${yesNo('Available on weekdays','weekdays')}`)}
    <div class="ad-placement-check" id="ad-check-panel" hidden><p>Assumed rule for the ${proposedStartLabel} intake: at least 13 months at the start and turning two between 1 September 2026 and 31 August 2027.</p><p id="ad-placement-result" role="status"></p></div></div>
    <p id="ad-edit-error" role="alert" hidden></p></div><div class="ad-editor-footer"><div class="ad-actions"><button class="notebtn sec" type="button" data-edit-cancel>Cancel edit</button><button class="bigbtn" type="submit">Save ${esc(app.child)}’s details</button></div></div></form>`:'';
  const applicantDetails=app&&!editing?()=>{
    const dob=app.dob?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(app.dob+'T12:00:00Z')):'';
    const parent=personName(app,'parent');
    const entries:[string,string,string?][]=[['Date of birth',dob],['Parent or carer',parent,parent?'parent':undefined],['Email',app.email??''],['Phone',app.phone??''],['Second email',app.secondEmail??''],['Postcode',app.postcode??''],['Previous music experience',app.experience?(app.experience==='yes'?'Yes':'No'):''],['Available on weekdays',app.weekdays?(app.weekdays==='yes'?'Yes':'No'):'']];
    return entries.some(([,value])=>value)?`<details class="ad-profile-details"><summary class="notebtn sec">Applicant details</summary><dl>${entries.filter(([,value])=>value).map(([label,value,kind])=>`<div><dt>${esc(label)}</dt><dd>${kind==='parent'?personLink(app,'parent',value):esc(value)}</dd></div>`).join('')}</dl></details>`:'';
  }:()=>'';
  const family=app?[app,...siblings].sort((a,b)=>a.id.localeCompare(b.id)):[];
  const siblingDrafts=family.filter(a=>a.id!==app?.id&&drafts.has(a.id));
  const picker=app&&editing&&siblings.length?`<section class="ad-family" aria-label="Family applications"><h2>Family applications</h2><div class="ad-family-rows">${family.map(person=>{
    const current=person.id===app.id, draft=!current&&drafts.has(person.id), name=personName(person,'student');
    return `<div class="ad-family-row"><button type="button" class="ad-family-item" data-family="${esc(person.id)}"${current?' aria-current="true"':''}><span><strong>${esc(name)}</strong><small>${draft?'':`<span class="ad-family-id">${esc(person.id)} · </span>`}${current?'Editing':stageName[person.stage]}</small></span><span class="ad-family-trailing">${draft?'<span class="ad-draft">Draft</span>':`<span class="ad-family-icon" aria-hidden="true">${current?'✓':'✎'}</span>`}</span></button>${personLink(person,'student',`View ${name} profile`)}</div>`;
  }).join('')}</div><p>${siblingDrafts.length===1?`${esc(siblingDrafts[0].child)}’s draft is ready to resume. Select ${esc(siblingDrafts[0].child)} to resume.`:siblingDrafts.length?'Select a sibling to resume.':'Select a sibling to edit their details.'}</p></section>`:'';
  const audit=app?`<details class="card ad-card ad-audit"><summary id="ad-audit-title">Audit log</summary><ol>${[...baselineAudit(app.id),...(activity.get(app.id)?.entries??[])].reverse().map(entry=>`<li><time datetime="${esc(entry.at)}">${esc(dateText(entry.at))}</time><span class="ad-audit-actor">${entry.actor?esc(staffExamples[entry.actor]):'Actor not recorded'}</span>${entry.body?`<details><summary>${esc(entry.subject??'Email')} <span>Not sent</span></summary><div class="ad-audit-email"><p><strong>To:</strong> ${esc(entry.recipient??'')}</p>${entry.body.map(line=>`<p>${linkedAdmissionText(line,app)}</p>`).join('')}</div></details>`:`<strong>${esc(historyName[entry.action])}</strong>${entry.reason?`<p class="ad-audit-reason"><strong>Reason:</strong> ${esc(entry.reason)}</p>`:''}`}</li>`).join('')}<li><span class="ad-audit-date">${esc(receivedFull(app.received))}</span><strong>Application received</strong><span class="ad-audit-actor">Actor not recorded</span></li></ol></details>`:'';
  const workflow=app?`<aside class="${editing?'ad-workflow':'card ad-card'}" aria-label="Application workflow">${editing?`<h2>Application workflow</h2><dl><div><dt>Received</dt><dd>${esc(receivedFull(app.received))}</dd></div><div><dt>Centre</dt><dd>Kingston</dd></div></dl>`:''}<h${editing?'3':'2'}>Next actions</h${editing?'3':'2'}>${editing?'<p>Save or cancel this edit to use next actions.</p>':`${availableAdmissionActions(app).length?`<div class="ad-actions">${availableAdmissionActions(app).map(a=>`<button type="button" class="notebtn sec" data-action="${a}">${actionLabel(a)}</button>`).join('')}</div>`:'<p>No further actions.</p>'}`}</aside>`:'';
  const details=app?(editing?`${picker}<div class="ad-edit-layout">${editor}${workflow}</div>`:`<a class="notebtn sec ad-back" href="${base}" data-back><span aria-hidden="true">←</span> Back to applications</a><div class="ad-detail"><section class="card ad-card"><span class="ad-stage">${stageName[app.stage]}</span><h2>Application ${app.id}</h2><p>Received ${esc(receivedFull(app.received))}</p><p>${app.ageBand} · ${esc(app.placement)} · Kingston</p>${siblings.length?`<h3>Siblings</h3><div class="ad-linked-family">${siblings.map(s=>`<div><span>${personLink(s,'student')}</span> <a href="${base}?application=${s.id}" data-open="${s.id}">Open application</a> <span class="ad-stage">${stageName[s.stage]}</span>${drafts.has(s.id)?'<span class="ad-draft">Draft</span>':''}</div>`).join('')}</div>`:''}${applicantDetails()}<button type="button" class="notebtn sec" data-edit-open>${drafts.has(app.id)?'Resume editing':'Edit details'}</button></section><div class="ad-profile-side">${workflow}${audit}</div></div>`):'';
  const reviewApp=moveId?roster.find(a=>a.id===moveId):app;
  const reviewingEmail=!!confirm&&messages.has(confirm);
  const dialogFooter=(buttons:string,withActor:boolean)=>`<footer class="ad-message-footer">${withActor?`<fieldset class="ad-actor-group"><legend>Acting as</legend><div class="ad-actor-options">${Object.entries(staffExamples).map(([key,name])=>`<label class="ad-actor-choice"><input type="radio" name="ad-actor" value="${key}"${activeActor===key?' checked':''}><span>${name}</span></label>`).join('')}</div></fieldset>`:''}${reviewingEmail?stagingNotice:''}<p id="ad-review-error" role="alert" hidden></p><div class="ad-message-buttons">${buttons}</div></footer>`;
  const cancelButton='<button class="notebtn sec" type="button" data-cancel>Cancel</button>';
  let preview='';
  if(reviewApp&&(moveId||confirm)){
    const action=confirm;
    const current=stageName[reviewApp.stage];
    const next=action?stageName[applyAdmissionAction(reviewApp,action).stage]:current;
    const transition=current===next?'':`<p class="ad-transition"><strong>${esc(current)}</strong> <span aria-hidden="true">→</span><span class="sr-only"> to </span> <strong>${esc(next)}</strong></p>`;
    const email=!!action&&messages.has(action);
    const title=action?(email?'Review email':actionName[action]):'Move application';
    const choices=availableAdmissionActions(reviewApp).filter(a=>!dropLane||destination(reviewApp,a)===dropLane);
    const body=!action?`<div class="ad-move-body ad-move-options"><p class="ad-move-current">${personLink(reviewApp,'student')} · ${esc(current)}</p><div class="ad-move-list">${choices.map(a=>`<button class="notebtn sec" type="button" data-action="${a}"><strong>${esc(actionLabel(a))}</strong><span>${destination(reviewApp,a)===lane[reviewApp.stage]?esc(stageName[applyAdmissionAction(reviewApp,a).stage]):esc(laneName(destination(reviewApp,a)))}</span></button>`).join('')}</div></div>`:email?`<div class="ad-message-scroll"><dl class="ad-message-meta"><div><dt>To:</dt><dd>${esc(reviewApp.email||'No email address on file')}</dd></div><div><dt>Subject:</dt><dd><strong>${actionName[action]}</strong></dd></div></dl><div class="ad-message-body">${content(action as AdmissionMessage,reviewApp).map((line,index)=>`<p${action==='trial'&&index===2?' class="ad-message-event"':''}>${linkedAdmissionText(line,reviewApp)}</p>`).join('')}</div></div>`:`<div class="ad-move-body"><p>${personLink(reviewApp,'student')} · ${esc(reviewApp.id)}</p>${needsReason(action)?`<label class="ad-reason">Reason <textarea class="field" id="ad-reason" rows="3" maxlength="300" required></textarea></label><p id="ad-reason-error" role="alert" hidden></p>`:''}</div>`;
    const buttons=action?`${cancelButton}${email&&!reviewApp.email?`<button class="bigbtn" type="button" data-contact="${reviewApp.id}">Add email address</button>`:`<button class="bigbtn" type="button" data-confirm>${confirmLabel(action)}</button>`}`:cancelButton;
    preview=`<dialog class="ad-review ad-message" aria-labelledby="ad-review-title"><div class="ad-message-frame"><header class="ad-message-header"><h2 id="ad-review-title" tabindex="-1">${action?esc(title):`Move ${personLink(reviewApp,'student',reviewApp.child)}`}</h2>${transition}</header>${body}${dialogFooter(buttons,!!action)}</div></dialog>`;
  }
  root.innerHTML=top()+`<main class="wrap ad-wrap"><div class="content"><div class="wide ad-shell${app?(editing?' ad-editor-shell':''):' ad-queue'}">${app&&editing?`<a class="ad-editor-back" href="${base}" data-back><span aria-hidden="true">←</span> Back to applications</a>`:''}<div class="ad-heading${app&&editing?' ad-editor-heading':''}">${app&&editing?`<div><p>${esc(app.id)}</p>`:''}<h1 id="ad-heading" tabindex="-1">${app?personLink(app,'student'): 'Admissions'}</h1>${app&&editing?`</div><span class="ad-stage">${stageName[app.stage]}</span>`:''}</div>${status?`<p role="status">${esc(status)}</p>`:''}${app?details:`${queue}<details class="ad-rollout"><summary>Rollout assumptions</summary><div class="ad-rollout-copy">${guideBlocks(assumptionText.split('\n\n').slice(1).join('\n\n'))}</div></details>`}${reviewingEmail?'':stagingNotice}${preview}<dialog id="ad-person-profile" class="role-profile-panel ad-person-profile" aria-labelledby="ad-profile-title"></dialog></div></div></main>`;
  const dialog=root.querySelector<HTMLDialogElement>('.ad-message');
  if(dialog){
    dialog.addEventListener('cancel',event=>{event.preventDefault();cancelReview();});
    dialog.showModal();focusQuiet(dialog.querySelector<HTMLElement>('#ad-review-title'));
  }
}
function cancelReview(){
  const previous=confirm,id=moveId,fromDrag=!!dropLane;clearReview();render();
  focusQuiet(root.querySelector<HTMLElement>(id?`[data-${fromDrag?'open':'move'}="${id}"]`:`[data-action="${previous}"]`));
}
function openMove(id:string,to?:Lane){
  const app=roster.find(a=>a.id===id);if(!app)return;
  const options=availableAdmissionActions(app).filter(a=>!to||destination(app,a)===to);
  if(!options.length)return;
  status='';moveId=id;dropLane=to;confirm=to&&options.length===1?options[0]:undefined;render();
}
function commitAction(app:Applicant,action:AdmissionAction){
  if(!availableAdmissionActions(app).includes(action)||(messages.has(action)&&!app.email))return;
  const field=root.querySelector<HTMLTextAreaElement>('#ad-reason');
  const reason=field?.value.trim();
  if(needsReason(action)&&(!reason||reason.length>300)){
    const error=root.querySelector<HTMLElement>('#ad-reason-error');
    if(error){error.textContent='Enter a reason before continuing.';error.hidden=false;}
    if(field){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','ad-reason-error');field.focus();}
    return;
  }
  const proposedActor=root.querySelector<HTMLInputElement>('input[name=ad-actor]:checked')?.value;
  if(!knownActor(proposedActor))return;
  const entry:AuditEntry={at:new Date().toISOString(),actor:proposedActor,action,...(reason?{reason}:{}),...(messages.has(action)?{recipient:app.email,subject:actionName[action],body:content(action as AdmissionMessage,app)}:{})};
  const state=applyAdmissionAction(app,action),entries=[...(activity.get(app.id)?.entries??[]),entry];
  const allEntries={...Object.fromEntries([...activity].map(([id,value])=>[id,value.entries])),[app.id]:entries,_actor:proposedActor};
  try{sessionStorage.setItem(auditKey,JSON.stringify(allEntries));}
  catch{const error=root.querySelector<HTMLElement>('#ad-review-error');if(error){error.textContent='Activity could not be saved in this tab. No change was made.';error.hidden=false;}return;}
  activeActor=proposedActor;activity.set(app.id,{state,entries});roster=roster.map(a=>a.id===app.id?{...a,...state}:a);
  const board=!!moveId,fromDrag=!!dropLane;clearReview();
  const message=messages.has(action)?`${app.child}: ${actionName[action]} added to the audit log.`:`${app.child}: ${historyName[action]}.`;
  status=board?'':message;render();
  if(board){
    countAnnouncement.textContent=message;
    const moved=root.querySelector<HTMLElement>(`[data-card="${app.id}"]`);
    if(moved){
      moved.setAttribute('data-stage-updated','');
      focusQuiet(moved.querySelector<HTMLElement>(fromDrag?'[data-open]':'[data-move]')??moved.querySelector<HTMLElement>('[data-open]'));
      moved.scrollIntoView({block:'nearest',inline:'nearest'});
    }else focusQuiet(root.querySelector<HTMLElement>('#ad-heading'));
  }else{focusQuiet(root.querySelector<HTMLElement>('#ad-heading'));window.scrollTo(0,0);}
}
function eligibleDrop(column:HTMLElement){
  const app=roster.find(a=>a.id===draggingId),to=column.dataset.lane as Lane;
  return !!app&&to!==lane[app.stage]&&availableAdmissionActions(app).some(action=>destination(app,action)===to);
}
function setDragHover(column?:HTMLElement){
  if(column===dragHover)return;
  dragHover?.removeAttribute('data-drop-hover');column?.setAttribute('data-drop-hover','');dragHover=column;
}
function clearDrag(){
  draggingId=undefined;setDragHover();
  root.querySelectorAll('[data-drop-ready],[data-dragging]').forEach(el=>{el.removeAttribute('data-drop-ready');el.removeAttribute('data-dragging');});
}
// Chrome dispatches dragstart from the draggable card even when the gesture
// started on its Move button. Record the actual initial pointer target.
let moveButtonPointer: number | undefined;
root.addEventListener('pointerdown',event=>{
  if(!event.isPrimary)return;
  moveButtonPointer=event.target instanceof Element&&event.target.closest('[data-move]')?event.pointerId:undefined;
},true);
const clearMoveButtonPointer=(event:PointerEvent)=>{if(event.pointerId===moveButtonPointer)moveButtonPointer=undefined;};
window.addEventListener('pointerup',clearMoveButtonPointer,true);
window.addEventListener('pointercancel',clearMoveButtonPointer,true);
root.ondragstart=e=>{
  if(!(e.target instanceof Element)||!e.dataTransfer)return;
  const card=e.target.closest<HTMLElement>('[data-card][draggable=true]');if(!card)return;
  if(moveButtonPointer!==undefined||e.target.closest('button')){e.preventDefault();return;}
  draggingId=card.dataset.card;card.setAttribute('data-dragging','');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','Admissions card');
  root.querySelectorAll<HTMLElement>('[data-lane]').forEach(column=>{if(eligibleDrop(column))column.setAttribute('data-drop-ready','');});
};
root.ondragover=e=>{
  const column=e.target instanceof Element?e.target.closest<HTMLElement>('[data-lane]'):null;
  if(!draggingId)return;
  const ready=column&&eligibleDrop(column)?column:undefined;
  setDragHover(ready);
  if(ready){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='move';}
};
root.ondragleave=e=>{
  if(!dragHover||!(e.target instanceof Node)||!dragHover.contains(e.target))return;
  // Moving between a lane and its own heading, cards or gaps is not leaving it.
  if(e.relatedTarget instanceof Node&&dragHover.contains(e.relatedTarget))return;
  if(!e.relatedTarget&&dragHover.contains(document.elementFromPoint(e.clientX,e.clientY)))return;
  setDragHover();
};
root.ondragend=clearDrag;
root.ondrop=e=>{
  const column=e.target instanceof Element?e.target.closest<HTMLElement>('[data-lane]'):null;
  if(!column||!draggingId||!eligibleDrop(column))return;
  e.preventDefault();const id=draggingId;clearDrag();openMove(id,column.dataset.lane as Lane);
};
applyTheme();installMenuFocus();installHeaderNavigation();installDropdowns();render();
root.onclick=e=>{
  const node=e.target as Element;
  if(node.closest('#ad-person-profile')){
    e.stopPropagation();
    const profileLink=node.closest<HTMLAnchorElement>('a[data-ad-person-profile]');
    if(profileLink){
      e.preventDefault();
      const app=roster.find(item=>item.id===profileLink.dataset.appId),kind=profileLink.dataset.adPersonProfile;
      if(app&&(kind==='student'||kind==='parent'))openAdmissionsProfile(profileLink,app,kind);
      return;
    }
    if(node.closest('[data-role-profile-back]')){const panel=root.querySelector<HTMLDialogElement>('#ad-person-profile');if(panel)void closeRoleProfilePanel(panel);}
    return;
  }
  if(node.closest('#ad-top [data-act=menuclose]')){closeMenu();return;}
  const target=node.closest<HTMLElement>('a,button'); if(!target)return;
  if(target.closest('#ad-top')){
    const act=target.dataset.act;
    if(act==='menu'){if(menuOpen)closeMenu();else{menuOpen=true;menuView='main';updateTop();}return;}
    if(act==='menuback'){
      const backTo=menuView==='switch'?'menuswitch':'profile';menuView='main';updateTop();
      queueMicrotask(()=>focusQuiet(root.querySelector<HTMLElement>(`#ad-top [data-act=${backTo}]`)));return;
    }
    if(act==='menuswitch'||act==='profile'){menuView=act==='menuswitch'?'switch':'profile';updateTop();return;}
    if(act==='home'){location.assign('/explore/');return;}
  }
  if(target.dataset.act==='theme'){toggleHeaderTheme(root);return;}
  if(target instanceof HTMLAnchorElement&&target.dataset.adPersonProfile){
    e.preventDefault();e.stopPropagation();
    const app=roster.find(item=>item.id===target.dataset.appId),kind=target.dataset.adPersonProfile;
    if(app&&(kind==='student'||kind==='parent'))openAdmissionsProfile(target,app,kind);
    return;
  }
  if(target instanceof HTMLAnchorElement&&(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey))return;
  if(target.hasAttribute('data-back')){e.preventDefault();go();return;}
  if(target.dataset.open){e.preventDefault();go(roster.find(a=>a.id===target.dataset.open));return;}
  if(target.dataset.filter){
    const next=labels.find(([x])=>x===target.dataset.filter)?.[0];
    if(next){
      const mobile=!!target.closest('.ad-stage-picker');
      filter=next;render();
      focusQuiet(root.querySelector<HTMLElement>(mobile?'.ad-stage-picker summary':`.ad-tabs [data-filter="${next}"]`));
      countAnnouncement.textContent=root.querySelector('.ad-count')?.textContent??'';
    }
    return;
  }
  if(target.dataset.move){openMove(target.dataset.move);return;}
  if(target.hasAttribute('data-cancel')){cancelReview();return;}
  if(target.dataset.contact){
    const contact=roster.find(a=>a.id===target.dataset.contact);if(!contact)return;
    go(contact);editing=true;render();startEdit(contact.id);
    root.querySelector<HTMLElement>('#ad-edit input[name=email]')?.focus();return;
  }
  const action=target.dataset.action as AdmissionAction|undefined;
  const subject=moveId?roster.find(a=>a.id===moveId):selected();
  if(action&&subject&&!editing&&availableAdmissionActions(subject).includes(action)){confirm=action;status='';render();return;}
  if(target.hasAttribute('data-confirm')&&subject&&confirm){commitAction(subject,confirm);return;}
  const app=selected();if(!app)return;
  if(editing&&target.dataset.family){
    const id=target.dataset.family;
    if(id===app.id||!siblingLinks.has(siblingPair(app.id,id)))return;
    captureDraft();activeEdit=undefined;
    history.replaceState(null,'',`${base}?application=${encodeURIComponent(id)}`);
    status='';confirm=undefined;render();startEdit(id);
    root.querySelector<HTMLElement>('[data-family][aria-current=true]')?.focus({preventScroll:true});window.scrollTo(0,0);
    return;
  }
  if(editing&&target.dataset.togglePanel){
    const panel=root.querySelector<HTMLElement>(`#${target.dataset.togglePanel}`);
    if(panel){panel.hidden=!panel.hidden;target.setAttribute('aria-expanded',String(!panel.hidden));}
    return;
  }
  if(target.hasAttribute('data-edit-open')){editing=true;clearReview();status='';render();startEdit(app.id);focusQuiet(root.querySelector<HTMLElement>('#ad-heading'));window.scrollTo(0,0);return;}
  if(target.hasAttribute('data-edit-cancel')){clearDraft(app.id);editing=false;render();root.querySelector<HTMLElement>('[data-edit-open]')?.focus();return;}
};
root.onkeydown=e=>{
  if(e.key!=='Escape')return;
  if(menuOpen){e.preventDefault();closeMenu();return;}
  const picker=root.querySelector<HTMLDetailsElement>('.ad-stage-picker[open]');
  if(!picker||!(e.target instanceof Node)||!picker.contains(e.target))return;
  e.preventDefault();picker.open=false;focusQuiet(picker.querySelector('summary'));
};
document.addEventListener('click',e=>{
  const picker=root.querySelector<HTMLDetailsElement>('.ad-stage-picker[open]');
  if(picker&&e.target instanceof Node&&!picker.contains(e.target)){
    picker.open=false;
    if(document.activeElement===document.body||picker.contains(document.activeElement))focusQuiet(picker.querySelector('summary'));
  }
});
root.oninput=e=>{
  if(e.target instanceof HTMLTextAreaElement&&e.target.id==='ad-reason'){
    e.target.removeAttribute('aria-invalid');e.target.removeAttribute('aria-describedby');
    const error=root.querySelector<HTMLElement>('#ad-reason-error');if(error)error.hidden=true;
    return;
  }
  if(!(e.target instanceof HTMLElement)||!e.target.closest('#ad-edit'))return;
  captureDraft();
  const form=e.target.closest<HTMLFormElement>('#ad-edit');
  if(form&&e.target.getAttribute('name')==='dob')refreshPlacementCheck(form);
  const error=root.querySelector<HTMLElement>('#ad-edit-error');if(error)error.hidden=true;
  root.querySelectorAll<HTMLElement>('#ad-edit [aria-invalid=true]').forEach(field=>{field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby');});
};
root.onchange=e=>{if(e.target instanceof HTMLElement&&e.target.closest('#ad-edit'))captureDraft();};
root.onsubmit=e=>{
  const form=e.target;
  if(!(form instanceof HTMLFormElement)||form.id!=='ad-edit')return;
  e.preventDefault();
  const app=selected();if(!app||!editing||activeEdit?.id!==app.id)return;
  const f=new FormData(form);
  const get=(name:string)=>String(f.get(name)??'').trim();
  const error=(message:string,fieldName?:string)=>{
    const node=form.querySelector<HTMLElement>('#ad-edit-error');if(node){node.hidden=false;node.textContent=message;}
    const field=fieldName?form.elements.namedItem(fieldName):null;
    if(field instanceof HTMLElement){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','ad-edit-error');field.focus();}
  };
  const dobText=get('dob');
  const dobParts=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dobText);
  if(dobText&&!dobParts){error('Enter the date of birth as DD/MM/YYYY.','dob');return;}
  const dob=dobParts?`${dobParts[3]}-${dobParts[2]}-${dobParts[1]}`:'';
  const edit:DetailEdit={child:get('child'),family:get('family'),ageBand:get('ageBand'),placement:get('placement'),...Object.fromEntries(profileKeys.map(k=>[k,get(k)])),dob};
  const invalid=profileError(edit);if(invalid){error(invalid,dob&&!validDate(dob)?'dob':undefined);return;}
  if(!validDetails(edit)){error('Enter both names and choose an age and class group.');return;}
  const chosen=new Set(f.getAll('sibling'));
  const nextLinks=new Set(siblingLinks);
  for(const other of roster){
    if(other.id===app.id||chosen.has(other.id)===activeEdit.links.has(other.id))continue;
    const pair=siblingPair(app.id,other.id);
    if(chosen.has(other.id))nextLinks.add(pair);else nextLinks.delete(pair);
  }
  try { sessionStorage.setItem(storeKey,JSON.stringify({edits:{...savedEdits,[app.id]:edit},siblingLinks:[...nextLinks].sort()})); }
  catch { error('Could not save these details in this tab.');return; }
  savedEdits[app.id]=edit;siblingLinks=nextLinks;
  roster=roster.map(a=>a.id===app.id?{...a,...edit,slot:slotFor(edit.placement)}:a);
  clearDraft(app.id);editing=false;status='Details saved.';render();root.querySelector<HTMLElement>('[data-edit-open]')?.focus();
};
window.addEventListener('popstate',()=>{captureDraft();activeEdit=undefined;menuOpen=false;menuView='main';status='';clearReview();editing=false;render();focusQuiet(root.querySelector<HTMLElement>('#ad-heading'));});
