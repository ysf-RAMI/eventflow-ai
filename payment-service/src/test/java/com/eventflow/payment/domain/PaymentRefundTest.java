package com.eventflow.payment.domain;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PaymentRefundTest {

    @Test
    void refundsSuccessfulPaymentIdempotently() {
        Payment payment = new Payment(UUID.randomUUID(), 2500);
        payment.succeed();

        payment.refund();
        payment.refund();

        assertEquals(PaymentStatus.REFUNDED, payment.getStatus());
    }

    @Test
    void doesNotRefundUnsuccessfulPayment() {
        Payment payment = new Payment(UUID.randomUUID(), 2500);
        payment.fail();

        assertThrows(IllegalStateException.class, payment::refund);
        assertEquals(PaymentStatus.FAILED, payment.getStatus());
    }
}
