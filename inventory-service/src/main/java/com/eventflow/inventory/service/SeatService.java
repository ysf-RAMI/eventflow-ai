package com.eventflow.inventory.service;


import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.dto.AvailabilityResponse;
import com.eventflow.inventory.dto.ProvisionSeatsResponse;
import com.eventflow.inventory.dto.SeatResponse;
import com.eventflow.inventory.dto.SeatSpec;
import com.eventflow.inventory.exception.SeatNotFoundException;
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
    private final TransactionTemplate transactionTemplate;

    public SeatService(SeatRepository seatRepository, TransactionTemplate transactionTemplate) {
        this.seatRepository = seatRepository;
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


    @Transactional(readOnly = true)
    public List<SeatResponse> listSeats(UUID eventId) {
        return seatRepository.findByEventId(eventId).stream()
                .sorted(NATURAL_SEAT_ORDER)
                .map(SeatResponse::from)
                .toList();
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
        List<SeatResponse> seats = listSeats(eventId);

        Map<SeatStatus, Long> counts = new EnumMap<>(SeatStatus.class);
        for (SeatRepository.StatusCount row : seatRepository.countByEventIdGroupByStatus(eventId)) {
            counts.put(row.getStatus(), row.getCount());
        }

        long available = counts.getOrDefault(SeatStatus.AVAILABLE, 0L);
        long held = counts.getOrDefault(SeatStatus.HELD, 0L);
        long sold = counts.getOrDefault(SeatStatus.SOLD, 0L);
        long total = available + held + sold;

        return new AvailabilityResponse(eventId, total, available, held, sold, seats);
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