#!/bin/bash
set -e
K1=f2417df4-f068-47f5-9cad-4cd805568ae5
K2=37b8ad49-7029-4bfe-9a90-4d00335ffd21
K3=e7fa0ceb-bde2-4889-9045-1ba185be8d5c
KEPT="'$K1','$K2','$K3'"

# booking_db: drop bookings (and items) of removed events
docker exec eventflow-booking-db psql -U eventflow -d booking_db -c "DELETE FROM booking_item WHERE booking_id IN (SELECT id FROM booking WHERE event_id NOT IN ($KEPT));"
docker exec eventflow-booking-db psql -U eventflow -d booking_db -c "DELETE FROM booking WHERE event_id NOT IN ($KEPT);"

# payment_db: payments whose booking no longer exists (removed events + orphans)
docker exec eventflow-booking-db psql -U eventflow -d booking_db -At -c "SELECT id FROM booking" > /tmp/kept_bookings.txt
IDS=$(sed "s/^/'/; s/$/'/" /tmp/kept_bookings.txt | paste -sd, -)
docker exec eventflow-payment-db psql -U eventflow -d payment_db -c "DELETE FROM payment WHERE booking_id NOT IN ($IDS);"

# inventory_db: holds + seats of removed events (seat_hold references seat_id)
docker exec eventflow-inventory-db psql -U eventflow -d inventory_db -c "DELETE FROM seat_hold WHERE seat_id IN (SELECT id FROM event_seat WHERE event_id NOT IN ($KEPT));"
docker exec eventflow-inventory-db psql -U eventflow -d inventory_db -c "DELETE FROM event_seat WHERE event_id NOT IN ($KEPT);"

# catalog_db: remove old events, move the two past-dated keepers to the future
docker exec eventflow-catalog-db psql -U eventflow -d catalog_db -c "DELETE FROM events WHERE id NOT IN ($KEPT);"
docker exec eventflow-catalog-db psql -U eventflow -d catalog_db -c "UPDATE events SET event_date = '2026-12-15 20:00:00' WHERE id = '$K3';"
docker exec eventflow-catalog-db psql -U eventflow -d catalog_db -c "UPDATE events SET event_date = '2026-12-22 20:00:00' WHERE id = '$K2';"

echo '=== REMAINING EVENTS ==='
docker exec eventflow-catalog-db psql -U eventflow -d catalog_db -c "SELECT title, status, event_date, (artwork_key IS NOT NULL) AS art FROM events ORDER BY event_date;"
echo '=== COUNTS ==='
docker exec eventflow-booking-db psql -U eventflow -d booking_db -c "SELECT count(*) AS bookings FROM booking;"
docker exec eventflow-payment-db psql -U eventflow -d payment_db -c "SELECT count(*) AS payments FROM payment;"
docker exec eventflow-inventory-db psql -U eventflow -d inventory_db -c "SELECT count(*) AS seats FROM event_seat; SELECT count(*) AS holds FROM seat_hold;"
