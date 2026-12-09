package com.eventflow.inventory.service;


import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.AvailabilityResponse;
import com.eventflow.inventory.dto.ProvisionSeatsResponse;
import com.eventflow.inventory.dto.SeatResponse;
import com.eventflow.inventory.dto.SeatSpec;
import com.eventflow.inventory.dto.UpdateSeatPricesRequest;
import com.eventflow.inventory.dto.UpdateSeatPricesResponse;
import com.eventflow.inventory.exception.SeatConflictException;
import com.eventflow.inventory.exception.SeatNotFoundException;
import com.eventflow.inventory.repository.SeatHoldRepository;
import com.eventflow.inventory.repository.SeatRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class SeatService {



    public record ProvisionResult(ProvisionSeatsResponse response, boolean created) {}

    private static final Pattern LABEL_PATTERN = Pattern.compile("^([A-Za-z]+)(\\d+)$");

    private static final Comparator<Seat> NATURAL_SEAT_ORDER = (a, b) -> {
        Matcher m1 = LABEL_PATTERN.matcher(a.getLabel());
        Matcher m2 = LABEL_PATTERN.matcher(b.getLabel());
        if (m1.matches() && m2.matches()) {
            int rowCmp = m1.group(1).compareToIgnoreCase(m2.group(1));
            if (rowCmp != 0) {
                return rowCmp;
            }
            int numCmp = Integer.compare(Integer.parseInt(m1.group(2)), Integer.parseInt(m2.group(2)));
            if (numCmp != 0) {
                return numCmp;
            }
        }
        return a.getLabel().compareToIgnoreCase(b.getLabel());
    };


    private final SeatRepository seatRepository;
    private final SeatHoldRepository seatHoldRepository;
    private final TransactionTemplate transactionTemplate;

    public SeatService(SeatRepository seatRepository, SeatHoldRepository seatHoldRepository, TransactionTemplate transactionTemplate) {
        this.seatRepository = seatRepository;
        this.seatHoldRepository = seatHoldRepository;
        this.transactionTemplate = transactionTemplate;
    }

    public ProvisionResult provision(UUID eventId, List<SeatSpec> specs) {
        validateNoDuplicateLabels(specs);

        if (seatRepository.existsByEventId(eventId)) {
            int existingCount = Math.toIntExact(seatRepository.countByEventId(eventId));
            return new ProvisionResult(new ProvisionSeatsResponse(eventId, existingCount), false);
        }

        try {
            int createdCount = transactionTemplate.execute(status -> {
                List<Seat> seats = specs.stream()
                        .map(spec -> Seat.create(eventId, spec.label(), spec.section(), spec.priceCents()))
                        .toList();
                seatRepository.saveAll(seats);
                return seats.size();
            });
            return new ProvisionResult(new ProvisionSeatsResponse(eventId, createdCount), true);
        } catch (DataIntegrityViolationException ex) {
            // Concurrent publish won the race; treat as idempotent 200 OK
            int existingCount = Math.toIntExact(seatRepository.countByEventId(eventId));
            return new ProvisionResult(new ProvisionSeatsResponse(eventId, existingCount), false);
        }
    }


    /**
     * Admin price update: reprices the AVAILABLE seats whose labels are given.
     * HELD and SOLD seats are skipped (their price belongs to an existing hold or
     * booking); labels that do not exist for the event are reported back.
     */
    @Transactional
    public UpdateSeatPricesResponse updatePrices(UUID eventId, UpdateSeatPricesRequest request) {
        List<UpdateSeatPricesRequest.SeatPriceUpdate> prices = request.prices();
        Map<String, Long> byLabel = new LinkedHashMap<>();
        for (UpdateSeatPricesRequest.SeatPriceUpdate p : prices) {
            byLabel.put(p.label(), p.priceCents());
        }

        List<Seat> seats = seatRepository.findByEventId(eventId);
        Map<String, Seat> seatByLabel = new HashMap<>();
        for (Seat seat : seats) {
            seatByLabel.put(seat.getLabel(), seat);
        }

        int updated = 0;
        int skipped = 0;
        List<String> unknown = new ArrayList<>();
        for (Map.Entry<String, Long> entry : byLabel.entrySet()) {
            Seat seat = seatByLabel.get(entry.getKey());
            if (seat == null) {
                unknown.add(entry.getKey());
            } else if (seat.getStatus() != SeatStatus.AVAILABLE) {
                skipped++;
            } else if (seat.getPriceCents() != entry.getValue()) {
                seat.reprice(entry.getValue());
                seatRepository.save(seat);
                updated++;
            }
        }
        return new UpdateSeatPricesResponse(eventId, updated, skipped, List.copyOf(unknown));
    }

    @Transactional(readOnly = true)
    public List<SeatResponse> listSeats(UUID eventId) {
        return seatRepository.findByEventId(eventId).stream()
                .sorted(NATURAL_SEAT_ORDER)
                .map(SeatResponse::from)
                .toList();
    }

    /**
     * Admin removal of an event's whole seat map (published-event deletion).
     * Refused while any seat is SOLD — that means a confirmed booking exists and
     * the event must not be removed. Hold rows for the seats go with them.
     */
    @Transactional
    public int deleteForEvent(UUID eventId) {
        List<Seat> seats = seatRepository.findByEventId(eventId);
        if (seats.isEmpty()) {
            return 0;
        }
        if (seats.stream().anyMatch(seat -> seat.getStatus() == SeatStatus.SOLD)) {
            throw new SeatConflictException("Event has sold seats — deletion refused");
        }
        List<UUID> seatIds = seats.stream().map(Seat::getId).toList();
        seatHoldRepository.deleteBySeatIdIn(seatIds);
        seatRepository.deleteAll(seats);
        return seats.size();
    }

    @Transactional(readOnly = true)
    public List<SeatResponse> getAvailableSeats(UUID eventId) {
        return listSeats(eventId).stream()
                .filter(seat -> seat.status() == SeatStatus.AVAILABLE)
                .toList();
    }

    @Transactional(readOnly = true)
    public SeatResponse getSeatDetails(UUID seatId) {
        Seat seat = seatRepository.findById(seatId)
                .orElseThrow(() -> new SeatNotFoundException("Seat not found: " + seatId));
        return SeatResponse.from(seat);
    }

    @Transactional(readOnly = true)
    public AvailabilityResponse availability(UUID eventId) {
        Map<SeatStatus, Long> counts = new EnumMap<>(SeatStatus.class);
        for (SeatRepository.StatusCount row : seatRepository.countByEventIdGroupByStatus(eventId)) {
            counts.put(row.getStatus(), row.getCount());
        }

        long available = counts.getOrDefault(SeatStatus.AVAILABLE, 0L);
        long held = counts.getOrDefault(SeatStatus.HELD, 0L);
        long sold = counts.getOrDefault(SeatStatus.SOLD, 0L);
        long total = available + held + sold;

        return new AvailabilityResponse(eventId, total, available, held, sold);
    }

    private void validateNoDuplicateLabels(List<SeatSpec> specs) {
        Set<String> seen = new HashSet<>(specs.size());
        for (SeatSpec spec : specs) {
            if (!seen.add(spec.label())) {
                throw new IllegalArgumentException("Duplicate seat label in request: " + spec.label());
            }
        }
    }


}