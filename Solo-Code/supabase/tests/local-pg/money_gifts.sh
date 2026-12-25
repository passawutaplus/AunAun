#!/bin/bash
# Local test of 20261225140000_money_gifts.sql on a THROWAWAY Postgres (see README.md for the scratch cluster).
# Usage: PGPORT=54329 ./money_gifts.sh   — drops and recreates database "gifts".
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"; PORT="${PGPORT:-54329}"
P() { psql -h 127.0.0.1 -p "$PORT" -U postgres -q -v ON_ERROR_STOP=1 "$@"; }
P -c "drop database if exists gifts" -c "create database gifts"
P -d gifts -f "$HERE/money_gifts_setup.sql"
# Twice: the file must be safe to run again.
P -d gifts -f "$HERE/../../migrations/20261225140000_money_gifts.sql"
P -d gifts -f "$HERE/../../migrations/20261225140000_money_gifts.sql" 2>/dev/null
P -d gifts -f "$HERE/money_gifts_test.sql"
# Two withdrawals at the same moment: only one may win.
U="set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b'; set role authenticated;"
for i in 1 2 3 4; do P -d gifts -c "$U select public.money_wallet_withdraw(50000, gen_random_uuid())" >/dev/null 2>&1 & done; wait
N=$(P -d gifts -tA -c "select count(*) from shared.money_gift_payouts where status='requested'")
[ "$N" = 1 ] && echo "PASS 4 simultaneous withdrawals: 1 accepted" || { echo "FAIL simultaneous withdrawals: $N"; exit 1; }
