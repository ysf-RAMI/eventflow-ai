package com.eventflow.aiagent.ratelimit;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RateLimiterTest {

    private static final class TestClock extends Clock {
        private Instant now = Instant.parse("2026-12-01T10:00:00Z");

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private final TestClock clock = new TestClock();
    private final RateLimiter limiter = new RateLimiter(3, Duration.ofMinutes(1), clock);

    @Test
    void shouldAllowUpToTheLimitThenBlock() {
        assertTrue(limiter.tryAcquire("chat-1").allowed());
        assertTrue(limiter.tryAcquire("chat-1").allowed());
        assertTrue(limiter.tryAcquire("chat-1").allowed());

        RateLimiter.Decision blocked = limiter.tryAcquire("chat-1");

        assertFalse(blocked.allowed());
        assertEquals(60, blocked.retryAfterSeconds());
    }

    @Test
    void shouldReportTheRemainingWait() {
        for (int i = 0; i < 3; i++) {
            limiter.tryAcquire("chat-1");
        }
        clock.advance(Duration.ofSeconds(20));

        RateLimiter.Decision blocked = limiter.tryAcquire("chat-1");

        assertFalse(blocked.allowed());
        assertEquals(40, blocked.retryAfterSeconds());
    }

    @Test
    void shouldTrackEachKeySeparately() {
        for (int i = 0; i < 3; i++) {
            limiter.tryAcquire("chat-1");
        }

        assertFalse(limiter.tryAcquire("chat-1").allowed());
        assertTrue(limiter.tryAcquire("chat-2").allowed());
    }

    @Test
    void shouldAllowAgainOnceTheWindowHasPassed() {
        for (int i = 0; i < 3; i++) {
            limiter.tryAcquire("chat-1");
        }
        clock.advance(Duration.ofSeconds(61));

        assertTrue(limiter.tryAcquire("chat-1").allowed());
    }

    @Test
    void shouldRejectInvalidSettings() {
        assertThrows(IllegalArgumentException.class, () -> new RateLimiter(0, Duration.ofMinutes(1), clock));
        assertThrows(IllegalArgumentException.class, () -> new RateLimiter(3, Duration.ZERO, clock));
    }
}
