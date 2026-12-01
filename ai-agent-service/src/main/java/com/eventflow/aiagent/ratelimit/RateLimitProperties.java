package com.eventflow.aiagent.ratelimit;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

@ConfigurationProperties(prefix = "agent.rate-limit")
public record RateLimitProperties(
        @DefaultValue("10") int maxRequests,
        @DefaultValue("1m") Duration window
) {
}
