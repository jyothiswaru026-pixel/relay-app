-- ============================================================================
-- Relay Messaging Application — Phase 2 Database Schema & RLS Migration
-- Target: Supabase PostgreSQL
--
-- Security Architecture:
--   - Authentication identity ALWAYS comes from Supabase Auth (auth.uid()).
--   - public.profiles.id references auth.users(id) directly.
--   - phone_number is stored as contact/directory metadata ONLY, never as a
--     trusted standalone authentication credential.
--   - Row Level Security (RLS) is enabled on every table so private and group
--     messages are strictly visible only to authorized members.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

-- Profiles (bound 1:1 to Supabase Auth users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone_number text unique,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 60),
  avatar_url text check (avatar_url is null or avatar_url ~* '^https?://'),
  about text not null default 'Available on Relay' check (char_length(about) <= 180),
  is_online boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_e164_chk check (
    phone_number is null or phone_number ~ '^\+[1-9][0-9]{6,14}$'
  )
);

-- Groups
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  group_name text not null check (char_length(btrim(group_name)) between 2 and 60),
  group_photo text check (group_photo is null or group_photo ~* '^https?://'),
  description text not null default '' check (char_length(description) <= 240),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Group Members
create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- Conversations (covers both 1:1 direct chats and group chats)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null default 'direct' check (conversation_type in ('direct', 'group')),
  group_id uuid unique references public.groups(id) on delete cascade,
  direct_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_group_link_chk check (
    (conversation_type = 'group' and group_id is not null and direct_key is null)
    or
    (conversation_type = 'direct' and group_id is null)
  )
);

-- Conversation Members (source of truth for message access / RLS)
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

-- Messages
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message_text text not null check (
    char_length(btrim(message_text)) > 0 and char_length(message_text) <= 4000
  ),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

-- ----------------------------------------------------------------------------
-- 2. INDEXES
-- ----------------------------------------------------------------------------

create index if not exists idx_profiles_display_name
  on public.profiles (lower(display_name));

create index if not exists idx_profiles_phone_number
  on public.profiles (phone_number)
  where phone_number is not null;

create index if not exists idx_groups_created_by
  on public.groups (created_by);

create index if not exists idx_group_members_user_id
  on public.group_members (user_id);

create index if not exists idx_conversations_updated_at
  on public.conversations (updated_at desc);

create index if not exists idx_conversation_members_user_id
  on public.conversation_members (user_id);

create index if not exists idx_messages_conversation_created
  on public.messages (conversation_id, created_at desc);

create index if not exists idx_messages_sender_id
  on public.messages (sender_id);

create index if not exists idx_messages_unread
  on public.messages (conversation_id, read_at)
  where read_at is null;

-- ----------------------------------------------------------------------------
-- 3. SECURITY-DEFINER MEMBERSHIP HELPERS (avoid recursive RLS policies)
-- ----------------------------------------------------------------------------

create or replace function public.is_conversation_member(
  target_conversation_id uuid,
  target_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = target_conversation_id
      and cm.user_id = target_user_id
  );
$$;

create or replace function public.is_group_member(
  target_group_id uuid,
  target_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = target_group_id
      and gm.user_id = target_user_id
  );
$$;

create or replace function public.is_group_admin(
  target_group_id uuid,
  target_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = target_group_id
      and gm.user_id = target_user_id
      and gm.role = 'admin'
  );
$$;

