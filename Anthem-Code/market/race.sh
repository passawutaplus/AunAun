#!/bin/bash
# Many people at the same moment, on a THROWAWAY Postgres (PGlite has a single connection, so it can't show races).
# Usage: PGPORT=54329 market/race.sh   — drops and recreates database "mktrace".
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"; PORT="${PGPORT:-54329}"
P() { psql -h 127.0.0.1 -p "$PORT" -U postgres -qtA -v ON_ERROR_STOP=1 "$@"; }
P -c "drop database if exists mktrace" -c "create database mktrace"
D() { P -d mktrace "$@"; }
D -f "$HERE/sql/001_market.sql" -f "$HERE/sql/002_autopilot.sql" -f "$HERE/sql/003_shops_shipping.sql" -f "$HERE/sql/004_chat_links.sql"
D <<'SQL'
set search_path = mkt_preview;
insert into people select ('00000000-0000-4000-8000-0000000000'||lpad(n::text,2,'0'))::uuid, 'P'||n, 'p'||n, case n when 99 then 'admin' else 'member' end from generate_series(1,22) n union all select '00000000-0000-4000-8000-000000000099','A','a','admin';
insert into shops(id,name,status) select id,name,'approved' from people where handle in ('p21','p22');
insert into shop_private select id,'KBank',name,'1234',now()-interval '9 days' from shops;
insert into listings(id,shop_id,kind,title,size,price_satang,edition_total) values
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021','original','One','A4',100000,1),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000022','print','Five','A4',100000,5);
insert into cart_items select p.id,l.id,1,now() from people p, listings l where p.handle ~ '^p([1-9]|1[0-9]|20)$' and (l.title='Five' or right(p.handle,1) in ('1','3','5'));
SQL
AS() { echo "set search_path=mkt_preview; select set_config('mkt.user','00000000-0000-4000-8000-0000000000$1',false); set role mkt_user;"; }
for n in $(seq -w 1 20); do D -c "$(AS $n) select checkout_start(gen_random_uuid(),'Name','0812345678','Some address 1')" >/dev/null 2>"/tmp/race.$n" & done; wait
ok() { [ "$1" = "$2" ] && echo "PASS $3" || { echo "FAIL $3: got $1, want $2"; exit 1; }; }
ok "$(cat /tmp/race.* | grep -c deadlock || true)" 0 "no deadlocks"
ok "$(D -c "select reserved from mkt_preview.listings where title='Five'")" 5 "20 buyers, 5 copies: 5 held"
ok "$(D -c "select reserved<=1 from mkt_preview.listings where title='One'")" t "single original held at most once"
C=$(D -c "select id from mkt_preview.checkouts limit 1"); T=$(D -c "select total_satang from mkt_preview.checkouts where id='$C'")
for i in $(seq 8); do D -c "set role mkt_service; select mkt_preview.payment_succeeded('evt','$C','pi',$T,'thb',0,now())" >/dev/null 2>&1 & done; wait
ok "$(D -c "select coalesce(sum(amount_satang),0) from mkt_preview.ledger where account='psp'")" "$T" "same payment 8 times at once: counted once"
S=$(D -c "select shop_id from mkt_preview.orders where checkout_id='$C' limit 1")
D -c "set search_path=mkt_preview; update orders set status='received' where checkout_id='$C'; select order_finish(id) from orders where checkout_id='$C'" >/dev/null
for i in $(seq 8); do D -c "$(AS ${S: -2}) select payout_request(50000,gen_random_uuid())" >/dev/null 2>&1 & done; wait
ok "$(D -c "select count(*) from mkt_preview.payouts")" 1 "8 withdrawals of more than half the balance: 1 accepted"
ok "$(D -c "select count(*) from mkt_preview.books_check()")" 0 "books add up"
rm -f /tmp/race.*

# A shop code for 3 people, 12 of them paying at once (019). A page sends the total it shows, so the rest are told the price changed.
P -c "drop database if exists mktrace_code" -c "create database mktrace_code"
C() { P -d mktrace_code "$@"; }
cat "$HERE"/sql/*.sql | C -f - >/dev/null
C <<'SQL'
set search_path = mkt_preview;
insert into people select ('00000000-0000-4000-8000-0000000001'||lpad(n::text,2,'0'))::uuid, 'R'||n, 'r'||n, 'member' from generate_series(1,12) n union all select '00000000-0000-4000-8000-000000000199','S','rs','member';
insert into shops(id,name,status) values ('00000000-0000-4000-8000-000000000199','S','approved');
insert into listings(id,shop_id,kind,title,size,price_satang,edition_total) values ('10000000-0000-4000-8000-000000000199','00000000-0000-4000-8000-000000000199','print','R','A4',100000,100);
insert into shop_codes(code,shop_id,pct,uses,ends_at,created_at) values ('LAST3','00000000-0000-4000-8000-000000000199',20,3,clock()+interval '9 days',clock());
insert into cart_items select id,'10000000-0000-4000-8000-000000000199',1,now() from people where handle ~ '^r[0-9]+$';
insert into cart_codes select id,'00000000-0000-4000-8000-000000000199','LAST3' from people where handle ~ '^r[0-9]+$';
SQL
for n in $(seq -w 1 12); do C -c "set search_path=mkt_preview; select set_config('mkt.user','00000000-0000-4000-8000-0000000001$n',false); set role mkt_user; select checkout_start(gen_random_uuid(),'Name','0812345678','99/1 Some road Bangkok 10330');" >/dev/null 2>&1 & done; wait
N=$(C -c "select count(*) from mkt_preview.orders where sale_code = 'LAST3'")
[ "$N" = 3 ] && echo "PASS a code for 3 people, 12 at once: 3 got it" || { echo "FAIL a code for 3 people went to $N"; exit 1; }
