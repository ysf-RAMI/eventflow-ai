package com.eventflow.inventory.dto;

import java.util.UUID;

public record AvailabilityResponse(
        UUID eventId,
        long total,
        long available,
        long held,
        long sold
) {}