revoke all on function public.is_conversation_member(uuid, uuid) from public;
revoke all on function public.is_group_member(uuid, uuid) from public;
revoke all on function public.is_group_admin(uuid, uuid) from public;
grant execute on function public.is_conversation_member(uuid, uuid) to authenticated;
grant execute on function public.is_group_member(uuid, uuid) to authenticated;
grant execute on function public.is_group_admin(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. TRIGGERS & DATA INTEGRITY
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_groups_updated_at on public.groups;
create trigger trg_groups_updated_at
  before update on public.groups
  for each row execute function public.set_updated_at();

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- Bump parent conversation updated_at whenever a new message arrives
create or replace function public.bump_conversation_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set updated_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists trg_messages_bump_conversation on public.messages;
create trigger trg_messages_bump_conversation
  after insert on public.messages
  for each row execute function public.bump_conversation_updated_at();

-- Keep immutable message fields protected on UPDATE (only read_at may change)
create or replace function public.protect_message_immutable_fields()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id
     or new.conversation_id <> old.conversation_id
     or new.sender_id <> old.sender_id
     or new.message_text <> old.message_text
     or new.created_at <> old.created_at then
    raise exception 'Only read_at can be updated on an existing message.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_messages_protect_immutable on public.messages;
create trigger trg_messages_protect_immutable
  before update on public.messages
  for each row execute function public.protect_message_immutable_fields();

-- Sync group membership changes into conversation_members automatically
create or replace function public.sync_group_member_to_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv_id uuid;
begin
  if tg_op = 'INSERT' then
    select id into v_conv_id
    from public.conversations
    where group_id = new.group_id;

    if v_conv_id is not null then
      insert into public.conversation_members (conversation_id, user_id)
      values (v_conv_id, new.user_id)
      on conflict (conversation_id, user_id) do nothing;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    select id into v_conv_id
    from public.conversations
    where group_id = old.group_id;

    if v_conv_id is not null then
      delete from public.conversation_members
      where conversation_id = v_conv_id
        and user_id = old.user_id;
    end if;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_group_members_sync_insert on public.group_members;
create trigger trg_group_members_sync_insert
  after insert on public.group_members
  for each row execute function public.sync_group_member_to_conversation();

drop trigger if exists trg_group_members_sync_delete on public.group_members;
create trigger trg_group_members_sync_delete
  after delete on public.group_members
  for each row execute function public.sync_group_member_to_conversation();

-- ----------------------------------------------------------------------------
-- 5. ATOMIC RPC HELPERS (safe authenticated creation of 1:1 & group chats)
-- ----------------------------------------------------------------------------

create or replace function public.create_direct_conversation(other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_direct_key text;
  v_conv_id uuid;
begin
  if v_me is null then
    raise exception 'Authentication required.';
  end if;
  if other_user_id is null or other_user_id = v_me then
    raise exception 'Please select a valid recipient.';
  end if;
  if not exists (select 1 from public.profiles where id = other_user_id) then
    raise exception 'Recipient profile not found.';
  end if;

  -- Deterministic sorted key ensures at most one 1:1 conversation per pair
  if v_me::text < other_user_id::text then
    v_direct_key := v_me::text || ':' || other_user_id::text;
  else
    v_direct_key := other_user_id::text || ':' || v_me::text;
  end if;

  select id into v_conv_id
  from public.conversations
  where direct_key = v_direct_key;

  if v_conv_id is not null then
    return v_conv_id;
  end if;

  insert into public.conversations (conversation_type, direct_key)
  values ('direct', v_direct_key)
  on conflict (direct_key) do update set updated_at = now()
  returning id into v_conv_id;

  insert into public.conversation_members (conversation_id, user_id)
  values (v_conv_id, v_me), (v_conv_id, other_user_id)
  on conflict (conversation_id, user_id) do nothing;

  return v_conv_id;
end;
$$;

create or replace function public.create_group_conversation(
  p_group_name text,
  p_group_photo text default null,
  p_member_ids uuid[] default array[]::uuid[],
  p_description text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_group_id uuid;
  v_conv_id uuid;
  v_member_id uuid;
begin
  if v_me is null then
    raise exception 'Authentication required.';
  end if;
  if char_length(btrim(coalesce(p_group_name, ''))) < 2 then
    raise exception 'Group name must be at least 2 characters.';
  end if;

  insert into public.groups (group_name, group_photo, description, created_by)
  values (btrim(p_group_name), p_group_photo, coalesce(btrim(p_description), ''), v_me)
  returning id into v_group_id;

  insert into public.conversations (conversation_type, group_id)
  values ('group', v_group_id)
  returning id into v_conv_id;

  -- Creator is added as admin (trigger also inserts into conversation_members)
  insert into public.group_members (group_id, user_id, role)
  values (v_group_id, v_me, 'admin')
  on conflict (group_id, user_id) do nothing;

  if p_member_ids is not null then
    foreach v_member_id in array p_member_ids loop
      if v_member_id <> v_me and exists (select 1 from public.profiles where id = v_member_id) then
        insert into public.group_members (group_id, user_id, role)
        values (v_group_id, v_member_id, 'member')
        on conflict (group_id, user_id) do nothing;
      end if;
    end loop;
  end if;

  return v_conv_id;
end;
$$;

revoke all on function public.create_direct_conversation(uuid) from public;
revoke all on function public.create_group_conversation(text, text, uuid[], text) from public;
grant execute on function public.create_direct_conversation(uuid) to authenticated;
grant execute on function public.create_group_conversation(text, text, uuid[], text) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

-- PROFILES
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (id = auth.uid());

-- CONVERSATIONS
drop policy if exists "conversations_select_member" on public.conversations;
create policy "conversations_select_member"
  on public.conversations for select
  to authenticated
  using (public.is_conversation_member(id, auth.uid()));

-- Direct/group conversation inserts go through the atomic RPCs above so
-- membership is always populated securely. No unrestricted direct INSERT policy.

-- CONVERSATION MEMBERS
drop policy if exists "conversation_members_select_member" on public.conversation_members;
create policy "conversation_members_select_member"
  on public.conversation_members for select
  to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));

drop policy if exists "conversation_members_update_own" on public.conversation_members;
create policy "conversation_members_update_own"
  on public.conversation_members for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "conversation_members_delete_self" on public.conversation_members;
create policy "conversation_members_delete_self"
  on public.conversation_members for delete
  to authenticated
  using (user_id = auth.uid());

-- GROUPS
drop policy if exists "groups_select_member" on public.groups;
create policy "groups_select_member"
  on public.groups for select
  to authenticated
  using (public.is_group_member(id, auth.uid()) or created_by = auth.uid());

drop policy if exists "groups_update_admin" on public.groups;
create policy "groups_update_admin"
  on public.groups for update
  to authenticated
  using (public.is_group_admin(id, auth.uid()))
  with check (public.is_group_admin(id, auth.uid()));

drop policy if exists "groups_delete_admin" on public.groups;
create policy "groups_delete_admin"
  on public.groups for delete
  to authenticated
  using (public.is_group_admin(id, auth.uid()));

-- GROUP MEMBERS
drop policy if exists "group_members_select_member" on public.group_members;
create policy "group_members_select_member"
  on public.group_members for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

drop policy if exists "group_members_insert_admin" on public.group_members;
create policy "group_members_insert_admin"
  on public.group_members for insert
  to authenticated
  with check (public.is_group_admin(group_id, auth.uid()));

drop policy if exists "group_members_update_admin" on public.group_members;
create policy "group_members_update_admin"
  on public.group_members for update
  to authenticated
  using (public.is_group_admin(group_id, auth.uid()))
  with check (public.is_group_admin(group_id, auth.uid()));

drop policy if exists "group_members_delete_admin_or_self" on public.group_members;
create policy "group_members_delete_admin_or_self"
  on public.group_members for delete
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_group_admin(group_id, auth.uid())
  );

-- MESSAGES (strictly visible & writable only by conversation participants)
drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member"
  on public.messages for select
  to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));

drop policy if exists "messages_insert_member_sender" on public.messages;
create policy "messages_insert_member_sender"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id, auth.uid())
  );

drop policy if exists "messages_update_read_receipt" on public.messages;
create policy "messages_update_read_receipt"
  on public.messages for update
  to authenticated
  using (
    sender_id <> auth.uid()
    and public.is_conversation_member(conversation_id, auth.uid())
  )
  with check (
    sender_id <> auth.uid()
    and public.is_conversation_member(conversation_id, auth.uid())
  );

drop policy if exists "messages_delete_sender" on public.messages;
create policy "messages_delete_sender"
  on public.messages for delete
  to authenticated
  using (sender_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 7. SUPABASE REALTIME PUBLICATION
-- ----------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversation_members'
  ) then
    alter publication supabase_realtime add table public.conversation_members;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'group_members'
  ) then
    alter publication supabase_realtime add table public.group_members;
  end if;
end $$;
