-- Abangers — Migration 0022: create notifications table, RLS, and event triggers (#24, #119, #120, #121)
--
-- WHY: Provide in-platform notifications for renters and landlords on key events
-- (Story [S3-06] #24), completing sub-issues #119, #120, and #121.
-- Automatically notifies users when a visit request is submitted, confirmed,
-- declined, or cancelled, or when a new message is received.
-- Approved Plan: https://github.com/zedric-git/abangers/issues/24#issuecomment-7223842831
--
-- WHAT THIS ADDS:
--   1. Table: public.notifications with UUID primary key, foreign key to profiles,
--      type, title, message, link, read flag, and timestamp.
--   2. Named CHECK constraints on type and non-empty lengths.
--   3. Indexes on user_id, unread filter, and created_at ordering.
--   4. Row Level Security (RLS) policies allowing users to view, update (read flag only),
--      and delete their own notifications.
--   5. Column-level grants: authenticated can select, delete, and update (read) only.
--      Direct app INSERT is blocked; only security definer triggers create notifications.
--   6. Event trigger on public.visit_requests for new, confirmed, declined, and cancelled requests.
--   7. Event trigger on public.messages for new messages to the other participant.
--
-- ERRORS THE APP WILL SEE:
--   42501  not allowed: direct INSERT from application users (only security definer
--          triggers create notifications), or UPDATE on any column other than read.
--   no error and no row back: SELECT, UPDATE, or DELETE on someone else's notification
--          (RLS filters out other users' rows silently).


-- ── 1. The notifications table ──────────────────────────────────────────────
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now(),

  constraint notification_type_check check (
    type in (
      'visit_request_new',
      'visit_request_confirmed',
      'visit_request_declined',
      'visit_request_cancelled',
      'message_new'
    )
  ),
  constraint notification_title_not_empty check (
    char_length(btrim(title)) > 0 and char_length(title) <= 200
  ),
  constraint notification_message_not_empty check (
    char_length(btrim(message)) > 0 and char_length(message) <= 1000
  )
);


-- ── 2. Indexes ───────────────────────────────────────────────────────────────
create index if not exists notifications_user_id_idx
  on public.notifications (user_id);

create index if not exists notifications_user_id_unread_idx
  on public.notifications (user_id) where read = false;

create index if not exists notifications_user_id_created_at_idx
  on public.notifications (user_id, created_at desc);


-- ── 3. Row Level Security ────────────────────────────────────────────────────
alter table public.notifications enable row level security;

drop policy if exists "Users can view own notifications" on public.notifications;
create policy "Users can view own notifications"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own notifications" on public.notifications;
create policy "Users can delete own notifications"
  on public.notifications for delete
  to authenticated
  using (auth.uid() = user_id);


-- ── 4. Grants ────────────────────────────────────────────────────────────────
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;


-- ── 5. Database Triggers ─────────────────────────────────────────────────────

-- 5a. Trigger on visit requests
create or replace function public.notify_on_visit_request_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing_title text;
begin
  -- Skip during database seeding and migrations when there is no authenticated caller
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- New visit request: notify landlord
    select title into v_listing_title
    from public.listings
    where id = new.listing_id;

    insert into public.notifications (
      user_id,
      type,
      title,
      message,
      link,
      read
    ) values (
      new.landlord_id,
      'visit_request_new',
      'New Visit Request',
      left(format('You have a new visit request for %s on %s.', coalesce(v_listing_title, 'your listing'), new.visit_date), 1000),
      '/dashboard/landlord/visit-requests',
      false
    );

    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Only act when status changes
    if old.status = new.status then
      return new;
    end if;

    select title into v_listing_title
    from public.listings
    where id = new.listing_id;

    if old.status = 'pending' and new.status = 'confirmed' then
      -- Request confirmed: notify renter
      insert into public.notifications (
        user_id,
        type,
        title,
        message,
        link,
        read
      ) values (
        new.renter_id,
        'visit_request_confirmed',
        'Visit Request Confirmed',
        left(format('Your visit request for %s on %s has been confirmed.', coalesce(v_listing_title, 'the listing'), new.visit_date), 1000),
        '/dashboard/renter/visits',
        false
      );
    elsif old.status = 'pending' and new.status = 'declined' then
      -- Request declined: notify renter (with reason if available)
      insert into public.notifications (
        user_id,
        type,
        title,
        message,
        link,
        read
      ) values (
        new.renter_id,
        'visit_request_declined',
        'Visit Request Declined',
        case
          when new.decline_reason is not null and btrim(new.decline_reason) <> '' then
            left(format('Your visit request for %s on %s was declined: %s', coalesce(v_listing_title, 'the listing'), new.visit_date, new.decline_reason), 1000)
          else
            left(format('Your visit request for %s on %s was declined.', coalesce(v_listing_title, 'the listing'), new.visit_date), 1000)
        end,
        '/dashboard/renter/visits',
        false
      );
    elsif (old.status = 'pending' or old.status = 'confirmed') and new.status = 'cancelled' then
      -- Request cancelled: notify landlord
      insert into public.notifications (
        user_id,
        type,
        title,
        message,
        link,
        read
      ) values (
        new.landlord_id,
        'visit_request_cancelled',
        'Visit Request Cancelled',
        left(format('The visit request for %s on %s was cancelled.', coalesce(v_listing_title, 'your listing'), new.visit_date), 1000),
        '/dashboard/landlord/visit-requests',
        false
      );
    end if;

    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists on_visit_request_event on public.visit_requests;
create trigger on_visit_request_event
  after insert or update of status on public.visit_requests
  for each row execute function public.notify_on_visit_request_event();


-- 5b. Trigger on messages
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

  v_preview := substring(btrim(new.content) from 1 for 150);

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

drop trigger if exists on_message_event on public.messages;
create trigger on_message_event
  after insert on public.messages
  for each row execute function public.notify_on_message_event();
