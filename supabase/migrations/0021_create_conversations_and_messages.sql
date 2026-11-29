-- Abangers — Migration 0021: conversations and messages (S3-05.1, #115)
--
-- WHY: renters and landlords communicate directly in-platform about
-- listings and visits (S3-05, #22). A conversation represents a thread
-- between one renter and one landlord scoped to a specific listing.
-- Messages represent individual text entries in that thread.
-- Plan: https://github.com/zedric-git/abangers/issues/22#issuecomment-7225891234
--
-- WHAT IT DOES
--   1. Creates public.conversations and public.messages.
--   2. Enforces unique (listing_id, renter_id) so there is at most one thread
--      per renter per listing.
--   3. Trigger sets landlord_id from public.listings automatically on insert.
--   4. Trigger updates conversations.updated_at when a new message is inserted.
--   5. Function send_first_message atomically creates the conversation and the
--      first message with security invoker, preventing ghost threads.
--   6. RLS: only renters can create conversations; both participants can read;
--      participants can send messages; only the recipient can update read_at.
--   7. Explicit grants: column-level update on messages (read_at) only; no
--      update on conversations.
--
-- SAFE TO RE-RUN: "if not exists" for tables and indexes, "create or replace"
-- for functions, drop policy/trigger "if exists" before creating.


-- ── 1. The tables ────────────────────────────────────────────────────────────
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  renter_id uuid not null references public.profiles (id) on delete cascade,
  landlord_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint conversations_listing_renter_unique unique (listing_id, renter_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  content text not null default '',
  image_url text,
  file_name text,
  read_at timestamptz,
  created_at timestamptz not null default now(),

  constraint message_has_content check (char_length(btrim(content)) > 0 or image_url is not null),
  constraint message_content_length check (char_length(content) <= 2000)
);


-- ── 2. Indexes ───────────────────────────────────────────────────────────────
create index if not exists conversations_listing_id_idx
  on public.conversations (listing_id);

create index if not exists conversations_renter_id_idx
  on public.conversations (renter_id);

create index if not exists conversations_landlord_id_idx
  on public.conversations (landlord_id);

create index if not exists conversations_updated_at_idx
  on public.conversations (updated_at desc);

create index if not exists messages_conversation_id_idx
  on public.messages (conversation_id);

create index if not exists messages_conversation_created_at_idx
  on public.messages (conversation_id, created_at asc);


-- ── 3. Triggers ──────────────────────────────────────────────────────────────
-- Always copy the listing's landlord into landlord_id, whatever came in.
create or replace function public.set_conversation_landlord()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.landlord_id := (
    select listings.landlord_id
    from public.listings
    where listings.id = new.listing_id
  );
  return new;
end;
$$;

drop trigger if exists conversations_set_landlord on public.conversations;
create trigger conversations_set_landlord
  before insert on public.conversations
  for each row execute function public.set_conversation_landlord();

-- Update conversation updated_at when a message arrives so the inbox is sorted.
create or replace function public.update_conversation_timestamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_set_conversation_updated_at on public.messages;
create trigger messages_set_conversation_updated_at
  after insert on public.messages
  for each row execute function public.update_conversation_timestamp();


-- ── 4. Atomic First Message Function ─────────────────────────────────────────
-- Creates a conversation and initial message in one atomic step, preventing
-- empty threads if message validation or insertion fails. Runs with security
-- invoker so conversations and messages RLS policies apply.
create or replace function public.send_first_message(
  p_listing_id uuid,
  p_content text default '',
  p_image_url text default null,
  p_file_name text default null
)
returns public.messages
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_conversation_id uuid;
  v_landlord_id uuid;
  v_message public.messages;
begin
  -- Look for an existing conversation
  select id into v_conversation_id
  from public.conversations
  where listing_id = p_listing_id and renter_id = auth.uid();

  if v_conversation_id is null then
    select landlord_id into v_landlord_id
    from public.listings
    where id = p_listing_id;

    if v_landlord_id is null then
      raise exception 'Listing not found' using errcode = '23503';
    end if;

    -- The trigger set_conversation_landlord guarantees the landlord_id matches.
    insert into public.conversations (listing_id, renter_id, landlord_id)
    values (p_listing_id, auth.uid(), v_landlord_id)
    returning id into v_conversation_id;
  end if;

  insert into public.messages (conversation_id, sender_id, content, image_url, file_name)
  values (v_conversation_id, auth.uid(), coalesce(p_content, ''), p_image_url, p_file_name)
  returning * into v_message;

  return v_message;
end;
$$;


-- ── 5. Row Level Security ────────────────────────────────────────────────────
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Conversations: Select allowed only for the renter and the landlord.
drop policy if exists "participants can view their conversations"
  on public.conversations;
create policy "participants can view their conversations"
  on public.conversations for select
  to authenticated
  using (
    auth.uid() = renter_id or auth.uid() = landlord_id
  );

-- Conversations: Insert allowed only for renters starting a chat for themselves.
drop policy if exists "renters can create conversations"
  on public.conversations;
create policy "renters can create conversations"
  on public.conversations for insert
  to authenticated
  with check (
    renter_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'renter'
    )
  );

-- Conversations: No update or delete allowed.

-- Messages: Select allowed only for participants in the conversation.
drop policy if exists "participants can view messages in their conversations"
  on public.messages;
create policy "participants can view messages in their conversations"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.conversations
      where conversations.id = messages.conversation_id
        and (conversations.renter_id = auth.uid() or conversations.landlord_id = auth.uid())
    )
  );

-- Messages: Insert allowed only if sender_id = auth.uid() and caller is participant.
drop policy if exists "participants can send messages in their conversations"
  on public.messages;
create policy "participants can send messages in their conversations"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations
      where conversations.id = messages.conversation_id
        and (conversations.renter_id = auth.uid() or conversations.landlord_id = auth.uid())
    )
  );

-- Messages: Update allowed only for the recipient to mark read_at.
drop policy if exists "recipients can mark messages as read"
  on public.messages;
create policy "recipients can mark messages as read"
  on public.messages for update
  to authenticated
  using (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.conversations
      where conversations.id = messages.conversation_id
        and (conversations.renter_id = auth.uid() or conversations.landlord_id = auth.uid())
    )
  )
  with check (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.conversations
      where conversations.id = messages.conversation_id
        and (conversations.renter_id = auth.uid() or conversations.landlord_id = auth.uid())
    )
  );


-- ── 6. Grants ────────────────────────────────────────────────────────────────
revoke all on public.conversations from anon, authenticated;
grant select, insert on public.conversations to authenticated;

revoke all on public.messages from anon, authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

grant execute on function public.send_first_message(uuid, text, text, text) to authenticated;


-- ── 7. Storage Bucket for Chat Attachments ───────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-photos',
  'chat-photos',
  true,
  20971520, -- 20 MB
  null -- Allows all files: photos, PDF, Word, Excel, PowerPoint, text, etc.
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = null;

drop policy if exists "Chat photos are publicly accessible" on storage.objects;
create policy "Chat photos are publicly accessible"
  on storage.objects for select
  using (bucket_id = 'chat-photos');

drop policy if exists "Authenticated users can upload chat photos" on storage.objects;
create policy "Authenticated users can upload chat photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'chat-photos');


-- ── 8. Realtime Publication ──────────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end;
$$;
