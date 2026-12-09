package com.example.bookingservice.controllerRest;

import com.example.bookingservice.Exception.BookingNotFoundException;
import com.example.bookingservice.Exception.SeatSelectionNotFoundException;
import com.example.bookingservice.Exception.SeatUnavailableException;
import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.dto.CreateBookingRequest;
import com.example.bookingservice.service.BookingService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @GetMapping
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public List<Booking> getBookings(@AuthenticationPrincipal Jwt jwt) {
        return bookingService.getBookingsByCustomerId(customerId(jwt));
    }


    /**
     * Step 1 of checkout: validates the event, takes a REAL seat hold and
     * returns the HELD booking with held seats, server prices and hold expiry.
     */
    @PostMapping("/reserve")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public Booking reserveBooking(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody CreateBookingRequest request) {
        return bookingService.reserveBooking(customerId(jwt), request);
    }

    /**
     * Step 2 of checkout: starts the demo payment for a HELD booking. Returns
     * immediately with the booking in PROCESSING; the client polls
     * GET /{bookingId} until the status leaves PROCESSING.
     */
    @PostMapping("/{bookingId}/payment")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Booking startPayment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId) {
        return bookingService.startPayment(bookingId, customerId(jwt));
    }

    @ExceptionHandler(BookingNotFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public String bookingNotFound(BookingNotFoundException exception) {
        return exception.getMessage();
    }

    @ExceptionHandler(SeatUnavailableException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public String seatUnavailable(SeatUnavailableException exception) {
        return exception.getMessage();
    }

    @ExceptionHandler(SeatSelectionNotFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public String seatSelectionNotFound(SeatSelectionNotFoundException exception) {
        return exception.getMessage();
    }

    /** Bad requests: unknown events, past events, missing seats, duplicate seats. */
    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public String badRequest(IllegalArgumentException exception) {
        return exception.getMessage();
    }

    /** Conflicting state: duplicate payment, cancel during payment. */
    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public String conflict(IllegalStateException exception) {
        return exception.getMessage();
    }

    @GetMapping("/{bookingId}")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    public Booking getBookingById(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID bookingId) {
        return bookingService.getBookingById(bookingId, customerId(jwt));
    }

    @GetMapping("/event/{eventId}")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Booking> getBookingsByEventId(@PathVariable UUID eventId) {
        return bookingService.getBookingsByEventId(eventId);
    }

    @DeleteMapping("/{bookingId}")
    @PreAuthorize("hasRole('CUSTOMER') and !hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelBooking(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID bookingId) {
        bookingService.deleteBooking(bookingId, customerId(jwt));
    }

    private static UUID customerId(Jwt jwt) {
        return UUID.fromString(java.util.Objects.requireNonNull(jwt.getSubject(), "JWT subject is required"));
    }
}
