package com.example.bookingservice.feign;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@FeignClient(name = "inventory-service")
public interface InventoryServiceRestClient {

    @PostMapping("/internal/holds/status")
    List<SeatStatus> getSeatStatuses(@RequestBody StatusRequest request);

    @PostMapping("/internal/holds")
    HoldResponse holdSeats(@RequestBody HoldRequest request);

    @PostMapping("/internal/holds/{bookingId}/confirm")
    void confirmHold(@PathVariable UUID bookingId);

    @DeleteMapping("/internal/holds/{bookingId}")
    void releaseHold(@PathVariable UUID bookingId);

    @PostMapping("/internal/holds/{bookingId}/refund")
    void refundConfirmedHold(@PathVariable UUID bookingId);

    enum SeatStatus {
        AVAILABLE,
        HELD,
        SOLD
    }

    record StatusRequest(UUID eventId, List<UUID> seatIds) {
    }

    record HoldRequest(UUID bookingId, UUID eventId, List<UUID> seatIds, Instant expiresAt) {
    }

    /**
     * Inventory's authoritative hold result. {@code seats} carries the server-side price of
     * every held seat; Booking must use these prices rather than any client-supplied value.
     */
    record HoldResponse(UUID bookingId, UUID holdId, Instant expiresAt, List<HeldSeat> seats) {
    }

    record HeldSeat(UUID seatId, String label, long priceCents) {
    }
}
