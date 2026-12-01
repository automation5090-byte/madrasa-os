-- Exam seat numbers (أرقام الجلوس): staff-managed, published to parents.
create table public.exam_seats (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  term text not null check (char_length(term) between 2 and 80),
  seat_number integer not null check (seat_number > 0),
  room text check (char_length(room) <= 60),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, term, seat_number),
  unique (school_id, term, student_id),
  foreign key (student_id, school_id) references public.students(id, school_id) on delete cascade
);
create index exam_seats_school_term on public.exam_seats (school_id, term);
alter table public.exam_seats enable row level security;
create policy seats_staff_read on public.exam_seats for select to authenticated
  using (public.is_staff(school_id));
create policy seats_parent_read on public.exam_seats for select to authenticated
  using (published and exists (
    select 1 from public.parent_students ps
    where ps.student_id = exam_seats.student_id and ps.school_id = exam_seats.school_id
      and ps.parent_id in (select public.my_parent_ids())));
create policy seats_write on public.exam_seats for all to authenticated
  using (public.has_role(school_id, array['super_admin','school_admin','deputy_principal','student_affairs']::public.app_role[]))
  with check (public.has_role(school_id, array['super_admin','school_admin','deputy_principal','student_affairs']::public.app_role[]));
grant select, insert, update, delete on public.exam_seats to authenticated;
