package com.eventflow.inventory.service;

import com.eventflow.inventory.client.CatalogClient;
import com.eventflow.inventory.client.CatalogEventResponse;
import com.eventflow.inventory.domain.HoldStatus;
import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatHold;
import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.CreateHoldRequest;
import com.eventflow.inventory.dto.HoldResponse;
import com.eventflow.inventory.dto.StatusRequest;
import com.eventflow.inventory.exception.CatalogUnavailableException;
import com.eventflow.inventory.exception.HoldNotFoundException;
import com.eventflow.inventory.exception.SeatConflictException;
import com.eventflow.inventory.exception.SeatNotFoundException;
import com.eventflow.inventory.repository.SeatHoldRepository;
import com.eventflow.inventory.repository.SeatRepository;
import feign.FeignException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class SeatHoldService {

    private final SeatRepository seatRepository;
    private final SeatHoldRepository seatHoldRepository;
    private final Clock clock;
    private final CatalogClient catalogClient;
    private final SeatHoldTransactionService holdTransactionService;

    public SeatHoldService(
            SeatRepository seatRepository,
            SeatHoldRepository seatHoldRepository,
            Clock clock,
            CatalogClient catalogClient,
            SeatHoldTransactionService holdTransactionService
    ) {
        this.seatRepository = seatRepository;
        this.seatHoldRepository = seatHoldRepository;
        this.clock = clock;
        this.catalogClient = catalogClient;
        this.holdTransactionService = holdTransactionService;
    }

    @Transactional(readOnly = true)
    public List<SeatStatus> statuses(StatusRequest request) {
        List<UUID> requestedIds = request.seatIds();
        Set<UUID> uniqueIds = validateNoDuplicates(requestedIds);

        Map<UUID, Seat> seatsById = seatRepository.findAllById(uniqueIds).stream()
                .collect(Collectors.toMap(Seat::getId, Function.identity()));

        if (seatsById.size() != uniqueIds.size()) {
            throw new SeatNotFoundException("One or more requested seats do not exist");
        }

        for (Seat seat : seatsById.values()) {
            if (!seat.getEventId().equals(request.eventId())) {
                throw new SeatNotFoundException("Seat " + seat.getId() + " does not belong to event " + request.eventId());
            }
        }

        return requestedIds.stream()
                .map(id -> seatsById.get(id).getStatus())
                .toList();
    }

    public HoldResponse hold(CreateHoldRequest request) {
        List<UUID> requestedIds = request.seatIds();
        Set<UUID> uniqueIds = validateNoDuplicates(requestedIds);

        verifyEventIsPublished(request.eventId());

        return holdTransactionService.executeHold(request, uniqueIds);
    }

    @Transactional
    public void confirm(UUID bookingId) {
        List<SeatHold> holds = seatHoldRepository.findByBookingIdOrderBySeatIdAsc(bookingId);
        if (holds.isEmpty()) {
            throw new HoldNotFoundException("No holds found for booking: " + bookingId);
        }

        // Idempotent: if every hold is already CONFIRMED, return 204 immediately
        boolean allConfirmed = holds.stream().allMatch(h -> h.getStatus() == HoldStatus.CONFIRMED);
        if (allConfirmed) {
            return;
        }

        Instant now = Instant.now(clock);

        // Strict check: ALL holds must be ACTIVE and strictly unexpired (expiresAt > now)
        boolean allActiveAndUnexpired = holds.stream()
                .allMatch(h -> h.getStatus() == HoldStatus.ACTIVE && h.getExpiresAt().isAfter(now));
        if (!allActiveAndUnexpired) {
            throw new SeatConflictException(
                    "One or more holds for booking " + bookingId + " are expired, released, or in a mixed state"
            );
        }

        // Lock seats in ascending UUID order to prevent deadlocks
        List<UUID> seatIds = holds.stream().map(SeatHold::getSeatId).toList();
        List<Seat> seats = seatRepository.findAllByIdInForUpdateOrderById(seatIds);
        if (seats.size() != holds.size()) {
            throw new SeatConflictException("Seat count mismatch while confirming booking: " + bookingId);
        }

        Map<UUID, Seat> seatById = seats.stream()
                .collect(Collectors.toMap(Seat::getId, Function.identity()));

        for (SeatHold hold : holds) {
            Seat seat = seatById.get(hold.getSeatId());
            if (seat == null) {
                throw new SeatConflictException("Seat not found for hold: " + hold.getSeatId());
            }
            hold.confirm(); // ACTIVE -> CONFIRMED
            seat.sell();    // HELD -> SOLD
        }
    }

    @Transactional
    public void release(UUID bookingId) {
        List<SeatHold> holds = seatHoldRepository.findByBookingIdOrderBySeatIdAsc(bookingId);
        if (holds.isEmpty()) {
            return; // Idempotent 204
        }

        // Only release ACTIVE holds (expired or not). NEVER touch CONFIRMED holds.
        List<SeatHold> activeHolds = holds.stream()
                .filter(h -> h.getStatus() == HoldStatus.ACTIVE)
                .toList();

        if (activeHolds.isEmpty()) {
            return; // Idempotent 204
        }

        List<UUID> seatIds = activeHolds.stream().map(SeatHold::getSeatId).toList();
        List<Seat> seats = seatRepository.findAllByIdInForUpdateOrderById(seatIds);
        Map<UUID, Seat> seatById = seats.stream()
                .collect(Collectors.toMap(Seat::getId, Function.identity()));

        for (SeatHold hold : activeHolds) {
            Seat seat = seatById.get(hold.getSeatId());
            if (seat == null) {
                throw new SeatConflictException("Seat not found for hold: " + hold.getSeatId());
            }
            hold.release(); // ACTIVE -> RELEASED
            seat.release(); // HELD -> AVAILABLE
        }
    }

    @Transactional
    public void refundConfirmed(UUID bookingId) {
        List<SeatHold> holds = seatHoldRepository.findByBookingIdOrderBySeatIdAsc(bookingId);
        if (holds.isEmpty()) {
            throw new HoldNotFoundException("No inventory holds found for booking: " + bookingId);
        }
        if (holds.stream().allMatch(h -> h.getStatus() == HoldStatus.REFUNDED)) {
            return;
        }
        if (holds.stream().anyMatch(h -> h.getStatus() != HoldStatus.CONFIRMED
                && h.getStatus() != HoldStatus.REFUNDED)) {
            throw new SeatConflictException("Booking holds are not all confirmed or already refunded: " + bookingId);
        }

        List<SeatHold> confirmedHolds = holds.stream()
                .filter(h -> h.getStatus() == HoldStatus.CONFIRMED)
                .toList();
        List<UUID> seatIds = confirmedHolds.stream().map(SeatHold::getSeatId).toList();
        List<Seat> seats = seatRepository.findAllByIdInForUpdateOrderById(seatIds);
        if (seats.size() != confirmedHolds.size()) {
            throw new SeatConflictException("Seat count mismatch while refunding booking: " + bookingId);
        }

        Map<UUID, Seat> seatById = seats.stream()
                .collect(Collectors.toMap(Seat::getId, Function.identity()));
        for (SeatHold hold : confirmedHolds) {
            Seat seat = seatById.get(hold.getSeatId());
            if (seat == null || seat.getStatus() != SeatStatus.SOLD) {
                throw new SeatConflictException("Confirmed booking seat is not sold: " + hold.getSeatId());
            }
        }
        for (SeatHold hold : confirmedHolds) {
            hold.refund();
            seatById.get(hold.getSeatId()).refund();
        }
    }

    private void verifyEventIsPublished(UUID eventId) {
        try {
            CatalogEventResponse event = catalogClient.getEvent(eventId);
            if (event == null || !"PUBLISHED".equalsIgnoreCase(event.status())) {
                throw new SeatNotFoundException("Event not found or not published: " + eventId);
            }
        } catch (FeignException.NotFound ex) {
            throw new SeatNotFoundException("Event not found: " + eventId);
        } catch (FeignException ex) {
            throw new CatalogUnavailableException("Unable to verify event status with catalog-service", ex);
        }
    }

    private Set<UUID> validateNoDuplicates(List<UUID> seatIds) {
        Set<UUID> unique = new HashSet<>(seatIds);
        if (unique.size() != seatIds.size()) {
            throw new IllegalArgumentException("Duplicate seatIds are not allowed");
        }
        return unique;
    }
}