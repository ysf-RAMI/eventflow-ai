package com.eventflow.inventory.dto;

import java.util.UUID;

public record HeldSeatResponse(
        UUID seatId,
        String label,
        long priceCents
) {
}
