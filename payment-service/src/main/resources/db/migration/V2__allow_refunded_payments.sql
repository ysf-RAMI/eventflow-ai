ALTER TABLE payment DROP CONSTRAINT IF EXISTS payment_status_check;

ALTER TABLE payment
    ADD CONSTRAINT chk_payment_status
    CHECK (status IN ('PENDING', 'SUCCEEDED', 'REFUNDED', 'FAILED'));
