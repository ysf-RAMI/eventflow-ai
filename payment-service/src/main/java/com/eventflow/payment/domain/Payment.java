package com.eventflow.payment.domain;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public class Payment {

    private final UUID id;
    private final UUID bookingId;
    private final long amountCents;
    private final Instant createdAt;
    private PaymentStatus status;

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

    private void requirePending() {
        if (status != PaymentStatus.PENDING) {
            throw new IllegalStateException("Payment is already " + status);
        }
    }
}