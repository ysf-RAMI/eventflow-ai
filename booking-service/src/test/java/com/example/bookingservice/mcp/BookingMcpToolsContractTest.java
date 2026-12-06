package com.example.bookingservice.mcp;

import org.springframework.ai.mcp.annotation.McpMeta;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

class BookingMcpToolsContractTest {

    @Test
    void getMyBookingsTakesNoCustomerIdParameter() {
        Method tool = Arrays.stream(BookingMcpTools.class.getDeclaredMethods())
                .filter(method -> method.getName().equals("getMyBookings"))
                .findFirst()
                .orElseThrow();

        assertEquals(List.of(McpMeta.class), Arrays.asList(tool.getParameterTypes()));
    }

    @Test
    void getBookingStatusTakesABookingIdAndNoCustomerId() {
        Method tool = Arrays.stream(BookingMcpTools.class.getDeclaredMethods())
                .filter(method -> method.getName().equals("getBookingStatus"))
                .findFirst()
                .orElseThrow();

        assertEquals(List.of(UUID.class, McpMeta.class), Arrays.asList(tool.getParameterTypes()));
    }
}
