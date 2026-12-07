package com.eventflow.aiagent.integration;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@EnabledIf("serversAreUp")
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "telegram.enabled=false")
class InventoryLiveToolsTest {

    @Autowired
    private List<ToolCallbackProvider> providers;

    static boolean serversAreUp() {
        return isOpen(8081) && isOpen(8082);
    }

    private static boolean isOpen(int port) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", port), 300);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    private List<ToolCallback> callbacks() {
        return providers.stream().flatMap(provider -> Arrays.stream(provider.getToolCallbacks())).toList();
    }

    private ToolCallback tool(String name) {
        return callbacks().stream()
                .filter(callback -> callback.getToolDefinition().name().equals(name))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Tool not offered: " + name));
    }

    @Test
    void shouldOfferExactlyTheFivePublicReadTools() {
        List<String> names = callbacks().stream().map(callback -> callback.getToolDefinition().name()).toList();

        assertThat(names).containsExactlyInAnyOrder(
                "searchEvents", "getEventDetails",
                "getAvailableSeats", "checkSeatAvailability", "getSeatDetails");
    }

    @Test
    void shouldAnswerForAnEventThatHasNoSeats() {
        String result = tool("getAvailableSeats").call("{\"eventId\":\"" + UUID.randomUUID() + "\"}");

        assertThat(result).as("an unknown event has no seats to list").doesNotContain("priceCents");
    }

    @Test
    void shouldRefuseASeatThatDoesNotExist() {
        String outcome;
        try {
            outcome = tool("getSeatDetails").call("{\"seatId\":\"" + UUID.randomUUID() + "\"}");
        } catch (RuntimeException ex) {
            outcome = "EXCEPTION " + ex;
        }

        assertThat(outcome)
                .as("a missing seat must not look like a successful answer, got: " + outcome)
                .doesNotContain("priceCents");
    }
}
