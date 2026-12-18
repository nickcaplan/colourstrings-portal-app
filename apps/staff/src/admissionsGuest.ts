import '@cms/core/styles.css';
import logo from '@cms/core/logo.jpg';
import {applyTheme, esc, focusQuiet, headerHtml, installDropdowns, installMenuFocus, toggleHeaderTheme, applyAdmissionAction, availableAdmissionActions, type AdmissionState, type AdmissionAction, type AdmissionMessage, type AdmissionStage} from '@cms/core';
import './admissions.css';
import guideText from './admissions-guide.md?raw';
import assumptionText from './admissions-assumptions.md?raw';

const profileKeys=['dob','parentFirst','parentLast','email','secondEmail','phone','postcode','experience','weekdays'] as const;
type ProfileKey=typeof profileKeys[number];
type ProfileDetails=Partial<Record<ProfileKey,string>>;
type Applicant = AdmissionState & ProfileDetails & {id:string;household:string;family:string;child:string;ageBand:string;slot:string;received:string;placement:string};
const seed: Applicant[] = [
  {id:'ADM-101',dob:'2024-02-12',parentFirst:'Rowena',parentLast:'Marshlark',email:'rowena.marshlark@example.test',phone:'07700 900101',experience:'no',weekdays:'yes',household:'HH-1',family:'Marshlark',child:'Merrin',ageBand:'2–3 years',slot:'9:00 to 9:40am',received:'2 Dec 2026',placement:'Kindergarten group 2',stage:'new',events:[]},
  {id:'ADM-102',household:'HH-2',family:'Copperfern',child:'Hollin',ageBand:'3–4 years',slot:'10:10 to 10:50am',received:'29 Nov 2026',placement:'Kindergarten group 3',stage:'waiting',events:['wait']},
  {id:'ADM-103',household:'HH-3',family:'Glassbrook',child:'Tavi',ageBand:'4–5 years',slot:'11:20am to midday',received:'26 Nov 2026',placement:'Kindergarten group 4',stage:'trial-invited',events:['trial']},
  {id:'ADM-104',household:'HH-4',family:'Brackenmere',child:'Iona',ageBand:'2–3 years',slot:'9:00 to 9:40am',received:'21 Nov 2026',placement:'Kindergarten group 2',stage:'offered',events:['offer']},
  {id:'ADM-105',household:'HH-5',family:'Mossflight',child:'Finlo',ageBand:'1–2 years',slot:'8:15 to 8:55am',received:'18 Nov 2026',placement:'Kindergarten group 1',stage:'terms-received',events:['offer','receive-terms']},
  {id:'ADM-106',household:'HH-1',family:'Marshlark',child:'Lumi',ageBand:'4–5 years',slot:'11:20am to midday',received:'2 Dec 2026',placement:'Kindergarten group 4',stage:'waiting',events:['wait']},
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
const stageName: Record<AdmissionStage,string> = {new:'New enquiry',waiting:'Waiting list','trial-invited':'Trial invited','trial-attended':'Trial attended',offered:'Offer made','terms-received':'Terms received','finance-handoff':'Finance handoff',ready:'Ready to enrol',enrolled:'Enrolled',closed:'Closed'};
const actionName: Record<AdmissionAction,string> = {trial:'Trial invitation',offer:'Offer of a place',terms:'Terms and conditions',wait:'Move to waiting list',attended:'Record trial attended','did-not-attend':'Record trial missed','receive-terms':'Record signed terms',handoff:'Record Finance handoff',ready:'Record Finance clearance',enrol:'Record enrolment',close:'Close application'};
const historyName: Partial<Record<AdmissionAction,string>> = {trial:'Trial invitation recorded',offer:'Offer recorded',terms:'Terms message recorded',wait:'Moved to waiting list',attended:'Trial attended','did-not-attend':'Trial missed, returned to waiting list','receive-terms':'Signed terms received',handoff:'Finance handoff recorded',ready:'Finance clearance recorded',enrol:'Enrolment recorded',close:'Application closed'};
const labels = [['all','All stages'],['new','New enquiries'],['waiting','Waiting list'],['trial','Trials'],['offer','Offers & terms'],['handoff','Handoff'],['closed','Closed']] as const;
type Lane=typeof labels[number][0];
const lane: Record<AdmissionStage,Lane>={new:'new',waiting:'waiting','trial-invited':'trial','trial-attended':'trial',offered:'offer','terms-received':'offer','finance-handoff':'handoff',ready:'handoff',enrolled:'closed',closed:'closed'};
const messages = new Set<AdmissionAction>(['trial','offer','terms']);
const root=document.querySelector<HTMLElement>('#app')!;
const countAnnouncement=document.createElement('div');
countAnnouncement.className='sr-only';countAnnouncement.setAttribute('role','status');
root.after(countAnnouncement);
const base='/explore/admissions/';
const guidePage=location.pathname===`${base}guide/`;
let menuOpen=false, menuView:'main'|'switch'|'profile'='main';
function topHtml(){
  return headerHtml({logo,session:{name:'Admissions',role:'admissions',userId:'',email:''},open:menuOpen,view:menuView,
    demo:false,guest:true,admissionsExample:true,guide:{href:`${base}guide/`,label:'User guide',sameTab:true}});
}
const top=()=>`<div id="ad-top">${topHtml()}</div>`;
function updateTop(){
  const header=root.querySelector<HTMLElement>('#ad-top');
  if(header)header.innerHTML=topHtml();
}
function closeMenu(){ menuOpen=false;menuView='main';updateTop();focusQuiet(root.querySelector<HTMLElement>('.hd-avatar')); }

let roster=structuredClone(seed).map(app=>{const edit=savedEdits[app.id];return edit?{...app,...edit,slot:slotFor(edit.placement)}:app;}), filter:Lane='all', status='', confirm:AdmissionAction|undefined, editing=false;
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

const go=(app?:Applicant)=>{ captureDraft(); activeEdit=undefined; const url=app?`${base}?application=${app.id}`:base; if (location.pathname+location.search!==url) history.pushState(null,'',url); status='';confirm=undefined;editing=false; render(); focusQuiet(root.querySelector<HTMLElement>('#ad-heading')); window.scrollTo(0,0); };
const content=(kind:AdmissionMessage, app:Applicant)=> {
  const greet=`Hello ${app.family} family,`;
  switch(kind){
    case 'trial': return [greet,`We would like to invite ${app.child} to a free kindergarten trial at our Kingston centre.`,`${app.placement}, Saturday 16 January 2027, ${app.slot}.`,'Please reply to confirm if you can attend.'];
    case 'offer': return [greet,`We would like to offer ${app.child} a place in ${app.placement.toLowerCase()} at Kingston. The place starts on Saturday 23 January 2027, ${app.slot}. Please read and sign the terms to accept.`, 'An approved terms link would appear here.', 'Once we have the signed terms, Finance can follow up about the acceptance deposit and tuition invoice.'];
    case 'terms': return [greet,'Please review and sign the school terms for the place offered. We will record the signed terms separately from your offer.','An approved terms link would appear here.'];
  }
};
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
  const card=(a:Applicant)=>`<li class="card ad-card"><span class="ad-stage">${stageName[a.stage]}</span><h3>${esc(a.child)} ${esc(a.family)}</h3><p>${a.ageBand} · ${a.id}</p><p>Received ${a.received}</p><a class="notebtn sec" href="${base}?application=${a.id}" data-open="${a.id}">Open ${esc(a.child)}</a></li>`;
  const count=`${visible.length} ${visible.length===1?'application':'applications'}`;
  const filterButtons=labels.map(([key,text])=>`<button type="button" class="notebtn sec" data-filter="${key}" aria-pressed="${key===filter}">${text}</button>`).join('');
  const selectedStage=labels.find(([key])=>key===filter)?.[1];
  const queue=`<div class="ad-filterbar"><section class="ad-filter" aria-labelledby="ad-filter-heading"><h2 id="ad-filter-heading">Filter by stage</h2><div role="group" aria-labelledby="ad-filter-heading" class="ad-tabs">${filterButtons}</div></section><details class="ad-stage-picker"><summary class="notebtn sec"><span>Stage: ${selectedStage}</span><span class="ad-chevron" aria-hidden="true"></span></summary><div role="group" aria-label="Filter by stage" class="ad-stage-options">${filterButtons}</div></details><p class="ad-count">${count}</p></div><div class="ad-board" aria-label="Admissions board">${labels.filter(([key])=>key!=='all'&&(filter==='all'||filter===key)).map(([key,text])=>{const cards=visible.filter(a=>lane[a.stage]===key);return `<section class="ad-lane" aria-labelledby="ad-${key}"><h2 id="ad-${key}">${text} <span>${cards.length}</span></h2>${cards.length?`<ul class="ad-grid">${cards.map(card).join('')}</ul>`:''}</section>`}).join('')}</div>`;
  const opts=(values:readonly string[],current:string)=>values.map(value=>`<option${value===current?' selected':''}>${esc(value)}</option>`).join('');
  const field=(label:string,name:ProfileKey,type='text',inputmode='')=>`<label>${label}<input class="field" name="${name}" type="${type}"${inputmode?` inputmode="${inputmode}"`:''} value="${esc(app?.[name]??'')}" maxlength="${maxLength[name]}" autocomplete="off"></label>`;
  const yesNo=(label:string,name:'experience'|'weekdays')=>`<label>${label}<select class="field" data-wrapping-select name="${name}">${[['','Not recorded'],['yes','Yes'],['no','No']].map(([v,t])=>`<option value="${v}"${(app?.[name]??'')===v?' selected':''}>${t}</option>`).join('')}</select></label>`;
  const group=(name:string,body:string)=>`<fieldset class="ad-edit-section"><legend>${name}</legend><div class="ad-edit-fields">${body}</div></fieldset>`;
  const editor=app&&editing?`<form id="ad-edit" autocomplete="off" aria-labelledby="ad-editor-heading"><div class="ad-editor-head"><h2 id="ad-editor-heading">Edit applicant details</h2><button type="button" class="ad-minor" data-toggle-panel="ad-link-panel" aria-controls="ad-link-panel" aria-expanded="false">Edit sibling links</button></div><div class="ad-editor-content">
    <div class="ad-sibling-editor" id="ad-link-panel" hidden><fieldset class="ad-edit-section"><legend>Sibling applications</legend><p>Select existing applications to link. Their stages stay separate.</p><div class="ad-sibling-choices">${roster.filter(a=>a.id!==app.id).map(a=>`<label><input type="checkbox" name="sibling" value="${esc(a.id)}"${siblingLinks.has(siblingPair(app.id,a.id))?' checked':''}><span>${esc(a.child)} ${esc(a.family)} <small>${esc(a.id)}</small></span></label>`).join('')}</div></fieldset></div>
    ${group('Child',`<label>First name<input class="field" name="child" value="${esc(app.child)}" maxlength="40" required></label><label>Family name<input class="field" name="family" value="${esc(app.family)}" maxlength="40" required></label><label>Date of birth (DD/MM/YYYY)<input class="field" name="dob" value="${esc((app.dob??'').split('-').reverse().join('/'))}" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY"></label>`)}
    ${group('Parent or carer',`${field('Contact first name','parentFirst')}${field('Contact family name','parentLast')}${field('Phone','phone','tel')}${field('Email','email','email')}${field('Second email (optional)','secondEmail','email')}${field('Postcode','postcode')}`)}
    <div class="ad-editor-placement"><button type="button" class="ad-minor ad-placement-toggle" data-toggle-panel="ad-check-panel" aria-controls="ad-check-panel" aria-expanded="false">Youngest-group check</button>
    ${group('Placement',`<label>Age group<select class="field" data-wrapping-select name="ageBand">${opts(ageBands,app.ageBand)}</select></label><label>Class group<select class="field" data-wrapping-select name="placement">${opts(placements,app.placement)}</select></label>${yesNo('Previous music experience','experience')}${yesNo('Available on weekdays','weekdays')}`)}
    <div class="ad-placement-check" id="ad-check-panel" hidden><p>Assumed rule for the ${proposedStartLabel} intake: at least 13 months at the start and turning two between 1 September 2026 and 31 August 2027.</p><p id="ad-placement-result" role="status"></p></div></div>
    <p id="ad-edit-error" role="alert" hidden></p></div><div class="ad-editor-footer"><p>Changes stay in this tab and are not added to school records.</p><div class="ad-actions"><button class="notebtn sec" type="button" data-edit-cancel>Cancel edit</button><button class="bigbtn" type="submit">Save ${esc(app.child)}’s details</button></div></div></form>`:'';
  const applicantDetails=app&&!editing?()=>{
    const dob=app.dob?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(app.dob+'T12:00:00Z')):'';
    const entries:[string,string|undefined][]=[['Date of birth',dob],['Parent or carer',[app.parentFirst,app.parentLast].filter(Boolean).join(' ')],['Email',app.email],['Phone',app.phone],['Second email',app.secondEmail],['Postcode',app.postcode],['Previous music experience',app.experience?(app.experience==='yes'?'Yes':'No'):''],['Available on weekdays',app.weekdays?(app.weekdays==='yes'?'Yes':'No'):'']];
    return entries.some(([,value])=>value)?`<details class="ad-profile-details"><summary class="notebtn sec">Applicant details</summary><dl>${entries.filter(([,value])=>value).map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value!)}</dd></div>`).join('')}</dl></details>`:'';
  }:()=>'';
  const family=app?[app,...siblings].sort((a,b)=>a.id.localeCompare(b.id)):[];
  const siblingDrafts=family.filter(a=>a.id!==app?.id&&drafts.has(a.id));
  const picker=app&&editing&&siblings.length?`<section class="ad-family" aria-label="Family applications"><h2>Family applications</h2><div class="ad-family-rows">${family.map(person=>{
    const current=person.id===app.id, draft=!current&&drafts.has(person.id);
    return `<button type="button" class="ad-family-item" data-family="${esc(person.id)}"${current?' aria-current="true"':''}><span><strong>${esc(person.child)} ${esc(person.family)}</strong><small>${draft?'':`<span class="ad-family-id">${esc(person.id)} · </span>`}${current?'Editing':stageName[person.stage]}</small></span><span class="ad-family-trailing">${draft?'<span class="ad-draft">Draft</span>':`<span class="ad-family-icon" aria-hidden="true">${current?'✓':'✎'}</span>`}</span></button>`;
  }).join('')}</div><p>${siblingDrafts.length===1?`${esc(siblingDrafts[0].child)}’s draft is still in this tab. Select ${esc(siblingDrafts[0].child)} to resume.`:siblingDrafts.length?'Drafts stay in this tab. Select a sibling to resume.':'Select a sibling to edit their details.'}</p></section>`:'';
  const workflow=app?`<aside class="${editing?'ad-workflow':'card ad-card'}" aria-label="Application workflow">${editing?`<h2>Application workflow</h2><dl><div><dt>Received</dt><dd>${app.received}</dd></div><div><dt>Centre</dt><dd>Kingston</dd></div></dl>`:''}<h${editing?'3':'2'}>Next actions</h${editing?'3':'2'}>${editing?'<p>Save or cancel this edit to use next actions.</p>':`${availableAdmissionActions(app).length?`<div class="ad-actions">${availableAdmissionActions(app).map(a=>`<button type="button" class="notebtn sec" data-action="${a}">${messages.has(a)?'Preview ':''}${actionName[a]}</button>`).join('')}</div>`:'<p>No further actions.</p>'}${app.events.length?`<h3>History</h3><ol>${app.events.map(x=>`<li>${esc(historyName[x]??actionName[x])}</li>`).join('')}</ol>`:''}`}</aside>`:'';
  const details=app?(editing?`${picker}<div class="ad-edit-layout">${editor}${workflow}</div>`:`<a class="notebtn sec" href="${base}" data-back>Back to applications</a><div class="ad-detail"><section class="card ad-card"><span class="ad-stage">${stageName[app.stage]}</span><h2>Application ${app.id}</h2><p>Received ${app.received}</p><p>${app.ageBand} · ${esc(app.placement)} · Kingston</p>${siblings.length?`<h3>Siblings</h3><div class="ad-linked-family">${siblings.map(s=>`<div><a href="${base}?application=${s.id}" data-open="${s.id}">${esc(s.child)} ${esc(s.family)}</a> <span>${stageName[s.stage]}</span>${drafts.has(s.id)?'<span class="ad-draft">Draft</span>':''}</div>`).join('')}</div>`:''}${applicantDetails()}<button type="button" class="notebtn sec" data-edit-open>${drafts.has(app.id)?'Resume editing':'Edit details'}</button></section>${workflow}</div>`):'';
  const localNotice='Changes stay in this tab. Nothing is sent, charged or added to school records.';
  const reviewButtons=`<button class="notebtn sec" type="button" data-cancel>Cancel</button><button class="bigbtn" type="button" data-confirm>Record action</button>`;
  const preview=app&&confirm?(messages.has(confirm)?`<dialog class="ad-review ad-message" aria-labelledby="ad-review-title">
    <div class="ad-message-frame">
      <header class="ad-message-header"><h2 id="ad-review-title" tabindex="-1">Message preview</h2></header>
      <div class="ad-message-scroll">
        <dl class="ad-message-meta"><div><dt>To:</dt><dd>${esc(app.family)} family</dd></div><div><dt>Subject:</dt><dd><strong>${actionName[confirm]}</strong></dd></div></dl>
        <div class="ad-message-body">${content(confirm as AdmissionMessage,app).map((line,index)=>`<p${confirm==='trial'&&index===2?' class="ad-message-event"':''}>${esc(line)}</p>`).join('')}</div>
      </div>
      <footer class="ad-message-footer"><p id="ad-message-local">${localNotice}</p><div class="ad-message-buttons">${reviewButtons}</div></footer>
    </div></dialog>`:`<section class="card ad-card ad-review" aria-labelledby="ad-review-title"><h2 id="ad-review-title" tabindex="-1">${actionName[confirm]}</h2><p>${localNotice}</p><div class="ad-actions">${reviewButtons}</div></section>`):'';
  root.innerHTML=top()+`<main class="wrap ad-wrap"><div class="content"><div class="wide ad-shell${app?(editing?' ad-editor-shell':''):' ad-queue'}">${app&&editing?`<a class="ad-editor-back" href="${base}" data-back><span aria-hidden="true">←</span> Back to applications</a>`:''}<div class="ad-heading${app&&editing?' ad-editor-heading':''}">${app&&editing?`<div><p>${esc(app.id)}</p>`:''}<h1 id="ad-heading" tabindex="-1">${app?`${esc(app.child)} ${esc(app.family)}`:'Admissions'}</h1>${app&&editing?`</div><span class="ad-stage">${stageName[app.stage]}</span>`:''}</div>${status?`<p role="status">${esc(status)}</p>`:''}${app?details:`${queue}<details class="ad-rollout"><summary>Rollout assumptions</summary><div class="ad-rollout-copy">${guideBlocks(assumptionText.split('\n\n').slice(1).join('\n\n'))}</div></details>`}${preview}</div></div></main>`;
  const dialog=root.querySelector<HTMLDialogElement>('.ad-message');
  if(dialog){
    dialog.addEventListener('cancel',event=>{event.preventDefault();cancelReview();});
    dialog.showModal();
  }
}
function cancelReview(){
  const previous=confirm;confirm=undefined;render();
  focusQuiet(root.querySelector<HTMLElement>(`[data-action="${previous}"]`));
}
applyTheme();installMenuFocus();installDropdowns();render();
root.onclick=e=>{
  const node=e.target as Element;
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
  const action=target.dataset.action as AdmissionAction|undefined;
  if(target.hasAttribute('data-edit-open')){editing=true;confirm=undefined;status='';render();startEdit(app.id);focusQuiet(root.querySelector<HTMLElement>('#ad-heading'));window.scrollTo(0,0);return;}
  if(target.hasAttribute('data-edit-cancel')){clearDraft(app.id);editing=false;render();root.querySelector<HTMLElement>('[data-edit-open]')?.focus();return;}
  if(action&&!editing&&availableAdmissionActions(app).includes(action)){editing=false;confirm=action;status='';render();focusQuiet(root.querySelector<HTMLElement>('#ad-review-title'));root.querySelector('section.ad-review')?.scrollIntoView({block:'start'});return;}
  if(target.hasAttribute('data-cancel')){cancelReview();return;}
  if(target.hasAttribute('data-confirm')&&confirm&&availableAdmissionActions(app).includes(confirm)){
    roster=roster.map(a=>a.id===app.id?{...a,...applyAdmissionAction(a,confirm!)}:a);
    confirm=undefined;status='Recorded in this tab. Nothing was sent.';render();root.querySelector<HTMLElement>('#ad-heading')?.focus();window.scrollTo(0,0);
  }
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
  clearDraft(app.id);editing=false;status='Details saved in this tab only.';render();root.querySelector<HTMLElement>('[data-edit-open]')?.focus();
};
window.addEventListener('popstate',()=>{captureDraft();activeEdit=undefined;menuOpen=false;menuView='main';status='';confirm=undefined;editing=false;render();focusQuiet(root.querySelector<HTMLElement>('#ad-heading'));});
