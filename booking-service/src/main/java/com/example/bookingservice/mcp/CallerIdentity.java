package com.example.bookingservice.mcp;

import java.util.UUID;

final class CallerIdentity {

    static final String CUSTOMER_ID_KEY = "customerId";

    private CallerIdentity() {
    }

    static UUID customerIdFrom(Object raw) {
        if (raw == null || raw.toString().isBlank()) {
            throw new IllegalArgumentException("No customer identity in the request");
        }
        try {
            return UUID.fromString(raw.toString().trim());
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Invalid customer identity in the request");
        }
    }
}
