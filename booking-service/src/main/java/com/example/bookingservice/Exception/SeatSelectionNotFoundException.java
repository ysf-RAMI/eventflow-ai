package com.example.bookingservice.Exception;

public class SeatSelectionNotFoundException extends RuntimeException {
    public SeatSelectionNotFoundException(String message) {
        super(message);
    }
}
