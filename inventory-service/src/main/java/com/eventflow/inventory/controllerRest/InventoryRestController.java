package com.eventflow.inventory.controllerRest;

import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.*;
import com.eventflow.inventory.service.SeatHoldService;
import com.eventflow.inventory.service.SeatService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

// Add these imports:
import java.util.List;
import java.util.UUID;

@RestController
public class InventoryRestController {
    private final SeatService seatService;
    private final SeatHoldService seatHoldService;

    public InventoryRestController(SeatService seatService , SeatHoldService seatHoldService) {
        this.seatService = seatService;
        this.seatHoldService = seatHoldService;
    }

    @PostMapping("/internal/events/{eventId}/seats")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProvisionSeatsResponse> provisionSeats(
            @PathVariable UUID eventId,
            @Valid @RequestBody ProvisionSeatsRequest request) {

        SeatService.ProvisionResult result = seatService.provision(eventId, request.seats());
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(result.response());
    }

    /** Admin price update for AVAILABLE seats; called by catalog-service with the forwarded admin JWT. */
    @PutMapping("/internal/events/{eventId}/seats/prices")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UpdateSeatPricesResponse> updateSeatPrices(
            @PathVariable UUID eventId,
            @Valid @RequestBody UpdateSeatPricesRequest request) {
        return ResponseEntity.ok(seatService.updatePrices(eventId, request));
    }

    /**
     * Admin removal of the event's seat map, part of published-event deletion.
     * Called by catalog-service with the forwarded admin JWT after it has verified
     * the event has no bookings that still claim seats.
     */
    @DeleteMapping("/internal/events/{eventId}/seats")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEventSeats(@PathVariable UUID eventId) {
        seatService.deleteForEvent(eventId);
    }


    @GetMapping("/api/events/{eventId}/seats")
    public List<SeatResponse> listSeats(@PathVariable UUID eventId) {
        return seatService.listSeats(eventId);
    }

    @GetMapping("/api/events/{eventId}/availability")
    public AvailabilityResponse availability(@PathVariable UUID eventId) {
        return seatService.availability(eventId);
    }


    @PostMapping("/internal/holds/status")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public ResponseEntity<List<SeatStatus>> getSeatStatuses(@Valid @RequestBody StatusRequest request) {
        return ResponseEntity.ok(seatHoldService.statuses(request));
    }

    @PostMapping("/internal/holds")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public ResponseEntity<HoldResponse> createHold(@Valid @RequestBody CreateHoldRequest request) {
        return ResponseEntity.ok(seatHoldService.hold(request));
    }

    @PostMapping("/internal/holds/{bookingId}/confirm")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public ResponseEntity<Void> confirmHold(@PathVariable UUID bookingId) {
        seatHoldService.confirm(bookingId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/internal/holds/{bookingId}")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public ResponseEntity<Void> releaseHold(@PathVariable UUID bookingId) {
        seatHoldService.release(bookingId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/internal/holds/{bookingId}/refund")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public ResponseEntity<Void> refundConfirmedHold(@PathVariable UUID bookingId) {
        seatHoldService.refundConfirmed(bookingId);
        return ResponseEntity.noContent().build();
    }
}
