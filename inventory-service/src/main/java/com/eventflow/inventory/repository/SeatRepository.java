package com.eventflow.inventory.repository;

import com.eventflow.inventory.domain.Seat;

import com.eventflow.inventory.domain.SeatStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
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
}

