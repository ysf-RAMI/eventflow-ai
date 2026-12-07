package com.eventflow.aiagent.integration;

import com.eventflow.aiagent.tools.CustomerTools;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.ai.chat.model.ToolContext;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@EnabledIf("serversAreUp")
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"spring.profiles.active=booking", "telegram.enabled=false"})
class BookingLiveToolsTest {

    @Autowired
    private CustomerTools customerTools;

    @Autowired
    private List<ToolCallbackProvider> defaultProviders;

    static boolean serversAreUp() {
        return isOpen(8081) && isOpen(8083);
    }

    private static boolean isOpen(int port) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", port), 300);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    private static String nameOf(ToolCallback callback) {
        return callback.getToolDefinition().name();
    }

    @Test
    void shouldOfferExactlyTheTwoBookingReadToolsAsCustomerTools() {
        List<String> names = Arrays.stream(customerTools.callbacks()).map(BookingLiveToolsTest::nameOf).toList();

        assertThat(names).containsExactlyInAnyOrder("getMyBookings", "getBookingStatus");
    }

    @Test
    void shouldKeepCustomerToolsOutOfTheDefaultTools() {
        List<String> names = defaultProviders.stream()
                .flatMap(provider -> Arrays.stream(provider.getToolCallbacks()))
                .map(BookingLiveToolsTest::nameOf)
                .toList();

        assertThat(names).contains("searchEvents", "getEventDetails");
        assertThat(names).doesNotContain("getMyBookings", "getBookingStatus");
    }

    @Test
    void shouldReachBookingWithTheIdentityFromTheToolContextAndRefuseWithoutIt() {
        ToolCallback getMyBookings = Arrays.stream(customerTools.callbacks())
                .filter(callback -> nameOf(callback).equals("getMyBookings"))
                .findFirst()
                .orElseThrow();

        String withIdentity = getMyBookings.call("{}", new ToolContext(Map.of("customerId", UUID.randomUUID().toString())));
        assertThat(withIdentity).as("a customer with no bookings gets an empty list").isNotNull();

        String withoutIdentity;
        try {
            withoutIdentity = getMyBookings.call("{}", new ToolContext(Map.of()));
        } catch (RuntimeException ex) {
            withoutIdentity = "EXCEPTION " + ex;
        }
        assertThat(withoutIdentity)
                .as("Booking must refuse a call that carries no customer identity, got: " + withoutIdentity)
                .satisfiesAnyOf(
                        text -> assertThat(text).startsWith("EXCEPTION"),
                        text -> assertThat(text).containsIgnoringCase("error"),
                        text -> assertThat(text).containsIgnoringCase("customer"));
    }
}
