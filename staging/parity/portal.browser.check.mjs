import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_PATH || 'playwright');
const {API_URL,PORTAL_ORIGIN,PUBLISHABLE_KEY}=process.env;
for(const origin of [API_URL,PORTAL_ORIGIN]) assert.equal(new URL(origin).hostname,'127.0.0.1');
const allowed=new Set([new URL(API_URL).origin,new URL(PORTAL_ORIGIN).origin]);
const pass='FictionalParityOnly-2026!';
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || chromium.executablePath()});
try {
 const context=await b.newContext({viewport:{width:390,height:850}});
 const unexpected=[],errors=[];
 await context.route('**/*',r=>{const origin=new URL(r.request().url()).origin;if(allowed.has(origin))return r.continue();unexpected.push(origin);return r.abort();});
 const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
 const role=(name,selector)=>p.getByRole(name,{name:selector,exact:true});
 const wait=text=>p.getByRole('status').filter({hasText:text}).waitFor();
 const financeSection=async (name,current='Family balances')=>{
   const trigger=p.locator('header > #pr-section-trigger:first-child');
   assert.equal(await trigger.getAttribute('aria-label'),`Menu: Finance navigation, ${current}`);
   await trigger.press('Enter');
   const sheet=role('dialog',current);
   await sheet.getByRole('heading',{name:current,exact:true}).waitFor();
   assert.equal(await sheet.getByRole('option',{selected:true}).textContent(),current);
   await sheet.getByRole('option',{name,exact:true}).press('Enter');
   await sheet.waitFor({state:'hidden'});
   assert.equal(await trigger.getAttribute('aria-label'),`Menu: Finance navigation, ${name}`);
   assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
 };
 const signIn=async (name,password=pass)=>{await p.getByLabel('Email address').fill(`${name}@example.test`);await p.getByLabel('Password').fill(password);await role('button','Sign in').click();};
 const open=async side=>{await p.goto(`${PORTAL_ORIGIN}/${side}/`);await role('button','Sign in').waitFor();};
 const leave=async()=>{await role('button','Sign out').click();await role('button','Sign in').waitFor();assert.equal(await role('heading','Register').count(),0);};
 const shots=process.env.PORTAL_SHOTS;if(shots)await mkdir(shots,{recursive:true});
 await open('staff');assert.equal(await p.locator('link[rel=stylesheet]').evaluate(el=>!!el.sheet),true);await signIn('teacher','invalid');await wait('Sign-in failed');await signIn('parent');await wait('This account is for the other portal');
 await signIn('teacher');await role('button','Fixture lesson one').click();assert.equal(await role('button','Finance').count(),0);assert.equal(await role('button','Fixture lesson two').count(),0);
 await p.getByLabel('Status').selectOption('late');await p.locator('textarea[name=note]').fill('Private fictional rehearsal');
 await role('button','Save register').click();await wait('Register saved');
 if(shots)await p.screenshot({path:`${shots}/teacher-phone.png`});
 await p.reload();await role('button','Sign in').waitFor();assert.equal(await p.getByText('Private fictional rehearsal').count(),0);
 await signIn('teacher');await role('button','Fixture lesson one').click();await p.getByLabel('Status').waitFor();assert.equal(await p.getByLabel('Status').inputValue(),'late');assert.equal(await p.locator('textarea[name=note]').inputValue(),'Private fictional rehearsal');await leave();
 await open('parents');await signIn('parent');await p.locator('li').filter({hasText:'late'}).waitFor();assert.equal(await p.getByText('Private fictional rehearsal').count(),0);assert.equal(await p.locator('li').count(),1);await leave();
 await open('staff');await signIn('office');await role('button','Fixture lesson two').waitFor();
 await role('button','Finance').press('Enter');await role('heading','Finance').waitFor();assert.equal(await role('heading','Finance').evaluate(el=>document.activeElement===el),true);await financeSection('Payment exceptions');await role('button','Possible duplicate').press('Enter');assert.equal(await role('button','Possible duplicate').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('#pr-ex-results .pr-compact-row').count(),1);assert.match(await p.locator('#pr-ex-results summary:visible').innerText(),/Possible duplicate\s+BANK-EX-02/);await financeSection('Family balances','Payment exceptions');if(shots)await p.screenshot({path:`${shots}/office-finance-phone.png`,fullPage:true});assert.equal(await role('heading','Family balances').count(),1);
 const balance=p.locator('#pr-ar-results .pr-compact-row summary').filter({hasText:'EX-104'});assert.match(await balance.innerText(),/Due now £108\.00[\s\S]*Outstanding in total £216\.00/);await balance.press('Enter');
 await role('button','Open reminder').press('Enter');assert.equal(await p.evaluate(()=>document.activeElement.id),'pr-reminder');await p.locator('.pr-invoice-context').getByText('EX-104 · £108.00 due now').waitFor();await role('button','Prepare reminder').press('Enter');await p.getByLabel('Casey',{exact:true}).check();
 await p.getByLabel('Subject',{exact:true}).fill('Local private draft');
 await role('button','Save reminder').click();await wait('Reminder saved. Not sent.');
 if(shots){await p.setViewportSize({width:1440,height:900});await p.emulateMedia({colorScheme:'dark'});await p.screenshot({path:`${shots}/office-finance-desktop.png`,fullPage:true});await p.setViewportSize({width:390,height:850});await p.emulateMedia({colorScheme:'light'});}
 await role('button','Register').click();await role('button','Fixture lesson one').waitFor();
 await leave();await signIn('teacher');await role('heading','Register').waitFor();assert.equal(await role('button','Finance').count(),0);assert.equal(await p.getByText('Local private draft').count(),0);
 await leave();await signIn('financeother');await role('button','Finance').click();await financeSection('Payment reminders');await role('button','Prepare reminder').waitFor();assert.equal(await p.getByLabel('Subject',{exact:true}).count(),0);assert.equal(await p.locator('.pr-history').count(),0);
 await leave();await signIn('office');await role('button','Finance').click();await financeSection('Payment reminders');await p.locator('.pr-history').getByText('Local private draft',{exact:true}).waitFor();assert.equal(await p.getByLabel('Subject',{exact:true}).count(),0);assert.equal(await p.locator('.pr-history li').count(),1);
 await role('button','Register').click();await role('button','Fixture lesson one').click();await p.locator('textarea[name=note]').fill('Shared fictional rehearsal');await p.getByLabel('Share with parent').check();await role('button','Save register').click();await wait('Register saved');
 if(shots){await p.setViewportSize({width:1280,height:850});await p.getByRole('button',{name:/dark/i}).first().click();await p.screenshot({path:`${shots}/office-dark-desktop.png`});}
 await leave();await open('parents');await signIn('parent');await p.getByText('Shared fictional rehearsal',{exact:false}).waitFor();assert.equal(await p.locator('li').count(),1);await leave();
 await signIn('outsider');await role('heading','Register').waitFor();assert.equal(await p.locator('li').count(),0);await leave();
 const headers={apikey:PUBLISHABLE_KEY,'Content-Type':'application/json'};
 const token=async name=>{const r=await fetch(new URL('/auth/v1/token?grant_type=password',API_URL),{method:'POST',headers,body:JSON.stringify({email:`${name}@example.test`,password:pass}),redirect:'error'});assert.ok(r.ok);return (await r.json()).access_token;};
 const office=await token('office'), teacher=await token('teacher'), other=await token('second'), parent=await token('parent');
 const lessonOne='00000000-2000-0000-0000-000000000011';
 const lessonTwo='00000000-2000-0000-0000-000000000022';
 const pupilOne='00000000-1000-0000-0000-000000000011';
 const pupilTwo='00000000-1000-0000-0000-000000000022';
 const first=`attendance?slot_id=eq.${lessonOne}`;
 const audit='audit_log?table_name=eq.attendance&order=id.asc';
 const authHeaders=access=>({...headers,...(access?{Authorization:`Bearer ${access}`}:{})});
 const api=async (path,access,method='GET',data)=>fetch(new URL(`/rest/v1/${path}`,API_URL),{method,headers:{...authHeaders(access),...(method==='GET'?{}:{Prefer:'return=representation'})},...(data===undefined?{}:{body:JSON.stringify(data)}),redirect:'error'});
 const get=async (path,access)=>{const r=await api(path,access);assert.ok(r.ok,`GET ${path}: ${r.status}`);return r.json();};
 const snapshot=async()=>({marks:await get('attendance?order=slot_id.asc,pupil_id.asc',office),history:await get(audit,office)});
 const before=await snapshot();
 assert.equal(before.marks.length,2);assert.equal(before.history.length,2);
 const [firstMark,secondMark]=before.marks;
 assert.equal(firstMark.slot_id,lessonOne);assert.equal(firstMark.pupil_id,pupilOne);
 assert.equal(firstMark.status,'late');assert.equal(firstMark.note,'Shared fictional rehearsal');assert.equal(firstMark.note_shared_with_parent,true);
 assert.equal(secondMark.slot_id,lessonTwo);assert.equal(secondMark.pupil_id,pupilTwo);assert.equal(secondMark.status,'absent');
 const who=token=>JSON.parse(Buffer.from(token.split('.')[1],'base64url')).sub;
 const [auditTeacher,auditOffice]=before.history;
 for(const r of before.history){assert.equal(r.row_key,`${lessonOne}/${pupilOne}`);assert.equal(r.table_name,'attendance');}
 assert.equal(auditTeacher.actor,who(teacher)); assert.equal(auditTeacher.actor_role,'teacher');
 assert.deepEqual(auditTeacher.old_value,{status:'present',note:'Fictional private note',shared:false});
 assert.deepEqual(auditTeacher.new_value,{status:'late',note:'Private fictional rehearsal',shared:false});
 assert.equal(auditOffice.actor,who(office)); assert.equal(auditOffice.actor_role,'office');
 assert.deepEqual(auditOffice.old_value,auditTeacher.new_value);
 assert.deepEqual(auditOffice.new_value,{status:'late',note:'Shared fictional rehearsal',shared:true});
 assert.equal(firstMark.marked_by,who(office));
 console.log('PASS authorised attendance audit: exact actor IDs, roles, row identity and before/after values; second attendance row intact.');
 const denied=async (name,path,access,method,data,kind)=>{
   const response=await api(path,access,method,data);const payload=await response.json();
   if(kind==='rls') {assert.ok(response.ok,`${name}: ${response.status}`);assert.deepEqual(payload,[]);}
   else if(kind==='identity') {assert.equal(response.status,400);assert.equal(payload.code,'P0001');assert.match(payload.message,/cannot be moved/);}
   else {assert.ok(response.status>=400&&response.status<500,`${name}: unexpected status ${response.status}`);assert.equal(payload.code,'42501');}
   assert.deepEqual(await snapshot(),before,`${name} changed attendance or audit`);
   console.log(`PASS ${name}: ${response.status}; both marks and full audit unchanged.`);
 };
 await denied('cross-teacher update',first,other,'PATCH',{status:'absent'},'rls');
 await denied('linked-parent update',first,parent,'PATCH',{status:'absent'},'rls');
 await denied('anonymous update',first,undefined,'PATCH',{status:'absent'},'privilege');
 await denied('teacher cannot move a mark to another pupil',first,teacher,'PATCH',{pupil_id:pupilTwo},'identity');
 await denied('office cannot move a mark to another slot',first,office,'PATCH',{slot_id:lessonTwo},'identity');
 await denied('office cannot insert an audit entry','audit_log',office,'POST',{table_name:'attendance',row_key:`${lessonOne}/${pupilOne}`},'privilege');
 await denied('office cannot rewrite an audit entry',`audit_log?id=eq.${auditTeacher.id}`,office,'PATCH',{row_key:'unrelated'},'rls');
 await denied('office cannot delete an audit entry',`audit_log?id=eq.${auditTeacher.id}`,office,'DELETE',undefined,'rls');
 assert.deepEqual(await get('audit_log?select=id',teacher),[]);
 assert.deepEqual(await get('audit_log?select=id',parent),[]);
 console.log('PASS teachers and parents cannot read audit records.');
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log('PASS Staff and Parent builds: own roles and rows, private/shared notes, persisted register writes and audit, cross-teacher write denied, reload/sign-out, authenticated Office Finance with fictional fixtures and no sending, loopback only.');
}finally{await b.close();}
