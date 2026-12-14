insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-attachments',
  'task-attachments',
  false,
  52428800,
  array[
    'image/jpeg','image/png','image/webp',
    'application/pdf',
    'text/csv',
    'application/json',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 52428800,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null check (char_length(name) between 2 and 80),
  color text not null,
  icon text not null,
  primary key (user_id, id)
);

create table if not exists public.activity_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  domain text not null check (domain in ('health', 'work', 'travel')),
  title text not null check (char_length(title) between 2 and 100),
  occurred_at timestamptz not null,
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  metric_values jsonb not null default '{}'::jsonb,
  rating smallint check (rating is null or rating between 1 and 5),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.user_support_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete restrict,
  target_user_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 10 and 500),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  ended_at timestamptz,
  check (admin_id <> target_user_id)
);

create unique index if not exists user_support_sessions_one_active_per_admin
  on public.user_support_sessions (admin_id)
  where ended_at is null;

create table if not exists public.user_support_audit_logs (
  id uuid primary key default gen_random_uuid(),
  support_session_id uuid not null references public.user_support_sessions(id) on delete restrict,
  admin_id uuid not null references auth.users(id) on delete restrict,
  target_user_id uuid not null references auth.users(id) on delete restrict,
  table_name text not null,
  operation text not null check (operation in ('INSERT', 'UPDATE', 'DELETE', 'START', 'END')),
  record_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists user_support_audit_logs_session_created_idx
  on public.user_support_audit_logs (support_session_id, created_at desc);

create or replace function public.current_user_support_session_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select session.id
  from public.user_support_sessions session
  where session.admin_id = (select auth.uid())
    and session.ended_at is null
    and session.expires_at > now()
  order by session.started_at desc
  limit 1;
$$;

create or replace function public.current_user_support_target_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select session.target_user_id
  from public.user_support_sessions session
  where session.id = public.current_user_support_session_id();
$$;

create or replace function public.effective_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_support_target_id(), (select auth.uid()));
$$;

create table if not exists public.tasks (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  title text not null check (char_length(title) between 2 and 100),
  description text not null default '' check (char_length(description) <= 500),
  priority text not null check (priority in ('low', 'medium', 'high')),
  category_id text,
  due_date timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  has_reminder boolean not null default false,
  reminder_minutes_before integer not null default 0,
  reminder_recurrence text not null default 'none',
  reminder_target text not null default 'start',
  reminder_at timestamptz,
  location text not null default '',
  domain_details jsonb not null default '{}'::jsonb,
  task_recurrence text not null default 'none',
  task_recurrence_interval integer not null default 1,
  task_recurrence_dates jsonb not null default '[]'::jsonb,
  recurrence_anchor_at timestamptz,
  recurrence_series_id text,
  recurrence_stopped boolean not null default false,
  task_recurrence_count integer not null default 1,
  recurrence_index integer not null default 0,
  recurrence_until date,
  sub_tasks jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  visibility text not null default 'personal'
    check (visibility in ('personal', 'department', 'private')),
  assigned_member_ids jsonb not null default '[]'::jsonb,
  target_department_ids jsonb not null default '[]'::jsonb,
  member_confirmations jsonb not null default '{}'::jsonb,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, id)
);

alter table public.tasks
  add column if not exists starts_at timestamptz,
  add column if not exists ends_at timestamptz,
  add column if not exists reminder_minutes_before integer not null default 0,
  add column if not exists reminder_recurrence text not null default 'none',
  add column if not exists reminder_target text not null default 'start',
  add column if not exists reminder_at timestamptz,
  add column if not exists location text not null default '',
  add column if not exists domain_details jsonb not null default '{}'::jsonb,
  add column if not exists task_recurrence text not null default 'none',
  add column if not exists task_recurrence_interval integer not null default 1,
  add column if not exists task_recurrence_dates jsonb not null default '[]'::jsonb,
  add column if not exists recurrence_anchor_at timestamptz,
  add column if not exists recurrence_series_id text,
  add column if not exists recurrence_stopped boolean not null default false,
  add column if not exists task_recurrence_count integer not null default 1,
  add column if not exists recurrence_index integer not null default 0,
  add column if not exists recurrence_until date;

update public.tasks
set reminder_target = 'dueDate'
where has_reminder
  and starts_at is null
  and ends_at is null
  and due_date is not null
  and reminder_target = 'start';

update public.tasks
set reminder_recurrence = 'none'
where reminder_recurrence = 'permanent';

alter table public.tasks
  drop constraint if exists tasks_task_recurrence_check;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_reminder_recurrence_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_reminder_recurrence_check
      check (reminder_recurrence in ('none', 'daily', 'every_2_days', 'weekly'));
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_task_recurrence_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_task_recurrence_check
      check (task_recurrence in (
        'none', 'daily', 'every_n_days', 'weekly', 'monthly', 'yearly', 'selected_dates'
      ));
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_task_recurrence_interval_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_task_recurrence_interval_check
      check (task_recurrence_interval between 1 and 365);
  end if;
end;
$$;

alter table public.tasks
  drop constraint if exists tasks_user_category_fkey;

alter table public.tasks
  drop constraint if exists tasks_user_id_category_id_fkey;

alter table public.tasks
  add constraint tasks_user_category_fkey
  foreign key (user_id, category_id)
  references public.categories(user_id, id);

create index if not exists tasks_user_due_date_idx
  on public.tasks (user_id, due_date)
  where completed = false;

create index if not exists activity_entries_user_domain_date_idx
  on public.activity_entries (user_id, domain, occurred_at desc);

alter table public.categories enable row level security;
alter table public.tasks enable row level security;
alter table public.activity_entries enable row level security;

drop policy if exists "Users manage their own categories" on public.categories;
create policy "Users manage their own categories"
  on public.categories
  for all
  to authenticated
  using (public.effective_user_id() = user_id)
  with check (public.effective_user_id() = user_id);

drop policy if exists "Users manage their own tasks" on public.tasks;
create policy "Users manage their own tasks"
  on public.tasks
  for all
  to authenticated
  using (public.effective_user_id() = user_id)
  with check (public.effective_user_id() = user_id);

drop policy if exists "Users manage their own activity entries" on public.activity_entries;
create policy "Users manage their own activity entries"
  on public.activity_entries
  for all
  to authenticated
  using (public.effective_user_id() = user_id)
  with check (public.effective_user_id() = user_id);

