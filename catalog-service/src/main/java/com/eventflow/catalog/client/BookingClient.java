package com.eventflow.catalog.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.List;
import java.util.UUID;

/**
 * Read-only booking lookup used when an admin deletes a published event:
 * the event may only be removed while no booking still claims its seats.
 * The admin's JWT is forwarded by the existing authorization-header
 * interceptor; booking-service answers 403 for non-admin callers.
 */
@FeignClient(name = "booking-service")
public interface BookingClient {

    @GetMapping("/api/bookings/event/{eventId}")
    List<BookingStatusView> listByEvent(@PathVariable("eventId") UUID eventId);

    /** Minimal projection — booking-service returns richer objects. */
    record BookingStatusView(UUID id, String status) {
    }
}
