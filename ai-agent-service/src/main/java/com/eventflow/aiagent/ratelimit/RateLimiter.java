package com.eventflow.aiagent.ratelimit;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;


public class RateLimiter {

    private static final int PURGE_THRESHOLD = 10_000;

    public record Decision(boolean allowed, long retryAfterSeconds) {
    }

    private record Window(Instant start, int count) {
    }

    private final int maxRequests;
    private final Duration window;
    private final Clock clock;
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    public RateLimiter(int maxRequests, Duration window, Clock clock) {
        if (maxRequests < 1) {
            throw new IllegalArgumentException("maxRequests must be at least 1");
        }
        if (window.isZero() || window.isNegative()) {
            throw new IllegalArgumentException("window must be positive");
        }
        this.maxRequests = maxRequests;
        this.window = window;
        this.clock = clock;
    }

    public Decision tryAcquire(String key) {
        Instant now = clock.instant();
        if (windows.size() > PURGE_THRESHOLD) {
            windows.values().removeIf(w -> isExpired(w, now));
        }
        Decision[] decision = new Decision[1];
        windows.compute(key, (k, current) -> {
            Window active = (current == null || isExpired(current, now)) ? new Window(now, 0) : current;
            if (active.count() >= maxRequests) {
                decision[0] = new Decision(false, secondsUntil(active.start().plus(window), now));
                return active;
            }
            decision[0] = new Decision(true, 0);
            return new Window(active.start(), active.count() + 1);
        });
        return decision[0];
    }

    private boolean isExpired(Window w, Instant now) {
        return !now.isBefore(w.start().plus(window));
    }

    private static long secondsUntil(Instant end, Instant now) {
        return Math.max(1, (long) Math.ceil(Duration.between(now, end).toMillis() / 1000.0));
    }
}