revoke all on public.categories, public.tasks, public.activity_entries from anon;
grant select, insert, update, delete on public.categories, public.tasks, public.activity_entries to authenticated;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.organization_memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'admin', 'member')),
  status text not null default 'active'
    check (status in ('active', 'suspended')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table if not exists public.department_memberships (
  organization_id uuid not null,
  department_id uuid not null,
  user_id uuid not null,
  role text not null default 'member'
    check (role in ('manager', 'member', 'employee', 'secretary', 'accountant', 'student')),
  status text not null default 'active'
    check (status in ('active', 'suspended')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (department_id, user_id),
  foreign key (organization_id, department_id)
    references public.departments(organization_id, id) on delete cascade,
  foreign key (organization_id, user_id)
    references public.organization_memberships(organization_id, user_id) on delete cascade
);

alter table public.department_memberships
  drop constraint if exists department_memberships_role_check;
alter table public.department_memberships
  add constraint department_memberships_role_check
  check (role in ('manager', 'member', 'employee', 'secretary', 'accountant', 'student'));

create table if not exists public.workspace_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_note text not null default ''
    check (char_length(request_note) <= 500),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  assigned_department_id uuid references public.departments(id) on delete set null,
  assigned_role text check (assigned_role is null or assigned_role in ('member', 'manager', 'employee', 'student')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  ),
  check (
    (status = 'approved' and assigned_department_id is not null and assigned_role is not null)
    or status <> 'approved'
  )
);

create unique index if not exists workspace_access_requests_one_pending_per_user
  on public.workspace_access_requests (user_id)
  where status = 'pending';

create index if not exists workspace_access_requests_admin_queue_idx
  on public.workspace_access_requests (created_at)
  where status = 'pending';

create table if not exists public.platform_super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Utilizator'
    check (char_length(display_name) between 2 and 100),
  email text,
  email_verified_at timestamptz,
  phone text check (phone is null or char_length(phone) <= 32),
  address text check (address is null or char_length(address) <= 500),
  avatar_url text,
  phone_verified_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_profiles
  add column if not exists email text,
  add column if not exists email_verified_at timestamptz,
  add column if not exists address text,
  add column if not exists avatar_url text,
  add column if not exists phone_verified_at timestamptz;

create table if not exists public.department_tasks (
  id text primary key,
  organization_id uuid not null,
  department_id uuid not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  assigned_to uuid references auth.users(id) on delete set null,
  title text not null check (char_length(title) between 2 and 100),
  description text not null default '' check (char_length(description) <= 2000),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high')),
  category_id text,
  due_date timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  has_reminder boolean not null default false,
  reminder_minutes_before integer not null default 0,
  reminder_recurrence text not null default 'none',
  reminder_target text not null default 'start',
  reminder_at timestamptz,
  task_recurrence text not null default 'none',
  task_recurrence_interval integer not null default 1,
  task_recurrence_dates jsonb not null default '[]'::jsonb,
  recurrence_anchor_at timestamptz,
  recurrence_series_id text,
  recurrence_stopped boolean not null default false,
  task_recurrence_count integer not null default 1,
  recurrence_index integer not null default 0,
  recurrence_until date,
  sub_tasks jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  visibility text not null default 'department'
    check (visibility in ('department', 'private', 'cross_department')),
  assigned_member_ids jsonb not null default '[]'::jsonb,
  target_department_ids jsonb not null default '[]'::jsonb,
  member_confirmations jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  completed boolean not null default false,
  completed_at timestamptz,
  manager_review_status text not null default 'approved'
    check (manager_review_status in ('pending', 'approved', 'declined')),
  manager_reviewed_by uuid references auth.users(id) on delete set null,
  manager_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint department_tasks_status_completed_check
    check ((status = 'completed') = completed),
  constraint department_tasks_task_recurrence_check
    check (task_recurrence in (
      'none', 'daily', 'every_n_days', 'weekly', 'monthly', 'yearly', 'selected_dates'
    )),
  constraint department_tasks_task_recurrence_interval_check
    check (task_recurrence_interval between 1 and 365),
  constraint department_tasks_reminder_minutes_before_check
    check (reminder_minutes_before between 0 and 525600),
  unique (id, organization_id, department_id),
  foreign key (organization_id, department_id)
    references public.departments(organization_id, id) on delete cascade
);

alter table public.department_tasks
  add column if not exists category_id text,
  add column if not exists starts_at timestamptz,
  add column if not exists ends_at timestamptz,
  add column if not exists has_reminder boolean not null default false,
  add column if not exists reminder_minutes_before integer not null default 0,
  add column if not exists reminder_recurrence text not null default 'none',
  add column if not exists reminder_target text not null default 'start',
  add column if not exists reminder_at timestamptz,
  add column if not exists location text not null default '',
  add column if not exists domain_details jsonb not null default '{}'::jsonb,
  add column if not exists task_recurrence text not null default 'none',
  add column if not exists task_recurrence_interval integer not null default 1,
  add column if not exists task_recurrence_dates jsonb not null default '[]'::jsonb,
  add column if not exists recurrence_anchor_at timestamptz,
  add column if not exists recurrence_series_id text,
  add column if not exists recurrence_stopped boolean not null default false,
  add column if not exists task_recurrence_count integer not null default 1,
  add column if not exists recurrence_index integer not null default 0,
  add column if not exists manager_review_status text not null default 'approved'
    check (manager_review_status in ('pending', 'approved', 'declined')),
  add column if not exists manager_reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists manager_reviewed_at timestamptz,
  add column if not exists recurrence_until date,
  add column if not exists sub_tasks jsonb not null default '[]'::jsonb,
  add column if not exists attachments jsonb not null default '[]'::jsonb,
  add column if not exists visibility text not null default 'department',
  add column if not exists assigned_member_ids jsonb not null default '[]'::jsonb,
  add column if not exists target_department_ids jsonb not null default '[]'::jsonb,
  add column if not exists member_confirmations jsonb not null default '{}'::jsonb,
  add column if not exists status text not null default 'pending',
  add column if not exists completed_at timestamptz;

update public.department_tasks
set status = 'completed',
    completed_at = coalesce(completed_at, updated_at)
where completed
  and (status <> 'completed' or completed_at is null);

update public.department_tasks
set status = 'pending',
    completed_at = null
where not completed
  and status = 'completed';

alter table public.department_tasks
  drop constraint if exists department_tasks_task_recurrence_check;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'department_tasks_status_completed_check'
      and conrelid = 'public.department_tasks'::regclass
  ) then
    alter table public.department_tasks
      add constraint department_tasks_status_completed_check
      check ((status = 'completed') = completed);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'department_tasks_status_check'
      and conrelid = 'public.department_tasks'::regclass
  ) then
    alter table public.department_tasks
      add constraint department_tasks_status_check
      check (status in ('pending', 'in_progress', 'completed', 'cancelled'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'department_tasks_task_recurrence_check'
      and conrelid = 'public.department_tasks'::regclass
  ) then
    alter table public.department_tasks
      add constraint department_tasks_task_recurrence_check
      check (task_recurrence in (
        'none', 'daily', 'every_n_days', 'weekly', 'monthly', 'yearly', 'selected_dates'
      ));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'department_tasks_task_recurrence_interval_check'
      and conrelid = 'public.department_tasks'::regclass
  ) then
    alter table public.department_tasks
      add constraint department_tasks_task_recurrence_interval_check
      check (task_recurrence_interval between 1 and 365);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'department_tasks_reminder_minutes_before_check'
      and conrelid = 'public.department_tasks'::regclass
  ) then
    alter table public.department_tasks
      add constraint department_tasks_reminder_minutes_before_check
      check (reminder_minutes_before between 0 and 525600);
  end if;
end;
$$;

create table if not exists public.department_task_change_requests (
  id text primary key,
  organization_id uuid not null,
  department_id uuid not null,
  task_id text not null,
  requester_id uuid not null references auth.users(id) on delete cascade,
  target_user_id uuid not null references auth.users(id) on delete cascade,
  proposed_changes jsonb not null
    check (
      jsonb_typeof(proposed_changes) = 'object'
      and proposed_changes <> '{}'::jsonb
      and proposed_changes - array['title', 'description', 'priority', 'due_date'] = '{}'::jsonb
    ),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  review_note text not null default '' check (char_length(review_note) <= 1000),
  responded_by uuid references auth.users(id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check (requester_id <> target_user_id),
  check (
    (status = 'pending' and responded_by is null and responded_at is null)
    or (status <> 'pending' and responded_by is not null and responded_at is not null)
  ),
  foreign key (organization_id, department_id)
    references public.departments(organization_id, id) on delete cascade,
  foreign key (task_id, organization_id, department_id)
    references public.department_tasks(id, organization_id, department_id) on delete cascade
);

create table if not exists public.organization_audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 2 and 80),
  entity_type text not null check (char_length(entity_type) between 2 and 80),
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists department_memberships_user_idx
  on public.department_memberships (user_id, department_id)
  where status = 'active';

create index if not exists department_tasks_department_updated_idx
  on public.department_tasks (department_id, updated_at desc);

create index if not exists department_task_change_requests_target_idx
  on public.department_task_change_requests (target_user_id, status, created_at desc);

create index if not exists organization_audit_logs_org_created_idx
  on public.organization_audit_logs (organization_id, created_at desc);

create table if not exists public.workspace_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.departments(id) on delete cascade,
  kind text not null check (kind in ('direct', 'group', 'department')),
  title text not null check (char_length(title) between 1 and 120),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_conversation_members (
  conversation_id uuid not null references public.workspace_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  added_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.workspace_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.workspace_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(body) <= 5000),
  attachments jsonb not null default '[]'::jsonb,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_meetings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.workspace_conversations(id) on delete cascade,
  department_id uuid references public.departments(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(title) between 2 and 120),
  join_url text,
  scheduled_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists workspace_messages_conversation_created_idx
  on public.workspace_messages (conversation_id, created_at desc);

create or replace function public.is_platform_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_super_admins admin
    where admin.user_id = (select auth.uid())
  ) and not exists (
    select 1
    from public.user_support_sessions session
    where session.admin_id = (select auth.uid())
      and session.ended_at is null
  );
$$;

