package com.eventflow.aiagent.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

class BookingProfileTest {

    private static final String BOOKING_URL =
            "spring.ai.mcp.client.streamable-http.connections.booking.url";
    private static final String CATALOG_URL =
            "spring.ai.mcp.client.streamable-http.connections.catalog.url";

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer());

    @Test
    void shouldNotConnectToBookingByDefault() {
        runner.run(context -> {
            assertThat(context.getEnvironment().getProperty(BOOKING_URL)).isNull();
            assertThat(context.getEnvironment().getProperty(CATALOG_URL)).isNotBlank();
        });
    }

    @Test
    void shouldConnectToBookingOnPort8083WhenTheProfileIsActive() {
        runner.withPropertyValues("spring.profiles.active=booking").run(context -> {
            assertThat(context.getEnvironment().getProperty(BOOKING_URL)).isEqualTo("http://localhost:8083");
            assertThat(context.getEnvironment().getProperty(
                    "spring.ai.mcp.client.streamable-http.connections.booking.endpoint")).isEqualTo("/mcp");
            assertThat(context.getEnvironment().getProperty(CATALOG_URL)).isNotBlank();
        });
    }

    @Test
    void shouldLetTheBookingUrlBeOverridden() {
        runner.withPropertyValues("spring.profiles.active=booking", "BOOKING_MCP_URL=http://booking:8083")
                .run(context -> assertThat(context.getEnvironment().getProperty(BOOKING_URL))
                        .isEqualTo("http://booking:8083"));
    }
}
