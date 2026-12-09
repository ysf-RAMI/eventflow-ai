package com.eventflow.payment.service;

import com.eventflow.payment.domain.PaymentStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class PaymentSimulator {

    private final PaymentStatus result;
    private final long delayMillis;

    public PaymentSimulator(
            @Value("${payment.simulation.result:SUCCEEDED}") PaymentStatus result,
            @Value("${payment.simulation.delay-millis:0}") long delayMillis
    ) {
        if (result != PaymentStatus.SUCCEEDED && result != PaymentStatus.FAILED) {
            throw new IllegalArgumentException("Result must be SUCCEEDED or FAILED");
        }
        if (delayMillis < 0 || delayMillis > 60_000) {
            throw new IllegalArgumentException("payment.simulation.delay-millis must be between 0 and 60000");
        }
        this.result = result;
        this.delayMillis = delayMillis;
    }

    /**
     * Takes {@code payment.simulation.delay-millis} (20s in the deployed
     * configuration) before returning. While it runs the seats stay HELD in
     * inventory and the booking is HELD — the visible "processing payment"
     * state of the checkout.
     */
    public PaymentStatus simulate() {
        if (delayMillis > 0) {
            try {
                Thread.sleep(delayMillis);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Payment simulation interrupted", interrupted);
            }
        }
        return result;
    }
}
