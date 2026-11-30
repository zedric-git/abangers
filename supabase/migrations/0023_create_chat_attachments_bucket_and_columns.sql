-- Abangers — Migration 0023: private chat-attachments storage bucket and message columns (#329)
--
-- WHY: Allow renters and landlords to securely send photo and document attachments
-- in their chat messages (Issue #329). The files are stored in a private bucket,
-- accessible only to the two participants of the conversation via short-lived signed URLs.
--
-- Plan: https://github.com/zedric-git/abangers/issues/329#issuecomment-7268003825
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
--      - Message must have non-empty text OR an attachment (message_has_content_or_attachment).
--      - If text is present, at most 2,000 characters (message_content_length).
--      - If attachment is present, file_name is required (message_attachment_requires_filename).
--      - storage_path must match conversation_id folder (message_storage_path_in_conversation).
--   5. Updates `notify_on_message_event` to handle attachment-only notifications:
--      quotes text preview if present, "Sent a photo" for image extensions, or "Sent an attachment".
--
-- ERRORS THE APP WILL SEE (for upload-attachment.ts, send-message.ts and loader.ts):
--   Storage (chat-attachments):
--     413  Payload Too Large: file exceeds the 10 MB limit.
--     415  Unsupported Media Type: file type is not JPEG, PNG, WebP, or PDF.
--     403  Forbidden: caller is not a participant in the conversation folder,
--          uploading outside a folder, or trying to replace/delete a file (upsert: true).
--     404  Not Found: file does not exist, or caller is a third party / anon (RLS hides it).
--     409  Conflict: uploading without upsert to a path that already has a file.
--   Database (public.messages):
--     23514  CHECK constraint violation: empty text without attachment, content > 2,000 chars,
--            attachment without file_name, or storage_path outside conversation folder.
--     42501  RLS violation: caller is not a participant in the conversation.
--     23503  Foreign key violation: invalid conversation_id or sender_id.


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


-- ── 4. Update message notification trigger ──────────────────────────────────

create or replace function public.notify_on_message_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_renter_id uuid;
  v_landlord_id uuid;
  v_recipient_id uuid;
  v_link text;
  v_sender_name text;
  v_preview text;
begin
  -- Skip during database seeding and migrations when there is no authenticated caller
  if auth.uid() is null then
    return new;
  end if;

  select renter_id, landlord_id into v_renter_id, v_landlord_id
  from public.conversations
  where id = new.conversation_id;

  if not found then
    return new;
  end if;

  if new.sender_id = v_renter_id then
    v_recipient_id := v_landlord_id;
    v_link := '/dashboard/landlord/messages';
  elsif new.sender_id = v_landlord_id then
    v_recipient_id := v_renter_id;
    v_link := '/dashboard/renter/messages';
  else
    return new;
  end if;

  select full_name into v_sender_name
  from public.profiles
  where id = new.sender_id;

  if new.content is not null and btrim(new.content) <> '' then
    v_preview := substring(btrim(new.content) from 1 for 150);
  elsif new.file_name is not null and new.file_name ~* '\.(jpe?g|jpe|jfif|png|webp)$' then
    v_preview := 'Sent a photo';
  else
    v_preview := 'Sent an attachment';
  end if;

  insert into public.notifications (
    user_id,
    type,
    title,
    message,
    link,
    read
  ) values (
    v_recipient_id,
    'message_new',
    'New Message',
    left(format('%s: %s', coalesce(v_sender_name, 'New message'), v_preview), 1000),
    v_link,
    false
  );

  return new;
end;
$$;
