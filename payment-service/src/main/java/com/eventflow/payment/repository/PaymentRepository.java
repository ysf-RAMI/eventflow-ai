package com.eventflow.payment.repository;

import com.eventflow.payment.domain.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {

    Optional<Payment> findByBookingId(UUID bookingId);

    @Modifying
    @Query(value = """
            INSERT INTO payment (id, booking_id, amount_cents, status, created_at)
            VALUES (:id, :bookingId, :amountCents, :status, :createdAt)
            ON CONFLICT (booking_id) DO NOTHING
            """, nativeQuery = true)
    void insertIfAbsent(
            @Param("id") UUID id,
            @Param("bookingId") UUID bookingId,
            @Param("amountCents") long amountCents,
            @Param("status") String status,
            @Param("createdAt") Instant createdAt
    );
}
