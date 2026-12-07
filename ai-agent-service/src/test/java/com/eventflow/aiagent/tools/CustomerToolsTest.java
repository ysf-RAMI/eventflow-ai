package com.eventflow.aiagent.tools;

import io.modelcontextprotocol.spec.McpSchema;
import org.junit.jupiter.api.Test;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CustomerToolsTest {

    private static McpSchema.Tool tool(String name) {
        McpSchema.Tool tool = mock(McpSchema.Tool.class);
        when(tool.name()).thenReturn(name);
        return tool;
    }

    @Test
    void shouldNotBeAToolCallbackProvider() {
        assertThat(ToolCallbackProvider.class.isAssignableFrom(CustomerTools.class)).isFalse();
    }

    @Test
    void shouldReturnTheCallbacksItWasGiven() {
        ToolCallback callback = mock(ToolCallback.class);
        CustomerTools tools = new CustomerTools(() -> new ToolCallback[] {callback});

        assertThat(tools.callbacks()).containsExactly(callback);
        assertThat(tools.isEmpty()).isFalse();
    }

    @Test
    void shouldTreatANullResultAsNoTools() {
        CustomerTools tools = new CustomerTools(() -> null);

        assertThat(tools.callbacks()).isEmpty();
        assertThat(tools.isEmpty()).isTrue();
    }

    @Test
    void shouldLetThroughOnlyTheCustomerAllowlist() {
        var filter = CustomerToolsConfig.filterFor(new ToolAllowlist(List.of("getMyBookings", "getBookingStatus")));

        assertThat(filter.test(null, tool("getMyBookings"))).isTrue();
        assertThat(filter.test(null, tool("getBookingStatus"))).isTrue();
        assertThat(filter.test(null, tool("searchEvents"))).isFalse();
        assertThat(filter.test(null, tool("createBooking"))).isFalse();
    }

    @Test
    void shouldHaveNoCustomerToolsAndNoProviderBeanWithoutMcpConnections() {
        new ApplicationContextRunner()
                .withInitializer(new ConfigDataApplicationContextInitializer())
                .withUserConfiguration(ToolAllowlistConfig.class, CustomerToolsConfig.class)
                .run(context -> {
                    assertThat(context.getBean(CustomerTools.class).isEmpty()).isTrue();
                    assertThat(context).doesNotHaveBean(ToolCallbackProvider.class);
                });
    }
}
