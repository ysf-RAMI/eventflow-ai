package com.eventflow.payment.service;

import com.eventflow.payment.domain.PaymentStatus;

public class PaymentSimulator {

    private final PaymentStatus result;

    public PaymentSimulator(PaymentStatus result) {
        if (result != PaymentStatus.SUCCEEDED && result != PaymentStatus.FAILED) {
            throw new IllegalArgumentException("Result must be SUCCEEDED or FAILED");
        }
        this.result = result;
    }

    public PaymentStatus simulate() {
        return result;
    }
}