package com.eventflow.catalog.domain;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Events with a date in the past cannot enter the catalogue: customers must
 * never be able to book something that has already taken place.
 */
class EventPastDateTest {

    @Test
    void createRejectsAPastDate() {
        LocalDateTime yesterday = LocalDateTime.now().minusDays(1);
        assertThatThrownBy(() -> Event.create(UUID.randomUUID(), "Old show", "desc", yesterday))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("future");
    }

    @Test
    void draftUpdateRejectsAPastDate() {
        Event event = Event.create(UUID.randomUUID(), "Show", "desc", LocalDateTime.now().plusDays(1));
        LocalDateTime past = LocalDateTime.now().minusHours(2);
        assertThatThrownBy(() -> event.update("Show", "desc", past))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("future");
    }

    @Test
    void publishRejectsAPastDate() {
        Event event = Event.create(UUID.randomUUID(), "Show", "desc", LocalDateTime.now().plusDays(1));
        // Draft sat around until its date passed.
        event.update("Show", "desc", LocalDateTime.now().plusSeconds(2));
        try { Thread.sleep(2500); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
        assertThatThrownBy(event::publish)
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("future");
    }

    @Test
    void futureDatesAreAccepted() {
        assertThatCode(() -> Event.create(UUID.randomUUID(), "Show", "desc", LocalDateTime.now().plusDays(30)))
                .doesNotThrowAnyException();
    }
}
