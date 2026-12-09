-- Two-step checkout adds the PROCESSING booking status (payment running,
-- hold active). Widen the status check constraint accordingly.
ALTER TABLE booking DROP CONSTRAINT booking_status_check;
ALTER TABLE booking ADD CONSTRAINT booking_status_check
    CHECK (status::text = ANY (ARRAY['PENDING'::character varying, 'HELD'::character varying, 'PROCESSING'::character varying, 'CONFIRMED'::character varying, 'FAILED'::character varying, 'EXPIRED'::character varying, 'CANCELLED'::character varying]::text[]));
