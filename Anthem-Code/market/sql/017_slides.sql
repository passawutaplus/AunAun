-- The slides at the top of the shop: ours to make. After 016.
set search_path = mkt_preview;

create table slides (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 40),
  line text not null default '' check (length(line) <= 80),
  image text not null check (image <> '' and photo_ok(image)),
  link text not null default '' check (link ~ '^(|/market\?cat=[a-z_]{2,30}|/market/(shop|work)/[0-9a-f-]{36})$'),
  shown boolean not null default true,
  place int not null
);

create function slide_save(p_id uuid, p_title text, p_line text, p_image text, p_link text) returns uuid language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare r uuid;
begin
  perform need_admin();
  if trim(coalesce(p_title, '')) = '' or coalesce(p_image, '') = '' then raise exception 'missing_fields'; end if;
  if p_id is null then
    lock table slides in share row exclusive mode;
    if (select count(*) from slides) >= 8 then raise exception 'slides_full'; end if;
    insert into slides (title, line, image, link, place) values (trim(p_title), trim(coalesce(p_line, '')), p_image, coalesce(p_link, ''), (select coalesce(max(place), 0) + 1 from slides)) returning id into r;
  else
    update slides set title = trim(p_title), line = trim(coalesce(p_line, '')), image = p_image, link = coalesce(p_link, '') where id = p_id returning id into r;
    if r is null then raise exception 'not_found'; end if;
  end if;
  return r;
exception when check_violation then raise exception 'slide_wrong';
end $$;
create function slide_show(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  update slides set shown = p_on where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;
/* One place earlier: changes places with the slide before it. */
create function slide_up(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
declare a slides; b slides;
begin
  perform need_admin();
  lock table slides in share row exclusive mode;
  select * into a from slides where id = p_id;
  if not found then raise exception 'not_found'; end if;
  select * into b from slides where place < a.place order by place desc limit 1;
  if not found then return; end if;
  update slides set place = case id when a.id then b.place else a.place end where id in (a.id, b.id);
end $$;
create function slide_remove(p_id uuid) returns void language plpgsql security definer set search_path = mkt_preview, pg_temp as $$
begin
  perform need_admin();
  delete from slides where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- Ours, so "Clear everything" in the preview leaves them alone.
alter table slides enable row level security;
revoke all on slides from public, mkt_anon, mkt_user;
grant select on slides to mkt_service, mkt_anon, mkt_user;
create policy s on slides for select to mkt_service using (true);
create policy r on slides for select to mkt_anon, mkt_user using (shown or is_admin());
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'mkt_preview'::regnamespace and p.proname in ('slide_save', 'slide_show', 'slide_up', 'slide_remove') loop
    execute format('revoke execute on function %s from public, mkt_anon, mkt_user', f);
    execute format('grant execute on function %s to mkt_service, mkt_user', f);
  end loop;
end $$;

insert into slides (title, line, image, link, place) values
  ('Painted by hand', 'ต้นฉบับ มีชิ้นเดียว', '/images/market/tide.webp', '/market?cat=painting', 1),
  ('Ton Press', 'ภาพพิมพ์มือจากกรุงเทพฯ', '/images/market/grid.webp', '/market?cat=handmade_print', 2),
  ('Prints for your wall', 'เริ่มต้นหลักร้อย', '/images/market/suns.webp', '/market?cat=art_print', 3);
reset search_path;
