package com.eventflow.payment.service;

public class PaymentAmountConflictException extends RuntimeException {

    public PaymentAmountConflictException() {
        super("This booking already has a payment with a different amount");
    }
}
