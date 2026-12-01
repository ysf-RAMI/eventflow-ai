package com.eventflow.aiagent.telegram;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties(prefix = "telegram")
public record TelegramProperties(
        @DefaultValue("false") boolean enabled,
        String botToken,
        @DefaultValue("https://api.telegram.org") String baseUrl,
        @DefaultValue("25") int pollTimeoutSeconds
) {
}
