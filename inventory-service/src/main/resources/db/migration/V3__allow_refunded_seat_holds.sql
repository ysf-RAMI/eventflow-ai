ALTER TABLE seat_hold DROP CONSTRAINT IF EXISTS seat_hold_status_check;

ALTER TABLE seat_hold
    ADD CONSTRAINT chk_seat_hold_status
    CHECK (status IN ('ACTIVE', 'CONFIRMED', 'REFUNDED', 'RELEASED', 'EXPIRED'));
