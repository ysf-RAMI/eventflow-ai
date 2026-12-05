package com.example.bookingservice.mcp;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class CallerIdentityTest {

    @Test
    void shouldReadACustomerIdFromTheMetadataValue() {
        UUID id = UUID.randomUUID();

        assertEquals(id, CallerIdentity.customerIdFrom(" " + id + " "));
    }

    @Test
    void shouldRefuseARequestWithoutAnIdentity() {
        assertThrows(IllegalArgumentException.class, () -> CallerIdentity.customerIdFrom(null));
        assertThrows(IllegalArgumentException.class, () -> CallerIdentity.customerIdFrom(""));
        assertThrows(IllegalArgumentException.class, () -> CallerIdentity.customerIdFrom("   "));
    }

    @Test
    void shouldRefuseAnIdentityThatIsNotAUuid() {
        assertThrows(IllegalArgumentException.class, () -> CallerIdentity.customerIdFrom("admin"));
        assertThrows(IllegalArgumentException.class, () -> CallerIdentity.customerIdFrom("1 OR 1=1"));
    }
}
