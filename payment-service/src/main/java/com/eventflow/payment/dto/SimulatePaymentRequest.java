package com.eventflow.payment.dto;

import java.util.UUID;

public record SimulatePaymentRequest(UUID bookingId, Long amountCents) {
}
