
create type app_role as enum ('office', 'teacher', 'parent');

create type attendance_status as enum (
  'present','present_online','absent','late','excused','rearranged','deputy','cancelled','not_applicable'
);

create table status_meaning (
  status attendance_status primary key,
  meaning text not null check (meaning in ('counts_as_attended','needs_note','informational'))
);
insert into status_meaning values
  ('present','counts_as_attended'),('present_online','counts_as_attended'),('late','counts_as_attended'),
  ('absent','needs_note'),('excused','needs_note'),('rearranged','needs_note'),('deputy','needs_note'),
  ('cancelled','informational'),('not_applicable','informational');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role app_role not null,
  full_name text not null,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table terms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_on date not null,
  ends_on date not null
);
create table term_dates (
  term_id uuid references terms on delete cascade,
  lesson_date date not null,
  primary key (term_id, lesson_date)
);

create table pupils (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  active boolean not null default true
);
create table parent_pupils (
  parent_id uuid references profiles on delete cascade,
  pupil_id uuid references pupils on delete cascade,
  primary key (parent_id, pupil_id)
);

create table classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('group','instrument')),
  shared boolean not null default false
);
create table class_teachers (
  class_id uuid references classes on delete cascade,
  teacher_id uuid references profiles on delete cascade,
  primary key (class_id, teacher_id)
);

create table lesson_slots (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references profiles,
  class_id uuid references classes,
  pupil_id uuid references pupils,
  lesson_date date not null,
  starts_at time not null,
  lesson_type text not null
);
create index on lesson_slots (teacher_id, lesson_date);

create table attendance (
  slot_id uuid not null references lesson_slots on delete cascade,
  pupil_id uuid not null references pupils,
  status attendance_status,
  note text,
  note_shared_with_parent boolean not null default false,
  marked_by uuid references profiles,
  marked_at timestamptz,
  primary key (slot_id, pupil_id)
);

create table register_confirmations (
  teacher_id uuid references profiles,
  lesson_date date,
  confirmed_at timestamptz not null default now(),
  primary key (teacher_id, lesson_date)
);

create table cover_assignments (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references lesson_slots on delete cascade,
  covering_teacher_id uuid not null references profiles,
  created_by uuid references profiles
);

create table audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid references profiles,
  table_name text not null,
  row_key text not null,
  old_value jsonb,
  new_value jsonb
);

create table email_log (
  id uuid primary key default gen_random_uuid(),
  sent_at timestamptz not null default now(),
  sent_by uuid references profiles,
  pupil_ids uuid[] not null,
  subject text not null
);

create or replace function current_role_is(r app_role) returns boolean
language sql stable security definer as $$
  select exists (select 1 from profiles where id = auth.uid() and role = r)
$$;

alter table profiles enable row level security;
alter table pupils enable row level security;
alter table lesson_slots enable row level security;
alter table attendance enable row level security;
alter table register_confirmations enable row level security;
alter table audit_log enable row level security;

create policy profiles_self on profiles for select using (id = auth.uid() or current_role_is('office'));
create policy slots_teacher on lesson_slots for select using (teacher_id = auth.uid() or current_role_is('office'));
create policy slots_office_write on lesson_slots for all using (current_role_is('office')) with check (current_role_is('office'));
create policy att_teacher_read on attendance for select using (
  current_role_is('office') or exists (select 1 from lesson_slots s where s.id = slot_id and s.teacher_id = auth.uid())
  or exists (select 1 from parent_pupils pp where pp.pupil_id = attendance.pupil_id and pp.parent_id = auth.uid())
);
create policy att_teacher_write on attendance for update using (
  current_role_is('office') or exists (select 1 from lesson_slots s where s.id = slot_id and s.teacher_id = auth.uid())
);
create policy pupils_read on pupils for select using (
  current_role_is('office')
  or exists (select 1 from lesson_slots s where s.pupil_id = pupils.id and s.teacher_id = auth.uid())
  or exists (select 1 from parent_pupils pp where pp.pupil_id = pupils.id and pp.parent_id = auth.uid())
);
create policy conf_own on register_confirmations for all using (teacher_id = auth.uid() or current_role_is('office'))
  with check (teacher_id = auth.uid() or current_role_is('office'));
create policy audit_office on audit_log for select using (current_role_is('office'));
