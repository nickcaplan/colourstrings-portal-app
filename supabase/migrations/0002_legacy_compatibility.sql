
alter table profiles     add column legacy_teacher_id int unique;
alter table pupils       add column legacy_child_id   int unique;
alter table pupils       add column legacy_family_id  int;
alter table classes      add column legacy_class_id   int unique;
alter table lesson_slots add column legacy_lesson_id  int unique;
alter table attendance   add column legacy_register_id int unique;

create table class_members (
  class_id uuid references classes on delete cascade,
  pupil_id uuid references pupils on delete cascade,
  primary key (class_id, pupil_id)
);
alter table class_members enable row level security;
create policy class_members_read on class_members for select using (
  current_role_is('office')
  or exists (select 1 from class_teachers ct where ct.class_id = class_members.class_id and ct.teacher_id = auth.uid())
);

alter table classes add column day text, add column time_text text, add column room text,
                    add column class_year text, add column location text, add column archived boolean not null default false;

create table instruments (id uuid primary key default gen_random_uuid(), legacy_subject_id int unique, name text not null);
alter table lesson_slots add column instrument_id uuid references instruments;

create table status_legacy_map (
  legacy_text text primary key,
  status attendance_status,
  reviewed boolean not null default false
);
insert into status_legacy_map (legacy_text, status) values
  ('', null), ('Present','present'), ('Present Online','present_online'), ('Late','late'), ('Excused','excused'),
  ('Absent','absent'), ('Rearranged','rearranged'), ('Deputy','deputy'), ('Cancelled','cancelled'), ('N/A','not_applicable');

alter table pupils add column archived boolean not null default false;
