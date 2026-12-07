package com.eventflow.aiagent.tools;

import io.modelcontextprotocol.spec.McpSchema;
import org.junit.jupiter.api.Test;
import org.springframework.ai.mcp.McpToolFilter;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;


class ToolSafetyTest {

    private static final List<String> OFFERED_BY_SERVERS = List.of(
            "searchEvents", "getEventDetails",
            "getAvailableSeats", "checkSeatAvailability", "getSeatDetails",
            "createSeatHold", "releaseSeatHold",
            "createBooking", "getBooking", "cancelBooking",
            "payBooking", "confirmPayment", "simulatePayment", "refundBooking",
            "listAllCustomers");

    private final ApplicationContextRunner runner =
            new ApplicationContextRunner().withUserConfiguration(ToolAllowlistConfig.class);

    private static McpSchema.Tool tool(String name) {
        McpSchema.Tool tool = mock(McpSchema.Tool.class);
        when(tool.name()).thenReturn(name);
        return tool;
    }

    private static List<String> visibleTo(McpToolFilter filter) {
        return OFFERED_BY_SERVERS.stream().filter(name -> filter.test(null, tool(name))).toList();
    }

    @Test
    void shouldHideEveryToolThatIsNotOnTheAllowlist() {
        runner.withPropertyValues("agent.tools.public-tools=searchEvents,getEventDetails").run(context ->
                assertThat(visibleTo(context.getBean(McpToolFilter.class)))
                        .containsExactly("searchEvents", "getEventDetails"));
    }

    @Test
    void shouldHideEveryToolWhenNoAllowlistIsConfigured() {
        runner.run(context -> assertThat(visibleTo(context.getBean(McpToolFilter.class))).isEmpty());
    }

    @Test
    void shouldRefuseToStartWhenAPaymentToolIsAllowlisted() {
        for (String prohibited : List.of("payBooking", "confirmPayment", "simulatePayment", "refundBooking")) {
            runner.withPropertyValues("agent.tools.public-tools=searchEvents," + prohibited).run(context ->
                    assertThat(context).hasFailed().getFailure()
                            .hasStackTraceContaining("must never be offered to the model"));
        }
    }

    @Test
    void shouldShipAnApplicationYmlThatExposesOnlyThePublicReadTools() {
        runner.withInitializer(new ConfigDataApplicationContextInitializer()).run(context ->
                assertThat(visibleTo(context.getBean(McpToolFilter.class)))
                        .containsExactly("searchEvents", "getEventDetails",
                                "getAvailableSeats", "checkSeatAvailability", "getSeatDetails"));
    }
}
