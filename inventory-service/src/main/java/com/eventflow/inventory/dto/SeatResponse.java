package com.eventflow.inventory.dto;

import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatStatus;

import java.util.UUID;

public record SeatResponse(
        UUID id,
        UUID eventId,
        String label,
        String section,
        long priceCents,
        SeatStatus status
) {
    public static SeatResponse from(Seat seat) {
        return new SeatResponse(
                seat.getId(),
                seat.getEventId(),
                seat.getLabel(),
                seat.getSection(),
                seat.getPriceCents(),
                seat.getStatus()
        );
    }
}
