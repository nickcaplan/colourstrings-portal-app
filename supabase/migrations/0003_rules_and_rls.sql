
alter table pupils drop column active;

create or replace function current_role_is(r app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = r)
$$;
revoke all on function current_role_is(app_role) from public;
grant execute on function current_role_is(app_role) to authenticated;

create or replace function can_work_slot(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lesson_slots s where s.id = sid and s.teacher_id = auth.uid())
      or exists (select 1 from cover_assignments c where c.slot_id = sid and c.covering_teacher_id = auth.uid())
$$;
revoke all on function can_work_slot(uuid) from public;
grant execute on function can_work_slot(uuid) to authenticated;

create table departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  head_id uuid references profiles
);
insert into departments (name) values
  ('Piano'), ('Flute'), ('Violin/Viola'), ('Cello/Bass'), ('Guitar'), ('Kindergarten');
alter table instruments add column department_id uuid references departments;
alter table classes add column department_id uuid references departments;

create table cancellations (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('day','lesson','class')),
  teacher_id uuid not null references profiles,
  lesson_date date not null,
  slot_id uuid references lesson_slots on delete cascade,
  class_id uuid references classes,
  reason text not null default '',
  email_parents boolean not null default false,
  created_by uuid not null references profiles default auth.uid(),
  created_at timestamptz not null default now(),
  check ((scope = 'lesson') = (slot_id is not null)),
  check ((scope = 'class') = (class_id is not null))
);
create index on cancellations (teacher_id, lesson_date);

create or replace function enforce_cancellation_rules() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lesson_date <= current_date then
    raise exception 'Only future dates can be cancelled';
  end if;
  if not current_role_is('office') and new.teacher_id <> auth.uid() then
    raise exception 'Teachers can only cancel their own lessons';
  end if;
  return new;
end $$;
create trigger cancellations_rules before insert on cancellations
  for each row execute function enforce_cancellation_rules();

create table absence_reports (
  id uuid primary key default gen_random_uuid(),
  pupil_id uuid not null references pupils,
  lesson_date date not null,
  reason text not null default '',
  reported_by uuid not null references profiles default auth.uid(),
  created_at timestamptz not null default now(),
  unique (pupil_id, lesson_date)
);

create or replace function enforce_absence_rules() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lesson_date <= current_date then
    raise exception 'Absences can only be reported for future dates';
  end if;
  return new;
end $$;
create trigger absence_rules before insert on absence_reports
  for each row execute function enforce_absence_rules();

alter table audit_log add column actor_role app_role;

create or replace function attendance_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare d date;
begin
  select lesson_date into d from lesson_slots where id = new.slot_id;
  if new.slot_id <> old.slot_id or new.pupil_id <> old.pupil_id then
    raise exception 'A mark cannot be moved to another lesson or pupil';
  end if;
  if d > current_date then
    raise exception 'Future lessons cannot be marked';
  end if;
  if not current_role_is('office') and d < current_date - 28 then
    raise exception 'Teachers can only edit the last 4 weeks. Ask the office.';
  end if;
  new.marked_by := auth.uid();
  new.marked_at := now();
  return new;
end $$;
create trigger attendance_guard before update on attendance
  for each row execute function attendance_guard();

create or replace function attendance_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (actor, actor_role, table_name, row_key, old_value, new_value)
  values (auth.uid(), (select role from profiles where id = auth.uid()), 'attendance',
          new.slot_id::text || '/' || new.pupil_id::text,
          jsonb_build_object('status', old.status, 'note', old.note, 'shared', old.note_shared_with_parent),
          jsonb_build_object('status', new.status, 'note', new.note, 'shared', new.note_shared_with_parent));
  return new;
end $$;
create trigger attendance_audit after update on attendance
  for each row when (old.status is distinct from new.status
                  or old.note is distinct from new.note
                  or old.note_shared_with_parent is distinct from new.note_shared_with_parent)
  execute function attendance_audit();

create or replace function confirmation_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lesson_date > current_date then raise exception 'Future registers cannot be confirmed'; end if;
  if exists (
    select 1 from lesson_slots s join attendance a on a.slot_id = s.id
    where s.teacher_id = new.teacher_id and s.lesson_date = new.lesson_date and a.status is null
  ) then raise exception 'Mark every lesson before confirming the register'; end if;
  return new;
end $$;
create trigger confirmation_guard before insert on register_confirmations
  for each row execute function confirmation_guard();

drop policy att_teacher_read on attendance;
drop policy att_teacher_write on attendance;
create policy att_read on attendance for select using (current_role_is('office') or can_work_slot(slot_id));
create policy att_update on attendance for update
  using (current_role_is('office') or can_work_slot(slot_id))
  with check (current_role_is('office') or can_work_slot(slot_id));
create policy att_insert_office on attendance for insert with check (current_role_is('office'));

