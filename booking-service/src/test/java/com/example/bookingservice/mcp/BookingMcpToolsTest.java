package com.example.bookingservice.mcp;

import com.example.bookingservice.Exception.BookingNotFoundException;
import com.example.bookingservice.domain.Booking;
import com.example.bookingservice.domain.BookingStatus;
import com.example.bookingservice.service.BookingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.RecordComponent;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class BookingMcpToolsTest {

    private final UUID customerId = UUID.randomUUID();
    private final UUID bookingId = UUID.randomUUID();
    private final UUID eventId = UUID.randomUUID();
    private final Instant holdExpiresAt = Instant.parse("2026-12-05T10:15:00Z");

    private BookingService bookingService;
    private BookingMcpTools tools;

    @BeforeEach
    void setUp() {
        bookingService = mock(BookingService.class);
        tools = new BookingMcpTools(bookingService);
    }

    private Booking booking() {
        Booking booking = new Booking();
        booking.setId(bookingId);
        booking.setCustomerId(customerId);
        booking.setEventId(eventId);
        booking.setInventoryHoldId(UUID.randomUUID());
        booking.setStatus(BookingStatus.HELD);
        booking.setTotalCents(5000L);
        booking.setHoldExpiresAt(holdExpiresAt);
        booking.setCreatedAt(Instant.parse("2026-12-05T10:00:00Z"));
        return booking;
    }

    @Test
    void shouldReturnAViewOfEachBooking() {
        when(bookingService.getBookingsByCustomerId(customerId)).thenReturn(List.of(booking()));

        List<BookingView> result = tools.bookingsOf(customerId);

        assertEquals(List.of(new BookingView(bookingId, BookingStatus.HELD, eventId, 5000L, holdExpiresAt)), result);
    }

    @Test
    void shouldReturnAViewOfOneBooking() {
        when(bookingService.getBookingById(bookingId)).thenReturn(booking());

        BookingView result = tools.bookingFor(bookingId, customerId);

        assertEquals(new BookingView(bookingId, BookingStatus.HELD, eventId, 5000L, holdExpiresAt), result);
    }

    @Test
    void shouldReportAMissingBookingAsAnIllegalArgument() {
        when(bookingService.getBookingById(bookingId)).thenThrow(new BookingNotFoundException("Booking not found"));

        assertThrows(IllegalArgumentException.class, () -> tools.bookingFor(bookingId, customerId));
    }

    @Test
    void shouldAnswerNotFoundForSomeoneElsesBookingExactlyLikeAMissingOne() {
        when(bookingService.getBookingById(bookingId)).thenReturn(booking());
        UUID otherCustomer = UUID.randomUUID();
        IllegalArgumentException denied =
                assertThrows(IllegalArgumentException.class, () -> tools.bookingFor(bookingId, otherCustomer));

        when(bookingService.getBookingById(bookingId))
                .thenThrow(new BookingNotFoundException("Booking not found: " + bookingId));
        IllegalArgumentException missing =
                assertThrows(IllegalArgumentException.class, () -> tools.bookingFor(bookingId, customerId));

        assertEquals(missing.getMessage(), denied.getMessage());
        assertEquals("Booking not found", denied.getMessage());
    }

    @Test
    void shouldNotExposeCustomerOrInventoryFields() {
        Set<String> fields = Arrays.stream(BookingView.class.getRecordComponents())
                .map(RecordComponent::getName)
                .collect(Collectors.toSet());

        assertEquals(Set.of("id", "status", "eventId", "totalCents", "holdExpiresAt"), fields);
    }
}
