package com.eventflow.inventory.repository;

import com.eventflow.inventory.domain.HoldStatus;
import com.eventflow.inventory.domain.SeatHold;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.QueryHints;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface SeatHoldRepository extends JpaRepository<SeatHold, UUID> {

    List<SeatHold> findByBookingIdAndStatus(UUID bookingId, HoldStatus status);

    List<SeatHold> findByStatusAndExpiresAtLessThanEqual(HoldStatus status, Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    List<SeatHold> findByBookingIdOrderBySeatIdAsc(UUID bookingId);

    long deleteBySeatIdIn(Collection<UUID> seatIds);
}
