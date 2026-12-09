package com.eventflow.catalog.domain;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

/**
 * Past dates are allowed: admins create intentional historical events
 * (archives, past show archives). Preventing bookings of events that have
 * already taken place is the booking service's job, not the catalogue's.
 */
class EventHistoricalDateTest {

    @Test
    void createAcceptsAPastDate() {
        LocalDateTime lastYear = LocalDateTime.now().minusDays(365);
        Event event = Event.create(UUID.randomUUID(), "Old show", "desc", lastYear);
        assertThat(event.getDate()).isEqualTo(lastYear);
        assertThat(event.getStatus()).isEqualTo(EventStatus.DRAFT);
    }

    @Test
    void draftUpdateAcceptsAPastDate() {
        Event event = Event.create(UUID.randomUUID(), "Show", "desc", LocalDateTime.now().plusDays(1));
        LocalDateTime past = LocalDateTime.now().minusHours(2);
        event.update("Show — archive", "desc", past);
        assertThat(event.getDate()).isEqualTo(past);
    }

    @Test
    void publishAcceptsAPastDate() {
        Event event = Event.create(UUID.randomUUID(), "Historical show", "desc", LocalDateTime.now().minusDays(30));
        assertThatCode(event::publish).doesNotThrowAnyException();
        assertThat(event.getStatus()).isEqualTo(EventStatus.PUBLISHED);
    }

    @Test
    void futureDatesAreAccepted() {
        assertThatCode(() -> Event.create(UUID.randomUUID(), "Show", "desc", LocalDateTime.now().plusDays(30)))
                .doesNotThrowAnyException();
    }
}
