-- Rollback of 20261206120000_redesign_group_chat_extras.sql (drops polls, invites and extra pins).
drop function if exists public.join_group_by_invite(text);
drop function if exists public.group_invite_preview(text);
drop table if exists shared.chat_poll_votes;
drop table if exists shared.chat_polls;
drop table if exists shared.group_invites;
drop table if exists shared.chat_pins;
alter table shared.conversation_prefs drop constraint if exists conversation_prefs_notify_check;
alter table shared.conversation_prefs drop column if exists notify;
-- then re-run the skip_muted_chat_notification body from 20261129130000_redesign_chat.sql
