package com.eventflow.payment.service;

import com.eventflow.payment.domain.Payment;
import com.eventflow.payment.domain.PaymentStatus;
import com.eventflow.payment.repository.PaymentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {

    private final PaymentSimulator simulator;
    private final PaymentRepository repository;

    public PaymentService(PaymentSimulator simulator, PaymentRepository repository) {
        this.simulator = simulator;
        this.repository = repository;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Payment simulatePayment(UUID bookingId, long amountCents) {
        Payment payment = repository.findByBookingId(bookingId)
                .orElseGet(() -> createOrReadPayment(bookingId, amountCents));

        if (payment.getAmountCents() != amountCents) {
            throw new PaymentAmountConflictException();
        }

        return payment;
    }

    public Optional<Payment> findByBookingId(UUID bookingId) {
        return repository.findByBookingId(bookingId);
    }

    @Transactional
    public Payment refundPayment(UUID bookingId) {
        Payment payment = repository.findByBookingId(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found for booking: " + bookingId));
        payment.refund();
        return payment;
    }

    private Payment createOrReadPayment(UUID bookingId, long amountCents) {
        Payment payment = new Payment(bookingId, amountCents);
        if (simulator.simulate() == PaymentStatus.SUCCEEDED) {
            payment.succeed();
        } else {
            payment.fail();
        }

        repository.insertIfAbsent(
                payment.getId(), bookingId, amountCents,
                payment.getStatus().name(), payment.getCreatedAt()
        );

        // A concurrent insert may have won. Read the row PostgreSQL kept.
        return repository.findByBookingId(bookingId).orElseThrow();
    }
}
