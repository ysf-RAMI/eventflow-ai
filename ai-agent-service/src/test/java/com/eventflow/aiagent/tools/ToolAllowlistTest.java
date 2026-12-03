package com.eventflow.aiagent.tools;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ToolAllowlistTest {

    @Test
    void shouldAllowOnlyTheListedTools() {
        ToolAllowlist allowlist = new ToolAllowlist(List.of("searchEvents", "getEventDetails"));

        assertTrue(allowlist.allows("searchEvents"));
        assertTrue(allowlist.allows("getEventDetails"));
        assertFalse(allowlist.allows("createBooking"));
    }

    @Test
    void shouldDenyEverythingWhenTheListIsEmptyOrMissing() {
        assertFalse(new ToolAllowlist(List.of()).allows("searchEvents"));
        assertFalse(new ToolAllowlist(null).allows("searchEvents"));
    }

    @Test
    void shouldDenyANewToolUntilItIsAddedOnPurpose() {
        ToolAllowlist allowlist = new ToolAllowlist(List.of("searchEvents"));

        assertFalse(allowlist.allows("listVenues"));
    }

    @Test
    void shouldRefuseToStartWithAPaymentToolOnTheList() {
        for (String name : List.of("payBooking", "confirmPayment", "simulatePayment", "refundBooking")) {
            assertThrows(IllegalStateException.class, () -> new ToolAllowlist(List.of("searchEvents", name)));
        }
    }

    @Test
    void shouldCatchPaymentToolsWrittenInAnotherStyle() {
        assertThrows(IllegalStateException.class, () -> new ToolAllowlist(List.of("pay_booking")));
        assertThrows(IllegalStateException.class, () -> new ToolAllowlist(List.of("PAYBOOKING")));
        assertThrows(IllegalStateException.class, () -> new ToolAllowlist(List.of("refund-booking")));
    }

    @Test
    void shouldIgnoreBlankNamesAndNullToolNames() {
        ToolAllowlist allowlist = new ToolAllowlist(List.of(" ", "searchEvents"));

        assertTrue(allowlist.allows("searchEvents"));
        assertFalse(allowlist.allows(null));
        assertFalse(allowlist.allows(""));
    }
}
