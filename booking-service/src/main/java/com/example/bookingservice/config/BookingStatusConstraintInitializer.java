package com.example.bookingservice.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Guarantees the booking_status_check constraint exists on every environment.
 * Booking-service has no Flyway (Hibernate ddl-auto=update owns the schema),
 * and ddl-auto never (re)creates check constraints on an existing table, so
 * previously the constraint only existed where it had been applied by hand.
 * Re-applying on startup is idempotent: the dropped-and-recreated constraint
 * validates the same small table each boot.
 */
@Component
@Order(1)
public class BookingStatusConstraintInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BookingStatusConstraintInitializer.class);

    private static final String CONSTRAINT_SQL = """
            ALTER TABLE booking DROP CONSTRAINT IF EXISTS booking_status_check;
            ALTER TABLE booking ADD CONSTRAINT booking_status_check
                CHECK (status::text = ANY (ARRAY['PENDING', 'HELD', 'PROCESSING', 'CONFIRMED',
                        'FAILED', 'EXPIRED', 'CANCELLED']));
            """;

    private final JdbcTemplate jdbcTemplate;

    public BookingStatusConstraintInitializer(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbcTemplate.batchUpdate(CONSTRAINT_SQL.split(";\\s*\\n"));
            log.info("booking_status_check constraint ensured (PENDING/HELD/PROCESSING/CONFIRMED/FAILED/EXPIRED/CANCELLED)");
        } catch (RuntimeException ex) {
            // Never block startup on the guard: log loudly so a drifted schema is noticed.
            log.error("Could not ensure the booking_status_check constraint", ex);
        }
    }
}
