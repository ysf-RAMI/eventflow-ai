package com.eventflow.inventory.service;

import com.eventflow.inventory.domain.HoldStatus;
import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatHold;
import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.CreateHoldRequest;
import com.eventflow.inventory.dto.HeldSeatResponse;
import com.eventflow.inventory.dto.HoldResponse;
import com.eventflow.inventory.dto.StatusRequest;
import com.eventflow.inventory.exception.HoldNotFoundException;
import com.eventflow.inventory.exception.SeatConflictException;
import com.eventflow.inventory.exception.SeatNotFoundException;
import com.eventflow.inventory.repository.SeatHoldRepository;
import com.eventflow.inventory.repository.SeatRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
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
    private final Duration holdDuration;

    public SeatHoldService(
            SeatRepository seatRepository,
            SeatHoldRepository seatHoldRepository,
            Clock clock,
            @Value("${inventory.hold.duration:PT10M}") Duration holdDuration
    ) {
        this.seatRepository = seatRepository;
        this.seatHoldRepository = seatHoldRepository;
        this.clock = clock;
        this.holdDuration = holdDuration;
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

    @Transactional
    public HoldResponse hold(CreateHoldRequest request) {
        List<UUID> requestedIds = request.seatIds();
        Set<UUID> uniqueIds = validateNoDuplicates(requestedIds);

        // D8: Idempotency check for existing ACTIVE holds on the same bookingId
        List<SeatHold> existingActiveHolds = seatHoldRepository.findByBookingIdAndStatus(
                request.bookingId(), HoldStatus.ACTIVE
        );
        if (!existingActiveHolds.isEmpty()) {
            Set<UUID> existingSeatIds = existingActiveHolds.stream()
                    .map(SeatHold::getSeatId)
                    .collect(Collectors.toSet());

            if (!existingSeatIds.equals(uniqueIds)) {
                throw new SeatConflictException("Booking " + request.bookingId() + " already has an active hold for a different set of seats");
            }

            Map<UUID, Seat> existingSeatsById = seatRepository.findAllById(existingSeatIds).stream()
                    .collect(Collectors.toMap(Seat::getId, Function.identity()));

            return buildHoldResponse(request.bookingId(), requestedIds, existingActiveHolds, existingSeatsById);
        }

        // Lock seats in deterministic ID order to avoid deadlocks
        List<Seat> lockedSeats = seatRepository.findAllByIdInForUpdateOrderById(uniqueIds);
        if (lockedSeats.size() != uniqueIds.size()) {
            throw new SeatNotFoundException("One or more requested seats do not exist");
        }

        for (Seat seat : lockedSeats) {
            if (!seat.getEventId().equals(request.eventId())) {
                throw new SeatNotFoundException("Seat " + seat.getId() + " does not belong to event " + request.eventId());
            }
            if (seat.getStatus() != SeatStatus.AVAILABLE) {
                throw new SeatConflictException("Seat " + seat.getLabel() + " is not available");
            }
        }

        Instant now = Instant.now(clock);
        Instant effectiveExpiresAt = computeExpiry(now, request.expiresAt());

        List<SeatHold> newHolds = lockedSeats.stream()
                .map(seat -> {
                    seat.hold();
                    return SeatHold.create(seat.getId(), request.bookingId(), effectiveExpiresAt, now);
                })
                .toList();

        List<SeatHold> savedHolds = seatHoldRepository.saveAll(newHolds);

        Map<UUID, Seat> seatsById = lockedSeats.stream()
                .collect(Collectors.toMap(Seat::getId, Function.identity()));

        return buildHoldResponse(request.bookingId(), requestedIds, savedHolds, seatsById);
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

    private Set<UUID> validateNoDuplicates(List<UUID> seatIds) {
        Set<UUID> unique = new HashSet<>(seatIds);
        if (unique.size() != seatIds.size()) {
            throw new IllegalArgumentException("Duplicate seatIds are not allowed");
        }
        return unique;
    }

    private Instant computeExpiry(Instant now, Instant requestedExpiresAt) {
        Instant maxAllowed = now.plus(holdDuration);
        if (requestedExpiresAt != null && requestedExpiresAt.isAfter(now) && requestedExpiresAt.isBefore(maxAllowed)) {
            return requestedExpiresAt;
        }
        return maxAllowed;
    }

    private HoldResponse buildHoldResponse(
            UUID bookingId,
            List<UUID> requestedOrder,
            List<SeatHold> holds,
            Map<UUID, Seat> seatsById
    ) {
        // D2: holdId is the ID of the hold row for the seat with the smallest seatId
        SeatHold primaryHold = holds.stream()
                .min(Comparator.comparing(SeatHold::getSeatId))
                .orElseThrow();

        List<HeldSeatResponse> heldSeats = requestedOrder.stream()
                .map(seatId -> {
                    Seat seat = seatsById.get(seatId);
                    return new HeldSeatResponse(seat.getId(), seat.getLabel(), seat.getPriceCents());
                })
                .toList();

        return new HoldResponse(bookingId, primaryHold.getId(), primaryHold.getExpiresAt(), heldSeats);
    }





}