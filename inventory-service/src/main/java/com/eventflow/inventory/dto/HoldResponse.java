package com.eventflow.inventory.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record HoldResponse(
        UUID bookingId,
        UUID holdId,
        Instant expiresAt,
        List<HeldSeatResponse> seats
) {
}
