package com.eventflow.aiagent.tools;

import io.modelcontextprotocol.spec.McpSchema;
import org.junit.jupiter.api.Test;
import org.springframework.ai.mcp.McpToolFilter;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
class CustomerToolAllowlistTest {

    private final ApplicationContextRunner runner =
            new ApplicationContextRunner().withUserConfiguration(ToolAllowlistConfig.class);

    private static McpSchema.Tool tool(String name) {
        McpSchema.Tool tool = mock(McpSchema.Tool.class);
        when(tool.name()).thenReturn(name);
        return tool;
    }

    @Test
    void shouldShipACustomerAllowlistWithTheTwoBookingReadTools() {
        runner.withInitializer(new ConfigDataApplicationContextInitializer()).run(context -> {
            ToolAllowlist customer = context.getBean("customerToolAllowlist", ToolAllowlist.class);

            assertThat(customer.allows("getMyBookings")).isTrue();
            assertThat(customer.allows("getBookingStatus")).isTrue();
            assertThat(customer.allows("searchEvents")).isFalse();
            assertThat(customer.allows("createBooking")).isFalse();
        });
    }

    @Test
    void shouldKeepCustomerToolsHiddenFromTheDefaultTools() {
        runner.withInitializer(new ConfigDataApplicationContextInitializer()).run(context -> {
            McpToolFilter publicFilter = context.getBean(McpToolFilter.class);

            assertThat(publicFilter.test(null, tool("getMyBookings"))).isFalse();
            assertThat(publicFilter.test(null, tool("getBookingStatus"))).isFalse();
            assertThat(publicFilter.test(null, tool("searchEvents"))).isTrue();
        });
    }

    @Test
    void shouldHaveNoCustomerToolsWhenNoneAreConfigured() {
        runner.run(context ->
                assertThat(context.getBean("customerToolAllowlist", ToolAllowlist.class).size()).isZero());
    }

    @Test
    void shouldRefuseToStartWithAPaymentToolOnTheCustomerList() {
        for (String prohibited : new String[] {"payBooking", "confirmPayment", "simulatePayment", "refundBooking"}) {
            runner.withPropertyValues("agent.tools.customer-tools=getMyBookings," + prohibited).run(context ->
                    assertThat(context).hasFailed().getFailure()
                            .hasStackTraceContaining("must never be offered to the model"));
        }
    }

    @Test
    void shouldRefuseToStartWhenACustomerToolIsAlsoPublic() {
        runner.withPropertyValues(
                        "agent.tools.public-tools=searchEvents,getMyBookings",
                        "agent.tools.customer-tools=getMyBookings")
                .run(context -> assertThat(context).hasFailed().getFailure()
                        .hasStackTraceContaining("must not be on the public list"));
    }
}
