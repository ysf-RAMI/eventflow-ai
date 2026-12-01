package com.eventflow.payment.service;

import com.eventflow.payment.domain.Payment;
import com.eventflow.payment.domain.PaymentStatus;

import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class PaymentService {

    private final PaymentSimulator simulator;
    private final ConcurrentHashMap<UUID, Payment> paymentsByBooking =
            new ConcurrentHashMap<>();

    public PaymentService(PaymentSimulator simulator) {
        this.simulator = simulator;
    }

    public Payment simulatePayment(UUID bookingId, long amountCents) {
        Payment payment = paymentsByBooking.computeIfAbsent(
                bookingId, id -> createPayment(id, amountCents)
        );

        if (payment.getAmountCents() != amountCents) {
            throw new IllegalArgumentException(
                    "This booking already has a payment with a different amount"
            );
        }

        return payment;
    }

    private Payment createPayment(UUID bookingId, long amountCents) {
        Payment payment = new Payment(bookingId, amountCents);

        if (simulator.simulate() == PaymentStatus.SUCCEEDED) {
            payment.succeed();
        } else {
            payment.fail();
        }

        return payment;
    }
}