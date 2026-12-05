package com.eventflow.inventory.repository;

import com.eventflow.inventory.domain.Seat;

import com.eventflow.inventory.domain.SeatStatus;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SeatRepository extends JpaRepository<Seat, UUID> {

    List<Seat> findByEventId(UUID eventId);
    boolean existsByEventId(UUID eventId);
    long countByEventId(UUID eventId);

    interface StatusCount {
        SeatStatus getStatus();
        long getCount();
    }

    @Query("""
            select s.status as status, count(s) as count
            from Seat s
            where s.eventId = :eventId
            group by s.status
            """)
    List<StatusCount> countByEventIdGroupByStatus(@Param("eventId") UUID eventId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select s from Seat s where s.id in :ids order by s.id asc")
    List<Seat> findAllByIdInForUpdateOrderById(@Param("ids") Collection<UUID> ids);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select s from Seat s where s.id = :id")
    Optional<Seat> findByIdForUpdate(@Param("id") UUID id);
}

