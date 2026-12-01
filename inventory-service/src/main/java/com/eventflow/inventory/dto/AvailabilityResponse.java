package com.eventflow.inventory.dto;

import java.util.List;
import java.util.UUID;

public record AvailabilityResponse(
        UUID eventId,
        long total,
        long available,
        long held,
        long sold,
        List<SeatResponse> seats
) {}
