-- Abangers — Migration 0023: private chat-attachments storage bucket and message columns (#329)
--
-- WHY: Allow renters and landlords to securely send photo and document attachments
-- in their chat messages (Issue #329). The files are stored in a private bucket,
-- accessible only to the two participants of the conversation via short-lived signed URLs.
--
-- WHAT THIS DOES:
--   1. Creates the private storage bucket `chat-attachments` with a 10 MB size limit
--      and allowed MIME types: JPEG, PNG, WebP, and PDF.
--   2. Adds storage policies on `storage.objects`:
--      - Upload: Only participants of the conversation (<conversation_id>/<file>) can upload.
--      - Read: Only participants of the conversation can read / download / generate signed links.
--      - No UPDATE or DELETE policies (files cannot be replaced or deleted).
--   3. Adds `storage_path` and `file_name` columns to `public.messages`.
--   4. Updates CHECK constraints on `public.messages`:
--      - Message must have non-empty text OR an attachment.
--      - If attachment is present, file_name is required.
--      - storage_path must match conversation_id folder.
--   5. Updates `send_first_message` function to accept optional attachment parameters.


-- ── 1. The chat-attachments bucket ──────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-attachments',
  'chat-attachments',
  false,       -- private: no public URLs
  10485760,    -- 10 MB = 10 * 1024 * 1024 bytes
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;


-- ── 2. Storage Policies on storage.objects ───────────────────────────────────

drop policy if exists "conversation participants can upload attachments"
  on storage.objects;
create policy "conversation participants can upload attachments"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chat-attachments'
    and exists (
      select 1 from public.conversations
      where conversations.id::text = (storage.foldername(name))[1]
        and (conversations.renter_id = auth.uid() or conversations.landlord_id = auth.uid())
    )
  );

drop policy if exists "conversation participants can read attachments"
  on storage.objects;
create policy "conversation participants can read attachments"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and exists (
      select 1 from public.conversations
      where conversations.id::text = (storage.foldername(name))[1]
        and (conversations.renter_id = auth.uid() or conversations.landlord_id = auth.uid())
    )
  );


-- ── 3. Columns and constraints on public.messages ───────────────────────────

alter table public.messages
  add column if not exists storage_path text,
  add column if not exists file_name text;

alter table public.messages alter column content drop not null;

alter table public.messages drop constraint if exists message_has_content;
alter table public.messages drop constraint if exists message_content_length;
alter table public.messages drop constraint if exists message_has_content_or_attachment;
alter table public.messages drop constraint if exists message_attachment_requires_filename;
alter table public.messages drop constraint if exists message_storage_path_in_conversation;

alter table public.messages
  add constraint message_has_content_or_attachment check (
    (content is not null and char_length(btrim(content)) > 0)
    or (storage_path is not null)
  ),
  add constraint message_content_length check (
    content is null or char_length(content) <= 2000
  ),
  add constraint message_attachment_requires_filename check (
    (storage_path is null)
    or (file_name is not null and char_length(btrim(file_name)) > 0)
  ),
  add constraint message_storage_path_in_conversation check (
    (storage_path is null)
    or (storage_path like conversation_id::text || '/%')
  );


-- ── 4. Atomic send_first_message function ────────────────────────────────────

drop function if exists public.send_first_message(uuid, text);
drop function if exists public.send_first_message(uuid, text, text, text);

create or replace function public.send_first_message(
  p_listing_id uuid,
  p_content text default null,
  p_storage_path text default null,
  p_file_name text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_landlord_id uuid;
  v_conversation_id uuid;
  v_message_id uuid;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select role into v_caller_role
  from public.profiles
  where id = v_caller_id;

  if v_caller_role is distinct from 'renter' then
    raise exception 'Only renters can start conversations' using errcode = '42501';
  end if;

  select landlord_id into v_landlord_id
  from public.listings
  where id = p_listing_id;

  if v_landlord_id is null then
    raise exception 'Listing not found' using errcode = '23503';
  end if;

  -- Find existing or create new conversation
  select id into v_conversation_id
  from public.conversations
  where listing_id = p_listing_id and renter_id = v_caller_id;

  if v_conversation_id is null then
    insert into public.conversations (listing_id, renter_id, landlord_id)
    values (p_listing_id, v_caller_id, v_landlord_id)
    returning id into v_conversation_id;
  end if;

  -- Insert the first message
  insert into public.messages (
    conversation_id,
    sender_id,
    content,
    storage_path,
    file_name
  ) values (
    v_conversation_id,
    v_caller_id,
    coalesce(p_content, ''),
    p_storage_path,
    p_file_name
  )
  returning id into v_message_id;

  return jsonb_build_object(
    'conversation_id', v_conversation_id,
    'message_id', v_message_id
  );
end;
$$;

grant execute on function public.send_first_message(uuid, text, text, text) to authenticated;
