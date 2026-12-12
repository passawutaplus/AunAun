-- Private note per chat (owner 2026-12-12): under the private room label, a note about the chat partner that only
-- its owner sees. Stored on my own shared.conversation_prefs row next to `label`, so the existing RLS (only my own
-- rows; writing also needs me in that chat) covers it. Additive only: one nullable column + a length check.

alter table shared.conversation_prefs add column if not exists note text;
alter table shared.conversation_prefs drop constraint if exists conversation_prefs_note_len;
alter table shared.conversation_prefs add constraint conversation_prefs_note_len
  check (note is null or char_length(note) <= 500);

notify pgrst, 'reload schema';

-- down -----------------------------------------------------------------------------------------
-- see Solo-Code/supabase/manual/rollback-20261212150000_chat_private_note.sql
