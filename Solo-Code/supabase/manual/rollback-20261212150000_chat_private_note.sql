-- Rollback of 20261212150000_chat_private_note.sql (drops everyone's private chat notes).
alter table shared.conversation_prefs drop constraint if exists conversation_prefs_note_len;
alter table shared.conversation_prefs drop column if exists note;
notify pgrst, 'reload schema';
