package com.eventflow.inventory.controllerRest;

import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.*;
import com.eventflow.inventory.service.SeatHoldService;
import com.eventflow.inventory.service.SeatService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

// Add these imports:
import java.util.List;
import java.util.UUID;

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
    public ResponseEntity<ProvisionSeatsResponse> provisionSeats(
            @PathVariable UUID eventId,
            @Valid @RequestBody ProvisionSeatsRequest request) {

        SeatService.ProvisionResult result = seatService.provision(eventId, request.seats());
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(result.response());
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
    public ResponseEntity<List<SeatStatus>> getSeatStatuses(@Valid @RequestBody StatusRequest request) {
        return ResponseEntity.ok(seatHoldService.statuses(request));
    }

    @PostMapping("/internal/holds")
    public ResponseEntity<HoldResponse> createHold(@Valid @RequestBody CreateHoldRequest request) {
        return ResponseEntity.ok(seatHoldService.hold(request));
    }

    @PostMapping("/internal/holds/{bookingId}/confirm")
    public ResponseEntity<Void> confirmHold(@PathVariable UUID bookingId) {
        seatHoldService.confirm(bookingId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/internal/holds/{bookingId}")
    public ResponseEntity<Void> releaseHold(@PathVariable UUID bookingId) {
        seatHoldService.release(bookingId);
        return ResponseEntity.noContent().build();
    }
}
