-- Future page (owner 2026-12-16): Jobs is parked and Desk takes its place, so the waitlist also takes feature 'desk'
-- with the roles 'free' (I work freelance) and 'studio' (I run a studio). 'jobs' rows stay valid; nothing is removed.
begin;

alter table anthem.future_waitlist drop constraint if exists future_waitlist_feature_check;
alter table anthem.future_waitlist add constraint future_waitlist_feature_check
  check (feature in ('jobs', 'shops', 'desk'));

alter table anthem.future_waitlist drop constraint if exists future_waitlist_check;
alter table anthem.future_waitlist drop constraint if exists future_waitlist_roles_check;
alter table anthem.future_waitlist add constraint future_waitlist_roles_check check (
  cardinality(roles) between 1 and 2
  and (
    (feature = 'jobs' and roles <@ array['seek', 'hire']::text[])
    or (feature = 'shops' and roles <@ array['sell', 'buy']::text[])
    or (feature = 'desk' and roles <@ array['free', 'studio']::text[])
  )
);

commit;
