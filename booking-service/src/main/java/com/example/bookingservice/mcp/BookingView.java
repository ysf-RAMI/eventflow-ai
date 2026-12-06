package com.example.bookingservice.mcp;

import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.domain.BookingStatus;

import java.time.Instant;
import java.util.UUID;

public record BookingView(
        UUID id,
        BookingStatus status,
        UUID eventId,
        Long totalCents,
        Instant holdExpiresAt
) {

    public static BookingView from(Booking booking) {
        return new BookingView(
                booking.getId(),
                booking.getStatus(),
                booking.getEventId(),
                booking.getTotalCents(),
                booking.getHoldExpiresAt());
    }
}
