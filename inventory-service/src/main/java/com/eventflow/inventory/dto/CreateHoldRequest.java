package com.eventflow.inventory.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record CreateHoldRequest(
        @NotNull(message = "bookingId is required")
        UUID bookingId,

        @NotNull(message = "eventId is required")
        UUID eventId,

        @NotEmpty(message = "seatIds must not be empty")
        List<@NotNull(message = "seatId must not be null") UUID> seatIds,

        Instant expiresAt
) {
}
