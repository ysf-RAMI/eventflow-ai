package com.eventflow.payment.service;

import com.eventflow.payment.domain.PaymentStatus;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PaymentSimulatorTest {

    @Test
    void returnsTheConfiguredResult() {
        assertEquals(PaymentStatus.SUCCEEDED,
                new PaymentSimulator(PaymentStatus.SUCCEEDED, 0).simulate());
        assertEquals(PaymentStatus.FAILED,
                new PaymentSimulator(PaymentStatus.FAILED, 0).simulate());
    }

    @Test
    void takesTheConfiguredDelayBeforeReturning() {
        long delay = 120;
        long startedAt = System.nanoTime();
        new PaymentSimulator(PaymentStatus.SUCCEEDED, delay).simulate();
        long elapsedMillis = (System.nanoTime() - startedAt) / 1_000_000;
        assertTrue(elapsedMillis >= delay, "returned after only " + elapsedMillis + "ms");
    }

    @Test
    void rejectsNonsenseDelays() {
        assertThrows(IllegalArgumentException.class,
                () -> new PaymentSimulator(PaymentStatus.SUCCEEDED, -1));
        assertThrows(IllegalArgumentException.class,
                () -> new PaymentSimulator(PaymentStatus.SUCCEEDED, 61_000));
    }
}