create or replace function public.search_users_for_support(search_term text)
returns table (
  user_id uuid,
  display_name text,
  email text,
  phone text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_super_admin() then
    raise exception 'Only platform administrators can search users for support';
  end if;

  return query
  select profile.user_id, profile.display_name, profile.email, profile.phone
  from public.user_profiles profile
  where profile.user_id <> (select auth.uid())
    and not exists (
      select 1 from public.platform_super_admins admin
      where admin.user_id = profile.user_id
    )
    and (
      coalesce(btrim(search_term), '') = ''
      or profile.display_name ilike '%' || btrim(search_term) || '%'
      or profile.email ilike '%' || btrim(search_term) || '%'
    )
  order by profile.display_name
  limit 50;
end;
$$;

create or replace function public.begin_user_support(target_user_id uuid, support_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_session_id uuid;
begin
  if not exists (
    select 1 from public.platform_super_admins admin
    where admin.user_id = (select auth.uid())
  ) then
    raise exception 'Only platform administrators can start support sessions';
  end if;
  update public.user_support_sessions session
  set ended_at = now()
  where session.admin_id = (select auth.uid())
    and session.ended_at is null
    and session.expires_at <= now();
  if not public.is_platform_super_admin() then
    raise exception 'End the active support session before starting another';
  end if;
  if target_user_id = (select auth.uid()) then
    raise exception 'Choose another user for a support session';
  end if;
  if char_length(btrim(coalesce(support_reason, ''))) < 10
    or char_length(btrim(support_reason)) > 500 then
    raise exception 'A support reason of 10 to 500 characters is required';
  end if;
  if not exists (
    select 1 from public.user_profiles profile
    where profile.user_id = target_user_id
  ) then
    raise exception 'The selected user profile was not found';
  end if;
  if exists (
    select 1 from public.platform_super_admins admin
    where admin.user_id = target_user_id
  ) then
    raise exception 'Support sessions cannot target another platform administrator';
  end if;
  if public.current_user_support_session_id() is not null then
    raise exception 'End the active support session before starting another';
  end if;

  insert into public.user_support_sessions (admin_id, target_user_id, reason)
  values ((select auth.uid()), target_user_id, btrim(support_reason))
  returning id into new_session_id;

  insert into public.user_support_audit_logs (
    support_session_id, admin_id, target_user_id, table_name,
    operation, record_id, after_data
  ) values (
    new_session_id, (select auth.uid()), target_user_id, 'user_support_sessions',
    'START', new_session_id::text, jsonb_build_object('reason', btrim(support_reason))
  );
  return new_session_id;
end;
$$;

create or replace function public.end_user_support(support_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  support_session public.user_support_sessions;
begin
  select * into support_session
  from public.user_support_sessions session
  where session.id = support_session_id
    and session.admin_id = (select auth.uid())
  for update;

  if not found then
    raise exception 'Support session not found';
  end if;
  if support_session.ended_at is null then
    update public.user_support_sessions session
    set ended_at = now()
    where session.id = support_session_id;

    insert into public.user_support_audit_logs (
      support_session_id, admin_id, target_user_id, table_name,
      operation, record_id, before_data
    ) values (
      support_session_id, (select auth.uid()), support_session.target_user_id,
      'user_support_sessions', 'END', support_session_id::text,
      jsonb_build_object('expires_at', support_session.expires_at)
    );
  end if;
end;
$$;

create or replace function public.get_active_user_support()
returns table (
  session_id uuid,
  target_user_id uuid,
  display_name text,
  email text,
  expires_at timestamptz,
  reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  select session.id, session.target_user_id, profile.display_name,
    profile.email, session.expires_at, session.reason
  from public.user_support_sessions session
  join public.user_profiles profile on profile.user_id = session.target_user_id
  where session.admin_id = (select auth.uid())
    and session.ended_at is null;
$$;

create or replace function public.is_organization_member(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_super_admin()
    or exists (
      select 1
      from public.organization_memberships membership
      where membership.organization_id = target_organization_id
        and membership.user_id = public.effective_user_id()
        and membership.status = 'active'
    );
$$;

create or replace function public.can_manage_organization(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_super_admin()
    or exists (
      select 1
      from public.organization_memberships membership
      where membership.organization_id = target_organization_id
        and membership.user_id = public.effective_user_id()
        and membership.status = 'active'
        and membership.role in ('owner', 'admin')
    );
$$;

create or replace function public.is_department_member(target_department_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_super_admin()
    or exists (
      select 1
      from public.department_memberships membership
      where membership.department_id = target_department_id
        and membership.user_id = public.effective_user_id()
        and membership.status = 'active'
    );
$$;

create or replace function public.can_manage_department(target_department_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_super_admin()
    or exists (
      select 1
      from public.department_memberships membership
      where membership.department_id = target_department_id
        and membership.user_id = public.effective_user_id()
        and membership.status = 'active'
        and membership.role = 'manager'
    )
    or exists (
      select 1
      from public.departments department
      join public.organization_memberships membership
        on membership.organization_id = department.organization_id
      where department.id = target_department_id
        and membership.user_id = public.effective_user_id()
        and membership.status = 'active'
        and membership.role in ('owner', 'admin')
    );
$$;

create or replace function public.can_view_user_profile(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_user_id = public.effective_user_id()
    or public.is_platform_super_admin()
    or exists (
      select 1
      from public.department_memberships current_membership
      join public.department_memberships target_membership
        on target_membership.department_id = current_membership.department_id
      where current_membership.user_id = public.effective_user_id()
        and current_membership.status = 'active'
        and target_membership.user_id = target_user_id
        and target_membership.status = 'active'
    )
    or exists (
      select 1
      from public.organization_memberships current_membership
      join public.organization_memberships target_membership
        on target_membership.organization_id = current_membership.organization_id
      where current_membership.user_id = public.effective_user_id()
        and current_membership.status = 'active'
        and current_membership.role in ('owner', 'admin')
        and target_membership.user_id = target_user_id
        and target_membership.status = 'active'
    );
$$;

create or replace function public.can_access_department_task(target_task_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.department_tasks task
    where task.id = target_task_id
      and public.is_department_member(task.department_id)
  );
$$;

create or replace function public.add_user_to_department(
  target_organization_id uuid,
  target_department_id uuid,
  target_email text,
  target_role text default 'member'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_role not in ('manager', 'member', 'employee', 'secretary', 'accountant', 'student') then
    raise exception 'Invalid department role';
  end if;
  if not public.can_manage_organization(target_organization_id)
    and not public.can_manage_department(target_department_id) then
    raise exception 'You cannot manage this department';
  end if;
  if target_role = 'manager'
    and not public.can_manage_organization(target_organization_id) then
    raise exception 'Only organization admins can assign department managers';
  end if;
  if not exists (
    select 1 from public.departments department
    where department.id = target_department_id
      and department.organization_id = target_organization_id
  ) then
    raise exception 'Department does not belong to this organization';
  end if;

  select profile.user_id into target_user_id
  from public.user_profiles profile
  where lower(profile.email) = lower(btrim(target_email))
    and profile.email_verified_at is not null
  limit 1;
  if target_user_id is null then
    raise exception 'No registered account with a verified email was found';
  end if;

  if not public.can_manage_organization(target_organization_id)
    and not exists (
      select 1 from public.organization_memberships membership
      where membership.organization_id = target_organization_id
        and membership.user_id = target_user_id
        and membership.status = 'active'
    ) then
    raise exception 'An organization admin must add this user to the organization first';
  end if;

  insert into public.organization_memberships (
    organization_id, user_id, role, status, added_by
  ) values (
    target_organization_id, target_user_id, 'member', 'active', auth.uid()
  )
  on conflict (organization_id, user_id) do update
  set status = 'active',
      added_by = auth.uid()
  where public.can_manage_organization(target_organization_id);

  insert into public.department_memberships (
    organization_id, department_id, user_id, role, status, added_by
  ) values (
    target_organization_id, target_department_id, target_user_id,
    target_role, 'active', auth.uid()
  )
  on conflict (department_id, user_id) do update
  set role = excluded.role,
      status = 'active',
      added_by = auth.uid();

  insert into public.organization_audit_logs (
    organization_id, department_id, actor_id, action, entity_type, entity_id, details
  ) values (
    target_organization_id, target_department_id, auth.uid(),
    'department_member.added', 'department_membership', target_user_id::text,
    jsonb_build_object('role', target_role)
  );
  return target_user_id;
end;
$$;

create or replace function public.remove_user_from_department(
  target_organization_id uuid,
  target_department_id uuid,
  target_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if target_user_id = public.effective_user_id() then
    raise exception 'You cannot remove your own department access';
  end if;
  if not public.can_manage_organization(target_organization_id)
    and not public.can_manage_department(target_department_id) then
    raise exception 'You cannot manage this department';
  end if;

  delete from public.department_memberships membership
  where membership.organization_id = target_organization_id
    and membership.department_id = target_department_id
    and membership.user_id = target_user_id;
  if not found then
    raise exception 'User is not a member of this department';
  end if;

  if not exists (
    select 1 from public.department_memberships membership
    where membership.organization_id = target_organization_id
      and membership.user_id = target_user_id
      and membership.status = 'active'
  ) then
    delete from public.organization_memberships membership
    where membership.organization_id = target_organization_id
      and membership.user_id = target_user_id
      and membership.role = 'member';
  end if;

  insert into public.organization_audit_logs (
    organization_id, department_id, actor_id, action, entity_type, entity_id
  ) values (
    target_organization_id, target_department_id, auth.uid(),
    'department_member.removed', 'department_membership', target_user_id::text
  );
end;
$$;

create or replace function public.seed_organization_departments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.organization_memberships (
    organization_id, user_id, role, status, added_by
  ) values (
    new.id, new.created_by, 'owner', 'active', new.created_by
  );

  insert into public.departments (organization_id, name)
  values
    (new.id, 'Secretariat'),
    (new.id, 'Resurse umane'),
    (new.id, 'Studenți'),
    (new.id, 'Finanțare');

  insert into public.department_memberships (
    organization_id, department_id, user_id, role, status, added_by
  )
  select new.id, department.id, new.created_by, 'manager', 'active', new.created_by
  from public.departments department
  where department.organization_id = new.id;

  insert into public.organization_audit_logs (
    organization_id, actor_id, action, entity_type, entity_id, details
  ) values (
    new.id, new.created_by, 'organization.created', 'organization',
    new.id::text, jsonb_build_object('name', new.name)
  );

  return new;
end;
$$;

create or replace function public.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
begin
  profile_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Utilizator'
  );
  if char_length(profile_name) < 2 then
    profile_name := 'Utilizator';
  end if;

  if tg_op = 'INSERT' then
    insert into public.user_profiles (user_id, display_name, email, email_verified_at)
    values (new.id, profile_name, lower(new.email), new.email_confirmed_at)
    on conflict (user_id) do nothing;
  else
    update public.user_profiles
    set email = lower(new.email),
        email_verified_at = new.email_confirmed_at,
        updated_at = now()
    where user_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists auth_user_profile_created on auth.users;
create trigger auth_user_profile_created
after insert or update on auth.users
for each row execute function public.create_user_profile();

with profile_names as (
  select
    users.id,
    lower(users.email) as email,
    users.email_confirmed_at,
    coalesce(
      nullif(btrim(users.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(users.email, ''), '@', 1), ''),
      'Utilizator'
    ) as display_name
  from auth.users users
)
insert into public.user_profiles (user_id, display_name)
select
  profile_names.id,
  case
    when char_length(profile_names.display_name) >= 2 then profile_names.display_name
    else 'Utilizator'
  end
from profile_names
on conflict (user_id) do nothing;

update public.user_profiles profile
set email = lower(users.email),
    email_verified_at = users.email_confirmed_at
from auth.users users
where profile.user_id = users.id
  and (
    profile.email is distinct from lower(users.email)
    or profile.email_verified_at is distinct from users.email_confirmed_at
  );

drop trigger if exists organizations_seed_departments on public.organizations;
create trigger organizations_seed_departments
after insert on public.organizations
for each row execute function public.seed_organization_departments();

create or replace function public.log_department_task_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_action text;
  task_row public.department_tasks;
  event_details jsonb;
begin
  if tg_op = 'DELETE' then
    task_row := old;
    event_action := 'department_task.deleted';
    event_details := jsonb_build_object('title', old.title);
  elsif tg_op = 'INSERT' then
    task_row := new;
    event_action := 'department_task.created';
    event_details := jsonb_build_object('title', new.title);
  else
    task_row := new;
    event_action := 'department_task.updated';
    event_details := jsonb_build_object(
      'before', jsonb_build_object(
        'title', old.title,
        'priority', old.priority,
        'due_date', old.due_date,
        'status', old.status
      ),
      'after', jsonb_build_object(
        'title', new.title,
        'priority', new.priority,
        'due_date', new.due_date,
        'status', new.status
      )
    );
  end if;

  insert into public.organization_audit_logs (
    organization_id, department_id, actor_id, action, entity_type, entity_id, details
  ) values (
    task_row.organization_id, task_row.department_id, (select auth.uid()),
    event_action, 'department_task', task_row.id, event_details
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists department_tasks_audit on public.department_tasks;
create trigger department_tasks_audit
after insert or update or delete on public.department_tasks
for each row execute function public.log_department_task_change();

create or replace function public.log_department_task_change_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.organization_audit_logs (
    organization_id, department_id, actor_id, action, entity_type, entity_id, details
  ) values (
    new.organization_id, new.department_id, new.requester_id,
    'department_task_change.submitted', 'department_task_change_request', new.id,
    jsonb_build_object(
      'task_id', new.task_id,
      'target_user_id', new.target_user_id,
      'proposed_changes', new.proposed_changes
    )
  );
  return new;
end;
$$;

drop trigger if exists department_task_change_requests_audit
  on public.department_task_change_requests;
create trigger department_task_change_requests_audit
after insert on public.department_task_change_requests
for each row execute function public.log_department_task_change_request();

create or replace function public.respond_to_department_task_change(
  request_id text,
  accept_change boolean,
  response_note text default ''
)
returns setof public.department_task_change_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  change_request public.department_task_change_requests;
  next_status text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if accept_change is null then
    raise exception 'A response decision is required';
  end if;
  if char_length(coalesce(response_note, '')) > 1000 then
    raise exception 'Response note is too long';
  end if;

  select * into change_request
  from public.department_task_change_requests
  where id = request_id
  for update;

  if not found then
    raise exception 'Change request not found';
  end if;
  if change_request.status <> 'pending' then
    if change_request.responded_by = public.effective_user_id()
      and change_request.status = case when accept_change then 'accepted' else 'declined' end then
      return next change_request;
      return;
    end if;
    raise exception 'Change request is no longer pending';
  end if;
  if change_request.target_user_id <> public.effective_user_id() then
    raise exception 'Only the requested user can review this request';
  end if;
  if not public.is_department_member(change_request.department_id) then
    raise exception 'The recipient no longer belongs to this department';
  end if;

  next_status := case when accept_change then 'accepted' else 'declined' end;

  if accept_change then
    update public.department_tasks task
    set
      title = coalesce(change_request.proposed_changes ->> 'title', task.title),
      description = coalesce(change_request.proposed_changes ->> 'description', task.description),
      priority = coalesce(change_request.proposed_changes ->> 'priority', task.priority),
      due_date = case
        when change_request.proposed_changes ? 'due_date'
          then nullif(change_request.proposed_changes ->> 'due_date', '')::timestamptz
        else task.due_date
      end,
      updated_at = now()
    where task.id = change_request.task_id
      and task.organization_id = change_request.organization_id;
  end if;

  update public.department_task_change_requests request
  set
    status = next_status,
    review_note = coalesce(response_note, ''),
    responded_by = public.effective_user_id(),
    responded_at = now()
  where request.id = request_id
  returning * into change_request;

  insert into public.organization_audit_logs (
    organization_id, department_id, actor_id, action, entity_type, entity_id, details
  ) values (
    change_request.organization_id, change_request.department_id, auth.uid(),
    'department_task_change.' || next_status, 'department_task_change_request',
    change_request.id,
    jsonb_build_object(
      'task_id', change_request.task_id,
      'requester_id', change_request.requester_id,
      'target_user_id', change_request.target_user_id,
      'review_note', change_request.review_note
    )
  );

  return next change_request;
end;
$$;

create or replace function public.set_department_task_status(
  target_task_id text,
  next_status text
)
returns public.department_tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  task_row public.department_tasks;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if next_status not in ('pending', 'in_progress', 'completed', 'cancelled') then
    raise exception 'Unsupported task status';
  end if;

  select * into task_row
  from public.department_tasks task
  where task.id = target_task_id
  for update;
  if not found then
    raise exception 'Task not found';
  end if;
  if not public.is_department_member(task_row.department_id) then
    raise exception 'You are not a member of this department';
  end if;
  if task_row.manager_review_status = 'pending' then
    raise exception 'A department manager must review this task first';
  end if;
  if not (
    public.can_manage_department(task_row.department_id)
    or task_row.created_by = public.effective_user_id()
    or task_row.assigned_to = public.effective_user_id()
    or task_row.assigned_to is null
  ) then
    raise exception 'Only the assignee, creator, or a department manager can update this task';
  end if;

  update public.department_tasks task
  set status = next_status,
      completed = (next_status = 'completed'),
      completed_at = case
        when next_status = 'completed' then coalesce(task.completed_at, now())
        else null
      end,
      updated_at = now()
  where task.id = target_task_id
  returning * into task_row;

  return task_row;
end;
$$;

create or replace function public.review_department_task_submission(
  target_task_id text,
  accept_submission boolean,
  response_note text default ''
)
returns public.department_tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  task_row public.department_tasks;
  next_review_status text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if accept_submission is null then
    raise exception 'A review decision is required';
  end if;
  if char_length(coalesce(response_note, '')) > 1000 then
    raise exception 'Response note is too long';
  end if;

  select * into task_row
  from public.department_tasks task
  where task.id = target_task_id
  for update;
  if not found then
    raise exception 'Task not found';
  end if;
  if not exists (
    select 1
    from public.department_memberships membership
    where membership.department_id = task_row.department_id
      and membership.user_id = public.effective_user_id()
      and membership.role = 'manager'
      and membership.status = 'active'
  ) then
    raise exception 'Only an active department manager can review this task';
  end if;
  if task_row.manager_review_status <> 'pending' then
    if task_row.manager_reviewed_by = public.effective_user_id()
      and task_row.manager_review_status = case when accept_submission then 'approved' else 'declined' end then
      return task_row;
    end if;
    raise exception 'This task has already been reviewed';
  end if;

  next_review_status := case when accept_submission then 'approved' else 'declined' end;
  update public.department_tasks task
  set manager_review_status = next_review_status,
      manager_reviewed_by = public.effective_user_id(),
      manager_reviewed_at = now(),
      status = case when accept_submission then 'pending' else 'cancelled' end,
      completed = false,
      completed_at = null,
      updated_at = now()
  where task.id = target_task_id
  returning * into task_row;

  insert into public.organization_audit_logs (
    organization_id, department_id, actor_id, action, entity_type, entity_id, details
  ) values (
    task_row.organization_id, task_row.department_id, auth.uid(),
    'department_task_submission.' || next_review_status,
    'department_task', task_row.id,
    jsonb_build_object('title', task_row.title, 'response_note', btrim(coalesce(response_note, '')))
  );
  return task_row;
end;
$$;

create or replace function public.confirm_department_task_member(
  target_task_id text
)
returns public.department_tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  task_row public.department_tasks;
  confirmations jsonb;
  target_members jsonb;
begin
  select * into task_row
  from public.department_tasks task
  where task.id = target_task_id
  for update;
  if not found then
    raise exception 'Task not found';
  end if;
  if not public.is_department_member(task_row.department_id) then
    raise exception 'You are not a member of this department';
  end if;

  confirmations := coalesce(task_row.member_confirmations, '{}'::jsonb);
  confirmations := confirmations || jsonb_build_object(
    public.effective_user_id()::text,
    jsonb_build_object('confirmed_at', now(), 'confirmed_by', public.effective_user_id())
  );

  update public.department_tasks task
  set member_confirmations = confirmations,
      updated_at = now()
  where task.id = target_task_id
  returning * into task_row;
  return task_row;
end;
$$;

create or replace function public.submit_workspace_access_request(request_note text default '')
returns public.workspace_access_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  access_request public.workspace_access_requests;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if public.is_platform_super_admin() then
    raise exception 'Platform administrators do not need department assignment';
  end if;
  if char_length(coalesce(request_note, '')) > 500 then
    raise exception 'The request note is too long';
  end if;
  if exists (
    select 1
    from public.department_memberships membership
    where membership.user_id = auth.uid()
      and membership.status = 'active'
  ) then
    raise exception 'You already belong to an active department';
  end if;

  select * into access_request
  from public.workspace_access_requests request
  where request.user_id = auth.uid()
    and request.status = 'pending'
  for update;
  if found then
    return access_request;
  end if;

  insert into public.workspace_access_requests (user_id, request_note)
  values (auth.uid(), btrim(coalesce(request_note, '')))
  returning * into access_request;
  return access_request;
end;
$$;

create or replace function public.review_workspace_access_request(
  request_id uuid,
  accept_request boolean,
  target_department_id uuid default null,
  target_role text default 'member'
)
returns public.workspace_access_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  access_request public.workspace_access_requests;
  target_department public.departments;
begin
  if not public.is_platform_super_admin() then
    raise exception 'Only platform administrators can review access requests';
  end if;
  if accept_request is null then
    raise exception 'A review decision is required';
  end if;

  select * into access_request
  from public.workspace_access_requests request
  where request.id = request_id
  for update;
  if not found then
    raise exception 'Access request not found';
  end if;
  if access_request.status <> 'pending' then
    raise exception 'Access request is no longer pending';
  end if;

  if accept_request then
    if target_role not in ('member', 'manager', 'employee', 'student') then
      raise exception 'Unsupported department role';
    end if;
    select * into target_department
    from public.departments department
    where department.id = target_department_id;
    if not found then
      raise exception 'Choose an existing department';
    end if;

    insert into public.organization_memberships (
      organization_id, user_id, role, status, added_by
    ) values (
      target_department.organization_id, access_request.user_id,
      'member', 'active', auth.uid()
    )
    on conflict (organization_id, user_id) do update
      set status = 'active', added_by = auth.uid();

    insert into public.department_memberships (
      organization_id, department_id, user_id, role, status, added_by
    ) values (
      target_department.organization_id, target_department.id,
      access_request.user_id, target_role, 'active', auth.uid()
    )
    on conflict (department_id, user_id) do update
      set role = excluded.role, status = 'active', added_by = auth.uid();
  else
    target_department_id := null;
    target_role := null;
  end if;

  update public.workspace_access_requests request
  set status = case when accept_request then 'approved' else 'rejected' end,
      assigned_department_id = target_department_id,
      assigned_role = target_role,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where request.id = access_request.id
  returning * into access_request;

  if accept_request then
    insert into public.organization_audit_logs (
      organization_id, department_id, actor_id, action, entity_type, entity_id, details
    ) values (
      target_department.organization_id, target_department.id, auth.uid(),
      'workspace_access.approved', 'workspace_access_request',
      access_request.id::text,
      jsonb_build_object('user_id', access_request.user_id, 'role', target_role)
    );
  end if;
  return access_request;
end;
$$;

alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.departments enable row level security;
alter table public.department_memberships enable row level security;
alter table public.workspace_access_requests enable row level security;
alter table public.platform_super_admins enable row level security;
alter table public.user_profiles enable row level security;
alter table public.department_tasks enable row level security;
alter table public.department_task_change_requests enable row level security;
alter table public.organization_audit_logs enable row level security;
alter table public.user_support_sessions enable row level security;
alter table public.user_support_audit_logs enable row level security;
alter table public.workspace_conversations enable row level security;
alter table public.workspace_conversation_members enable row level security;
alter table public.workspace_messages enable row level security;
alter table public.workspace_meetings enable row level security;

drop policy if exists "Organization members read organizations" on public.organizations;
create policy "Organization members read organizations"
  on public.organizations for select to authenticated
  using (public.is_organization_member(id));
drop policy if exists "Authenticated users create organizations" on public.organizations;
create policy "Authenticated users create organizations"
  on public.organizations for insert to authenticated
  with check (public.effective_user_id() = created_by);
drop policy if exists "Organization admins update organizations" on public.organizations;
create policy "Organization admins update organizations"
  on public.organizations for update to authenticated
  using (public.can_manage_organization(id))
  with check (public.can_manage_organization(id));
drop policy if exists "Organization owners delete organizations" on public.organizations;
create policy "Organization owners delete organizations"
  on public.organizations for delete to authenticated
  using (
    public.is_platform_super_admin()
    or exists (
      select 1 from public.organization_memberships membership
      where membership.organization_id = id
        and membership.user_id = public.effective_user_id()
        and membership.role = 'owner'
        and membership.status = 'active'
    )
  );

drop policy if exists "Organization members read memberships" on public.organization_memberships;
create policy "Organization members read memberships"
  on public.organization_memberships for select to authenticated
  using (
    user_id = public.effective_user_id()
    or public.can_manage_organization(organization_id)
  );
drop policy if exists "Organization admins manage memberships" on public.organization_memberships;
create policy "Organization admins manage memberships"
  on public.organization_memberships for all to authenticated
  using (public.can_manage_organization(organization_id))
  with check (public.can_manage_organization(organization_id));

drop policy if exists "Organization members read departments" on public.departments;
create policy "Organization members read departments"
  on public.departments for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "Organization admins manage departments" on public.departments;
create policy "Organization admins manage departments"
  on public.departments for all to authenticated
  using (public.can_manage_organization(organization_id))
  with check (public.can_manage_organization(organization_id));

drop policy if exists "Department members read department memberships" on public.department_memberships;
create policy "Department members read department memberships"
  on public.department_memberships for select to authenticated
  using (
    user_id = public.effective_user_id()
    or public.can_manage_organization(organization_id)
    or public.is_department_member(department_id)
  );
drop policy if exists "Department managers manage department memberships" on public.department_memberships;
create policy "Department managers manage department memberships"
  on public.department_memberships for all to authenticated
  using (public.can_manage_department(department_id))
  with check (
    public.can_manage_department(department_id)
    and (
      public.can_manage_organization(organization_id)
      or role = 'member'
    )
    and exists (
      select 1 from public.organization_memberships membership
      where membership.organization_id = public.department_memberships.organization_id
        and membership.user_id = public.department_memberships.user_id
        and membership.status = 'active'
    )
  );

drop policy if exists "Users and platform admins read access requests"
  on public.workspace_access_requests;
create policy "Users and platform admins read access requests"
  on public.workspace_access_requests for select to authenticated
  using (user_id = public.effective_user_id() or public.is_platform_super_admin());

drop policy if exists "Conversation members read conversations" on public.workspace_conversations;
create policy "Conversation members read conversations"
  on public.workspace_conversations for select to authenticated
  using (
    exists (
      select 1 from public.workspace_conversation_members member
      where member.conversation_id = workspace_conversations.id
        and member.user_id = public.effective_user_id()
    )
  );

drop policy if exists "Department members create conversations" on public.workspace_conversations;
create policy "Department members create conversations"
  on public.workspace_conversations for insert to authenticated
  with check (
    created_by = public.effective_user_id()
    and (
      department_id is null
      or public.is_department_member(department_id)
    )
  );

drop policy if exists "Conversation creators add initial membership" on public.workspace_conversation_members;
create policy "Conversation creators add initial membership"
  on public.workspace_conversation_members for insert to authenticated
  with check (
    exists (
      select 1
      from public.workspace_conversations conversation
      where conversation.id = workspace_conversation_members.conversation_id
        and conversation.created_by = public.effective_user_id()
    )
  );

drop policy if exists "Conversation members manage membership" on public.workspace_conversation_members;
create policy "Conversation members manage membership"
  on public.workspace_conversation_members for all to authenticated
  using (
    exists (
      select 1 from public.workspace_conversation_members member
      where member.conversation_id = workspace_conversation_members.conversation_id
        and member.user_id = public.effective_user_id()
    )
  )
  with check (
    exists (
      select 1 from public.workspace_conversation_members member
      where member.conversation_id = workspace_conversation_members.conversation_id
        and member.user_id = public.effective_user_id()
    )
  );

drop policy if exists "Conversation members read and send messages" on public.workspace_messages;
create policy "Conversation members read and send messages"
  on public.workspace_messages for all to authenticated
  using (
    exists (
      select 1 from public.workspace_conversation_members member
      where member.conversation_id = workspace_messages.conversation_id
        and member.user_id = public.effective_user_id()
    )
  )
  with check (
    exists (
      select 1 from public.workspace_conversation_members member
      where member.conversation_id = workspace_messages.conversation_id
        and member.user_id = public.effective_user_id()
    )
  );

drop policy if exists "Conversation members read meetings" on public.workspace_meetings;
create policy "Conversation members read meetings"
  on public.workspace_meetings for all to authenticated
  using (
    exists (
      select 1 from public.workspace_conversation_members member
      where member.conversation_id = workspace_meetings.conversation_id
        and member.user_id = public.effective_user_id()
    )
  )
  with check (
    exists (
      select 1 from public.workspace_conversation_members member
      where member.conversation_id = workspace_meetings.conversation_id
        and member.user_id = public.effective_user_id()
    )
  );

drop policy if exists "Users read own platform admin role" on public.platform_super_admins;
create policy "Users read own platform admin role"
  on public.platform_super_admins for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users manage own profile" on public.user_profiles;
create policy "Users manage own profile"
  on public.user_profiles for all to authenticated
  using (user_id = public.effective_user_id())
  with check (user_id = public.effective_user_id());
drop policy if exists "Colleagues read shared profiles" on public.user_profiles;
create policy "Colleagues read shared profiles"
  on public.user_profiles for select to authenticated
  using (public.can_view_user_profile(user_id));

drop policy if exists "Department members read department tasks" on public.department_tasks;
create policy "Department members read department tasks"
  on public.department_tasks for select to authenticated
  using (public.can_access_department_task(id));
drop policy if exists "Department members create department tasks" on public.department_tasks;
create policy "Department members create department tasks"
  on public.department_tasks for insert to authenticated
  with check (
    created_by = public.effective_user_id()
    and public.is_department_member(department_id)
    and (manager_review_status <> 'pending' or public.is_platform_super_admin())
    and (
      assigned_to is null
      or exists (
        select 1 from public.department_memberships assignee
        where assignee.department_id = public.department_tasks.department_id
          and assignee.user_id = public.department_tasks.assigned_to
          and assignee.status = 'active'
      )
    )
  );
drop policy if exists "Task owners and department managers update department tasks" on public.department_tasks;
drop policy if exists "Task owners update department tasks" on public.department_tasks;
create policy "Task owners update department tasks"
  on public.department_tasks for update to authenticated
  using (
    public.is_department_member(department_id)
    and (
      created_by = public.effective_user_id()
      or public.is_platform_super_admin()
    )
  )
  with check (
    public.is_department_member(department_id)
    and (
      created_by = public.effective_user_id()
      or public.is_platform_super_admin()
    )
    and (
      assigned_to is null
      or exists (
        select 1 from public.department_memberships assignee
        where assignee.department_id = public.department_tasks.department_id
          and assignee.user_id = public.department_tasks.assigned_to
          and assignee.status = 'active'
      )
    )
  );
drop policy if exists "Task owners and department managers delete department tasks" on public.department_tasks;
create policy "Task owners and department managers delete department tasks"
  on public.department_tasks for delete to authenticated
  using (
    public.is_department_member(department_id)
    and (
      created_by = public.effective_user_id()
      or public.can_manage_department(department_id)
    )
  );

drop policy if exists "Task participants read change requests" on public.department_task_change_requests;
create policy "Task participants read change requests"
  on public.department_task_change_requests for select to authenticated
  using (
    public.is_department_member(department_id)
    and (
      requester_id = public.effective_user_id()
      or target_user_id = public.effective_user_id()
      or public.can_manage_department(department_id)
    )
  );
drop policy if exists "Department members propose task changes" on public.department_task_change_requests;
create policy "Department members propose task changes"
  on public.department_task_change_requests for insert to authenticated
  with check (
    requester_id = public.effective_user_id()
    and target_user_id <> public.effective_user_id()
    and status = 'pending'
    and public.is_department_member(department_id)
    and exists (
      select 1 from public.department_tasks task
      where task.id = public.department_task_change_requests.task_id
        and task.organization_id = public.department_task_change_requests.organization_id
        and task.department_id = public.department_task_change_requests.department_id
        and (
          task.created_by = public.department_task_change_requests.target_user_id
          or task.assigned_to = public.department_task_change_requests.target_user_id
        )
        and exists (
          select 1 from public.department_memberships target_membership
          where target_membership.department_id = task.department_id
            and target_membership.user_id = public.department_task_change_requests.target_user_id
            and target_membership.status = 'active'
        )
    )
  );

drop policy if exists "Organization members read audit log" on public.organization_audit_logs;
create policy "Organization members read audit log"
  on public.organization_audit_logs for select to authenticated
  using (
    public.can_manage_organization(organization_id)
    or (
      department_id is not null
      and public.is_department_member(department_id)
    )
  );

drop policy if exists "Admins read their support sessions" on public.user_support_sessions;
create policy "Admins read their support sessions"
  on public.user_support_sessions for select to authenticated
  using (admin_id = (select auth.uid()));
drop policy if exists "Admins read their support audit logs" on public.user_support_audit_logs;
create policy "Admins read their support audit logs"
  on public.user_support_audit_logs for select to authenticated
  using (admin_id = (select auth.uid()));

revoke all on public.organizations, public.organization_memberships,
  public.departments, public.department_memberships, public.platform_super_admins,
  public.workspace_access_requests,
  public.workspace_conversations, public.workspace_conversation_members,
  public.workspace_messages, public.workspace_meetings,
  public.user_profiles, public.department_tasks, public.department_task_change_requests,
  public.organization_audit_logs, public.user_support_sessions,
  public.user_support_audit_logs from anon;
grant select, insert, update, delete on public.organizations,
  public.organization_memberships, public.departments, public.department_memberships,
  public.department_tasks, public.department_task_change_requests,
  public.organization_audit_logs to authenticated;
grant select on public.workspace_access_requests to authenticated;
grant select, insert, update, delete on public.workspace_conversations,
  public.workspace_conversation_members, public.workspace_messages,
  public.workspace_meetings to authenticated;
grant select on public.user_profiles to authenticated;
grant insert (user_id, display_name, phone)
  on public.user_profiles to authenticated;
grant update (user_id, display_name, email, phone, address, avatar_url, phone_verified_at, updated_at)
  on public.user_profiles to authenticated;
grant select on public.platform_super_admins to authenticated;
grant select on public.user_support_sessions, public.user_support_audit_logs to authenticated;
grant execute on function public.current_user_support_session_id() to authenticated;
grant execute on function public.current_user_support_target_id() to authenticated;
grant execute on function public.effective_user_id() to authenticated;
grant execute on function public.is_platform_super_admin() to authenticated;
grant execute on function public.is_organization_member(uuid) to authenticated;
grant execute on function public.can_manage_organization(uuid) to authenticated;
grant execute on function public.is_department_member(uuid) to authenticated;
grant execute on function public.can_manage_department(uuid) to authenticated;
grant execute on function public.can_view_user_profile(uuid) to authenticated;
grant execute on function public.can_access_department_task(text) to authenticated;
revoke all on function public.search_users_for_support(text) from public, anon;
grant execute on function public.search_users_for_support(text) to authenticated;
revoke all on function public.begin_user_support(uuid, text) from public, anon;
grant execute on function public.begin_user_support(uuid, text) to authenticated;
revoke all on function public.end_user_support(uuid) from public, anon;
grant execute on function public.end_user_support(uuid) to authenticated;
revoke all on function public.get_active_user_support() from public, anon;
grant execute on function public.get_active_user_support() to authenticated;
revoke all on function public.respond_to_department_task_change(text, boolean, text) from public, anon;
grant execute on function public.respond_to_department_task_change(text, boolean, text) to authenticated;
revoke all on function public.set_department_task_status(text, text) from public, anon;
grant execute on function public.set_department_task_status(text, text) to authenticated;
revoke all on function public.review_department_task_submission(text, boolean, text) from public, anon;
grant execute on function public.review_department_task_submission(text, boolean, text) to authenticated;
revoke all on function public.confirm_department_task_member(text) from public, anon;
grant execute on function public.confirm_department_task_member(text) to authenticated;
revoke all on function public.submit_workspace_access_request(text) from public, anon;
grant execute on function public.submit_workspace_access_request(text) to authenticated;
revoke all on function public.review_workspace_access_request(uuid, boolean, uuid, text) from public, anon;
grant execute on function public.review_workspace_access_request(uuid, boolean, uuid, text) to authenticated;
revoke all on function public.add_user_to_department(uuid, uuid, text, text) from public, anon;
grant execute on function public.add_user_to_department(uuid, uuid, text, text) to authenticated;
revoke all on function public.remove_user_from_department(uuid, uuid, uuid) from public, anon;
grant execute on function public.remove_user_from_department(uuid, uuid, uuid) to authenticated;

create or replace function public.audit_user_support_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  support_session_id uuid;
  before_row jsonb;
  after_row jsonb;
begin
  support_session_id := public.current_user_support_session_id();
  if support_session_id is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then before_row := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then after_row := to_jsonb(new); end if;

  insert into public.user_support_audit_logs (
    support_session_id, admin_id, target_user_id, table_name,
    operation, record_id, before_data, after_data
  ) values (
    support_session_id,
    (select auth.uid()),
    public.effective_user_id(),
    tg_table_name,
    tg_op,
    coalesce(
      after_row ->> 'id',
      before_row ->> 'id',
      after_row ->> 'user_id',
      before_row ->> 'user_id'
    ),
    before_row,
    after_row
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists user_support_audit_tasks on public.tasks;
create trigger user_support_audit_tasks
  after insert or update or delete on public.tasks
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_categories on public.categories;
create trigger user_support_audit_categories
  after insert or update or delete on public.categories
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_activity_entries on public.activity_entries;
create trigger user_support_audit_activity_entries
  after insert or update or delete on public.activity_entries
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_user_profiles on public.user_profiles;
create trigger user_support_audit_user_profiles
  after insert or update or delete on public.user_profiles
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_organizations on public.organizations;
create trigger user_support_audit_organizations
  after insert or update or delete on public.organizations
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_organization_memberships on public.organization_memberships;
create trigger user_support_audit_organization_memberships
  after insert or update or delete on public.organization_memberships
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_departments on public.departments;
create trigger user_support_audit_departments
  after insert or update or delete on public.departments
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_department_memberships on public.department_memberships;
create trigger user_support_audit_department_memberships
  after insert or update or delete on public.department_memberships
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_department_tasks on public.department_tasks;
create trigger user_support_audit_department_tasks
  after insert or update or delete on public.department_tasks
  for each row execute function public.audit_user_support_change();
drop trigger if exists user_support_audit_task_change_requests on public.department_task_change_requests;
create trigger user_support_audit_task_change_requests
  after insert or update or delete on public.department_task_change_requests
  for each row execute function public.audit_user_support_change();

revoke all on function public.audit_user_support_change() from public, anon;

drop policy if exists "Users manage own task attachment objects" on storage.objects;
create policy "Users manage own task attachment objects"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'task-attachments'
    and (storage.foldername(name))[1] = public.effective_user_id()::text
  )
  with check (
    bucket_id = 'task-attachments'
    and (storage.foldername(name))[1] = public.effective_user_id()::text
  );

create table if not exists public.scheduled_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id text not null,
  occurrence_key text not null,
  channel text not null check (channel in ('sms', 'email')),
  title text not null,
  body text not null,
  scheduled_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  claimed_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scheduled_notifications_due_idx
  on public.scheduled_notifications (scheduled_at)
  where status = 'pending';
create index if not exists scheduled_notifications_task_idx
  on public.scheduled_notifications (user_id, task_id, status);

alter table public.scheduled_notifications enable row level security;
revoke all on public.scheduled_notifications from public, anon, authenticated;
grant all on public.scheduled_notifications to service_role;

create or replace function public.enqueue_task_notification(
  p_user_id uuid,
  p_task_id text,
  p_occurrence_key text,
  p_methods jsonb,
  p_title text,
  p_body text,
  p_scheduled_at timestamptz
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.scheduled_notifications (
    user_id, task_id, occurrence_key, channel, title, body, scheduled_at
  )
  select
    p_user_id,
    p_task_id,
    p_occurrence_key,
    channels.channel,
    p_title,
    p_body,
    p_scheduled_at
  from unnest(array['sms', 'email']::text[]) as channels(channel)
  where p_scheduled_at > now()
    and (
      (channels.channel = 'sms' and coalesce(p_methods, '[]'::jsonb) ? 'phone')
      or (channels.channel = 'email' and coalesce(p_methods, '[]'::jsonb) ? 'email')
    );
$$;

create or replace function public.sync_scheduled_task_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_methods jsonb;
  v_timezone text;
  v_subtask jsonb;
  v_medication jsonb;
  v_subtask_id text;
  v_time text;
  v_date date;
  v_start_date date;
  v_end_date date;
  v_notify_at timestamptz;
begin
  if tg_op = 'DELETE' then
    update public.scheduled_notifications
    set status = 'cancelled', updated_at = now()
    where user_id = old.user_id
      and task_id = old.id
      and status in ('pending', 'processing');
    return old;
  end if;

  update public.scheduled_notifications
  set status = 'cancelled', updated_at = now()
  where user_id = new.user_id
    and task_id = new.id
    and status in ('pending', 'processing');

  if new.completed then
    return new;
  end if;

  v_methods := case
    when jsonb_typeof(new.domain_details -> 'notificationMethods') = 'array'
      then new.domain_details -> 'notificationMethods'
    else '["device"]'::jsonb
  end;
  v_timezone := coalesce(nullif(new.domain_details ->> 'timezone', ''), 'UTC');

  if new.has_reminder and new.reminder_at is not null then
    perform public.enqueue_task_notification(
      new.user_id,
      new.id,
      'task:reminder',
      v_methods,
      'Reminder: ' || new.title,
      'Este momentul programat pentru activitatea „' || new.title || '”.',
      new.reminder_at
    );
  end if;

  if new.due_date is not null then
    v_notify_at := (
      (new.due_date at time zone v_timezone)::date + time '18:00'
    ) at time zone v_timezone;
    perform public.enqueue_task_notification(
      new.user_id,
      new.id,
      'task:deadline',
      v_methods,
      'Termen astăzi: ' || new.title,
      'Termenul activității este astăzi. Actualizează taskul dacă este necesar.',
      v_notify_at
    );
  end if;

  for v_subtask in
    select item.value
    from jsonb_array_elements(
      case
        when jsonb_typeof(new.sub_tasks) = 'array' then new.sub_tasks
        else '[]'::jsonb
      end
    ) as item(value)
  loop
    if coalesce((v_subtask ->> 'completed')::boolean, false) then
      continue;
    end if;
    v_subtask_id := coalesce(nullif(v_subtask ->> 'id', ''), md5(v_subtask::text));
    v_medication := v_subtask -> 'medication';

    if v_subtask ->> 'kind' = 'medication' then
      for v_medication in
        select medication_item.value
        from jsonb_array_elements(
          case
            when jsonb_typeof(v_medication -> 'medications') = 'array'
              then v_medication -> 'medications'
            when jsonb_typeof(v_medication) = 'object'
              then jsonb_build_array(v_medication)
            else '[]'::jsonb
          end
        ) as medication_item(value)
      loop
      v_start_date := nullif(v_medication ->> 'startDate', '')::date;
      v_end_date := nullif(v_medication ->> 'endDate', '')::date;
      if v_start_date is null or v_end_date is null
        or jsonb_typeof(v_medication -> 'times') <> 'array' then
        continue;
      end if;

      for v_time in
        select time_value
        from jsonb_array_elements_text(v_medication -> 'times') as times(time_value)
      loop
        if v_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
          continue;
        end if;
        for v_date in
          select generated_date::date
          from generate_series(
            greatest(v_start_date, (now() at time zone v_timezone)::date)::timestamp,
            v_end_date::timestamp,
            interval '1 day'
          ) as dates(generated_date)
        loop
          v_notify_at := (v_date + v_time::time) at time zone v_timezone;
          perform public.enqueue_task_notification(
            new.user_id,
            new.id,
            'medication:' || v_subtask_id || ':' || coalesce(nullif(v_medication ->> 'id', ''), md5(v_medication::text)) || ':' || to_char(v_date, 'YYYY-MM-DD') || ':' || v_time,
            v_methods,
            'Medicament: ' || coalesce(nullif(v_medication ->> 'name', ''), new.title),
            'Este ora administrării '
              || coalesce(
                nullif(v_medication ->> 'dose', ''),
                nullif(
                  concat_ws(
                    ' ',
                    nullif(v_medication ->> 'doseAmount', ''),
                    nullif(v_medication ->> 'doseUnit', '')
                  ),
                  ''
                ),
                'medicamentului'
              )
              || ' · ' || new.title || '.',
            v_notify_at
          );
        end loop;
      end loop;
      end loop;
    elsif nullif(v_subtask ->> 'startsAt', '') is not null then
      v_notify_at := (v_subtask ->> 'startsAt')::timestamptz;
      perform public.enqueue_task_notification(
        new.user_id,
        new.id,
        'subtask:' || v_subtask_id || ':start',
        v_methods,
        'Începe: ' || new.title,
        'Începe subtaskul „' || coalesce(v_subtask ->> 'title', '') || '”.',
        v_notify_at
      );
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists task_notifications_sync on public.tasks;
create trigger task_notifications_sync
  after insert or update or delete on public.tasks
  for each row execute function public.sync_scheduled_task_notifications();

revoke all on function public.enqueue_task_notification(
  uuid, text, text, jsonb, text, text, timestamptz
) from public, anon, authenticated;
revoke all on function public.sync_scheduled_task_notifications()
  from public, anon, authenticated;

create or replace function public.claim_due_task_notifications(p_batch_size integer default 50)
returns table (
  notification_id uuid,
  channel text,
  notification_title text,
  notification_body text,
  attempt_count integer,
  destination_email text,
  destination_phone text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.scheduled_notifications
  set status = 'pending', claimed_at = null, updated_at = now()
  where status = 'processing'
    and claimed_at < now() - interval '15 minutes';

  return query
  with due as (
    select notification.id
    from public.scheduled_notifications as notification
    where notification.status = 'pending'
      and notification.scheduled_at <= now()
    order by notification.scheduled_at
    for update skip locked
    limit greatest(1, least(coalesce(p_batch_size, 50), 100))
  ),
  claimed as (
    update public.scheduled_notifications as notification
    set status = 'processing',
        attempts = notification.attempts + 1,
        claimed_at = now(),
        updated_at = now()
    from due
    where notification.id = due.id
    returning notification.id, notification.user_id, notification.channel,
      notification.title, notification.body, notification.attempts
  )
  select
    claimed.id,
    claimed.channel,
    claimed.title,
    claimed.body,
    claimed.attempts,
    coalesce(nullif(profile.email, ''), auth_user.email)::text,
    nullif(profile.phone, '')::text
  from claimed
  left join public.user_profiles as profile on profile.user_id = claimed.user_id
  left join auth.users as auth_user on auth_user.id = claimed.user_id;
end;
$$;

revoke all on function public.claim_due_task_notifications(integer)
  from public, anon, authenticated;
grant execute on function public.claim_due_task_notifications(integer) to service_role;

-- Snapshots partajate pentru conturile demo. Conturile demo NU sunt utilizatori
-- autentificați în Supabase Auth, deci nu pot folosi tabelele `tasks`,
-- `categories` etc. (protejate prin RLS pe `auth.uid()`). Pentru ca datele lor
-- să se sincronizeze între dispozitive, întregul workspace este păstrat într-un
-- singur rând per cont demo, accesat cu rolul `anon`.
-- ATENȚIE: datele sunt exclusiv de demonstrație — nu pune informații reale aici.
create table if not exists public.demo_snapshots (
  demo_user_id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.demo_snapshots enable row level security;

drop policy if exists "Demo clients manage shared snapshots" on public.demo_snapshots;
create policy "Demo clients manage shared snapshots"
  on public.demo_snapshots
  for all
  to anon, authenticated
  using (true)
  with check (true);

grant select, insert, update, delete on public.demo_snapshots to anon, authenticated;

-- Realtime: aplicația se abonează la modificările acestor tabele pentru
-- sincronizare în timp real între dispozitive (offline-first + Realtime).
-- `replica identity full` este necesar pentru ca filtrele (user_id) să
-- funcționeze și pentru evenimentele de DELETE/UPDATE.
alter table public.tasks replica identity full;
alter table public.categories replica identity full;
alter table public.activity_entries replica identity full;
alter table public.demo_snapshots replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.tasks;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.categories;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.activity_entries;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.demo_snapshots;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

notify pgrst, 'reload schema';
