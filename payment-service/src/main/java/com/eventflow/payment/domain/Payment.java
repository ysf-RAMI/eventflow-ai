package com.eventflow.payment.domain;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
@Entity
@Table(name = "payment")
public class Payment {

    @Id
    private UUID id;

    @Column(name = "booking_id", nullable = false, unique = true)
    private UUID bookingId;

    @Column(name = "amount_cents", nullable = false)
    private long amountCents;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PaymentStatus status;
    protected Payment() {
    }
    public Payment(UUID bookingId, long amountCents) {
        this.bookingId = Objects.requireNonNull(bookingId, "bookingId is required");

        if (amountCents < 0) {
            throw new IllegalArgumentException("amountCents must be zero or positive");
        }

        this.id = UUID.randomUUID();
        this.amountCents = amountCents;
        this.createdAt = Instant.now();
        this.status = PaymentStatus.PENDING;
    }

    public UUID getId() {
        return id;
    }

    public UUID getBookingId() {
        return bookingId;
    }

    public long getAmountCents() {
        return amountCents;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public PaymentStatus getStatus() {
        return status;
    }
    public void succeed() {
        requirePending();
        status = PaymentStatus.SUCCEEDED;
    }

    public void fail() {
        requirePending();
        status = PaymentStatus.FAILED;
    }

    public void refund() {
        if (status == PaymentStatus.REFUNDED) {
            return;
        }
        if (status != PaymentStatus.SUCCEEDED) {
            throw new IllegalStateException("Cannot refund payment in status " + status);
        }
        status = PaymentStatus.REFUNDED;
    }

    private void requirePending() {
        if (status != PaymentStatus.PENDING) {
            throw new IllegalStateException("Payment is already " + status);
        }
    }
}