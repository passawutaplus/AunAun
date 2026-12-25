-- Assertions for money_gifts; the first wrong answer stops the run.
create schema t; grant usage on schema t to public;
create function t.ok(what text, pass boolean) returns void language plpgsql as $$
begin if pass is true then raise notice 'PASS %', what; else raise exception 'FAIL %', what; end if; end $$;
create function t.err(what text, sql text, want text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if sqlerrm like '%' || want || '%' then raise notice 'PASS % (%)', what, want; return; end if;
    raise exception 'FAIL %: got "%", wanted "%"', what, sqlerrm, want;
  end;
  raise exception 'FAIL %: no error, wanted "%"', what, want;
end $$;
create function t.who(id text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when id = '' then '' else '00000000-0000-0000-0000-00000000000' || id end, false) $$;
\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set C '''00000000-0000-0000-0000-00000000000c'''
\set D '''00000000-0000-0000-0000-00000000000d'''
\o /dev/null

-- who may call what
select t.ok('anon can call none of the functions', not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','shared') and p.proname like 'money%' and has_function_privilege('anon', p.oid, 'execute')));
select t.ok('members can call only the 6 public ones', (select array_agg(p.proname::text order by p.proname::text collate "C") from pg_proc p where p.proname like 'money\_%' and has_function_privilege('authenticated', p.oid, 'execute'))
  = array['money_gift_access','money_gift_admin_overview','money_gift_admin_payout','money_wallet','money_wallet_withdraw','money_wallet_withdraw_cancel']);
select t.ok('nobody on the web reads the tables', not exists (select 1 from pg_class c, unnest(array['anon','authenticated']) r where c.relname like 'money\_gift%' and c.relkind='r' and has_table_privilege(r, c.oid, 'select,insert,update,delete')));

-- test mode: admins only
select t.err('a member cannot send while testing', format('select public.money_gift_create(%L,%L,%L,%L,gen_random_uuid())', :C, :B, 'coffee', ''), 'gifts_closed');
select t.who('c'); set role authenticated;
select t.ok('a member sees it closed', (public.money_gift_access()->>'allowed') = 'false');
select t.err('a member has no wallet while testing', 'select public.money_wallet()', 'gifts_closed');
select t.err('a member cannot open the back office', 'select public.money_gift_admin_overview()', 'admin_only');
reset role;
update shared.money_gift_settings set is_open = true;
select t.err('"open" alone does not open test mode', format('select public.money_gift_create(%L,%L,%L,%L,gen_random_uuid())', :C, :B, 'coffee', ''), 'gifts_closed');
create temp table x as select (public.money_gift_create(:A, :A, 'studio', ' hi ', '11111111-1111-1111-1111-111111111111')->>'id')::uuid as id;
select public.money_gift_settle(x.id, 'pi_test1', 100000, 'thb', false, 2000, now() - interval '3 days') from x;
select t.who('a');
select t.ok('admin test wallet shows 900', (public.money_wallet()->>'available_satang')::int = 90000);
select t.ok('test mode sends no notification', not exists (select 1 from shared.notifications));

-- live
update shared.money_gift_settings set mode = 'live';
select t.ok('test money is invisible in live mode', (public.money_wallet()->>'available_satang')::int = 0);
select t.err('no gift to yourself', format('select public.money_gift_create(%L,%L,%L,%L,gen_random_uuid())', :C, :C, 'coffee', ''), 'cannot_gift_yourself');
select t.err('no gift over a block', format('select public.money_gift_create(%L,%L,%L,%L,gen_random_uuid())', :D, :B, 'coffee', ''), 'recipient_unavailable');
select t.err('unknown gift', format('select public.money_gift_create(%L,%L,%L,%L,gen_random_uuid())', :C, :B, 'yacht', ''), 'invalid_gift');
truncate x; insert into x select (public.money_gift_create(:C, :B, 'studio', 'love it', '22222222-2222-2222-2222-222222222222')->>'id')::uuid;
select t.ok('same request = same gift', (public.money_gift_create(:C, :B, 'studio', 'love it', '22222222-2222-2222-2222-222222222222')->>'id')::uuid = (select id from x));
select public.money_gift_attach(id, 'pi_live1') from x;
select t.err('another payment cannot settle it', format('select public.money_gift_settle(%L,%L,100000,%L,true,0,now())', id, 'pi_other', 'thb'), 'intent_mismatch') from x;
select t.err('a wrong amount cannot settle it', format('select public.money_gift_settle(%L,%L,100,%L,true,0,now())', id, 'pi_live1', 'thb'), 'amount_mismatch') from x;
select t.err('a test payment cannot settle a real gift', format('select public.money_gift_settle(%L,%L,100000,%L,false,0,now())', id, 'pi_live1', 'thb'), 'mode_mismatch') from x;
select public.money_gift_fail(id, 'pi_live1') from x;
select public.money_gift_settle(id, 'pi_live1', 100000, 'thb', true, 1650, now()) from x;
select public.money_gift_settle(id, 'pi_live1', 100000, 'thb', true, 1650, now()) from x;
select t.who('b');
select t.ok('late payment settles once, waiting to clear', (public.money_wallet()->>'pending_satang')::int = 90000 and (public.money_wallet()->>'available_satang')::int = 0);
select t.ok('artist told once', (select count(*) from shared.notifications where user_id = :B and kind = 'payment.gift') = 1);
select t.err('needs a verified bank account', 'select public.money_wallet_withdraw(50000, gen_random_uuid())', 'bank_not_verified');
insert into shared.payout_profiles values (:B, 'KBANK', '1234564821', 'Artist', null, now());
select t.err('cannot take money that has not cleared', 'select public.money_wallet_withdraw(50000, gen_random_uuid())', 'not_enough');
select public.money_gift_refund(id, 'pi_live1', 50000) from x;
select public.money_gift_refund(id, 'pi_live1', 50000) from x;
select t.ok('half refund takes half back, once', (public.money_wallet()->>'pending_satang')::int = 45000);
select public.money_gift_refund(id, 'pi_live1', 100000) from x;
select t.ok('full refund leaves nothing', (public.money_wallet()->>'pending_satang')::int = 0 and (select status from shared.money_gifts g join x using (id)) = 'refunded');
select t.err('the ledger cannot be edited', 'update shared.money_gift_ledger set amount_satang = 1', 'only grows');
select t.err('the ledger cannot be deleted', 'delete from shared.money_gift_ledger', 'only grows');

truncate x; insert into x select (public.money_gift_create(:C, :B, 'studio', '', gen_random_uuid())->>'id')::uuid;
select public.money_gift_settle(id, 'pi_live2', 100000, 'thb', true, 1650, now() - interval '3 days') from x;
select t.err('below 500 baht', 'select public.money_wallet_withdraw(49999, gen_random_uuid())', 'below_minimum');
select t.err('more than the balance', 'select public.money_wallet_withdraw(90001, gen_random_uuid())', 'not_enough');
set role authenticated;
create temp table w as select public.money_wallet_withdraw(60000, '33333333-3333-3333-3333-333333333333') as id;
select t.ok('same tap twice = same request', public.money_wallet_withdraw(60000, '33333333-3333-3333-3333-333333333333') = (select id from w));
select t.ok('balance goes down at once', (public.money_wallet()->>'available_satang')::int = 30000);
select t.ok('account number is masked for the web', (public.money_wallet()->'bank'->>'last4') = '4821' and public.money_wallet()::text not like '%123456%');
select t.err('one open request at a time', 'select public.money_wallet_withdraw(50000, gen_random_uuid())', 'withdraw_in_progress');
select public.money_wallet_withdraw_cancel(id) from w;
select t.ok('cancel brings it back', (public.money_wallet()->>'available_satang')::int = 90000);
select t.err('cancel only once', format('select public.money_wallet_withdraw_cancel(%L)', id), 'cannot_cancel') from w;
truncate w; insert into w select public.money_wallet_withdraw(60000, gen_random_uuid());
select t.err('an artist cannot approve', format('select public.money_gift_admin_payout(%L,%L)', id, 'start'), 'admin_only') from w;
reset role;

-- bank details changed after the request must not move an open transfer
update shared.payout_profiles set account_number = '9999999999' where user_id = :B;
select t.who('a');
select t.ok('back office shows the account of the request', (public.money_gift_admin_overview()->'payouts'->0->>'account_number') = '1234564821');
select t.err('must start before done', format('select public.money_gift_admin_payout(%L,%L,%L)', id, 'done', 'R1'), 'wrong_status') from w;
select public.money_gift_admin_payout(id, 'start') from w;
select t.who('b'); select t.err('no cancel while transferring', format('select public.money_wallet_withdraw_cancel(%L)', id), 'cannot_cancel') from w;
select t.who('a');
select t.err('done needs a reference', format('select public.money_gift_admin_payout(%L,%L,%L)', id, 'done', ' '), 'ref_required') from w;
select public.money_gift_admin_payout(id, 'done', 'R1') from w;
select t.err('done only once', format('select public.money_gift_admin_payout(%L,%L,%L)', id, 'done', 'R2'), 'wrong_status') from w;
select t.err('no reject after done', format('select public.money_gift_admin_payout(%L,%L,null,%L)', id, 'reject', 'x'), 'wrong_status') from w;
select t.ok('each step is in the audit log', (select count(*) from shared.admin_audit_log) = 2);

-- second request: reused reference, then reject
truncate x; insert into x select (public.money_gift_create(:C, :B, 'studio', '', gen_random_uuid())->>'id')::uuid;
select public.money_gift_settle(id, 'pi_live3', 100000, 'thb', true, 1650, now() - interval '3 days') from x;
select t.who('b'); truncate w; insert into w select public.money_wallet_withdraw(120000, gen_random_uuid());
select t.who('a'); select public.money_gift_admin_payout(id, 'start') from w;
select t.err('one bank reference closes one request', format('select public.money_gift_admin_payout(%L,%L,%L)', id, 'done', 'R1'), 'ref_used') from w;
select t.err('reject needs a reason', format('select public.money_gift_admin_payout(%L,%L)', id, 'reject'), 'note_required') from w;
select public.money_gift_admin_payout(id, 'reject', null, 'name does not match') from w;
select t.who('b');
select t.ok('reject brings it back', (public.money_wallet()->>'available_satang')::int = 120000 and (public.money_wallet()->>'withdrawn_satang')::int = 60000);
-- refund after the artist was paid: the wallet can go down, and blocks new withdrawals
select public.money_gift_refund(id, 'pi_live3', 100000) from x;
select t.ok('refund after clearing comes out of the wallet', (public.money_wallet()->>'available_satang')::int = 30000);
update shared.money_gift_settings set is_open = false;
select t.ok('closing gifts keeps the artist''s wallet open', (public.money_wallet()->>'available_satang')::int = 30000);
update shared.money_gift_settings set is_open = true;
do $$ begin for i in 1..30 loop perform public.money_gift_create('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000b','pencil','',gen_random_uuid()); end loop;
  raise exception 'FAIL no hourly limit'; exception when others then if sqlerrm <> 'too_many_gifts' then raise; end if; raise notice 'PASS hourly limit'; end $$;
-- fill the wallet for the simultaneous test in money_gifts.sh
insert into shared.money_gift_ledger (user_id, livemode, kind, amount_satang, event_key) values (:B, true, 'gift', 500000, 'fixture');
