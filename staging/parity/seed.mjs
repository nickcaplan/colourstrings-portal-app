import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const { API_URL, DB_URL, PUBLISHABLE_KEY, SECRET_KEY } = process.env;
for (const address of [API_URL, DB_URL]) assert.equal(new URL(address).hostname, '127.0.0.1');
assert.match(PUBLISHABLE_KEY, /^sb_publishable_/);
const roles = { teacher:'teacher', second:'teacher', parent:'parent', outsider:'parent', office:'office', financeother:'office' };
const password = 'FictionalParityOnly-2026!';
const users = {};
for (const name of Object.keys(roles)) {
  const response = await fetch(new URL('/auth/v1/admin/users', API_URL), { method:'POST', redirect:'error', headers:{apikey:SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:`${name}@example.test`,password,email_confirm:true}) });
  assert.ok(response.ok, `Local fixture creation failed (${response.status})`);
  const { id } = await response.json();
  assert.match(id,/^[0-9a-f-]{36}$/);
  users[name] = id;
}
const sql = execFileSync('psql',[DB_URL,'-X','-v','ON_ERROR_STOP=1','-At'],{input:`
insert into profiles(id,role,full_name,email) values ${Object.entries(users).map(([name,id])=>`('${id}','${roles[name]}','Fictional ${name}','${name}@example.test')`).join(',')};
insert into pupils(id,full_name) values
('00000000-1000-0000-0000-000000000011','Fictional pupil one'),('00000000-1000-0000-0000-000000000022','Fictional pupil two');
insert into parent_pupils values ('${users.parent}','00000000-1000-0000-0000-000000000011');
insert into lesson_slots(id,teacher_id,lesson_date,starts_at,lesson_type,pupil_id) values
('00000000-2000-0000-0000-000000000011','${users.teacher}',current_date,'10:00','Fixture lesson one','00000000-1000-0000-0000-000000000011'),
('00000000-2000-0000-0000-000000000022','${users.second}',current_date,'11:00','Fixture lesson two','00000000-1000-0000-0000-000000000022');
insert into attendance(slot_id,pupil_id,status,note,note_shared_with_parent) values
('00000000-2000-0000-0000-000000000011','00000000-1000-0000-0000-000000000011','present','Fictional private note',false),
('00000000-2000-0000-0000-000000000022','00000000-1000-0000-0000-000000000022','absent','Fictional other family note',true);
`,stdio:['pipe','pipe','pipe']}).toString();
assert.match(sql,/INSERT/);console.log('Seeded local role accounts and two unrelated lessons; no mail sent.');
