-- Messages read in one's own language. Runs after 006_social.sql.
-- The page asks, this table waits, market-bot (which holds the Google key) fills it in. Each message is translated once per language.
set search_path = mkt_preview;

create table translations (
  message_id bigint not null references messages on delete cascade, lang text not null check (lang in ('th', 'en', 'zh')),
  body text not null default '', asked_by uuid not null references people, tries int not null default 0, taken_at timestamptz, at timestamptz not null default now(),
  primary key (message_id, lang)
);
create index on translations (asked_by, at);
create index on translations (at) where body = '';
create trigger wake after insert on translations referencing new table as fresh for each statement execute function wake();

/* Only messages somebody sent to the person who asks. At most 200 a day each and 2,000 in all, so nobody can run up the bill: past that, people see the original. */
create function translate_ask(p_ids bigint[], p_lang text) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare u uuid := need_user(); room int;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_preview.translations'));
  select least(200 - count(*) filter (where asked_by = u), 2000 - count(*), 30)::int into room from translations where at > now() - interval '1 day';
  insert into translations (message_id, lang, asked_by)
    select id, p_lang, u from messages where id = any(p_ids) and u in (buyer_id, shop_id) and sender <> u and body <> ''
      and not exists (select 1 from translations t where t.message_id = messages.id and t.lang = p_lang)
    order by id desc limit greatest(room, 0)
  on conflict do nothing;
end $$;

create function translate_take() returns table (id text, lang text, body text) language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  return query with x as (
    update translations t set taken_at = now(), tries = tries + 1
      where (t.message_id, t.lang) in (select w.message_id, w.lang from translations w where w.body = '' and w.tries < 3 and (w.taken_at is null or w.taken_at < now() - interval '1 minute')
        order by w.at limit 30 for update skip locked) returning t.message_id, t.lang)
    select m.id::text, x.lang, m.body from x join messages m on m.id = x.message_id order by m.id;
end $$;
create function translate_done(p_id text, p_lang text, p_body text) returns void language sql security definer set search_path = mkt_preview, pg_temp as
$$ update translations set body = left(p_body, 4000) where message_id = p_id::bigint and lang = p_lang $$;

create or replace function reset_all() returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  if (select mode from settings) <> 'test' then raise exception 'not_in_this_mode'; end if;
  truncate settings, people, shops, shop_private, vacations, listings, cart_items, checkouts, orders, order_items, certificates, disputes, refunds,
    payouts, reviews, ledger, provider_events, notices, audit, documents, doc_counters, slips, messages, kyc, notice_prefs, chat_reports, likes, follows, translations restart identity;
  -- What was sent today still counts towards today's limit.
  delete from outbox where sent_at is null or sent_at < now() - interval '1 day';
  update outbox set key = 'old:' || id where key not like 'old:%';
  alter sequence order_no restart;
  insert into settings default values;
end $$;

alter table translations enable row level security;
revoke all on translations from public, mkt_anon, mkt_user;
grant select, insert, update, delete on translations to mkt_service;
grant select on translations to mkt_user;
create policy s on translations to mkt_service using (true) with check (true);
-- Whoever may read the message may read its translation: the inner select follows the rules of `messages`.
create policy r on translations for select using (exists (select 1 from messages m where m.id = message_id));
revoke execute on function translate_ask(bigint[], text), translate_take(), translate_done(text, text, text) from public, mkt_anon, mkt_user;
grant execute on function translate_ask(bigint[], text) to mkt_user, mkt_service;
grant execute on function translate_take(), translate_done(text, text, text) to mkt_service;
reset search_path;