create view parent_register as
  select a.slot_id, a.pupil_id, s.lesson_date, a.status,
         case when a.note_shared_with_parent then a.note end as shared_note
  from attendance a
  join lesson_slots s on s.id = a.slot_id
  join parent_pupils pp on pp.pupil_id = a.pupil_id and pp.parent_id = auth.uid()
  where a.status is not null;
grant select on parent_register to authenticated;

create policy slots_teacher_add on lesson_slots for insert with check (
  teacher_id = auth.uid()
  and lesson_date > current_date
  and exists (select 1 from lesson_slots o where o.teacher_id = auth.uid() and o.pupil_id = lesson_slots.pupil_id)
);
drop policy slots_teacher on lesson_slots;
create policy slots_read on lesson_slots for select using (
  teacher_id = auth.uid() or current_role_is('office') or can_work_slot(id)
);

alter table status_meaning enable row level security;
alter table terms enable row level security;
alter table term_dates enable row level security;
alter table parent_pupils enable row level security;
alter table classes enable row level security;
alter table class_teachers enable row level security;
alter table cover_assignments enable row level security;
alter table email_log enable row level security;
alter table instruments enable row level security;
alter table status_legacy_map enable row level security;
alter table departments enable row level security;
alter table cancellations enable row level security;
alter table absence_reports enable row level security;

create policy ref_read on status_meaning for select to authenticated using (true);
create policy ref_read on terms for select to authenticated using (true);
create policy ref_read on term_dates for select to authenticated using (true);
create policy ref_read on instruments for select to authenticated using (true);
create policy ref_read on departments for select to authenticated using (true);
create policy ref_office on terms for all using (current_role_is('office')) with check (current_role_is('office'));
create policy ref_office on term_dates for all using (current_role_is('office')) with check (current_role_is('office'));
create policy ref_office on instruments for all using (current_role_is('office')) with check (current_role_is('office'));
create policy ref_office on departments for all using (current_role_is('office')) with check (current_role_is('office'));

create policy office_only on status_legacy_map for all using (current_role_is('office')) with check (current_role_is('office'));

create policy profiles_office_write on profiles for all using (current_role_is('office')) with check (current_role_is('office'));
create policy pupils_office_write on pupils for all using (current_role_is('office')) with check (current_role_is('office'));
create policy parent_pupils_read on parent_pupils for select using (parent_id = auth.uid() or current_role_is('office'));
create policy parent_pupils_office on parent_pupils for all using (current_role_is('office')) with check (current_role_is('office'));
create policy pupils_read_class on pupils for select using (
  exists (select 1 from class_members m join class_teachers ct on ct.class_id = m.class_id
          where m.pupil_id = pupils.id and ct.teacher_id = auth.uid())
);

create policy classes_read on classes for select using (
  current_role_is('office')
  or exists (select 1 from class_teachers ct where ct.class_id = classes.id and ct.teacher_id = auth.uid())
);
create policy classes_office on classes for all using (current_role_is('office')) with check (current_role_is('office'));
create policy class_teachers_read on class_teachers for select using (teacher_id = auth.uid() or current_role_is('office'));
create policy class_teachers_office on class_teachers for all using (current_role_is('office')) with check (current_role_is('office'));
create policy class_members_office on class_members for all using (current_role_is('office')) with check (current_role_is('office'));

create policy cover_read on cover_assignments for select using (covering_teacher_id = auth.uid() or can_work_slot(slot_id) or current_role_is('office'));
create policy cover_office on cover_assignments for all using (current_role_is('office')) with check (current_role_is('office'));

create policy email_log_read on email_log for select using (current_role_is('office'));

create policy cx_read on cancellations for select using (teacher_id = auth.uid() or current_role_is('office'));
create policy cx_insert on cancellations for insert with check (teacher_id = auth.uid() or current_role_is('office'));
create or replace function parent_affected_by(tid uuid, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from parent_pupils pp join lesson_slots s on s.pupil_id = pp.pupil_id
                 where pp.parent_id = auth.uid() and s.teacher_id = tid and s.lesson_date = d)
$$;
revoke all on function parent_affected_by(uuid, date) from public;
grant execute on function parent_affected_by(uuid, date) to authenticated;
create policy cx_parent_read on cancellations for select using (parent_affected_by(teacher_id, lesson_date));

create policy absence_parent_insert on absence_reports for insert
  with check (reported_by = auth.uid() and exists (select 1 from parent_pupils pp where pp.pupil_id = absence_reports.pupil_id and pp.parent_id = auth.uid()));
create policy absence_parent_read on absence_reports for select using (
  exists (select 1 from parent_pupils pp where pp.pupil_id = absence_reports.pupil_id and pp.parent_id = auth.uid())
);
create policy absence_staff_read on absence_reports for select using (
  current_role_is('office')
  or exists (select 1 from lesson_slots s where s.pupil_id = absence_reports.pupil_id
             and s.lesson_date = absence_reports.lesson_date and s.teacher_id = auth.uid())
);
