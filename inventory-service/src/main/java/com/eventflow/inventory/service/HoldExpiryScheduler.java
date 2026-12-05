package com.eventflow.inventory.service;

import com.eventflow.inventory.domain.HoldStatus;
import com.eventflow.inventory.domain.Seat;
import com.eventflow.inventory.domain.SeatHold;
import com.eventflow.inventory.domain.SeatStatus;
import com.eventflow.inventory.repository.SeatHoldRepository;
import com.eventflow.inventory.repository.SeatRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class HoldExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(HoldExpiryScheduler.class);
    private static final int BATCH_LIMIT = 100;

    private final SeatHoldRepository seatHoldRepository;
    private final SeatRepository seatRepository;
    private final TransactionTemplate txTemplate;
    private final Clock clock;

    public HoldExpiryScheduler(
            SeatHoldRepository seatHoldRepository,
            SeatRepository seatRepository,
            PlatformTransactionManager transactionManager,
            Clock clock) {
        this.seatHoldRepository = seatHoldRepository;
        this.seatRepository = seatRepository;
        this.clock = clock;
        this.txTemplate = new TransactionTemplate(transactionManager);
        this.txTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Scheduled(fixedDelayString = "${inventory.hold.sweep-interval:PT30S}")
    public void sweepExpiredHolds() {
        Instant now = Instant.now(clock);
        List<SeatHold> candidates = seatHoldRepository.findByStatusAndExpiresAtLessThanEqual(HoldStatus.ACTIVE, now);

        if (candidates.isEmpty()) {
            return;
        }

        List<SeatHold> batch = candidates.size() > BATCH_LIMIT
                ? candidates.subList(0, BATCH_LIMIT)
                : candidates;

        int expiredCount = 0;
        for (SeatHold candidate : batch) {
            try {
                boolean expired = Boolean.TRUE.equals(
                        txTemplate.execute(status -> expireSingleHold(candidate.getId()))
                );
                if (expired) {
                    expiredCount++;
                }
            } catch (Exception ex) {
                log.warn("Failed to expire hold {} for seat {}: {}",
                        candidate.getId(), candidate.getSeatId(), ex.getMessage());
            }
        }

        if (expiredCount > 0) {
            log.info("Expired {} seat hold(s) and released seats back to AVAILABLE", expiredCount);
        }
    }

    private boolean expireSingleHold(UUID holdId) {
        Instant now = Instant.now(clock);

        SeatHold hold = seatHoldRepository.findById(holdId).orElse(null);
        if (hold == null || hold.getStatus() != HoldStatus.ACTIVE) {
            // Already confirmed, released, or swept by another thread
            return false;
        }

        Seat seat = seatRepository.findByIdForUpdate(hold.getSeatId()).orElse(null);
        if (seat == null) {
            log.warn("Seat {} missing for expired hold {}; skipping", hold.getSeatId(), holdId);
            return false;
        }

        if (seat.getStatus() != SeatStatus.HELD) {
            log.warn("Seat {} is {} (expected HELD) while expiring hold {}; skipping",
                    seat.getId(), seat.getStatus(), holdId);
            return false;
        }

        hold.expire(now);
        seat.release();
        return true;
    }
}