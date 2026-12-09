package com.example.bookingservice.repository;

import com.example.bookingservice.domain.Booking;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository

public interface BookingRepository extends JpaRepository<Booking, UUID> {

        public List<Booking> findByCustomerId(UUID customerId);

        public List<Booking> findByEventId(UUID eventId);

        public Booking findByInventoryHoldId(UUID inventoryHoldId);

        /**
         * Optimistic HELD → PROCESSING transition. Returns 1 for the single
         * caller that won the transition, 0 when the booking already left
         * HELD (double-submit / duplicate confirmation guard).
         */
        @Modifying
        @Query("""
                UPDATE Booking b
                   SET b.status = com.example.bookingservice.domain.BookingStatus.PROCESSING
                 WHERE b.id = :id
                   AND b.status = com.example.bookingservice.domain.BookingStatus.HELD
                """)
        int markProcessing(@Param("id") UUID id);

}
