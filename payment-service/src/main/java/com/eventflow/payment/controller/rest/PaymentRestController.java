package com.eventflow.payment.controller.rest;

import com.eventflow.payment.dto.PaymentResponse;
import com.eventflow.payment.dto.SimulatePaymentRequest;
import com.eventflow.payment.service.PaymentAmountConflictException;
import com.eventflow.payment.service.PaymentService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/internal/payments")
public class PaymentRestController {

    private final PaymentService paymentService;

    public PaymentRestController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping("/simulate")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public PaymentResponse simulate(@RequestBody SimulatePaymentRequest request) {
        if (request.bookingId() == null
                || request.amountCents() == null
                || request.amountCents() < 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "bookingId and a non-negative amountCents are required"
            );
        }

        try {
            return PaymentResponse.from(paymentService.simulatePayment(
                    request.bookingId(), request.amountCents()
            ));
        } catch (PaymentAmountConflictException exception) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, exception.getMessage(), exception
            );
        }
    }

    @PostMapping("/refund/{bookingId}")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public PaymentResponse refund(@PathVariable UUID bookingId) {
        try {
            return PaymentResponse.from(paymentService.refundPayment(bookingId));
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, exception.getMessage(), exception);
        } catch (IllegalStateException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, exception.getMessage(), exception);
        }
    }

    @GetMapping("/by-booking/{bookingId}")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public PaymentResponse findByBookingId(@PathVariable("bookingId") UUID bookingId) {
        return paymentService.findByBookingId(bookingId)
                .map(PaymentResponse::from)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Payment not found"
                ));
    }
}
